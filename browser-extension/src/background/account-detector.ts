import {
  DEFAULT_MAX_ACCOUNT_SLOTS,
  type AccountSnapshot,
  type MailboxSyncPayload,
} from '@gmail-pulse/protocol';
import { parseGmailAtomFeed } from './atom-parser.js';
import { detectBrowserKind, getExtensionVersion } from './browser-info.js';

export interface DetectAccountsOptions {
  defaultLabel?: string;
  monitoredLabels?: Record<string, string>;
  maxSlots?: number;
  fetchImpl?: typeof fetch;
}

export function buildAtomFeedUrl(accountIndex: number, label = 'inbox'): string {
  const normalized = label.trim();
  const base = `https://mail.google.com/mail/u/${accountIndex}/feed/atom`;
  if (!normalized || normalized.toLowerCase() === 'inbox') {
    return base;
  }
  return `${base}/${encodeURIComponent(normalized)}`;
}

function isRedirectedToSignInOrZero(responseUrl: string, requestedIndex: number): boolean {
  if (!responseUrl) return false;
  try {
    const parsed = new URL(responseUrl);
    if (parsed.hostname.includes('accounts.google.com')) {
      return true;
    }
    if (requestedIndex > 0 && /\/mail\/u\/0\//i.test(parsed.pathname)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Sequentially probes Gmail authenticated browser sessions (`u/0`, `u/1`, ...)
 * and stops cleanly on auth failure, redirect back to `u/0`, or duplicate email.
 */
export async function detectAndFetchAccounts(
  options: DetectAccountsOptions = {},
): Promise<MailboxSyncPayload> {
  const fetchFn = options.fetchImpl ?? fetch;
  const maxSlots = options.maxSlots ?? DEFAULT_MAX_ACCOUNT_SLOTS;
  const defaultLabel = options.defaultLabel?.trim() || 'inbox';
  const labelOverrides = options.monitoredLabels ?? {};
  const syncedAt = new Date().toISOString();

  const seenEmails = new Set<string>();
  const snapshots: AccountSnapshot[] = [];

  for (let index = 0; index < maxSlots; index++) {
    const baseUrl = buildAtomFeedUrl(index, defaultLabel);
    let response: Response;
    try {
      response = await fetchFn(baseUrl, {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        cache: 'no-store',
        headers: {
          Accept: 'application/atom+xml, application/xml, text/xml;q=0.9',
        },
      });
    } catch {
      // Network offline or blocked request — stop probing further slots.
      break;
    }

    if (response.status === 401 || response.status === 403 || !response.ok) {
      break;
    }

    if (isRedirectedToSignInOrZero(response.url, index)) {
      break;
    }

    const xml = await response.text();
    const parsed = parseGmailAtomFeed(xml, index, defaultLabel, syncedAt);
    if (!parsed.ok) {
      // Typically an HTML sign-in interstitial or unexpected response.
      break;
    }

    const email = parsed.snapshot.account.email;
    if (seenEmails.has(email)) {
      // Google returned an already-seen session — no more distinct accounts.
      break;
    }
    seenEmails.add(email);

    // If the user configured a custom Gmail label specifically for this account,
    // fetch that label feed once we know the account email.
    const overrideLabel = labelOverrides[email]?.trim();
    if (overrideLabel && overrideLabel.toLowerCase() !== defaultLabel.toLowerCase()) {
      const labelUrl = buildAtomFeedUrl(index, overrideLabel);
      try {
        const labelResp = await fetchFn(labelUrl, {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store',
          headers: {
            Accept: 'application/atom+xml, application/xml, text/xml;q=0.9',
          },
        });
        if (labelResp.ok && !isRedirectedToSignInOrZero(labelResp.url, index)) {
          const labelXml = await labelResp.text();
          const labelParsed = parseGmailAtomFeed(labelXml, index, overrideLabel, syncedAt);
          if (labelParsed.ok && labelParsed.snapshot.account.email === email) {
            snapshots.push(labelParsed.snapshot);
            continue;
          }
        }
      } catch {
        // Gracefully fall back to the default feed snapshot if custom label fetch fails.
      }
      parsed.snapshot.account.error = `Unable to fetch label "${overrideLabel}" — showing "${defaultLabel}".`;
    }

    snapshots.push(parsed.snapshot);
  }

  const totalUnread = snapshots.reduce((sum, s) => sum + s.account.unreadCount, 0);

  return {
    accounts: snapshots,
    totalUnread,
    syncedAt,
    browser: detectBrowserKind(),
    extensionVersion: getExtensionVersion(),
    isFullSnapshot: true,
  };
}
