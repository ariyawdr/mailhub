import { getExtApi } from './browser-info.js';
import {
  POLL_ALARM_NAME,
  connectBridge,
  disconnectBridge,
  ensurePollAlarm,
  syncMailboxesNow,
} from './bridge-client.js';
import { getRuntimeStatus, getSettings, saveSettings } from './storage.js';

const api = getExtApi();

// Register all MV3 event listeners synchronously at the top level.
api.runtime.onInstalled.addListener((details) => {
  void (async () => {
    if (details.reason === 'install') {
      await saveSettings({});
    }
    await ensurePollAlarm();
    await connectBridge(true);
    await syncMailboxesNow();
  })();
});

api.runtime.onStartup.addListener(() => {
  void (async () => {
    await ensurePollAlarm();
    await connectBridge(true);
    await syncMailboxesNow();
  })();
});

api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== POLL_ALARM_NAME) return;
  void (async () => {
    await syncMailboxesNow();
    // Attempt reconnect on each alarm cycle if the desktop app was restarted.
    const status = await getRuntimeStatus();
    if (status.connectionState === 'disconnected') {
      await connectBridge();
    }
  })();
});

api.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes['gp_settings']) return;
  void ensurePollAlarm();
});

api.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (typeof message !== 'object' || message === null || !('type' in message)) {
    return false;
  }
  const msg = message as {
    type: string;
    settings?: Partial<{
      bridgeHost: string;
      bridgePort: number;
      pairingToken: string;
      pollIntervalSeconds: number;
      defaultLabel: string;
      autoReconnect: boolean;
    }>;
  };

  (async () => {
    switch (msg.type) {
      case 'POPUP_GET_STATE': {
        const [settings, status] = await Promise.all([getSettings(), getRuntimeStatus()]);
        sendResponse({ ok: true, settings, status });
        return;
      }
      case 'POPUP_SAVE_AND_CONNECT': {
        if (msg.settings) {
          await saveSettings(msg.settings);
        }
        await ensurePollAlarm();
        await disconnectBridge();
        await connectBridge(true);
        const [settings, status] = await Promise.all([getSettings(), getRuntimeStatus()]);
        sendResponse({ ok: true, settings, status });
        return;
      }
      case 'POPUP_SYNC_NOW': {
        await syncMailboxesNow();
        const status = await getRuntimeStatus();
        sendResponse({ ok: true, status });
        return;
      }
      case 'POPUP_DISCONNECT': {
        await disconnectBridge();
        const status = await getRuntimeStatus();
        sendResponse({ ok: true, status });
        return;
      }
      default:
        sendResponse({ ok: false, error: `Unknown message type: ${msg.type}` });
    }
  })().catch((err: unknown) => {
    sendResponse({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected extension error',
    });
  });

  return true; // Keeps message channel open for async sendResponse.
});
