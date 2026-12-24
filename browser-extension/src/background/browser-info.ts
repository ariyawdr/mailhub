import type { BrowserKind } from '@gmail-pulse/protocol';

/**
 * Returns the WebExtension API namespace, supporting both Chromium (`chrome`)
 * and Firefox (`browser` or `chrome`).
 */
export function getExtApi(): typeof chrome {
  const g = globalThis as typeof globalThis & {
    browser?: typeof chrome;
    chrome?: typeof chrome;
  };
  if (g.chrome) return g.chrome;
  if (g.browser) return g.browser;
  throw new Error('WebExtension API namespace (chrome/browser) is unavailable');
}

export function detectBrowserKind(): BrowserKind {
  const ua = (globalThis.navigator?.userAgent ?? '').toLowerCase();
  // Brave exposes navigator.brave in window contexts; UA check handles SW fallback.
  const nav = globalThis.navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } };
  if (nav?.brave) return 'brave';
  if (ua.includes('firefox/')) return 'firefox';
  if (ua.includes('edg/')) return 'edge';
  if (ua.includes('brave/')) return 'brave';
  if (ua.includes('chrome/')) return 'chrome';
  return 'unknown';
}

export function getExtensionVersion(): string {
  try {
    return getExtApi().runtime.getManifest().version ?? '1.0.0';
  } catch {
    return '1.0.0';
  }
}
