export * from '@gmail-pulse/protocol';
import type { BrowserKind, LinkedWorkAccount, ProviderMode } from '@gmail-pulse/protocol';

export type ThemeMode = 'system' | 'light' | 'dark';
export type LanguageCode = 'fa' | 'en';
export type SoundPreset = 'chime' | 'pulse' | 'glass' | 'none';

export interface AccountPreference {
  enabled: boolean;
  label?: string;
  color?: string;
  soundPreset?: SoundPreset;
  customSoundPath?: string;
}

export interface DndConfig {
  enabled: boolean;
  snoozedUntil: string | null;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface AppConfig {
  pairingToken: string;
  bridgePort: number;
  pollIntervalSeconds: number;
  defaultLabel: string;
  providerMode: ProviderMode;
  theme: ThemeMode;
  language: LanguageCode;
  autostart: boolean;
  minimizeToTrayOnClose: boolean;
  micaEnabled: boolean;
  notificationsEnabled: boolean;
  notifyOnEveryMessage: boolean;
  playSoundOnMessage: boolean;
  ttsEnabled: boolean;
  defaultSoundPreset: SoundPreset;
  dnd: DndConfig;
  accounts: Record<string, AccountPreference>;
  linkedWorkAccounts: LinkedWorkAccount[];
}

export interface ConnectionInfo {
  connected: boolean;
  browser: BrowserKind;
  extensionVersion?: string;
  clientCount: number;
  lastSyncedAt?: string;
}
