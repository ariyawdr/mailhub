use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use std::net::SocketAddr;
use std::time::Duration;
use tokio::net::TcpListener;
use tokio::time::timeout;
use tracing::{info, warn};
use uuid::Uuid;

use crate::config::constant_time_eq;
use crate::protocol::{
    DesktopToExtensionMessage, ExtensionToDesktopMessage, HealthResponse, DEFAULT_BRIDGE_HOST,
    PROTOCOL_VERSION,
};
use crate::state::{BridgeEvent, BridgeState};

const AUTH_TIMEOUT: Duration = Duration::from_secs(5);

/// Allows browser extension origins and native clients (missing Origin header),
/// while rejecting arbitrary web pages to prevent Cross-Site WebSocket Hijacking.
pub fn is_allowed_origin(origin: Option<&str>) -> bool {
    match origin {
        None => true,
        Some(raw) => {
            let lower = raw.trim().to_ascii_lowercase();
            lower.starts_with("chrome-extension://")
                || lower.starts_with("moz-extension://")
                || lower.starts_with("extension://")
                || lower.starts_with("tauri://")
                || lower.starts_with("http://tauri.localhost")
                || lower.starts_with("https://tauri.localhost")
                || lower == "null"
        }
    }
}

pub fn build_router(state: BridgeState) -> Router {
    Router::new()
        .route("/api/health", get(health_handler))
        .route("/ws", get(ws_upgrade_handler))
        .with_state(state)
}

pub async fn start_bridge_server(
    state: BridgeState,
    port: u16,
) -> std::io::Result<(SocketAddr, tokio::task::JoinHandle<()>)> {
    let addr: SocketAddr = format!("{DEFAULT_BRIDGE_HOST}:{port}")
        .parse()
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidInput, e))?;
    let listener = TcpListener::bind(addr).await?;
    let bound_addr = listener.local_addr()?;
    let router = build_router(state);

    let handle = tokio::spawn(async move {
        info!("Gmail Pulse localhost bridge listening on http://{bound_addr}");
        if let Err(err) = axum::serve(listener, router).await {
            warn!("Bridge server terminated: {err}");
        }
    });

    Ok((bound_addr, handle))
}

async fn health_handler(State(state): State<BridgeState>) -> Json<HealthResponse> {
    let paired_clients = state.paired_client_count().await;
    let total_unread = state.total_unread().await;
    Json(HealthResponse {
        ok: true,
        service: "gmail-pulse-bridge",
        version: env!("CARGO_PKG_VERSION"),
        protocol_version: PROTOCOL_VERSION,
        paired_clients,
        total_unread,
    })
}

async fn ws_upgrade_handler(
    headers: HeaderMap,
    ws: WebSocketUpgrade,
    State(state): State<BridgeState>,
) -> Response {
    let origin = headers.get("origin").and_then(|v| v.to_str().ok());
    if !is_allowed_origin(origin) {
        return (StatusCode::FORBIDDEN, "Disallowed WebSocket Origin").into_response();
    }

    ws.on_upgrade(move |socket| handle_ws_client(socket, state))
}

async fn send_msg(
    sender: &mut futures_util::stream::SplitSink<WebSocket, Message>,
    msg: &DesktopToExtensionMessage,
) -> bool {
    match serde_json::to_string(msg) {
        Ok(json) => sender.send(Message::Text(json)).await.is_ok(),
        Err(_) => false,
    }
}

async fn handle_ws_client(socket: WebSocket, state: BridgeState) {
    let (mut sender, mut receiver) = socket.split();

    // Require an AUTH frame within AUTH_TIMEOUT before accepting any commands or syncs.
    let first_frame = timeout(AUTH_TIMEOUT, receiver.next()).await;
    let text = match first_frame {
        Ok(Some(Ok(Message::Text(t)))) => t,
        _ => {
            let _ = send_msg(
                &mut sender,
                &DesktopToExtensionMessage::AuthError {
                    code: "TIMEOUT".to_string(),
                    message: "Expected AUTH handshake frame within 5 seconds.".to_string(),
                },
            )
            .await;
            return;
        }
    };

    let (browser, extension_version) = match serde_json::from_str::<ExtensionToDesktopMessage>(&text)
    {
        Ok(ExtensionToDesktopMessage::Auth {
            protocol_version,
            token,
            browser,
            extension_version,
            ..
        }) => {
            let cfg = state.config().await;
            if protocol_version != PROTOCOL_VERSION {
                let _ = send_msg(
                    &mut sender,
                    &DesktopToExtensionMessage::AuthError {
                        code: "VERSION_MISMATCH".to_string(),
                        message: format!(
                            "Protocol mismatch: expected v{PROTOCOL_VERSION}, got v{protocol_version}."
                        ),
                    },
                )
                .await;
                return;
            }
            if !constant_time_eq(&cfg.pairing_token, token.trim()) {
                let _ = send_msg(
                    &mut sender,
                    &DesktopToExtensionMessage::AuthError {
                        code: "INVALID_TOKEN".to_string(),
                        message: "Pairing token does not match MailHub Desktop.".to_string(),
                    },
                )
                .await;
                return;
            }
            let ack = DesktopToExtensionMessage::AuthOk {
                protocol_version: PROTOCOL_VERSION,
                server_version: env!("CARGO_PKG_VERSION").to_string(),
                poll_interval_seconds: cfg.poll_interval_seconds,
                monitored_labels: cfg.monitored_labels_map(),
            };
            if !send_msg(&mut sender, &ack).await {
                return;
            }
            (browser, extension_version)
        }
        _ => {
            let _ = send_msg(
                &mut sender,
                &DesktopToExtensionMessage::AuthError {
                    code: "INVALID_TOKEN".to_string(),
                    message: "First WebSocket frame must be a valid AUTH message.".to_string(),
                },
            )
            .await;
            return;
        }
    };

    let client_id = Uuid::new_v4().to_string();
    state
        .register_client(client_id.clone(), browser, extension_version)
        .await;

    let mut command_rx = state.subscribe_commands();
    let mut ping_interval = tokio::time::interval(Duration::from_secs(20));

    loop {
        tokio::select! {
            inbound = receiver.next() => {
                match inbound {
                    Some(Ok(Message::Text(raw))) => {
                        if let Ok(msg) = serde_json::from_str::<ExtensionToDesktopMessage>(&raw) {
                            match msg {
                                ExtensionToDesktopMessage::Sync { payload, .. } => {
                                    state.ingest_sync(payload).await;
                                }
                                ExtensionToDesktopMessage::ActionResult {
                                    request_id,
                                    ok,
                                    fallback_opened,
                                    message,
                                    ..
                                } => {
                                    state.emit_event(BridgeEvent::ActionResult {
                                        request_id,
                                        ok,
                                        fallback_opened: fallback_opened.unwrap_or(false),
                                        message,
                                    });
                                }
                                ExtensionToDesktopMessage::Pong { .. }
                                | ExtensionToDesktopMessage::Status { .. }
                                | ExtensionToDesktopMessage::Auth { .. } => {}
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Err(_)) => break,
                    _ => {}
                }
            }
            cmd = command_rx.recv() => {
                match cmd {
                    Ok(outbound) => {
                        if !send_msg(&mut sender, &outbound).await {
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }
            _ = ping_interval.tick() => {
                let ping = DesktopToExtensionMessage::Ping {
                    timestamp: chrono::Utc::now().timestamp_millis(),
                };
                if !send_msg(&mut sender, &ping).await {
                    break;
                }
            }
        }
    }

    state.unregister_client(&client_id).await;
}
