import {
  DEFAULT_BRIDGE_HOST,
  DEFAULT_BRIDGE_PORT,
  DEFAULT_POLL_INTERVAL_SECONDS,
  type AccountSnapshot,
} from '@gmail-pulse/protocol';
import { getExtApi } from './browser-info.js';

export interface ExtensionSettings {
  bridgeHost: string;
  bridgePort: number;
  pairingToken: string;
  pollIntervalSeconds: number;
  defaultLabel: string;
  monitoredLabels: Record<string, string>;
  autoReconnect: boolean;
}

export interface BridgeRuntimeStatus {
  connectionState: 'connected' | 'connecting' | 'disconnected' | 'auth_error';
  lastConnectedAt?: string;
  lastSyncedAt?: string;
  lastError?: string;
  totalUnread: number;
  accountCount: number;
  accounts: Array<{
    email: string;
    index: number;
    unreadCount: number;
    label: string;
    color?: string;
    error?: string;
  }>;
  reconnectAttempt: number;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  bridgeHost: DEFAULT_BRIDGE_HOST,
  bridgePort: DEFAULT_BRIDGE_PORT,
  pairingToken: '',
  pollIntervalSeconds: DEFAULT_POLL_INTERVAL_SECONDS,
  defaultLabel: 'inbox',
  monitoredLabels: {},
  autoReconnect: true,
};

export const DEFAULT_STATUS: BridgeRuntimeStatus = {
  connectionState: 'disconnected',
  totalUnread: 0,
  accountCount: 0,
  accounts: [],
  reconnectAttempt: 0,
};

const KEYS = {
  settings: 'gp_settings',
  status: 'gp_status',
  lastSnapshot: 'gp_last_snapshot',
} as const;

export async function getSettings(): Promise<ExtensionSettings> {
  const api = getExtApi();
  const res = await api.storage.local.get(KEYS.settings);
  const stored = (res[KEYS.settings] ?? {}) as Partial<ExtensionSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    monitoredLabels: { ...(stored.monitoredLabels ?? {}) },
  };
}

export async function saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = {
    ...current,
    ...patch,
    monitoredLabels: patch.monitoredLabels ?? current.monitoredLabels,
  };
  await getExtApi().storage.local.set({ [KEYS.settings]: next });
  return next;
}

export async function getRuntimeStatus(): Promise<BridgeRuntimeStatus> {
  const api = getExtApi();
  const res = await api.storage.local.get(KEYS.status);
  return {
    ...DEFAULT_STATUS,
    ...((res[KEYS.status] ?? {}) as Partial<BridgeRuntimeStatus>),
  };
}

export async function updateRuntimeStatus(
  patch: Partial<BridgeRuntimeStatus>,
): Promise<BridgeRuntimeStatus> {
  const current = await getRuntimeStatus();
  const next: BridgeRuntimeStatus = { ...current, ...patch };
  await getExtApi().storage.local.set({ [KEYS.status]: next });
  return next;
}

export async function saveLastSnapshot(snapshots: AccountSnapshot[]): Promise<void> {
  await getExtApi().storage.local.set({ [KEYS.lastSnapshot]: snapshots });
}

export async function getLastSnapshot(): Promise<AccountSnapshot[]> {
  const res = await getExtApi().storage.local.get(KEYS.lastSnapshot);
  return (res[KEYS.lastSnapshot] as AccountSnapshot[] | undefined) ?? [];
}
