mod notifications;
mod tray;
mod tts;

use pulse_core::config::{generate_pairing_token, AppConfig};
use pulse_core::protocol::{
    DesktopToExtensionMessage, EmailMessage, MailboxSyncPayload,
};
use pulse_core::server::start_bridge_server;
use pulse_core::state::{BridgeEvent, BridgeState, ConnectionInfo};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

pub struct AppState {
    pub bridge: BridgeState,
    pub config_path: PathBuf,
}

pub fn show_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn is_dnd_active(cfg: &AppConfig) -> bool {
    if cfg.dnd.enabled {
        return true;
    }
    if let Some(until) = &cfg.dnd.snoozed_until {
        if let Ok(parsed) = until.parse::<chrono::DateTime<chrono::Utc>>() {
            if parsed > chrono::Utc::now() {
                return true;
            }
        }
    }
    if cfg.dnd.quiet_hours_enabled {
        let now = chrono::Local::now().time();
        let parse_hhmm = |s: &str| chrono::NaiveTime::parse_from_str(s.trim(), "%H:%M").ok();
        if let (Some(start), Some(end)) = (
            parse_hhmm(&cfg.dnd.quiet_hours_start),
            parse_hhmm(&cfg.dnd.quiet_hours_end),
        ) {
            if start <= end {
                if now >= start && now < end {
                    return true;
                }
            } else if now >= start || now < end {
                // Overnight quiet window (e.g., 22:00 -> 08:00)
                return true;
            }
        }
    }
    false
}

#[tauri::command]
async fn get_config(state: tauri::State<'_, AppState>) -> Result<AppConfig, String> {
    Ok(state.bridge.config().await)
}

#[tauri::command]
async fn save_config(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    config: AppConfig,
) -> Result<AppConfig, String> {
    config
        .save_atomic(&state.config_path)
        .map_err(|e| e.to_string())?;
    state.bridge.update_config(config.clone()).await;

    let autostart_mgr = app.autolaunch();
    if config.autostart {
        let _ = autostart_mgr.enable();
    } else {
        let _ = autostart_mgr.disable();
    }

    Ok(config)
}

#[tauri::command]
async fn regenerate_pairing_token(
    state: tauri::State<'_, AppState>,
) -> Result<AppConfig, String> {
    let mut cfg = state.bridge.config().await;
    cfg.pairing_token = generate_pairing_token();
    cfg.save_atomic(&state.config_path)
        .map_err(|e| e.to_string())?;
    state.bridge.update_config(cfg.clone()).await;
    Ok(cfg)
}

#[tauri::command]
async fn get_connection_info(state: tauri::State<'_, AppState>) -> Result<ConnectionInfo, String> {
    Ok(state.bridge.connection_info().await)
}

#[tauri::command]
async fn get_snapshot(
    state: tauri::State<'_, AppState>,
) -> Result<Option<MailboxSyncPayload>, String> {
    Ok(state.bridge.snapshot().await)
}

#[tauri::command]
async fn send_refresh_now(state: tauri::State<'_, AppState>) -> Result<usize, String> {
    let cfg = state.bridge.config().await;
    let count = state.bridge.send_command(DesktopToExtensionMessage::RefreshNow {
        request_id: uuid::Uuid::new_v4().to_string(),
        monitored_labels: Some(cfg.monitored_labels_map()),
    });
    Ok(count)
}

#[tauri::command]
async fn open_thread(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    account_index: u32,
    account_email: String,
    thread_id: String,
    thread_url: String,
) -> Result<bool, String> {
    let sent = state.bridge.send_command(DesktopToExtensionMessage::OpenThread {
        request_id: uuid::Uuid::new_v4().to_string(),
        account_index,
        account_email,
        thread_id,
        thread_url: thread_url.clone(),
    });
    if sent == 0 {
        // Fallback: open directly in system default browser when companion isn't connected.
        use tauri_plugin_shell::ShellExt;
        app.shell()
            .open(&thread_url, None)
            .map_err(|e| e.to_string())?;
    }
    Ok(true)
}

