use pulse_core::badge::{render_tray_icon_rgba, TRAY_ICON_SIZE};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, Rect, WebviewWindow};

pub const TRAY_ID: &str = "gmail-pulse-tray";

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open_inbox", "Open Inbox", true, None::<&str>)?;
    let sync_item = MenuItem::with_id(app, "sync_now", "Sync Now", true, None::<&str>)?;
    let dnd_item = MenuItem::with_id(app, "toggle_dnd", "Toggle Do Not Disturb", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "open_settings", "Settings...", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit MailHub", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&open_item, &sync_item, &dnd_item, &settings_item, &sep, &quit_item],
    )?;

    let initial_rgba = render_tray_icon_rgba(0, false);
    let icon = Image::new_owned(initial_rgba, TRAY_ICON_SIZE, TRAY_ICON_SIZE);

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("MailHub — مدیریت یکپارچه ایمیل‌ها")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open_inbox" => {
                if let Some(win) = app.get_webview_window("popup") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "sync_now" => {
                if let Some(state) = app.try_state::<crate::AppState>() {
                    let id = uuid::Uuid::new_v4().to_string();
                    state.bridge.send_command(
                        pulse_core::protocol::DesktopToExtensionMessage::RefreshNow {
                            request_id: id,
                            monitored_labels: None,
                        },
                    );
                }
            }
            "toggle_dnd" => {
                let _ = tauri::Emitter::emit(app, "pulse://toggle-dnd", ());
            }
            "open_settings" => {
                crate::show_settings_window(app);
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                let app = tray.app_handle();
                toggle_popup_near_tray(app, rect);
            }
        })
        .build(app)?;

    Ok(())
}

pub fn update_tray_badge(app: &AppHandle, unread_count: u32, connected: bool, browser_label: &str) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };
    let rgba = render_tray_icon_rgba(unread_count, connected);
    let icon = Image::new_owned(rgba, TRAY_ICON_SIZE, TRAY_ICON_SIZE);
    let _ = tray.set_icon(Some(icon));

    let tooltip = if !connected {
        "MailHub — افزونه مرورگر متصل نیست".to_string()
    } else if unread_count == 0 {
        format!("MailHub — همه پیام‌ها خوانده شده‌اند ({browser_label})")
    } else {
        format!("MailHub — {unread_count} خوانده‌نشده ({browser_label})")
    };
    let _ = tray.set_tooltip(Some(&tooltip));
}

pub fn toggle_popup_near_tray(app: &AppHandle, tray_rect: Rect) {
    let Some(win) = app.get_webview_window("popup") else {
        return;
    };
    if win.is_visible().unwrap_or(false) {
        let _ = win.hide();
        return;
    }

    position_popup_near_tray(&win, tray_rect);
    let _ = win.show();
    let _ = win.set_focus();
}

/// Anchors the borderless popup cleanly beside the Windows taskbar / system tray
/// across multi-monitor and high-DPI (125%, 150%, 200%) setups.
pub fn position_popup_near_tray(win: &WebviewWindow, tray_rect: Rect) {
    let (tray_x, tray_y, tray_w, tray_h) = match (tray_rect.position, tray_rect.size) {
        (tauri::Position::Physical(p), tauri::Size::Physical(s)) => {
            (p.x as f64, p.y as f64, s.width as f64, s.height as f64)
        }
        (tauri::Position::Logical(p), tauri::Size::Logical(s)) => {
            let scale = win.scale_factor().unwrap_or(1.0);
            (p.x * scale, p.y * scale, s.width * scale, s.height * scale)
        }
        _ => return,
    };

    let Ok(win_size) = win.outer_size() else {
        return;
    };
    let w = win_size.width as f64;
    let h = win_size.height as f64;
    let tray_cx = tray_x + tray_w / 2.0;
    let tray_cy = tray_y + tray_h / 2.0;

    let monitor = win
        .available_monitors()
        .ok()
        .and_then(|list| {
            list.into_iter().find(|m| {
                let mp = m.position();
                let ms = m.size();
                tray_cx >= mp.x as f64
                    && tray_cx <= (mp.x as f64 + ms.width as f64)
                    && tray_cy >= mp.y as f64
                    && tray_cy <= (mp.y as f64 + ms.height as f64)
            })
        })
        .or_else(|| win.primary_monitor().ok().flatten());

    let Some(m) = monitor else {
        return;
    };

    let scale = m.scale_factor();
    let margin = 8.0 * scale;
    let work = m.work_area();
    let min_x = work.position.x as f64 + margin;
    let max_x = (work.position.x as f64 + work.size.width as f64) - w - margin;
    let min_y = work.position.y as f64 + margin;
    let max_y = (work.position.y as f64 + work.size.height as f64) - h - margin;

    // Horizontally center over the tray icon, clamped to work area bounds.
    let target_x = (tray_cx - w / 2.0).clamp(min_x, max_x.max(min_x));

    // Place above bottom taskbar, or below top taskbar, clamped cleanly.
    let target_y = if tray_cy > work.position.y as f64 + work.size.height as f64 / 2.0 {
        (tray_y - h - margin).clamp(min_y, max_y.max(min_y))
    } else {
        (tray_y + tray_h + margin).clamp(min_y, max_y.max(min_y))
    };

    let _ = win.set_position(PhysicalPosition::new(
        target_x.round() as i32,
        target_y.round() as i32,
    ));
}
