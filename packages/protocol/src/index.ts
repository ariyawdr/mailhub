export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_BRIDGE_HOST = '127.0.0.1' as const;
export const DEFAULT_BRIDGE_PORT = 48921 as const;
export const DEFAULT_POLL_INTERVAL_SECONDS = 30 as const;
export const DEFAULT_MAX_ACCOUNT_SLOTS = 10 as const;

export type BrowserKind =
  | 'chrome'
  | 'edge'
  | 'brave'
  | 'firefox'
  | 'chromium'
  | 'unknown';

export type EmailActionKind = 'mark_read' | 'archive' | 'delete' | 'open_thread' | 'reply';

export type ProviderMode = 'browser_bridge' | 'gmail_oauth';

export type WorkAccountKind = 'workspace_alias' | 'custom_imap';

export interface ReplyRecord {
  id: string;
  body: string;
  sentAt: string;
  fromEmail: string;
  delivery: 'oauth_api' | 'browser_compose' | 'local_preview' | 'smtp_queued';
}

export interface LinkedWorkAccount {
  id: string;
  email: string;
  displayName: string;
  kind: WorkAccountKind;
  color: string;
  enabled: boolean;
  /** For workspace_alias (e.g. info@company.com routed into Gmail u/0 via label or alias filter) */
  parentAccountEmail?: string;
  parentAccountIndex?: number;
  labelOrQuery?: string;
  /** For custom_imap business mailboxes (IMAP/SMTP settings stored strictly locally) */
  imapHost?: string;
  imapPort?: number;
  smtpHost?: string;
  smtpPort?: number;
  useTls?: boolean;
  username?: string;
  soundPreset?: string;
}

export interface EmailAuthor {
  name: string;
  email: string;
}

export interface EmailMessage {
  /** Stable unique ID combining account email + feed message/thread ID */
  id: string;
  /** Raw Gmail thread/message ID extracted from Atom feed link or Gmail API */
  threadId: string;
  /** Account email owning this message (e.g. mina@gmail.com or info@company.com) */
  accountEmail: string;
  /** Session slot index (u/0, u/1, ...) in the browser */
  accountIndex: number;
  /** Feed label from which this email was fetched (e.g. inbox, important, unread, custom) */
  label: string;
  author: EmailAuthor;
  subject: string;
  snippet: string;
  /** Full plain-text body if available (e.g. Gmail OAuth mode or rich preview) */
  body?: string;
  /** ISO-8601 timestamp */
  receivedAt: string;
  /** Direct thread URL opening in the exact browser account index */
  threadUrl: string;
  /** True if currently unread */
  isUnread: boolean;
  /** Optional detected verification / OTP code */
  otpCode?: string;
  /** Extracted safe login, verification, signup, reset, or general URLs */
  actionLinks?: import('./otp.js').ExtractedActionLink[];
  /** Replies sent from inside Gmail Pulse during this session */
  sentReplies?: ReplyRecord[];
}

export interface AccountInfo {
  /** Normalized lowercase email address */
  email: string;
  /** Display name extracted from Atom <title> or user profile */
  displayName: string;
  /** Browser session slot index (u/0, u/1, ...) */
  index: number;
  /** Unread message count reported by <fullcount> */
  unreadCount: number;
  /** Configured label monitored for this account */
  label: string;
  /** Assigned badge color hex (overridable by desktop preferences) */
  color?: string;
  /** True if this account is monitored via browser bridge or OAuth */
  source: ProviderMode;
  /** True if this is a work / custom domain alias such as info@company.com */
  isWorkAccount?: boolean;
  /** ISO-8601 timestamp of last successful sync for this account */
  lastSyncedAt: string;
  /** Latest error message if fetching this account failed */
  error?: string;
}

export interface AccountSnapshot {
  account: AccountInfo;
  messages: EmailMessage[];
}

export interface MailboxSyncPayload {
  accounts: AccountSnapshot[];
  totalUnread: number;
  syncedAt: string;
  browser: BrowserKind;
  extensionVersion: string;
  /** True if this sync represents a full replacement snapshot */
  isFullSnapshot: boolean;
}

/* -------------------------------------------------------------------------- */
/* Messages: Browser Companion Extension -> Desktop App                       */
/* -------------------------------------------------------------------------- */

export interface AuthMessage {
  type: 'AUTH';
  protocolVersion: number;
  token: string;
  browser: BrowserKind;
  extensionVersion: string;
  userAgent?: string;
}