#[tauri::command]
async fn execute_email_action(
    state: tauri::State<'_, AppState>,
    action: String,
    account_index: u32,
    account_email: String,
    thread_id: String,
    thread_url: String,
) -> Result<usize, String> {
    let request_id = uuid::Uuid::new_v4().to_string();
    let cmd = match action.as_str() {
        "mark_read" => DesktopToExtensionMessage::MarkRead {
            request_id,
            account_index,
            account_email,
            thread_id,
            thread_url,
        },
        "archive" => DesktopToExtensionMessage::Archive {
            request_id,
            account_index,
            account_email,
            thread_id,
            thread_url,
        },
        "delete" => DesktopToExtensionMessage::Delete {
            request_id,
            account_index,
            account_email,
            thread_id,
            thread_url,
        },
        other => return Err(format!("Unsupported action: {other}")),
    };
    Ok(state.bridge.send_command(cmd))
}

#[tauri::command]
async fn reply_thread(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    account_index: u32,
    account_email: String,
    to_email: String,
    subject: String,
    body: String,
    thread_id: String,
    thread_url: String,
) -> Result<bool, String> {
    let sent = state.bridge.send_command(DesktopToExtensionMessage::ReplyThread {
        request_id: uuid::Uuid::new_v4().to_string(),
        account_index,
        account_email,
        to_email: to_email.clone(),
        subject: subject.clone(),
        body: body.clone(),
        thread_id,
        thread_url,
    });
    if sent == 0 {
        use tauri_plugin_shell::ShellExt;
        let encoded_su = subject.replace(' ', "%20");
        let encoded_body = body.replace('\n', "%0A").replace(' ', "%20");
        let mailto = format!("mailto:{to_email}?subject=Re:%20{encoded_su}&body={encoded_body}");
        let _ = app.shell().open(&mailto, None);
    }
    Ok(true)
}

