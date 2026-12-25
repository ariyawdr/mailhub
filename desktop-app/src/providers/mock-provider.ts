import { extractActionLinks, extractOtpCode } from '@gmail-pulse/protocol';
import type {
  AppConfig,
  ConnectionInfo,
  EmailActionKind,
  EmailMessage,
  LinkedWorkAccount,
  MailboxSyncPayload,
} from '../types';
import type { AccountProvider, ProviderActionResult } from './account-provider';

const now = () => Date.now();
const isoAgo = (minutes: number) => new Date(now() - minutes * 60_000).toISOString();

export function createDefaultConfig(): AppConfig {
  return {
    pairingToken: 'gp_9f2a4c7e1b80d351a6e24c0b7d93f118e420b67a5c8d1e2f',
    bridgePort: 48921,
    pollIntervalSeconds: 30,
    defaultLabel: 'inbox',
    providerMode: 'browser_bridge',
    theme: 'system',
    language: 'fa',
    autostart: false,
    minimizeToTrayOnClose: true,
    micaEnabled: true,
    notificationsEnabled: true,
    notifyOnEveryMessage: true,
    playSoundOnMessage: true,
    ttsEnabled: false,
    defaultSoundPreset: 'chime',
    dnd: {
      enabled: false,
      snoozedUntil: null,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    },
    accounts: {},
    linkedWorkAccounts: [
      {
        id: 'work-info-1',
        email: 'info@studio-aria.ir',
        displayName: 'پشتیبانی (info@)',
        kind: 'workspace_alias',
        color: '#D97706',
        enabled: true,
        parentAccountEmail: 'mina.dev@acme.io',
        parentAccountIndex: 0,
        labelOrQuery: 'to:info@studio-aria.ir',
        soundPreset: 'glass',
      },
    ],
  };
}