export interface SyncMessage {
  type: 'SYNC';
  protocolVersion: number;
  payload: MailboxSyncPayload;
}

export interface ActionResultMessage {
  type: 'ACTION_RESULT';
  requestId: string;
  action: EmailActionKind;
  ok: boolean;
  fallbackOpened?: boolean;
  message?: string;
}

export interface PongMessage {
  type: 'PONG';
  timestamp: number;
}

export interface StatusEventMessage {
  type: 'STATUS';
  state: 'ready' | 'polling' | 'no_accounts' | 'error';
  detail?: string;
}

export type ExtensionToDesktopMessage =
  | AuthMessage
  | SyncMessage
  | ActionResultMessage
  | PongMessage
  | StatusEventMessage;

/* -------------------------------------------------------------------------- */
/* Messages: Desktop App -> Browser Companion Extension                       */
/* -------------------------------------------------------------------------- */

export interface AuthOkMessage {
  type: 'AUTH_OK';
  protocolVersion: number;
  serverVersion: string;
  pollIntervalSeconds: number;
  monitoredLabels: Record<string, string>;
}

export interface AuthErrorMessage {
  type: 'AUTH_ERROR';
  code: 'INVALID_TOKEN' | 'VERSION_MISMATCH' | 'TIMEOUT' | 'ORIGIN_DENIED';
  message: string;
}

export interface OpenThreadCommand {
  type: 'OPEN_THREAD';
  requestId: string;
  accountIndex: number;
  accountEmail: string;
  threadId: string;
  threadUrl: string;
}

export interface RefreshNowCommand {
  type: 'REFRESH_NOW';
  requestId: string;
  /** Optional label override map keyed by account email */
  monitoredLabels?: Record<string, string>;
}

export interface EmailActionCommand {
  type: 'MARK_READ' | 'ARCHIVE' | 'DELETE';
  requestId: string;
  accountIndex: number;
  accountEmail: string;
  threadId: string;
  threadUrl: string;
}

export interface ReplyThreadCommand {
  type: 'REPLY_THREAD';
  requestId: string;
  accountIndex: number;
  accountEmail: string;
  toEmail: string;
  subject: string;
  body: string;
  threadId: string;
  threadUrl: string;
}

export interface UpdateConfigCommand {
  type: 'UPDATE_CONFIG';
  pollIntervalSeconds: number;
  monitoredLabels: Record<string, string>;
  defaultLabel: string;
}

export interface PingMessage {
  type: 'PING';
  timestamp: number;
}

export type DesktopToExtensionMessage =
  | AuthOkMessage
  | AuthErrorMessage
  | OpenThreadCommand
  | RefreshNowCommand
  | EmailActionCommand
  | ReplyThreadCommand
  | UpdateConfigCommand
  | PingMessage;

export interface HealthResponse {
  ok: boolean;
  service: 'gmail-pulse-bridge';
  version: string;
  protocolVersion: number;
  pairedClients: number;
  totalUnread: number;
}

export const ACCOUNT_BADGE_PALETTE = [
  '#2563EB', // Cobalt Blue
  '#0D9488', // Teal
  '#D97706', // Amber
  '#DC2626', // Crimson
  '#059669', // Emerald
  '#0284C7', // Sky
  '#EA580C', // Orange
  '#4F46E5', // Indigo-Blue
] as const;

export function pickAccountColor(seed: string, index: number): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const paletteIndex = (hash + index) % ACCOUNT_BADGE_PALETTE.length;
  return ACCOUNT_BADGE_PALETTE[paletteIndex] ?? '#2563EB';
}

export function buildThreadUrl(
  accountIndex: number,
  threadId: string,
  label = 'inbox',
): string {
  const safeIndex = Number.isInteger(accountIndex) && accountIndex >= 0 ? accountIndex : 0;
  const normalizedLabel = label.trim().toLowerCase();
  const safeThreadId = encodeURIComponent(threadId.trim());
  if (!safeThreadId) {
    return `https://mail.google.com/mail/u/${safeIndex}/#inbox`;
  }
  if (
    !normalizedLabel ||
    normalizedLabel === 'inbox' ||
    normalizedLabel === 'unread' ||
    normalizedLabel === 'important'
  ) {
    return `https://mail.google.com/mail/u/${safeIndex}/#inbox/${safeThreadId}`;
  }
  return `https://mail.google.com/mail/u/${safeIndex}/#label/${encodeURIComponent(label.trim())}/${safeThreadId}`;
}

export * from './otp.js';
export * from './validation.js';
