import {
  PROTOCOL_VERSION,
  isDesktopMessage,
  type DesktopToExtensionMessage,
  type ExtensionToDesktopMessage,
} from '@gmail-pulse/protocol';
import { detectAndFetchAccounts } from './account-detector.js';
import { handleEmailActionFallback, handleOpenThread, handleReplyThread } from './actions.js';
import { detectBrowserKind, getExtApi, getExtensionVersion } from './browser-info.js';
import {
  getRuntimeStatus,
  getSettings,
  saveLastSnapshot,
  saveSettings,
  updateRuntimeStatus,
} from './storage.js';

const MAX_BACKOFF_MS = 60_000;
const BASE_BACKOFF_MS = 2_000;
const HEARTBEAT_INTERVAL_MS = 20_000;

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let authHalted = false;
let isSyncing = false;

function clearTimers(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer !== null) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function sendJson(msg: ExtensionToDesktopMessage): boolean {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return false;
  }
  try {
    socket.send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}

export async function updateBadge(totalUnread: number, connected: boolean): Promise<void> {
  const api = getExtApi();
  if (!connected) {
    await api.action.setBadgeText({ text: '!' });
    await api.action.setBadgeBackgroundColor({ color: '#64748B' });
    return;
  }
  const text = totalUnread > 99 ? '99+' : totalUnread > 0 ? String(totalUnread) : '';
  await api.action.setBadgeText({ text });
  await api.action.setBadgeBackgroundColor({ color: '#1E5F7A' });
}

export async function syncMailboxesNow(
  overrideLabels?: Record<string, string>,
): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;
  try {
    const settings = await getSettings();
    const payload = await detectAndFetchAccounts({
      defaultLabel: settings.defaultLabel,
      monitoredLabels: overrideLabels ?? settings.monitoredLabels,
    });

    await saveLastSnapshot(payload.accounts);

    const status = await updateRuntimeStatus({
      lastSyncedAt: payload.syncedAt,
      totalUnread: payload.totalUnread,
      accountCount: payload.accounts.length,
      accounts: payload.accounts.map((snap) => ({
        email: snap.account.email,
        index: snap.account.index,
        unreadCount: snap.account.unreadCount,
        label: snap.account.label,
        color: snap.account.color,
        error: snap.account.error,
      })),
    });

    await updateBadge(payload.totalUnread, status.connectionState === 'connected');

    if (socket && socket.readyState === WebSocket.OPEN) {
      sendJson({
        type: 'SYNC',
        protocolVersion: PROTOCOL_VERSION,
        payload,
      });
    }
  } catch (err) {
    await updateRuntimeStatus({
      lastError: err instanceof Error ? err.message : 'Mailbox sync error',
    });
  } finally {
    isSyncing = false;
  }
}

async function scheduleReconnect(): Promise<void> {
  if (authHalted) return;
  const settings = await getSettings();
  if (!settings.autoReconnect || !settings.pairingToken.trim()) return;

  const current = await getRuntimeStatus();
  const nextAttempt = current.reconnectAttempt + 1;
  const delay = Math.min(
    MAX_BACKOFF_MS,
    BASE_BACKOFF_MS * Math.pow(2, Math.min(nextAttempt - 1, 5)) + Math.floor(Math.random() * 500),
  );
  await updateRuntimeStatus({ reconnectAttempt: nextAttempt });

  clearTimers();
  reconnectTimer = setTimeout(() => {
    void connectBridge();
  }, delay);
}

