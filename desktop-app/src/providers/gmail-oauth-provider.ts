import type {
  ConnectionInfo,
  EmailActionKind,
  EmailMessage,
  MailboxSyncPayload,
} from '../types';
import type { AccountProvider, ProviderActionResult } from './account-provider';

export interface GmailOAuthTokens {
  accessToken: string;
  accountEmail: string;
  expiresAt: number;
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Optional secondary provider using Google OAuth 2.0 + Gmail REST API.
 * Enables silent Mark-as-Read, Archive, Trash, and in-app Reply even when the browser is closed.
 */
export class GmailOAuthProvider implements AccountProvider {
  readonly mode = 'gmail_oauth' as const;
  private tokens: GmailOAuthTokens | null = null;
  private lastSnapshot: MailboxSyncPayload | null = null;

  constructor(private readonly clientId?: string) {}

  setTokens(tokens: GmailOAuthTokens | null): void {
    this.tokens = tokens;
  }

  async getConnectionInfo(): Promise<ConnectionInfo> {
    const active = Boolean(this.tokens && this.tokens.expiresAt > Date.now());
    return {
      connected: active,
      browser: 'unknown',
      clientCount: active ? 1 : 0,
      lastSyncedAt: this.lastSnapshot?.syncedAt,
    };
  }

  async getSnapshot(): Promise<MailboxSyncPayload | null> {
    return this.lastSnapshot;
  }

  async refresh(): Promise<void> {
    if (!this.clientId || !this.tokens) {
      throw new Error('Gmail OAuth 2.0 is not configured yet. Link a Google OAuth Client ID first.');
    }
    const res = await fetch(`${GMAIL_API_BASE}/messages?q=is:unread+in:inbox&maxResults=20`, {
      headers: { Authorization: `Bearer ${this.tokens.accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Gmail API error: HTTP ${res.status}`);
    }
  }

  async executeAction(
    action: EmailActionKind,
    message: EmailMessage,
  ): Promise<ProviderActionResult> {
    if (action === 'open_thread') {
      window.open(message.threadUrl, '_blank', 'noopener,noreferrer');
      return { ok: true };
    }
    if (!this.tokens) {
      return {
        ok: false,
        message: 'Connect a Google OAuth 2.0 session to perform silent background actions.',
      };
    }

    const headers = {
      Authorization: `Bearer ${this.tokens.accessToken}`,
      'Content-Type': 'application/json',
    };

    if (action === 'mark_read') {
      const r = await fetch(`${GMAIL_API_BASE}/messages/${encodeURIComponent(message.threadId)}/modify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ removeLabelIds: ['UNREAD'] }),
      });
      return { ok: r.ok, message: r.ok ? 'Marked as read via Gmail API' : `HTTP ${r.status}` };
    }

    if (action === 'archive') {
      const r = await fetch(`${GMAIL_API_BASE}/messages/${encodeURIComponent(message.threadId)}/modify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ removeLabelIds: ['INBOX'] }),
      });
      return { ok: r.ok, message: r.ok ? 'Archived via Gmail API' : `HTTP ${r.status}` };
    }

    const r = await fetch(`${GMAIL_API_BASE}/messages/${encodeURIComponent(message.threadId)}/trash`, {
      method: 'POST',
      headers,
    });
    return { ok: r.ok, message: r.ok ? 'Moved to Trash via Gmail API' : `HTTP ${r.status}` };
  }

  async replyMessage(message: EmailMessage, body: string): Promise<ProviderActionResult> {
    if (!this.tokens) {
      return {
        ok: false,
        message: 'Connect a Google OAuth 2.0 session to send direct background replies.',
      };
    }
    const subject = /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`;
    const rawMime = [
      `To: ${message.author.email}`,
      `From: ${this.tokens.accountEmail}`,
      `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
    ].join('\r\n');

    const res = await fetch(`${GMAIL_API_BASE}/messages/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.tokens.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: toBase64Url(rawMime),
        threadId: message.threadId,
      }),
    });
    return {
      ok: res.ok,
      message: res.ok ? 'Reply sent via Gmail API' : `HTTP ${res.status}`,
    };
  }

  async subscribe(): Promise<() => void> {
    return () => {};
  }
}
