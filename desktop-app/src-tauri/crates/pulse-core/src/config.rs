use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;

use crate::protocol::{ProviderMode, DEFAULT_BRIDGE_PORT, DEFAULT_POLL_INTERVAL_SECONDS};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountPreference {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub sound_preset: Option<String>,
    #[serde(default)]
    pub custom_sound_path: Option<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DndConfig {
    pub enabled: bool,
    pub snoozed_until: Option<String>,
    pub quiet_hours_enabled: bool,
    /// 24-hour HH:MM string (e.g. "22:00")
    pub quiet_hours_start: String,
    /// 24-hour HH:MM string (e.g. "07:30")
    pub quiet_hours_end: String,
}

impl Default for DndConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            snoozed_until: None,
            quiet_hours_enabled: false,
            quiet_hours_start: "22:00".to_string(),
            quiet_hours_end: "08:00".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedWorkAccount {
    pub id: String,
    pub email: String,
    pub display_name: String,
    pub kind: String, // "workspace_alias" | "custom_imap"
    pub color: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub parent_account_email: Option<String>,
    #[serde(default)]
    pub parent_account_index: Option<u32>,
    #[serde(default)]
    pub label_or_query: Option<String>,
    #[serde(default)]
    pub imap_host: Option<String>,
    #[serde(default)]
    pub imap_port: Option<u16>,
    #[serde(default)]
    pub smtp_host: Option<String>,
    #[serde(default)]
    pub smtp_port: Option<u16>,
    #[serde(default)]
    pub use_tls: Option<bool>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub sound_preset: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub pairing_token: String,
    pub bridge_port: u16,
    pub poll_interval_seconds: u32,
    pub default_label: String,
    pub provider_mode: ProviderMode,
    pub theme: String,    // "system" | "light" | "dark"
    pub language: String, // "fa" | "en"
    pub autostart: bool,
    #[serde(default = "default_true")]
    pub minimize_to_tray_on_close: bool,
    pub mica_enabled: bool,
    pub notifications_enabled: bool,
    #[serde(default = "default_true")]
    pub notify_on_every_message: bool,
    #[serde(default = "default_true")]
    pub play_sound_on_message: bool,
    pub tts_enabled: bool,
    pub default_sound_preset: String, // "chime" | "pulse" | "glass" | "none"
    pub dnd: DndConfig,
    pub accounts: HashMap<String, AccountPreference>,
    #[serde(default)]
    pub linked_work_accounts: Vec<LinkedWorkAccount>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            pairing_token: generate_pairing_token(),
            bridge_port: DEFAULT_BRIDGE_PORT,
            poll_interval_seconds: DEFAULT_POLL_INTERVAL_SECONDS,
            default_label: "inbox".to_string(),
            provider_mode: ProviderMode::BrowserBridge,
            theme: "system".to_string(),
            language: "fa".to_string(),
            autostart: false,
            minimize_to_tray_on_close: true,
            mica_enabled: true,
            notifications_enabled: true,
            notify_on_every_message: true,
            play_sound_on_message: true,
            tts_enabled: false,
            default_sound_preset: "chime".to_string(),
            dnd: DndConfig::default(),
            accounts: HashMap::new(),
            linked_work_accounts: Vec::new(),
        }
    }
}

/// Generates a 32-byte cryptographically random hex pairing token using OsRng.
pub fn generate_pairing_token() -> String {
    let mut bytes = [0u8; 24];
    OsRng.fill_bytes(&mut bytes);
    let mut hex = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{b:02x}");
    }
    hex
}

/// Constant-time string comparison to prevent timing side channels during pairing auth.
pub fn constant_time_eq(expected: &str, supplied: &str) -> bool {
    let a = expected.as_bytes();
    let b = supplied.as_bytes();
    if a.len() != b.len() || a.is_empty() {
        return false;
    }
    let mut diff: u8 = 0;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

impl AppConfig {
    pub fn monitored_labels_map(&self) -> HashMap<String, String> {
        let mut map = HashMap::new();
        for (email, pref) in &self.accounts {
            if let Some(label) = &pref.label {
                let trimmed = label.trim();
                if !trimmed.is_empty() {
                    map.insert(email.to_lowercase(), trimmed.to_string());
                }
            }
        }
        map
    }

    pub fn is_account_enabled(&self, email: &str) -> bool {
        self.accounts
            .get(&email.to_lowercase())
            .map(|p| p.enabled)
            .unwrap_or(true)
    }

    pub fn load_or_create(path: &Path) -> std::io::Result<Self> {
        if path.exists() {
            let content = fs::read_to_string(path)?;
            if let Ok(cfg) = serde_json::from_str::<AppConfig>(&content) {
                if !cfg.pairing_token.is_empty() {
                    return Ok(cfg);
                }
            }
        }
        let cfg = AppConfig::default();
        cfg.save_atomic(path)?;
        Ok(cfg)
    }

    pub fn save_atomic(&self, path: &Path) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let tmp_path = path.with_extension("json.tmp");
        let serialized = serde_json::to_string_pretty(self)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        fs::write(&tmp_path, serialized)?;
        fs::rename(&tmp_path, path)?;
        Ok(())
    }
}