async function handleDesktopCommand(msg: DesktopToExtensionMessage): Promise<void> {
  switch (msg.type) {
    case 'AUTH_OK': {
      authHalted = false;
      const now = new Date().toISOString();
      await saveSettings({
        pollIntervalSeconds: msg.pollIntervalSeconds,
        monitoredLabels: msg.monitoredLabels ?? {},
      });
      await updateRuntimeStatus({
        connectionState: 'connected',
        lastConnectedAt: now,
        lastError: undefined,
        reconnectAttempt: 0,
      });
      await updateBadge((await getRuntimeStatus()).totalUnread, true);
      await syncMailboxesNow(msg.monitoredLabels);
      break;
    }
    case 'AUTH_ERROR': {
      authHalted = true;
      clearTimers();
      await updateRuntimeStatus({
        connectionState: 'auth_error',
        lastError: msg.message || 'Invalid pairing token. Update it in the extension popup.',
      });
      await updateBadge(0, false);
      socket?.close(4001, msg.code);
      break;
    }
    case 'OPEN_THREAD': {
      const result = await handleOpenThread(msg);
      sendJson(result);
      break;
    }
    case 'REFRESH_NOW': {
      await syncMailboxesNow(msg.monitoredLabels);
      sendJson({
        type: 'ACTION_RESULT',
        requestId: msg.requestId,
        action: 'open_thread',
        ok: true,
        message: 'Refreshed mailbox snapshots',
      });
      break;
    }
    case 'MARK_READ':
    case 'ARCHIVE':
    case 'DELETE': {
      const result = await handleEmailActionFallback(msg);
      sendJson(result);
      break;
    }
    case 'REPLY_THREAD': {
      const result = await handleReplyThread(msg);
      sendJson(result);
      break;
    }
    case 'UPDATE_CONFIG': {
      await saveSettings({
        pollIntervalSeconds: msg.pollIntervalSeconds,
        defaultLabel: msg.defaultLabel || 'inbox',
        monitoredLabels: msg.monitoredLabels ?? {},
      });
      await ensurePollAlarm(msg.pollIntervalSeconds);
      await syncMailboxesNow(msg.monitoredLabels);
      break;
    }
    case 'PING': {
      sendJson({ type: 'PONG', timestamp: msg.timestamp });
      break;
    }
  }
}

export const POLL_ALARM_NAME = 'gmail-pulse-poll';

export async function ensurePollAlarm(intervalSeconds?: number): Promise<void> {
  const api = getExtApi();
  const settings = await getSettings();
  const seconds = intervalSeconds ?? settings.pollIntervalSeconds;
  // Chrome MV3 alarms enforce a 0.5-minute (30s) minimum period.
  const periodInMinutes = Math.max(0.5, seconds / 60);
  await api.alarms.create(POLL_ALARM_NAME, { periodInMinutes });
}

export async function connectBridge(forceResetAuth = false): Promise<void> {
  if (forceResetAuth) {
    authHalted = false;
  }
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const settings = await getSettings();
  const token = settings.pairingToken.trim();
  if (!token) {
    await updateRuntimeStatus({
      connectionState: 'disconnected',
      lastError: 'Enter the pairing token from MailHub Desktop to link this browser.',
    });
    await updateBadge(0, false);
    return;
  }

  clearTimers();
  await updateRuntimeStatus({ connectionState: 'connecting', lastError: undefined });

  const wsUrl = `ws://${settings.bridgeHost}:${settings.bridgePort}/ws`;
  let ws: WebSocket;
  try {
    ws = new WebSocket(wsUrl);
  } catch (err) {
    await updateRuntimeStatus({
      connectionState: 'disconnected',
      lastError: err instanceof Error ? err.message : 'Unable to open WebSocket connection',
    });
    await scheduleReconnect();
    return;
  }

  socket = ws;

  ws.addEventListener('open', () => {
    sendJson({
      type: 'AUTH',
      protocolVersion: PROTOCOL_VERSION,
      token,
      browser: detectBrowserKind(),
      extensionVersion: getExtensionVersion(),
      userAgent: globalThis.navigator?.userAgent,
    });

    // Periodic heartbeat keeps Chromium MV3 service worker awake while linked.
    heartbeatTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        sendJson({ type: 'PONG', timestamp: Date.now() });
      }
    }, HEARTBEAT_INTERVAL_MS);
  });

  ws.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return;
    try {
      const parsed: unknown = JSON.parse(event.data);
      if (isDesktopMessage(parsed)) {
        void handleDesktopCommand(parsed);
      }
    } catch {
      // Ignore malformed JSON frames cleanly.
    }
  });

  ws.addEventListener('error', () => {
    // Wait for `close` event to handle backoff and status transition.
  });

  ws.addEventListener('close', () => {
    if (socket === ws) {
      socket = null;
    }
    clearTimers();
    void (async () => {
      if (!authHalted) {
        const current = await getRuntimeStatus();
        await updateRuntimeStatus({
          connectionState: 'disconnected',
          lastError:
            current.lastError ?? 'Desktop app is not reachable on localhost. Retrying...',
        });
        await updateBadge(current.totalUnread, false);
        await scheduleReconnect();
      }
    })();
  });
}

export async function disconnectBridge(): Promise<void> {
  authHalted = true;
  clearTimers();
  if (socket) {
    socket.close(1000, 'Manual disconnect');
    socket = null;
  }
  const current = await getRuntimeStatus();
  await updateRuntimeStatus({
    connectionState: 'disconnected',
    lastError: undefined,
    reconnectAttempt: 0,
  });
  await updateBadge(current.totalUnread, false);
}