function buildInitialSnapshot(): MailboxSyncPayload {
  const mk = (
    id: string,
    threadId: string,
    accountEmail: string,
    accountIndex: number,
    name: string,
    email: string,
    subject: string,
    snippet: string,
    minutesAgo: number,
    body?: string,
  ): EmailMessage => ({
    id,
    threadId,
    accountEmail,
    accountIndex,
    label: 'inbox',
    author: { name, email },
    subject,
    snippet,
    body,
    receivedAt: isoAgo(minutesAgo),
    threadUrl: `https://mail.google.com/mail/u/${accountIndex}/#inbox/${threadId}`,
    isUnread: true,
    otpCode: extractOtpCode(subject, snippet, body),
    actionLinks: extractActionLinks(subject, snippet, body),
  });

  const infoMsgs: EmailMessage[] = [
    mk(
      'i1',
      '19d4f900a01',
      'info@studio-aria.ir',
      0,
      'سامانه مشتریان آریا',
      'noreply@studio-aria.ir',
      'کد ثبت‌نام و لینک تایید حساب کاری',
      'کد تایید شما ۷۴۹۲۰۳ است. لینک ورود مستقیم: https://app.studio-aria.ir/auth/verify?token=9f8a21bc',
      1,
      'سلام تیم پشتیبانی،\n\nبرای فعال‌سازی پنل سازمانی، کد ثبت‌نام زیر را وارد کنید یا روی لینک تایید کلیک نمایید:\n\nکد تایید: ۷۴۹۲۰۳\nhttps://app.studio-aria.ir/auth/verify?token=9f8a21bc\n\nاین لینک تا ۱۵ دقیقه معتبر است.',
    ),
    mk(
      'i2',
      '19d4f812b02',
      'info@studio-aria.ir',
      0,
      'رضا کریمی',
      'reza.karimi@client.ir',
      'درخواست همکاری و استعلام تعرفه طراحی',
      'سلام، وقت بخیر. لطفاً هزینه و زمان‌بندی طراحی داشبورد سازمانی را برای ما ارسال بفرمایید.',
      14,
      'سلام و وقت بخیر،\n\nاز طریق وب‌سایت با شما آشنا شدیم. می‌خواستیم درباره طراحی رابط کاربری داشبورد داخلی شرکت مشاوره بگیریم.\n\nاگر امکان دارد زمان جلسه معرفی را اعلام کنید. سپاسگزارم.',
    ),
  ];

  const workMsgs: EmailMessage[] = [
    mk(
      'w1',
      '19a4f8d2b1c',
      'mina.dev@acme.io',
      0,
      'GitHub Security',
      'noreply@github.com',
      'Your verification code is 482-910',
      'Enter 482-910 or confirm login at https://github.com/login/verify-device?code=482910',
      4,
      'Hi Mina,\n\nWe noticed a sign-in from MailHub Desktop on Windows 11.\n\nVerification code: 482-910\nQuick confirm link: https://github.com/login/verify-device?code=482910\n\nIf this wasn’t you, please revoke the session immediately.',
    ),
    mk(
      'w2',
      '19a4f7a1c02',
      'mina.dev@acme.io',
      0,
      'Daniel Park',
      'daniel@acme.io',
      'Re: Q1 desktop tray launch checklist',
      'Looks great! Multi-monitor DPI clamping and offline Ramont Sans fonts worked smoothly.',
      26,
      'Hey Mina,\n\nJust tested the latest build on my secondary 4K monitor — offline fonts, Google Material icons, and taskbar clamping all work cleanly.\n\nLet’s ship the beta MSI installer on Friday.',
    ),
  ];

  const personalMsgs: EmailMessage[] = [
    mk(
      'p1',
      '19b2c100a11',
      'mina.k@gmail.com',
      1,
      'Cloudflare',
      'no-reply@notify.cloudflare.com',
      'One-time login link & code: 915204',
      'Use code 915204 or open https://dash.cloudflare.com/login/magic?token=cf72e19a',
      9,
      'Your one-time login passcode is 915204.\n\nOr sign in with one click:\nhttps://dash.cloudflare.com/login/magic?token=cf72e19a',
    ),
    mk(
      'p2',
      '19b2b900f22',
      'mina.k@gmail.com',
      1,
      'Hannah Miller',
      'hannah@studio.co',
      'Weekend coffee & book swap?',
      'Are you free Saturday morning around 10:30 near the riverfront roastery?',
      74,
      'Hey!\n\nAre you free Saturday morning around 10:30 near the riverfront roastery? I finally finished the typography book you recommended.',
    ),
  ];

  return {
    accounts: [
      {
        account: {
          email: 'info@studio-aria.ir',
          displayName: 'پشتیبانی (info@)',
          index: 0,
          unreadCount: infoMsgs.length,
          label: 'to:info@studio-aria.ir',
          color: '#D97706',
          source: 'browser_bridge',
          isWorkAccount: true,
          lastSyncedAt: isoAgo(1),
        },
        messages: infoMsgs,
      },
      {
        account: {
          email: 'mina.dev@acme.io',
          displayName: 'ایمیل کاری (Acme)',
          index: 0,
          unreadCount: workMsgs.length,
          label: 'inbox',
          color: '#1E5F7A',
          source: 'browser_bridge',
          isWorkAccount: true,
          lastSyncedAt: isoAgo(1),
        },
        messages: workMsgs,
      },
      {
        account: {
          email: 'mina.k@gmail.com',
          displayName: 'جیمیل شخصی',
          index: 1,
          unreadCount: personalMsgs.length,
          label: 'inbox',
          color: '#0D9488',
          source: 'browser_bridge',
          lastSyncedAt: isoAgo(1),
        },
        messages: personalMsgs,
      },
    ],
    totalUnread: infoMsgs.length + workMsgs.length + personalMsgs.length,
    syncedAt: isoAgo(1),
    browser: 'firefox',
    extensionVersion: '1.0.0',
    isFullSnapshot: true,
  };
}

/**
 * Interactive local preview provider used automatically when running outside Tauri.
 */
