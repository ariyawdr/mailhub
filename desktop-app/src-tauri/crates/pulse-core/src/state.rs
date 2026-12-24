use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};

use crate::config::AppConfig;
use crate::protocol::{
    AccountSnapshot, BrowserKind, DesktopToExtensionMessage, EmailMessage, MailboxSyncPayload,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInfo {
    pub connected: bool,
    pub browser: BrowserKind,
    pub extension_version: Option<String>,
    pub client_count: usize,
    pub last_synced_at: Option<String>,
}

impl Default for ConnectionInfo {
    fn default() -> Self {
        Self {
            connected: false,
            browser: BrowserKind::Unknown,
            extension_version: None,
            client_count: 0,
            last_synced_at: None,
        }
    }
}

#[derive(Debug, Clone)]
pub enum BridgeEvent {
    ConnectionChanged(ConnectionInfo),
    MailboxUpdated {
        snapshot: MailboxSyncPayload,
        total_unread: u32,
        new_messages: Vec<EmailMessage>,
    },
    ActionResult {
        request_id: String,
        ok: bool,
        fallback_opened: bool,
        message: Option<String>,
    },
}

#[derive(Debug)]
struct InnerState {
    config: AppConfig,
    snapshot: Option<MailboxSyncPayload>,
    seen_message_ids: HashSet<String>,
    has_initial_sync: bool,
    clients: HashMap<String, (BrowserKind, String)>,
}

#[derive(Clone)]
pub struct BridgeState {
    inner: Arc<RwLock<InnerState>>,
    command_tx: broadcast::Sender<DesktopToExtensionMessage>,
    event_tx: broadcast::Sender<BridgeEvent>,
}

impl BridgeState {
    pub fn new(config: AppConfig) -> Self {
        let (command_tx, _) = broadcast::channel(64);
        let (event_tx, _) = broadcast::channel(64);
        Self {
            inner: Arc::new(RwLock::new(InnerState {
                config,
                snapshot: None,
                seen_message_ids: HashSet::new(),
                has_initial_sync: false,
                clients: HashMap::new(),
            })),
            command_tx,
            event_tx,
        }
    }

    pub fn subscribe_commands(&self) -> broadcast::Receiver<DesktopToExtensionMessage> {
        self.command_tx.subscribe()
    }

    pub fn subscribe_events(&self) -> broadcast::Receiver<BridgeEvent> {
        self.event_tx.subscribe()
    }

    pub fn send_command(&self, cmd: DesktopToExtensionMessage) -> usize {
        self.command_tx.send(cmd).unwrap_or(0)
    }

    pub fn emit_event(&self, event: BridgeEvent) {
        let _ = self.event_tx.send(event);
    }

    pub async fn config(&self) -> AppConfig {
        self.inner.read().await.config.clone()
    }

    pub fn try_config(&self) -> Option<AppConfig> {
        self.inner.try_read().ok().map(|g| g.config.clone())
    }

    pub async fn update_config(&self, next: AppConfig) {
        let (poll_interval_seconds, monitored_labels, default_label) = {
            let mut guard = self.inner.write().await;
            guard.config = next.clone();
            (
                next.poll_interval_seconds,
                next.monitored_labels_map(),
                next.default_label.clone(),
            )
        };
        self.send_command(DesktopToExtensionMessage::UpdateConfig {
            poll_interval_seconds,
            monitored_labels,
            default_label,
        });
    }

    pub async fn register_client(&self, client_id: String, browser: BrowserKind, version: String) {
        let info = {
            let mut guard = self.inner.write().await;
            guard.clients.insert(client_id, (browser, version));
            Self::build_connection_info(&guard)
        };
        self.emit_event(BridgeEvent::ConnectionChanged(info));
    }

    pub async fn unregister_client(&self, client_id: &str) {
        let info = {
            let mut guard = self.inner.write().await;
            guard.clients.remove(client_id);
            Self::build_connection_info(&guard)
        };
        self.emit_event(BridgeEvent::ConnectionChanged(info));
    }

    pub async fn connection_info(&self) -> ConnectionInfo {
        let guard = self.inner.read().await;
        Self::build_connection_info(&guard)
    }

    pub async fn snapshot(&self) -> Option<MailboxSyncPayload> {
        self.inner.read().await.snapshot.clone()
    }

    pub async fn total_unread(&self) -> u32 {
        let guard = self.inner.read().await;
        match &guard.snapshot {
            Some(snap) => snap
                .accounts
                .iter()
                .filter(|a| guard.config.is_account_enabled(&a.account.email))
                .map(|a| a.account.unread_count)
                .sum(),
            None => 0,
        }
    }

    pub async fn paired_client_count(&self) -> usize {
        self.inner.read().await.clients.len()
    }

    /// Stores the incoming mailbox snapshot and returns newly arrived unread messages
    /// for enabled accounts (suppressing burst alerts on the very first initial sync).
    pub async fn ingest_sync(&self, mut payload: MailboxSyncPayload) -> (u32, Vec<EmailMessage>) {
        let (total_unread, new_messages, conn_info) = {
            let mut guard = self.inner.write().await;
            let mut fresh = Vec::new();
            let mut current_ids = HashSet::new();

            for acc_snap in &mut payload.accounts {
                let email_key = acc_snap.account.email.to_lowercase();
                if let Some(pref) = guard.config.accounts.get(&email_key) {
                    if let Some(color) = &pref.color {
                        acc_snap.account.color = Some(color.clone());
                    }
                }
                let enabled = guard.config.is_account_enabled(&email_key);
                for msg in &acc_snap.messages {
                    current_ids.insert(msg.id.clone());
                    if enabled && guard.has_initial_sync && !guard.seen_message_ids.contains(&msg.id) {
                        fresh.push(msg.clone());
                    }
                }
            }

            let filtered_total: u32 = payload
                .accounts
                .iter()
                .filter(|a: &&AccountSnapshot| guard.config.is_account_enabled(&a.account.email))
                .map(|a| a.account.unread_count)
                .sum();

            payload.total_unread = filtered_total;
            guard.seen_message_ids = current_ids;
            guard.has_initial_sync = true;
            guard.snapshot = Some(payload.clone());

            (filtered_total, fresh, Self::build_connection_info(&guard))
        };

        self.emit_event(BridgeEvent::ConnectionChanged(conn_info));
        self.emit_event(BridgeEvent::MailboxUpdated {
            snapshot: payload,
            total_unread,
            new_messages: new_messages.clone(),
        });

        (total_unread, new_messages)
    }

    fn build_connection_info(guard: &InnerState) -> ConnectionInfo {
        let primary = guard.clients.values().next();
        ConnectionInfo {
            connected: !guard.clients.is_empty(),
            browser: primary.map(|(b, _)| b.clone()).unwrap_or(BrowserKind::Unknown),
            extension_version: primary.map(|(_, v)| v.clone()),
            client_count: guard.clients.len(),
            last_synced_at: guard.snapshot.as_ref().map(|s| s.synced_at.clone()),
        }
    }
}
