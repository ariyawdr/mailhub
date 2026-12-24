pub mod badge;
pub mod config;
pub mod notify;
pub mod protocol;
pub mod server;
pub mod state;

#[cfg(test)]
mod tests {
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::tungstenite::client::IntoClientRequest;
    use tokio_tungstenite::tungstenite::http::HeaderValue;
    use tokio_tungstenite::tungstenite::Message;

    use crate::badge::{render_tray_icon_rgba, TRAY_ICON_SIZE};
    use crate::config::{constant_time_eq, generate_pairing_token, AppConfig};
    use crate::notify::{build_windows_toast_xml, parse_toast_action_args};
    use crate::protocol::{
        AccountInfo, AccountSnapshot, BrowserKind, DesktopToExtensionMessage, EmailAuthor,
        EmailMessage, ExtensionToDesktopMessage, MailboxSyncPayload, ProviderMode,
        PROTOCOL_VERSION,
    };
    use crate::server::{is_allowed_origin, start_bridge_server};
    use crate::state::BridgeState;

    fn sample_message(id: &str, subject: &str) -> EmailMessage {
        EmailMessage {
            id: id.to_string(),
            thread_id: "19a4f8d2b1c".to_string(),
            account_email: "alice@company.com".to_string(),
            account_index: 0,
            label: "inbox".to_string(),
            author: EmailAuthor {
                name: "Acme <Security>".to_string(),
                email: "sec@acme.dev".to_string(),
            },
            subject: subject.to_string(),
            snippet: "Your code is 482-910 & expires soon".to_string(),
            body: None,
            received_at: "2026-12-24T10:15:00Z".to_string(),
            thread_url: "https://mail.google.com/mail/u/0/#inbox/19a4f8d2b1c".to_string(),
            is_unread: true,
            otp_code: Some("482-910".to_string()),
            action_links: None,
        }
    }

    #[test]
    fn pairing_token_and_origin_guards_work() {
        let tok = generate_pairing_token();
        assert_eq!(tok.len(), 48);
        assert!(constant_time_eq(&tok, &tok));
        assert!(!constant_time_eq(&tok, "wrong-token"));
        assert!(!constant_time_eq("", ""));

        assert!(is_allowed_origin(None));
        assert!(is_allowed_origin(Some("chrome-extension://abcdef")));
        assert!(is_allowed_origin(Some("moz-extension://1234-5678")));
        assert!(!is_allowed_origin(Some("https://evil.example.com")));
    }

    #[test]
    fn tray_badge_renderer_returns_exact_rgba_buffer() {
        let buf_zero = render_tray_icon_rgba(0, true);
        let buf_unread = render_tray_icon_rgba(12, true);
        let buf_cap = render_tray_icon_rgba(150, false);
        let expected_len = (TRAY_ICON_SIZE * TRAY_ICON_SIZE * 4) as usize;
        assert_eq!(buf_zero.len(), expected_len);
        assert_eq!(buf_unread.len(), expected_len);
        assert_eq!(buf_cap.len(), expected_len);
        assert_ne!(buf_zero, buf_unread);
    }

    #[test]
    fn toast_xml_escapes_content_and_roundtrips_actions() {
        let msg = sample_message("alice:1", "Build & Deploy");
        let xml = build_windows_toast_xml(&msg);
        assert!(xml.contains("Acme &lt;Security&gt;"));
        assert!(xml.contains("Build &amp; Deploy"));
        assert!(xml.contains("content=\"Mark Read\""));
        assert!(xml.contains("content=\"Archive\""));
        assert!(xml.contains("content=\"Delete\""));
        assert!(xml.contains("content=\"Open\""));

        let parsed = parse_toast_action_args(
            "action=archive&amp;account=alice%40company.com&amp;index=0&amp;thread=19a4f8d2b1c",
        )
        .expect("should parse toast action args");
        assert_eq!(parsed.action, "archive");
        assert_eq!(parsed.account_email, "alice@company.com");
        assert_eq!(parsed.thread_id, "19a4f8d2b1c");
    }