export class MockPreviewProvider implements AccountProvider {
  readonly mode = 'browser_bridge' as const;
  private snapshot: MailboxSyncPayload = buildInitialSnapshot();
  private listeners = new Set<(snap: MailboxSyncPayload) => void>();
  private connListeners = new Set<(info: ConnectionInfo) => void>();
  private alertListeners = new Set<(msg: EmailMessage) => void>();
  private connected = true;

  async getConnectionInfo(): Promise<ConnectionInfo> {
    return {
      connected: this.connected,
      browser: 'firefox',
      extensionVersion: '1.0.0',
      clientCount: this.connected ? 1 : 0,
      lastSyncedAt: this.snapshot.syncedAt,
    };
  }

  async getSnapshot(): Promise<MailboxSyncPayload | null> {
    return structuredClone(this.snapshot);
  }

  async refresh(): Promise<void> {
    this.snapshot = {
      ...this.snapshot,
      syncedAt: new Date().toISOString(),
    };
    this.emit();
  }

  addLinkedAccount(work: LinkedWorkAccount): void {
    const exists = this.snapshot.accounts.some(
      (a) => a.account.email.toLowerCase() === work.email.toLowerCase(),
    );
    if (exists) return;
    this.snapshot.accounts.push({
      account: {
        email: work.email.toLowerCase(),
        displayName: work.displayName || work.email,
        index: work.parentAccountIndex ?? 0,
        unreadCount: 0,
        label: work.labelOrQuery || 'inbox',
        color: work.color,
        source: 'browser_bridge',
        isWorkAccount: true,
        lastSyncedAt: new Date().toISOString(),
      },
      messages: [],
    });
    this.emit();
  }

  removeLinkedAccount(email: string): void {
    this.snapshot.accounts = this.snapshot.accounts.filter(
      (a) => a.account.email.toLowerCase() !== email.toLowerCase(),
    );
    this.recomputeTotal();
    this.emit();
  }

  async executeAction(
    action: EmailActionKind,
    message: EmailMessage,
  ): Promise<ProviderActionResult> {
    if (action === 'open_thread') {
      return { ok: true, message: `Opened ${message.threadUrl}` };
    }
    for (const acc of this.snapshot.accounts) {
      if (acc.account.email === message.accountEmail) {
        acc.messages = acc.messages.filter((m) => m.id !== message.id);
        acc.account.unreadCount = acc.messages.length;
      }
    }
    this.recomputeTotal();
    this.emit();
    return { ok: true, fallbackOpened: false };
  }

  async replyMessage(message: EmailMessage, body: string): Promise<ProviderActionResult> {
    const reply = {
      id: `rep_${Date.now()}`,
      body,
      sentAt: new Date().toISOString(),
      fromEmail: message.accountEmail,
      delivery: 'local_preview' as const,
    };
    for (const acc of this.snapshot.accounts) {
      const found = acc.messages.find((m) => m.id === message.id);
      if (found) {
        found.sentReplies = [...(found.sentReplies ?? []), reply];
      }
    }
    this.emit();
    return { ok: true, message: 'Reply saved in thread.' };
  }

  async subscribe(handlers: {
    onMailboxUpdated: (snapshot: MailboxSyncPayload) => void;
    onConnectionChanged: (info: ConnectionInfo) => void;
    onNewEmailAlert?: (msg: EmailMessage) => void;
  }): Promise<() => void> {
    this.listeners.add(handlers.onMailboxUpdated);
    this.connListeners.add(handlers.onConnectionChanged);
    if (handlers.onNewEmailAlert) {
      this.alertListeners.add(handlers.onNewEmailAlert);
    }
    return () => {
      this.listeners.delete(handlers.onMailboxUpdated);
      this.connListeners.delete(handlers.onConnectionChanged);
      if (handlers.onNewEmailAlert) {
        this.alertListeners.delete(handlers.onNewEmailAlert);
      }
    };
  }

  private recomputeTotal(): void {
    this.snapshot.totalUnread = this.snapshot.accounts.reduce(
      (sum, a) => sum + a.account.unreadCount,
      0,
    );
  }

  private emit(): void {
    const cloned = structuredClone(this.snapshot);
    for (const cb of this.listeners) cb(cloned);
  }
}
