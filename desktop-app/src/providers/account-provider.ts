import type {
  ConnectionInfo,
  EmailActionKind,
  EmailMessage,
  MailboxSyncPayload,
  ProviderMode,
} from '../types';

export interface ProviderActionResult {
  ok: boolean;
  fallbackOpened?: boolean;
  message?: string;
}

/**
 * Clean abstraction so Gmail Pulse supports both:
 * - BrowserBridgeProvider (Primary, zero OAuth setup via companion extension)
 * - GmailOAuthProvider (Optional secondary mode for closed-browser REST API access)
 */
export interface AccountProvider {
  readonly mode: ProviderMode;
  getConnectionInfo(): Promise<ConnectionInfo>;
  getSnapshot(): Promise<MailboxSyncPayload | null>;
  refresh(): Promise<void>;
  executeAction(action: EmailActionKind, message: EmailMessage): Promise<ProviderActionResult>;
  replyMessage(message: EmailMessage, body: string): Promise<ProviderActionResult>;
  subscribe(handlers: {
    onMailboxUpdated: (snapshot: MailboxSyncPayload) => void;
    onConnectionChanged: (info: ConnectionInfo) => void;
    onNewEmailAlert?: (message: EmailMessage) => void;
    onActionResult?: (result: ProviderActionResult & { requestId: string }) => void;
  }): Promise<() => void>;
}