    #[tokio::test]
    async fn ws_bridge_authenticates_syncs_and_diffs_new_messages() {
        let cfg = AppConfig::default();
        let token = cfg.pairing_token.clone();
        let state = BridgeState::new(cfg);

        // Bind to ephemeral port 0 so test never collides with a running instance
        let (addr, handle) = start_bridge_server(state.clone(), 0).await.unwrap();
        let ws_url = format!("ws://{addr}/ws");

        // 1. Reject invalid token
        let mut bad_req = ws_url.clone().into_client_request().unwrap();
        bad_req.headers_mut().insert(
            "Origin",
            HeaderValue::from_static("chrome-extension://test-ext"),
        );
        let (mut bad_ws, _) = tokio_tungstenite::connect_async(bad_req).await.unwrap();
        let bad_auth = serde_json::to_string(&ExtensionToDesktopMessage::Auth {
            protocol_version: PROTOCOL_VERSION,
            token: "bad-token".to_string(),
            browser: BrowserKind::Chrome,
            extension_version: "1.0.0".to_string(),
            user_agent: None,
        })
        .unwrap();
        bad_ws.send(Message::Text(bad_auth)).await.unwrap();
        let err_frame = bad_ws.next().await.unwrap().unwrap();
        assert!(err_frame.to_text().unwrap().contains("INVALID_TOKEN"));

        // 2. Reject evil web origin (CSWSH defense)
        let mut evil_req = ws_url.clone().into_client_request().unwrap();
        evil_req
            .headers_mut()
            .insert("Origin", HeaderValue::from_static("https://evil.com"));
        let evil_res = tokio_tungstenite::connect_async(evil_req).await;
        assert!(evil_res.is_err());

        // 3. Succeed with valid pairing token & verify initial sync suppresses spam + second sync alerts
        let mut good_req = ws_url.into_client_request().unwrap();
        good_req.headers_mut().insert(
            "Origin",
            HeaderValue::from_static("moz-extension://test-firefox"),
        );
        let (mut ws, _) = tokio_tungstenite::connect_async(good_req).await.unwrap();
        let good_auth = serde_json::to_string(&ExtensionToDesktopMessage::Auth {
            protocol_version: PROTOCOL_VERSION,
            token,
            browser: BrowserKind::Firefox,
            extension_version: "1.0.0".to_string(),
            user_agent: None,
        })
        .unwrap();
        ws.send(Message::Text(good_auth)).await.unwrap();
        let ok_frame = ws.next().await.unwrap().unwrap();
        let ok_msg: DesktopToExtensionMessage =
            serde_json::from_str(ok_frame.to_text().unwrap()).unwrap();
        assert!(matches!(ok_msg, DesktopToExtensionMessage::AuthOk { .. }));

        let mut events = state.subscribe_events();
        let sync1 = ExtensionToDesktopMessage::Sync {
            protocol_version: PROTOCOL_VERSION,
            payload: MailboxSyncPayload {
                accounts: vec![AccountSnapshot {
                    account: AccountInfo {
                        email: "alice@company.com".to_string(),
                        display_name: "alice".to_string(),
                        index: 0,
                        unread_count: 1,
                        label: "inbox".to_string(),
                        color: Some("#2563EB".to_string()),
                        source: ProviderMode::BrowserBridge,
                        is_work_account: None,
                        last_synced_at: "2026-12-24T10:15:00Z".to_string(),
                        error: None,
                    },
                    messages: vec![sample_message("alice:1", "Initial mail")],
                }],
                total_unread: 1,
                synced_at: "2026-12-24T10:15:00Z".to_string(),
                browser: BrowserKind::Firefox,
                extension_version: "1.0.0".to_string(),
                is_full_snapshot: true,
            },
        };
        ws.send(Message::Text(serde_json::to_string(&sync1).unwrap()))
            .await
            .unwrap();

        tokio::time::sleep(std::time::Duration::from_millis(60)).await;
        assert_eq!(state.total_unread().await, 1);

        let sync2 = ExtensionToDesktopMessage::Sync {
            protocol_version: PROTOCOL_VERSION,
            payload: MailboxSyncPayload {
                accounts: vec![AccountSnapshot {
                    account: AccountInfo {
                        email: "alice@company.com".to_string(),
                        display_name: "alice".to_string(),
                        index: 0,
                        unread_count: 2,
                        label: "inbox".to_string(),
                        color: Some("#2563EB".to_string()),
                        source: ProviderMode::BrowserBridge,
                        is_work_account: None,
                        last_synced_at: "2026-12-24T10:16:00Z".to_string(),
                        error: None,
                    },
                    messages: vec![
                        sample_message("alice:1", "Initial mail"),
                        sample_message("alice:2", "Fresh arrival"),
                    ],
                }],
                total_unread: 2,
                synced_at: "2026-12-24T10:16:00Z".to_string(),
                browser: BrowserKind::Firefox,
                extension_version: "1.0.0".to_string(),
                is_full_snapshot: true,
            },
        };
        ws.send(Message::Text(serde_json::to_string(&sync2).unwrap()))
            .await
            .unwrap();

        let mut saw_fresh = false;
        for _ in 0..8 {
            if let Ok(Ok(ev)) =
                tokio::time::timeout(std::time::Duration::from_millis(200), events.recv()).await
            {
                if let crate::state::BridgeEvent::MailboxUpdated { new_messages, .. } = ev {
                    if new_messages.iter().any(|m| m.id == "alice:2") {
                        saw_fresh = true;
                        break;
                    }
                }
            }
        }
        assert!(saw_fresh, "Expected second sync to detect alice:2 as new");

        handle.abort();
    }
}
