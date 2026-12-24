import { detectBrowserKind, getExtApi } from '../background/browser-info.js';
import type { BridgeRuntimeStatus, ExtensionSettings } from '../background/storage.js';

interface PopupStateResponse {
  ok: boolean;
  settings?: ExtensionSettings;
  status?: BridgeRuntimeStatus;
  error?: string;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing DOM element #${id}`);
  return node as T;
}

function renderStatus(status: BridgeRuntimeStatus): void {
  const pill = el<HTMLSpanElement>('status-pill');
  const statusText = el<HTMLSpanElement>('status-text');
  const errorBox = el<HTMLParagraphElement>('error-box');
  const lastSync = el<HTMLParagraphElement>('last-sync');
  const list = el<HTMLDivElement>('accounts-list');

  pill.dataset['state'] = status.connectionState;
  const labelMap: Record<BridgeRuntimeStatus['connectionState'], string> = {
    connected: 'Connected',
    connecting: 'Connecting',
    disconnected: 'Offline',
    auth_error: 'Token Error',
  };
  statusText.textContent = labelMap[status.connectionState];

  if (status.lastError) {
    errorBox.hidden = false;
    errorBox.textContent = status.lastError;
  } else {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  lastSync.textContent = status.lastSyncedAt
    ? `Last sync: ${new Date(status.lastSyncedAt).toLocaleTimeString()}`
    : 'Last sync: —';

  list.replaceChildren();
  if (status.accounts.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No signed-in Gmail sessions detected yet.';
    list.append(empty);
    return;
  }

  for (const account of status.accounts) {
    const row = document.createElement('div');
    row.className = 'account-row';

    const meta = document.createElement('div');
    meta.className = 'account-meta';

    const dot = document.createElement('span');
    dot.className = 'account-dot';
    dot.style.backgroundColor = account.color ?? '#2563EB';
    dot.setAttribute('aria-hidden', 'true');

    const email = document.createElement('span');
    email.className = 'account-email';
    email.textContent = `${account.email} (u/${account.index})`;

    meta.append(dot, email);

    const badge = document.createElement('span');
    badge.className = 'account-badge';
    badge.textContent = String(account.unreadCount);

    row.append(meta, badge);
    list.append(row);
  }
}

async function init(): Promise<void> {
  const api = getExtApi();
  const browser = detectBrowserKind();
  const browserLabel = el<HTMLParagraphElement>('browser-label');
  browserLabel.textContent =
    browser === 'unknown'
      ? 'Browser Companion'
      : `${browser.charAt(0).toUpperCase()}${browser.slice(1)} Companion`;

  const portInput = el<HTMLInputElement>('bridge-port');
  const intervalInput = el<HTMLInputElement>('poll-interval');
  const labelInput = el<HTMLInputElement>('default-label');
  const tokenInput = el<HTMLInputElement>('pairing-token');
  const form = el<HTMLFormElement>('pairing-form');
  const syncBtn = el<HTMLButtonElement>('sync-btn');
  const disconnectBtn = el<HTMLButtonElement>('disconnect-btn');

  const response = (await api.runtime.sendMessage({ type: 'POPUP_GET_STATE' })) as PopupStateResponse;
  if (response?.ok) {
    if (response.settings) {
      portInput.value = String(response.settings.bridgePort);
      intervalInput.value = String(response.settings.pollIntervalSeconds);
      labelInput.value = response.settings.defaultLabel;
      tokenInput.value = response.settings.pairingToken;
    }
    if (response.status) {
      renderStatus(response.status);
    }
  }

  api.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const statusChange = changes['gp_status'];
    if (statusChange?.newValue) {
      renderStatus(statusChange.newValue as BridgeRuntimeStatus);
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void (async () => {
      const port = Number.parseInt(portInput.value, 10);
      const pollIntervalSeconds = Math.max(30, Number.parseInt(intervalInput.value, 10) || 30);
      const res = (await api.runtime.sendMessage({
        type: 'POPUP_SAVE_AND_CONNECT',
        settings: {
          bridgePort: Number.isFinite(port) ? port : 48921,
          pollIntervalSeconds,
          defaultLabel: labelInput.value.trim() || 'inbox',
          pairingToken: tokenInput.value.trim(),
          autoReconnect: true,
        },
      })) as PopupStateResponse;
      if (res?.status) {
        renderStatus(res.status);
      }
    })();
  });

  syncBtn.addEventListener('click', () => {
    syncBtn.disabled = true;
    syncBtn.textContent = 'Syncing...';
    void (async () => {
      try {
        const res = (await api.runtime.sendMessage({ type: 'POPUP_SYNC_NOW' })) as PopupStateResponse;
        if (res?.status) renderStatus(res.status);
      } finally {
        syncBtn.disabled = false;
        syncBtn.textContent = 'Sync now';
      }
    })();
  });

  disconnectBtn.addEventListener('click', () => {
    void (async () => {
      const res = (await api.runtime.sendMessage({ type: 'POPUP_DISCONNECT' })) as PopupStateResponse;
      if (res?.status) renderStatus(res.status);
    })();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  void init();
});
