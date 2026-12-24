import { describe, expect, it } from 'vitest';
import { extractOtpCode } from '@gmail-pulse/protocol';
import { parseGmailAtomFeed } from '../src/background/atom-parser.js';
import { buildAtomFeedUrl, detectAndFetchAccounts } from '../src/background/account-detector.js';

const SAMPLE_FEED_U0 = `<?xml version="1.0" encoding="UTF-8"?>
<feed version="0.3" xmlns="http://purl.org/atom/ns#">
  <title>Gmail - Inbox for alice.work@company.com</title>
  <tagline>New messages in your Gmail Inbox</tagline>
  <fullcount>3</fullcount>
  <link rel="alternate" href="https://mail.google.com/mail" type="text/html"/>
  <entry>
    <title>Your security verification code is 482-910</title>
    <summary>Use code 482-910 to sign in to your workspace before 12:30 PM.</summary>
    <link rel="alternate" href="https://mail.google.com/mail?account_id=alice.work@company.com&amp;message_id=19a4f8d2b1c&amp;view=conv&amp;extsrc=atom" type="text/html"/>
    <modified>2026-12-24T10:15:00Z</modified>
    <issued>2026-12-24T10:15:00Z</issued>
    <id>tag:gmail.google.com,2004:1820012345678</id>
    <author>
      <name>Acme Security &amp; Auth</name>
      <email>no-reply@acme.dev</email>
    </author>
  </entry>
  <entry>
    <title>کد تایید ورود به حساب کاربری</title>
    <summary>کد تایید شما ۷۴۹۲۰۳ می‌باشد. این کد تا ۵ دقیقه معتبر است.</summary>
    <link rel="alternate" href="https://mail.google.com/mail?message_id=19a4f999abc&amp;view=conv" type="text/html"/>
    <modified>2026-12-24T10:20:00Z</modified>
    <issued>2026-12-24T10:20:00Z</issued>
    <id>tag:gmail.google.com,2004:1820012349999</id>
    <author>
      <name>سارا محمدی</name>
      <email>sara@example.ir</email>
    </author>
  </entry>
</feed>`;

const SAMPLE_FEED_U1 = `<?xml version="1.0" encoding="UTF-8"?>
<feed version="0.3" xmlns="http://purl.org/atom/ns#">
  <title>Gmail - Inbox for alice.personal@gmail.com</title>
  <fullcount>1</fullcount>
  <entry>
    <title>Weekend brunch &amp; coffee?</title>
    <summary>Hey! Are we still meeting on Saturday at 10?</summary>
    <link rel="alternate" href="https://mail.google.com/mail?message_id=abc123def&amp;view=conv" type="text/html"/>
    <issued>2026-12-24T09:00:00Z</issued>
    <id>tag:gmail.google.com,2004:1820000000001</id>
    <author>
      <name>Jordan</name>
      <email>jordan@gmail.com</email>
    </author>
  </entry>
</feed>`;

function makeMockResponse(body: string, url: string, status = 200): Response {
  const resp = new Response(body, {
    status,
    headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' },
  });
  Object.defineProperty(resp, 'url', { value: url, configurable: true });
  return resp;
}

describe('parseGmailAtomFeed', () => {
  it('parses account email, fullcount, entries, entities, and OTP codes without DOMParser', () => {
    const result = parseGmailAtomFeed(SAMPLE_FEED_U0, 0, 'inbox', '2026-12-24T10:30:00Z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.snapshot.account.email).toBe('alice.work@company.com');
    expect(result.snapshot.account.unreadCount).toBe(3);
    expect(result.snapshot.account.index).toBe(0);
    expect(result.snapshot.messages).toHaveLength(2);

    const first = result.snapshot.messages[0];
    expect(first?.author.name).toBe('Acme Security & Auth');
    expect(first?.threadId).toBe('19a4f8d2b1c');
    expect(first?.threadUrl).toBe('https://mail.google.com/mail/u/0/#inbox/19a4f8d2b1c');
    expect(first?.otpCode).toBe('482-910');

    const persian = result.snapshot.messages[1];
    expect(persian?.otpCode).toBe('749203');
  });

  it('rejects HTML sign-in pages cleanly', () => {
    const result = parseGmailAtomFeed('<!doctype html><html><body>Sign in</body></html>', 0);
    expect(result).toEqual({ ok: false, reason: 'not_atom_xml' });
  });
});

describe('buildAtomFeedUrl', () => {
  it('uses base endpoint for inbox and appends encoded custom labels', () => {
    expect(buildAtomFeedUrl(0, 'inbox')).toBe('https://mail.google.com/mail/u/0/feed/atom');
    expect(buildAtomFeedUrl(2, 'Work/Urgent')).toBe(
      'https://mail.google.com/mail/u/2/feed/atom/Work%2FUrgent',
    );
  });
});

describe('detectAndFetchAccounts', () => {
  it('stops cleanly when u/2 returns duplicate email or redirects to u/0', async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/u/0/')) return makeMockResponse(SAMPLE_FEED_U0, url);
      if (url.includes('/u/1/')) return makeMockResponse(SAMPLE_FEED_U1, url);
      if (url.includes('/u/2/')) return makeMockResponse(SAMPLE_FEED_U0, url); // duplicate email
      return makeMockResponse('', url, 401);
    };

    const payload = await detectAndFetchAccounts({ fetchImpl: mockFetch, maxSlots: 5 });
    expect(payload.accounts).toHaveLength(2);
    expect(payload.totalUnread).toBe(4);
    expect(calls).toHaveLength(3);
  });

  it('stops cleanly on redirect back to u/0', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/u/0/')) return makeMockResponse(SAMPLE_FEED_U0, url);
      if (url.includes('/u/1/')) {
        return makeMockResponse(SAMPLE_FEED_U0, 'https://mail.google.com/mail/u/0/feed/atom');
      }
      throw new Error('should not reach u/2');
    };

    const payload = await detectAndFetchAccounts({ fetchImpl: mockFetch });
    expect(payload.accounts).toHaveLength(1);
  });

  it('stops cleanly on 401 unauthorized', async () => {
    const mockFetch: typeof fetch = async (input) => makeMockResponse('', String(input), 401);
    const payload = await detectAndFetchAccounts({ fetchImpl: mockFetch });
    expect(payload.accounts).toHaveLength(0);
    expect(payload.totalUnread).toBe(0);
  });
});

describe('extractOtpCode', () => {
  it('ignores years and non-OTP messages', () => {
    expect(extractOtpCode('Quarterly report 2026', 'Revenue grew by $12500 this year.')).toBeUndefined();
    expect(extractOtpCode('Google verification code', 'Your code is G-931402.')).toBe('G-931402');
  });
});
