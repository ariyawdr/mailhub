/**
 * Smart verification / OTP code and action-link extractor supporting
 * English, Persian, Arabic, and mixed emails.
 * Strictly allows only http:// and https:// URLs and avoids false positives
 * such as calendar years, currency amounts, or percentages.
 */

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function normalizeDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

const CONTEXT_KEYWORD_RE =
  /\b(code|otp|pin|passcode|token|verify|verification|security|login|log[- ]?in|sign[- ]?in|sign[- ]?up|register|activate|activation|two[- ]?factor|2fa|one[- ]?time|auth(?:entication)?|confirm(?:ation)?)\b|(?:کد\s*تأیید|کد\s*تایید|کد\s*ورود|کد\s*ثبت[\s‌]*نام|کد\s*فعال[\s‌]*سازی|کد\s*امنیتی|رمز\s*یک[\s‌]*بار\s*مصرف|کد|رمز\s*التحقق|كود\s*التحقق|رمز\s*الدخول)/i;

const KEYWORD_FOLLOWED_BY_CODE_RE =
  /(?:code|otp|pin|passcode|verification(?:\s+code)?|security\s+code|activation\s+code|sign[- ]?up\s+code|one[- ]?time(?:\s+(?:password|code))?|کد\s*تأیید|کد\s*تایید|کد\s*ورود|کد\s*ثبت[\s‌]*نام|کد\s*فعال[\s‌]*سازی|کد\s*امنیتی|رمز\s*یک[\s‌]*بار\s*مصرف|رمز\s*التحقق|كود\s*التحقق|رمز\s*الدخول)(?:\s+(?:is|was|:|-|–|—|برای\s+ورود|برای\s+ثبت[\s‌]*نام|شما))*\s*[:=\-–—]?\s*(?:is\s+)?([A-Z]-\d{4,8}|\d{3}[-\s]\d{3}|\d{4,8})\b/i;

const CODE_FOLLOWED_BY_KEYWORD_RE =
  /\b([A-Z]-\d{4,8}|\d{3}[-\s]\d{3}|\d{4,8})\s+(?:is your|is the|verification|security|activation|one[- ]?time|login|sign[- ]?in|sign[- ]?up|otp|کد\s*تایید|کد\s*تأیید|کد\s*ورود|کد\s*ثبت[\s‌]*نام|رمز\s*التحقق|كود\s*التحقق)\b/i;

const STANDALONE_CODE_RE = /\b(G-\d{6}|\d{3}-\d{3}|\d{4,8})\b/g;

function looksLikeYearOrFalsePositive(raw: string, fullText: string, index: number): boolean {
  const digitsOnly = raw.replace(/[\s-]/g, '');
  if (/^(19\d\d|20[0-3]\d)$/.test(digitsOnly)) {
    return true;
  }
  const before = fullText.slice(Math.max(0, index - 4), index);
  if (/[$€£¥]\s*$/.test(before) || (/\d:\s*$/.test(before))) {
    return true;
  }
  const after = fullText.slice(index + raw.length, index + raw.length + 3);
  if (/^(?:%|\.\d{2})/.test(after)) {
    return true;
  }
  return false;
}

export function extractOtpCode(subject: string, snippet: string, body = ''): string | undefined {
  const combined = normalizeDigits(`${subject} — ${snippet} ${body}`);
  if (!CONTEXT_KEYWORD_RE.test(combined)) {
    return undefined;
  }

  const afterMatch = KEYWORD_FOLLOWED_BY_CODE_RE.exec(combined);
  if (afterMatch?.[1]) {
    return afterMatch[1].replace(/\s+/g, '');
  }

  const beforeMatch = CODE_FOLLOWED_BY_KEYWORD_RE.exec(combined);
  if (beforeMatch?.[1]) {
    return beforeMatch[1].replace(/\s+/g, '');
  }

  STANDALONE_CODE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STANDALONE_CODE_RE.exec(combined)) !== null) {
    const candidate = match[1];
    if (!candidate) continue;
    if (!looksLikeYearOrFalsePositive(candidate, combined, match.index)) {
      return candidate;
    }
  }

  return undefined;
}

