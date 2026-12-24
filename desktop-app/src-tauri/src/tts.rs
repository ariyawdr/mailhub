/// Speaks a brief notification summary using Windows Speech Synthesis (SAPI)
/// without shell-interpolating untrusted email text.
pub fn speak_notification(text: &str) {
    let cleaned: String = text
        .chars()
        .filter(|c| !c.is_control())
        .take(240)
        .collect();
    if cleaned.trim().is_empty() {
        return;
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let mut cmd = std::process::Command::new("powershell.exe");
        // Pass text safely via environment variable so sender/subject can never inject PowerShell code.
        cmd.env("GP_TTS_TEXT", cleaned)
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Speak($env:GP_TTS_TEXT)",
            ]);
        let _ = cmd.spawn();
    }

    #[cfg(not(target_os = "windows"))]
    {
        tracing::debug!("TTS requested (Windows SAPI unavailable on this host): {cleaned}");
    }
}
