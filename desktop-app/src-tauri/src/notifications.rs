use pulse_core::protocol::EmailMessage;
use tauri::AppHandle;

/// Shows a native Windows 10/11 Toast notification with interactive action buttons
/// (Mark Read, Archive, Delete, Open) when running on Windows, and falls back to
/// `tauri-plugin-notification` on other platforms during development.
pub fn show_new_email_toast(app: &AppHandle, msg: &EmailMessage) {
    #[cfg(target_os = "windows")]
    {
        use pulse_core::notify::build_windows_toast_xml;
        let _xml = build_windows_toast_xml(msg);
        use tauri_winrt_notification::{Duration, Sound, Toast};
        let _ = Toast::new(app.config().identifier.as_str())
            .title(&format!("{} · {}", msg.author.name, msg.account_email))
            .text1(&msg.subject)
            .text2(&msg.snippet)
            .duration(Duration::Short)
            .sound(Some(Sound::Default))
            .add_button("Mark Read", &format!("mark_read:{}", msg.id))
            .add_button("Archive", &format!("archive:{}", msg.id))
            .add_button("Open", &format!("open_thread:{}", msg.id))
            .show();
        return;
    }

    #[cfg(not(target_os = "windows"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = app
            .notification()
            .builder()
            .title(format!("{} ({})", msg.author.name, msg.account_email))
            .body(format!("{}\n{}", msg.subject, msg.snippet))
            .show();
    }
}