export type ActionLinkKind = 'login' | 'verify' | 'signup' | 'reset' | 'general';

export interface ExtractedActionLink {
  url: string;
  kind: ActionLinkKind;
  domain: string;
}

const RAW_URL_RE = /https?:\/\/[^\s<>"'()\[\]{}]+/gi;

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?،؛»›"'`]+$/u, '');
}

function classifyActionLink(url: URL, context: string): ActionLinkKind {
  const hay = `${url.pathname}${url.search}`.toLowerCase();
  const ctx = context.toLowerCase();

  if (/(reset|recover|password|forgot|بازیابی|تغییر\s*رمز|استعادة)/.test(hay)) {
    return 'reset';
  }
  if (/(magic|login|log-in|signin|sign-in|sso|oauth|callback|ورود|دخول)/.test(hay)) {
    return 'login';
  }
  if (/(signup|sign-up|register|invite|onboard|join|ثبت[\s‌]*نام|التسجيل)/.test(hay)) {
    return 'signup';
  }
  if (/(verify|confirm|activate|activation|validate|token|otp|auth|تایید|تأیید|فعال[\s‌]*سازی|تفعيل|تأكيد)/.test(hay)) {
    return 'verify';
  }
  if (/(ورود|login|sign[- ]?in|magic)/.test(ctx)) {
    return 'login';
  }
  if (/(ثبت[\s‌]*نام|signup|register|activate)/.test(ctx)) {
    return 'signup';
  }
  if (/(تایید|تأیید|verify|confirm)/.test(ctx)) {
    return 'verify';
  }
  return 'general';
}

const PRIORITY_ORDER: Record<ActionLinkKind, number> = {
  login: 0,
  verify: 1,
  signup: 2,
  reset: 3,
  general: 4,
};

/**
 * Extracts and prioritizes safe HTTP/HTTPS links from email subject, snippet, and body.
 * Login, verification, signup, and reset links are ranked first so the UI can surface
 * 1-click Copy Link buttons directly in the inbox list without opening the message.
 */
export function extractActionLinks(
  subject: string,
  snippet: string,
  body = '',
): ExtractedActionLink[] {
  const source = `${subject}\n${snippet}\n${body}`;
  const seen = new Set<string>();
  const found: ExtractedActionLink[] = [];

  RAW_URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = RAW_URL_RE.exec(source)) !== null) {
    const cleaned = stripTrailingPunctuation(match[0]);
    if (!cleaned || seen.has(cleaned)) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      // Ignore Gmail internal Atom URLs themselves
      if (parsed.hostname === 'mail.google.com' && /\/feed\/atom/i.test(parsed.pathname)) continue;
      seen.add(parsed.toString());
      // Only inspect the short cue immediately before this URL (not subject/other links)
      const rawBefore = source.slice(Math.max(0, match.index - 28), match.index);
      const lastBoundary = Math.max(
        rawBefore.lastIndexOf(','),
        rawBefore.lastIndexOf(';'),
        rawBefore.lastIndexOf('\n'),
        rawBefore.lastIndexOf('،'),
        rawBefore.lastIndexOf('http'),
      );
      const immediateBefore = lastBoundary >= 0 ? rawBefore.slice(lastBoundary + 1) : rawBefore;
      found.push({
        url: parsed.toString(),
        kind: classifyActionLink(parsed, immediateBefore),
        domain: parsed.hostname.replace(/^www\./, ''),
      });
    } catch {
      // Ignore malformed URLs safely.
    }
  }

  return found.sort((a, b) => PRIORITY_ORDER[a.kind] - PRIORITY_ORDER[b.kind]);
}
