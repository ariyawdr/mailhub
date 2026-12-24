import type { LanguageCode } from '../types';
import { en, type TranslationKey } from './en';
import { fa } from './fa';

const dicts: Record<LanguageCode, Record<TranslationKey, string>> = { fa, en };

export function isRtlLanguage(lang: LanguageCode): boolean {
  return lang === 'fa';
}

export function t(
  lang: LanguageCode,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  let str = dicts[lang]?.[key] ?? en[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(`{${k}}`, String(v));
    }
  }
  return str;
}

export function formatLocalizedNumber(num: number, lang: LanguageCode): string {
  try {
    return new Intl.NumberFormat(lang === 'fa' ? 'fa-IR' : 'en-US').format(num);
  } catch {
    return String(num);
  }
}

export function formatRelativeTime(iso: string, lang: LanguageCode, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.round((ts - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) {
    return t(lang, 'justNow');
  }

  try {
    const rtf = new Intl.RelativeTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-US', {
      numeric: 'auto',
      style: 'short',
    });
    if (absSec < 3600) {
      return rtf.format(Math.round(diffSec / 60), 'minute');
    }
    if (absSec < 86400) {
      return rtf.format(Math.round(diffSec / 3600), 'hour');
    }
    return rtf.format(Math.round(diffSec / 86400), 'day');
  } catch {
    const mins = Math.max(1, Math.round(absSec / 60));
    return `${mins}m`;
  }
}

export function applyLanguageToDocument(lang: LanguageCode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  try {
    localStorage.setItem('gp-lang', lang);
  } catch {
    // Ignore storage errors.
  }
}

export function applyThemeToDocument(theme: 'system' | 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = theme === 'system' ? 'light dark' : theme;
  if (meta) {
    meta.content = content;
  }
  try {
    if (theme === 'system') {
      localStorage.removeItem('gp-color-scheme');
    } else {
      localStorage.setItem('gp-color-scheme', theme);
    }
  } catch {
    // Ignore storage errors.
  }
}

export type { TranslationKey };