#[tauri::command]
fn minimize_to_tray(app: AppHandle) {
    if let Some(win) = app.get_webview_window("popup") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn open_settings_window(app: AppHandle) {
    show_settings_window(&app);
}

#[tauri::command]
fn pop_out_popup(app: AppHandle) {
    if let Some(win) = app.get_webview_window("popup") {
        let _ = win.set_decorations(true);
        let _ = win.set_always_on_top(false);
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn hide_popup(app: AppHandle) {
    if let Some(win) = app.get_webview_window("popup") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn test_notification(app: AppHandle) {
    let sample = EmailMessage {
        id: "test:1".to_string(),
        thread_id: "test".to_string(),
        account_email: "info@gmail.com".to_string(),
        account_index: 0,
        label: "inbox".to_string(),
        author: pulse_core::protocol::EmailAuthor {
            name: "MailHub".to_string(),
            email: "alerts@localhost".to_string(),
        },
        subject: "اعلان و صدای برنامه فعال است!".to_string(),
        snippet: "هر ایمیل جدید با نوتیف و صدا اطلاع‌رسانی می‌شود.".to_string(),
        body: None,
        received_at: chrono::Utc::now().to_rfc3339(),
        thread_url: "https://mail.google.com/mail/u/0/#inbox".to_string(),
        is_unread: true,
        otp_code: None,
        action_links: None,
    };
    notifications::show_new_email_toast(&app, &sample);
}

#[tauri::command]
fn speak_text(text: String) {
    tts::speak_notification(&text);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(win) = app.get_webview_window("popup") {
                let _ = win.show();
                let _ = win.set_focus();
            }
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .setup(|app| {
            let config_dir = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let config_path = config_dir.join("config.json");
            let config = AppConfig::load_or_create(&config_path).unwrap_or_default();
            let port = config.bridge_port;

            #[cfg(target_os = "windows")]
            if config.mica_enabled {
                if let Some(win) = app.get_webview_window("popup") {
                    let _ = window_vibrancy::apply_mica(&win, None);
                }
            }

            let bridge = BridgeState::new(config);
            app.manage(AppState {
                bridge: bridge.clone(),
                config_path,
            });

            tray::setup_tray(app.handle())?;

            // Keep popup alive in background tray when closed or unfocused (unless popped out).
            if let Some(popup) = app.get_webview_window("popup") {
                let popup_clone = popup.clone();
                let bridge_for_close = bridge.clone();
                popup.on_window_event(move |event| match event {
                    WindowEvent::Focused(false) => {
                        if !popup_clone.is_decorated().unwrap_or(false) {
                            let _ = popup_clone.hide();
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        let keep_in_tray = bridge_for_close
                            .try_config()
                            .map(|c| c.minimize_to_tray_on_close)
                            .unwrap_or(true);
                        if keep_in_tray {
                            api.prevent_close();
                            let _ = popup_clone.hide();
                        }
                    }
                    _ => {}
                });
            }

            // Keep settings window alive in background when closed via X button.
            if let Some(settings) = app.get_webview_window("settings") {
                let settings_clone = settings.clone();
                settings.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = settings_clone.hide();
                    }
                });
            }

            let app_handle = app.handle().clone();
            let bridge_for_server = bridge.clone();
            tauri::async_runtime::spawn(async move {
                if let Err(err) = start_bridge_server(bridge_for_server, port).await {
                    tracing::error!("Failed to bind localhost bridge on port {port}: {err}");
                }
            });

            // Forward bridge events to UI, update tray icon badge, and fire native toasts + sound + TTS for every new email.
            let mut event_rx = bridge.subscribe_events();
            let bridge_for_events = bridge.clone();
            tauri::async_runtime::spawn(async move {
                while let Ok(event) = event_rx.recv().await {
                    match event {
                        BridgeEvent::ConnectionChanged(info) => {
                            let unread = bridge_for_events.total_unread().await;
                            let browser_label = format!("{:?}", info.browser);
                            tray::update_tray_badge(
                                &app_handle,
                                unread,
                                info.connected,
                                &browser_label,
                            );
                            let _ = app_handle.emit("pulse://connection-changed", &info);
                        }
                        BridgeEvent::MailboxUpdated {
                            snapshot,
                            total_unread,
                            new_messages,
                        } => {
                            let info = bridge_for_events.connection_info().await;
                            let browser_label = format!("{:?}", info.browser);
                            tray::update_tray_badge(
                                &app_handle,
                                total_unread,
                                info.connected,
                                &browser_label,
                            );
                            let _ = app_handle.emit("pulse://mailbox-updated", &snapshot);

                            let cfg = bridge_for_events.config().await;
                            if cfg.notifications_enabled && !is_dnd_active(&cfg) {
                                let iter = if cfg.notify_on_every_message {
                                    new_messages.iter().collect::<Vec<_>>()
                                } else {
                                    new_messages.iter().take(1).collect::<Vec<_>>()
                                };
                                for msg in iter {
                                    notifications::show_new_email_toast(&app_handle, msg);
                                    let _ = app_handle.emit("pulse://new-email-alert", msg);
                                    if cfg.tts_enabled {
                                        tts::speak_notification(&format!(
                                            "New email from {}: {}",
                                            msg.author.name, msg.subject
                                        ));
                                    }
                                }
                            }
                        }
                        BridgeEvent::ActionResult {
                            request_id,
                            ok,
                            fallback_opened,
                            message,
                        } => {
                            let _ = app_handle.emit(
                                "pulse://action-result",
                                serde_json::json!({
                                    "requestId": request_id,
                                    "ok": ok,
                                    "fallbackOpened": fallback_opened,
                                    "message": message,
                                }),
                            );
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            regenerate_pairing_token,
            get_connection_info,
            get_snapshot,
            send_refresh_now,
            open_thread,
            execute_email_action,
            reply_thread,
            minimize_to_tray,
            open_settings_window,
            pop_out_popup,
            hide_popup,
            test_notification,
            speak_text,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MailHub desktop application");
}
