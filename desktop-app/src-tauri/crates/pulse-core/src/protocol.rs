use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const PROTOCOL_VERSION: u32 = 1;
pub const DEFAULT_BRIDGE_HOST: &str = "127.0.0.1";
pub const DEFAULT_BRIDGE_PORT: u16 = 48921;
pub const DEFAULT_POLL_INTERVAL_SECONDS: u32 = 30;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BrowserKind {
    Chrome,
    Edge,
    Brave,
    Firefox,
    Chromium,
    Unknown,
}

impl Default for BrowserKind {
    fn default() -> Self {
        Self::Unknown
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProviderMode {
    BrowserBridge,
    GmailOauth,
}

impl Default for ProviderMode {
    fn default() -> Self {
        Self::BrowserBridge
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EmailActionKind {
    MarkRead,
    Archive,
    Delete,
    OpenThread,
    Reply,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ActionLinkKind {
    Login,
    Verify,
    Signup,
    Reset,
    General,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedActionLink {
    pub url: String,
    pub kind: ActionLinkKind,
    pub domain: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailAuthor {
    pub name: String,
    pub email: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailMessage {
    pub id: String,
    pub thread_id: String,
    pub account_email: String,
    pub account_index: u32,
    pub label: String,
    pub author: EmailAuthor,
    pub subject: String,
    pub snippet: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    pub received_at: String,
    pub thread_url: String,
    pub is_unread: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub otp_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action_links: Option<Vec<ExtractedActionLink>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountInfo {
    pub email: String,
    pub display_name: String,
    pub index: u32,
    pub unread_count: u32,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    pub source: ProviderMode,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_work_account: Option<bool>,
    pub last_synced_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountSnapshot {
    pub account: AccountInfo,
    pub messages: Vec<EmailMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MailboxSyncPayload {
    pub accounts: Vec<AccountSnapshot>,
    pub total_unread: u32,
    pub synced_at: String,
    pub browser: BrowserKind,
    pub extension_version: String,
    pub is_full_snapshot: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ExtensionToDesktopMessage {
    #[serde(rename = "AUTH", rename_all = "camelCase")]
    Auth {
        protocol_version: u32,
        token: String,
        browser: BrowserKind,
        extension_version: String,
        #[serde(default)]
        user_agent: Option<String>,
    },
    #[serde(rename = "SYNC", rename_all = "camelCase")]
    Sync {
        protocol_version: u32,
        payload: MailboxSyncPayload,
    },
    #[serde(rename = "ACTION_RESULT", rename_all = "camelCase")]
    ActionResult {
        request_id: String,
        action: EmailActionKind,
        ok: bool,
        #[serde(default)]
        fallback_opened: Option<bool>,
        #[serde(default)]
        message: Option<String>,
    },
    #[serde(rename = "PONG")]
    Pong { timestamp: i64 },
    #[serde(rename = "STATUS")]
    Status {
        state: String,
        #[serde(default)]
        detail: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum DesktopToExtensionMessage {
    #[serde(rename = "AUTH_OK", rename_all = "camelCase")]
    AuthOk {
        protocol_version: u32,
        server_version: String,
        poll_interval_seconds: u32,
        monitored_labels: HashMap<String, String>,
    },
    #[serde(rename = "AUTH_ERROR")]
    AuthError { code: String, message: String },
    #[serde(rename = "OPEN_THREAD", rename_all = "camelCase")]
    OpenThread {
        request_id: String,
        account_index: u32,
        account_email: String,
        thread_id: String,
        thread_url: String,
    },
    #[serde(rename = "REFRESH_NOW", rename_all = "camelCase")]
    RefreshNow {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        monitored_labels: Option<HashMap<String, String>>,
    },
    #[serde(rename = "MARK_READ", rename_all = "camelCase")]
    MarkRead {
        request_id: String,
        account_index: u32,
        account_email: String,
        thread_id: String,
        thread_url: String,
    },
    #[serde(rename = "ARCHIVE", rename_all = "camelCase")]
    Archive {
        request_id: String,
        account_index: u32,
        account_email: String,
        thread_id: String,
        thread_url: String,
    },
    #[serde(rename = "DELETE", rename_all = "camelCase")]
    Delete {
        request_id: String,
        account_index: u32,
        account_email: String,
        thread_id: String,
        thread_url: String,
    },
    #[serde(rename = "REPLY_THREAD", rename_all = "camelCase")]
    ReplyThread {
        request_id: String,
        account_index: u32,
        account_email: String,
        to_email: String,
        subject: String,
        body: String,
        thread_id: String,
        thread_url: String,
    },
    #[serde(rename = "UPDATE_CONFIG", rename_all = "camelCase")]
    UpdateConfig {
        poll_interval_seconds: u32,
        monitored_labels: HashMap<String, String>,
        default_label: String,
    },
    #[serde(rename = "PING")]
    Ping { timestamp: i64 },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthResponse {
    pub ok: bool,
    pub service: &'static str,
    pub version: &'static str,
    pub protocol_version: u32,
    pub paired_clients: usize,
    pub total_unread: u32,
}
