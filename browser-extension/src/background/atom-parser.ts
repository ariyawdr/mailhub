import {
  buildThreadUrl,
  extractActionLinks,
  extractOtpCode,
  pickAccountColor,
  type AccountInfo,
  type AccountSnapshot,
  type EmailMessage,
} from '@gmail-pulse/protocol';

/**
 * Pure, DOM-free Atom XML parser for Gmail `/mail/u/{i}/feed/atom` responses.
 * Works inside Chromium MV3 Service Workers where `DOMParser` is unavailable.
 */

const EMAIL_IN_TITLE_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function decodeXmlEntities(input: string): string {
  const withoutCdata = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return withoutCdata.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (full, entity: string) => {
      switch (entity) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        default:
          if (entity.startsWith('#x')) {
            const cp = Number.parseInt(entity.slice(2), 16);
            return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
          }
          if (entity.startsWith('#')) {
            const cp = Number.parseInt(entity.slice(1), 10);
            return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
          }
          return full;
      }
    },
  );
}

function extractTagContent(xml: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, 'i');
  const match = re.exec(xml);
  if (!match?.[1]) return '';
  return decodeXmlEntities(match[1]).trim();
}

function extractLinkHref(xml: string): string {
  const re = /<link\b([^>]*?)\/?>/i;
  const match = re.exec(xml);
  if (!match?.[1]) return '';
  const attrs = match[1];
  const hrefMatch = /\bhref=(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
  const raw = hrefMatch?.[1] ?? hrefMatch?.[2] ?? '';
  return decodeXmlEntities(raw).trim();
}

function extractAllBlocks(xml: string, tagName: string): string[] {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, 'gi');
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    if (match[1] !== undefined) {
      out.push(match[1]);
    }
  }
  return out;
}

function extractThreadId(href: string, entryId: string): string {
  if (href) {
    try {
      const url = new URL(href);
      const msgId = url.searchParams.get('message_id');
      if (msgId && /^[a-zA-Z0-9_-]+$/.test(msgId)) {
        return msgId;
      }
    } catch {
      const inlineMatch = /[?&]message_id=([a-zA-Z0-9_-]+)/.exec(href);
      if (inlineMatch?.[1]) return inlineMatch[1];
    }
  }
  // Atom entry id looks like `tag:gmail.google.com,2004:1823456789012345678`
  const tailMatch = /:([0-9]+)$/.exec(entryId);
  if (tailMatch?.[1]) {
    try {
      return BigInt(tailMatch[1]).toString(16);
    } catch {
      return tailMatch[1];
    }
  }
  return entryId.trim() || `msg_${Math.random().toString(36).slice(2, 10)}`;
}

function extractFeedHeaderXml(xml: string): string {
  const firstEntryIdx = xml.search(/<entry(?:\s|>)/i);
  if (firstEntryIdx === -1) return xml;
  return xml.slice(0, firstEntryIdx);
}

export interface ParsedAtomResult {
  ok: true;
  snapshot: AccountSnapshot;
}

export interface ParsedAtomError {
  ok: false;
  reason: 'not_atom_xml' | 'missing_email';
}

export function parseGmailAtomFeed(
  xml: string,
  accountIndex: number,
  label = 'inbox',
  syncedAt = new Date().toISOString(),
): ParsedAtomResult | ParsedAtomError {
  if (!/<feed\b/i.test(xml)) {
    return { ok: false, reason: 'not_atom_xml' };
  }

  const headerXml = extractFeedHeaderXml(xml);
  const title = extractTagContent(headerXml, 'title');
  const emailMatch = EMAIL_IN_TITLE_RE.exec(title);
  if (!emailMatch?.[0]) {
    return { ok: false, reason: 'missing_email' };
  }

  const accountEmail = emailMatch[0].toLowerCase();
  const displayName = accountEmail.split('@')[0] ?? accountEmail;
  const rawFullcount = extractTagContent(headerXml, 'fullcount');
  const parsedCount = Number.parseInt(rawFullcount, 10);

  const entryBlocks = extractAllBlocks(xml, 'entry');
  const messages: EmailMessage[] = entryBlocks.map((entryXml) => {
    const rawId = extractTagContent(entryXml, 'id');
    const subject = extractTagContent(entryXml, 'title') || '(No subject)';
    const snippet = extractTagContent(entryXml, 'summary');
    const issued = extractTagContent(entryXml, 'issued');
    const modified = extractTagContent(entryXml, 'modified');
    const linkHref = extractLinkHref(entryXml);
    const authorXml = extractTagContent(entryXml, 'author');
    const authorName = extractTagContent(authorXml, 'name') || extractTagContent(authorXml, 'email') || 'Unknown';
    const authorEmail = extractTagContent(authorXml, 'email').toLowerCase();

    const threadId = extractThreadId(linkHref, rawId);
    const receivedAt = issued || modified || syncedAt;
    const otpCode = extractOtpCode(subject, snippet);
    const actionLinks = extractActionLinks(subject, snippet);

    return {
      id: `${accountEmail}:${threadId}`,
      threadId,
      accountEmail,
      accountIndex,
      label,
      author: {
        name: authorName,
        email: authorEmail,
      },
      subject,
      snippet,
      receivedAt,
      threadUrl: buildThreadUrl(accountIndex, threadId, label),
      isUnread: true,
      ...(otpCode ? { otpCode } : {}),
      ...(actionLinks.length > 0 ? { actionLinks } : {}),
    };
  });

  const unreadCount = Number.isFinite(parsedCount) && parsedCount >= 0 ? parsedCount : messages.length;

  const account: AccountInfo = {
    email: accountEmail,
    displayName,
    index: accountIndex,
    unreadCount,
    label,
    color: pickAccountColor(accountEmail, accountIndex),
    source: 'browser_bridge',
    lastSyncedAt: syncedAt,
  };

  return {
    ok: true,
    snapshot: { account, messages },
  };
}
