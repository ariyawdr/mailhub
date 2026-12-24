import type {
  ConnectionInfo,
  EmailActionKind,
  EmailMessage,
  MailboxSyncPayload,
} from '../types';
import { safeInvoke, safeListen } from '../services/tauri-bridge';
import type { AccountProvider, ProviderActionResult } from './account-provider';

export class BrowserBridgeProvider implements AccountProvider {
  readonly mode = 'browser_bridge' as const;

  async getConnectionInfo(): Promise<ConnectionInfo> {
    return safeInvoke<ConnectionInfo>('get_connection_info');
  }

  async getSnapshot(): Promise<MailboxSyncPayload | null> {
    return safeInvoke<MailboxSyncPayload | null>('get_snapshot');
  }

  async refresh(): Promise<void> {
    await safeInvoke('send_refresh_now');
  }

  async executeAction(
    action: EmailActionKind,
    message: EmailMessage,
  ): Promise<ProviderActionResult> {
    if (action === 'open_thread') {
      const ok = await safeInvoke<boolean>('open_thread', {
        accountIndex: message.accountIndex,
        accountEmail: message.accountEmail,
        threadId: message.threadId,
        threadUrl: message.threadUrl,
      });
      return { ok };
    }

    const delivered = await safeInvoke<number>('execute_email_action', {
      action,
      accountIndex: message.accountIndex,
      accountEmail: message.accountEmail,
      threadId: message.threadId,
      threadUrl: message.threadUrl,
    });

    if (delivered === 0) {
      await safeInvoke('open_thread', {
        accountIndex: message.accountIndex,
        accountEmail: message.accountEmail,
        threadId: message.threadId,
        threadUrl: message.threadUrl,
      });
      return { ok: true, fallbackOpened: true };
    }

    return { ok: true, fallbackOpened: true };
  }

  async replyMessage(message: EmailMessage, body: string): Promise<ProviderActionResult> {
    await safeInvoke<boolean>('reply_thread', {
      accountIndex: message.accountIndex,
      accountEmail: message.accountEmail,
      toEmail: message.author.email,
      subject: message.subject,
      body,
      threadId: message.threadId,
      threadUrl: message.threadUrl,
    });
    return {
      ok: true,
      fallbackOpened: true,
      message: 'Opened pre-filled reply composer in Gmail.',
    };
  }

  async subscribe(handlers: {
    onMailboxUpdated: (snapshot: MailboxSyncPayload) => void;
    onConnectionChanged: (info: ConnectionInfo) => void;
    onNewEmailAlert?: (message: EmailMessage) => void;
    onActionResult?: (result: ProviderActionResult & { requestId: string }) => void;
  }): Promise<() => void> {
    const unlistenMail = await safeListen<MailboxSyncPayload>(
      'pulse://mailbox-updated',
      handlers.onMailboxUpdated,
    );
    const unlistenConn = await safeListen<ConnectionInfo>(
      'pulse://connection-changed',
      handlers.onConnectionChanged,
    );
    const unlistenAlert = handlers.onNewEmailAlert
      ? await safeListen<EmailMessage>('pulse://new-email-alert', handlers.onNewEmailAlert)
      : () => {};
    const unlistenAction = handlers.onActionResult
      ? await safeListen<ProviderActionResult & { requestId: string }>(
          'pulse://action-result',
          handlers.onActionResult,
        )
      : () => {};

    return () => {
      unlistenMail();
      unlistenConn();
      unlistenAlert();
      unlistenAction();
    };
  }
}
