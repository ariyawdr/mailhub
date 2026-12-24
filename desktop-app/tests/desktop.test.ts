import { describe, expect, it } from 'vitest';
import {
  extractActionLinks,
  extractOtpCode,
  isDesktopMessage,
  isExtensionMessage,
} from '@gmail-pulse/protocol';
import { isDndCurrentlyActive, snoozeUntilMinutes } from '../src/services/dnd';
import { MockPreviewProvider } from '../src/providers/mock-provider';
import { formatLocalizedNumber, isRtlLanguage, t } from '../src/i18n';

describe('DND quiet hours and snooze evaluator', () => {
  it('handles overnight quiet windows accurately', () => {
    const dnd = {
      enabled: false,
      snoozedUntil: null,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    };
    expect(isDndCurrentlyActive(dnd, new Date('2026-12-24T23:30:00'))).toBe(true);
    expect(isDndCurrentlyActive(dnd, new Date('2026-12-24T06:15:00'))).toBe(true);
    expect(isDndCurrentlyActive(dnd, new Date('2026-12-24T13:00:00'))).toBe(false);
  });

  it('respects active snooze timestamps', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    const snoozedUntil = snoozeUntilMinutes(30, now);
    const dnd = {
      enabled: false,
      snoozedUntil,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    };
    expect(isDndCurrentlyActive(dnd, new Date('2026-12-24T12:15:00Z'))).toBe(true);
    expect(isDndCurrentlyActive(dnd, new Date('2026-12-24T12:45:00Z'))).toBe(false);
  });
});

describe('Protocol guards, OTP & login link extraction, and FA/EN i18n', () => {
  it('validates REPLY_THREAD and AUTH WS payloads', () => {
    expect(
      isExtensionMessage({
        type: 'AUTH',
        protocolVersion: 1,
        token: 'abc',
        browser: 'firefox',
        extensionVersion: '1.0.0',
      }),
    ).toBe(true);
    expect(
      isDesktopMessage({
        type: 'REPLY_THREAD',
        requestId: 'r2',
        accountIndex: 0,
        accountEmail: 'info@studio-aria.ir',
        toEmail: 'user@client.ir',
        subject: 'Re: Inquiry',
        body: 'سلام، دریافت شد.',
        threadId: '123',
        threadUrl: 'https://mail.google.com/mail/u/0/#inbox/123',
      }),
    ).toBe(true);
  });

  it('supports Persian (RTL) and English (LTR) with MailHub branding', () => {
    expect(isRtlLanguage('fa')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
    expect(t('fa', 'appName')).toBe('مدیریت یکپارچه ایمیل‌ها');
    expect(t('en', 'appName')).toBe('MailHub');
    expect(t('fa', 'copyLoginLink')).toBe('کپی لینک ورود');
    expect(t('en', 'copyLoginLink')).toBe('Copy login link');
    expect(formatLocalizedNumber(42, 'fa')).toBe('۴۲');
  });

  it('extracts OTP codes across English and Persian emails', () => {
    expect(extractOtpCode('Login OTP', 'Your passcode is 839201')).toBe('839201');
    expect(extractOtpCode('ثبت‌نام', 'کد ثبت‌نام شما: ۵۴۳۲۱۰')).toBe('543210');
  });

  it('extracts and prioritizes safe login/verify/signup links while ignoring unsafe schemes', () => {
    const links = extractActionLinks(
      'Sign in',
      'Docs: https://example.com/docs, login: https://app.example.ir/auth/login?token=abc., bad: javascript:alert(1)',
    );
    expect(links.length).toBe(2);
    expect(links[0]?.kind).toBe('login');
    expect(links[0]?.url).toBe('https://app.example.ir/auth/login?token=abc');
    expect(links[1]?.kind).toBe('general');
  });
});

describe('MockPreviewProvider', () => {
  it('supports info@ work accounts and inline reply', async () => {
    const provider = new MockPreviewProvider();
    const initial = await provider.getSnapshot();
    const infoAcc = initial?.accounts.find((a) => a.account.email === 'info@studio-aria.ir');
    expect(infoAcc).toBeDefined();
    expect(infoAcc?.messages[0]?.actionLinks?.length).toBeGreaterThan(0);

    provider.addLinkedAccount({
      id: 'w_sales',
      email: 'sales@company.ir',
      displayName: 'Sales',
      kind: 'workspace_alias',
      color: '#059669',
      enabled: true,
      parentAccountIndex: 0,
      labelOrQuery: 'to:sales@company.ir',
    });

    const afterAdd = await provider.getSnapshot();
    expect(afterAdd?.accounts.some((a) => a.account.email === 'sales@company.ir')).toBe(true);

    const firstMsg = infoAcc!.messages[0]!;
    await provider.replyMessage(firstMsg, 'ممنون، بررسی شد.');
    const afterReply = await provider.getSnapshot();
    const updatedMsg = afterReply?.accounts
      .find((a) => a.account.email === 'info@studio-aria.ir')
      ?.messages.find((m) => m.id === firstMsg.id);
    expect(updatedMsg?.sentReplies?.[0]?.body).toBe('ممنون، بررسی شد.');
  });
});
