import { detectBrowserKind, getExtApi } from '../background/browser-info.js';
import type { BridgeRuntimeStatus, ExtensionSettings } from '../background/storage.js';

type Lang = 'fa' | 'en';

interface PopupStateResponse {
  ok: boolean;
  settings?: ExtensionSettings;
  status?: BridgeRuntimeStatus;
  error?: string;
}

const LANG_KEY = 'mailhub_ext_lang';
const ONBOARDING_KEY = 'mailhub_ext_onboarding_done';

const COPY = {
  fa: {
    brandTitle: 'مدیریت یکپارچه ایمیل‌ها',
    browserSub: (name: string) =>
      name ? `افزونه همگام‌ساز ${name}` : 'افزونه همگام‌ساز مرورگر',
    toggleBtn: 'EN',
    connected: 'متصل',
    connecting: 'در حال اتصال',
    disconnected: 'آفلاین',
    auth_error: 'خطای توکن',
    onboardingTitle: 'راه‌اندازی سریع در ۳ مرحله',
    onboardingSub: 'برای اتصال خودکار به برنامه ویندوز',
    dismiss: 'متوجه شدم',
    showGuide: 'راهنما',
    step1: 'در همین مرورگر وارد حساب‌های جیمیل یا ایمیل کاری خود شوید.',
    step2: 'برنامه MailHub ویندوز را باز کنید و از بخش «راهنمای اتصال»، توکن جفت‌سازی را کپی کنید.',
    step3: 'توکن را در کادر پایین وارد کرده و دکمه «ذخیره و اتصال» را بزنید.',
    accountsHeading: 'حساب‌های شناسایی‌شده',
    syncNow: 'بروزرسانی',
    syncing: 'در حال بررسی…',
    noAccounts: 'هنوز هیچ نشست فعال جیمیل شناسایی نشده است.',
    lastSync: (time: string) => `آخرین همگام‌سازی: ${time}`,
    lastSyncEmpty: 'آخرین همگام‌سازی: —',
    bridgeHeading: 'اتصال به برنامه ویندوز',
    portLabel: 'پورت محلی',
    intervalLabel: 'بازه بررسی (ثانیه)',
    defaultLabel: 'برچسب پیش‌فرض',
    tokenLabel: 'توکن جفت‌سازی',
    tokenPlaceholder: 'توکن برنامه دسکتاپ را اینجا قرار دهید',
    saveConnect: 'ذخیره و اتصال',
    disconnect: 'قطع اتصال',
    footerHtml: 'دسترسی محدود به mail.google.com · ارتباط فقط روی 127.0.0.1',
  },
  en: {
    brandTitle: 'MailHub Companion',
    browserSub: (name: string) => (name ? `${name} Companion` : 'Browser Companion'),
    toggleBtn: 'FA',
    connected: 'Connected',
    connecting: 'Connecting',
    disconnected: 'Offline',
    auth_error: 'Token Error',
    onboardingTitle: 'Quick 3-step setup',
    onboardingSub: 'Link this browser to MailHub Desktop',
    dismiss: 'Got it',
    showGuide: 'Guide',
    step1: 'Sign into your Gmail or Workspace accounts inside this browser.',
    step2: 'Open MailHub on Windows, open Connect Guide, and copy your pairing token.',
    step3: 'Paste the token below and press Save & Connect.',
    accountsHeading: 'Detected Accounts',
    syncNow: 'Sync now',
    syncing: 'Syncing…',
    noAccounts: 'No signed-in Gmail sessions detected yet.',
    lastSync: (time: string) => `Last sync: ${time}`,
    lastSyncEmpty: 'Last sync: —',
    bridgeHeading: 'Desktop Bridge Pairing',
    portLabel: 'Local Port',
    intervalLabel: 'Poll (sec)',
    defaultLabel: 'Default Feed Label',
    tokenLabel: 'Pairing Token',
    tokenPlaceholder: 'Paste token from MailHub Desktop',
    saveConnect: 'Save & Connect',
    disconnect: 'Disconnect',
    footerHtml: 'Scoped to mail.google.com · Localhost 127.0.0.1 only',
  },
} as const;

let currentLang: Lang = 'fa';
let currentBrowserName = '';
let lastStatus: BridgeRuntimeStatus | null = null;
let onboardingDismissed = false;
let hasToken = false;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing DOM element #${id}`);
  return node as T;
}

function updateOnboardingVisibility(): void {
  const card = el<HTMLElement>('onboarding-card');
  const shouldShow = !onboardingDismissed || (!hasToken && lastStatus?.connectionState !== 'connected');
  card.hidden = !shouldShow;

  const accountsDetected = (lastStatus?.accounts.length ?? 0) > 0;
  const connected = lastStatus?.connectionState === 'connected';
  const step1 = card.querySelector('[data-step="1"]');
  const step2 = card.querySelector('[data-step="2"]');
  const step3 = card.querySelector('[data-step="3"]');
  step1?.setAttribute('data-done', String(accountsDetected));
  step2?.setAttribute('data-done', String(hasToken));
  step3?.setAttribute('data-done', String(connected));
}

function applyLanguage(lang: Lang): void {
  currentLang = lang;
  const t = COPY[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';

  el('brand-title').textContent = t.brandTitle;
  el('browser-label').textContent = t.browserSub(currentBrowserName);
  el('lang-btn').textContent = t.toggleBtn;
  el('onboarding-title').textContent = t.onboardingTitle;
  el('onboarding-sub').textContent = t.onboardingSub;
  el('onboarding-dismiss').textContent = t.dismiss;
  el('show-guide-btn').textContent = t.showGuide;
  el('step-1-text').textContent = t.step1;
  el('step-2-text').textContent = t.step2;
  el('step-3-text').textContent = t.step3;
  el('accounts-heading').textContent = t.accountsHeading;
  el<HTMLButtonElement>('sync-btn').textContent = t.syncNow;
  el('bridge-heading').textContent = t.bridgeHeading;
  el('port-label').textContent = t.portLabel;
  el('interval-label').textContent = t.intervalLabel;
  el('default-label-caption').textContent = t.defaultLabel;
  el('token-label').textContent = t.tokenLabel;
  el<HTMLInputElement>('pairing-token').placeholder = t.tokenPlaceholder;
  el('connect-btn').textContent = t.saveConnect;
  el('disconnect-btn').textContent = t.disconnect;
  el('footer-note').textContent = t.footerHtml;

  if (lastStatus) renderStatus(lastStatus);
}

function renderStatus(status: BridgeRuntimeStatus): void {
  lastStatus = status;
  const t = COPY[currentLang];
  const pill = el<HTMLSpanElement>('status-pill');
  const statusText = el<HTMLSpanElement>('status-text');
  const errorBox = el<HTMLParagraphElement>('error-box');
  const lastSync = el<HTMLParagraphElement>('last-sync');
  const list = el<HTMLDivElement>('accounts-list');

  pill.dataset['state'] = status.connectionState;
  statusText.textContent = t[status.connectionState];

  if (status.lastError) {
    errorBox.hidden = false;
    errorBox.textContent = status.lastError;
  } else {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  lastSync.textContent = status.lastSyncedAt
    ? t.lastSync(new Date(status.lastSyncedAt).toLocaleTimeString(currentLang === 'fa' ? 'fa-IR' : 'en-US'))
    : t.lastSyncEmpty;

  list.replaceChildren();
  if (status.accounts.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = t.noAccounts;
    list.append(empty);
  } else {
    for (const account of status.accounts) {
      const row = document.createElement('div');
      row.className = 'account-row';

      const meta = document.createElement('div');
      meta.className = 'account-meta';

      const dot = document.createElement('span');
      dot.className = 'account-dot';
      dot.style.backgroundColor = account.color ?? '#1E5F7A';
      dot.setAttribute('aria-hidden', 'true');

      const email = document.createElement('span');
      email.className = 'account-email';
      email.textContent = `${account.email} (u/${account.index})`;

      meta.append(dot, email);

      const badge = document.createElement('span');
      badge.className = 'account-badge';
      badge.textContent = String(account.unreadCount);

      row.append(meta, badge);
      list.append(row);
    }
  }

  updateOnboardingVisibility();
}

async function init(): Promise<void> {
  const api = getExtApi();
  const browser = detectBrowserKind();
  currentBrowserName =
    browser === 'unknown' ? '' : `${browser.charAt(0).toUpperCase()}${browser.slice(1)}`;

  const prefs = await api.storage.local.get([LANG_KEY, ONBOARDING_KEY]);
  if (prefs[LANG_KEY] === 'en' || prefs[LANG_KEY] === 'fa') {
    currentLang = prefs[LANG_KEY] as Lang;
  }
  onboardingDismissed = prefs[ONBOARDING_KEY] === true;

  const portInput = el<HTMLInputElement>('bridge-port');
  const intervalInput = el<HTMLInputElement>('poll-interval');
  const labelInput = el<HTMLInputElement>('default-label');
  const tokenInput = el<HTMLInputElement>('pairing-token');
  const form = el<HTMLFormElement>('pairing-form');
  const syncBtn = el<HTMLButtonElement>('sync-btn');
  const disconnectBtn = el<HTMLButtonElement>('disconnect-btn');
  const langBtn = el<HTMLButtonElement>('lang-btn');
  const dismissBtn = el<HTMLButtonElement>('onboarding-dismiss');
  const showGuideBtn = el<HTMLButtonElement>('show-guide-btn');

  applyLanguage(currentLang);

  const response = (await api.runtime.sendMessage({ type: 'POPUP_GET_STATE' })) as PopupStateResponse;
  if (response?.ok) {
    if (response.settings) {
      portInput.value = String(response.settings.bridgePort);
      intervalInput.value = String(response.settings.pollIntervalSeconds);
      labelInput.value = response.settings.defaultLabel;
      tokenInput.value = response.settings.pairingToken;
      hasToken = response.settings.pairingToken.trim().length > 0;
    }
    if (response.status) {
      renderStatus(response.status);
    } else {
      updateOnboardingVisibility();
    }
  }

  tokenInput.addEventListener('input', () => {
    hasToken = tokenInput.value.trim().length > 0;
    updateOnboardingVisibility();
  });

  langBtn.addEventListener('click', () => {
    const next: Lang = currentLang === 'fa' ? 'en' : 'fa';
    applyLanguage(next);
    void api.storage.local.set({ [LANG_KEY]: next });
  });

  dismissBtn.addEventListener('click', () => {
    onboardingDismissed = true;
    el<HTMLElement>('onboarding-card').hidden = true;
    void api.storage.local.set({ [ONBOARDING_KEY]: true });
  });

  showGuideBtn.addEventListener('click', () => {
    onboardingDismissed = false;
    el<HTMLElement>('onboarding-card').hidden = false;
    updateOnboardingVisibility();
    void api.storage.local.set({ [ONBOARDING_KEY]: false });
  });

  api.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const statusChange = changes['gp_status'];
    if (statusChange?.newValue) {
      renderStatus(statusChange.newValue as BridgeRuntimeStatus);
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void (async () => {
      const port = Number.parseInt(portInput.value, 10);
      const pollIntervalSeconds = Math.max(30, Number.parseInt(intervalInput.value, 10) || 30);
      const pairingToken = tokenInput.value.trim();
      hasToken = pairingToken.length > 0;
      const res = (await api.runtime.sendMessage({
        type: 'POPUP_SAVE_AND_CONNECT',
        settings: {
          bridgePort: Number.isFinite(port) ? port : 48921,
          pollIntervalSeconds,
          defaultLabel: labelInput.value.trim() || 'inbox',
          pairingToken,
          autoReconnect: true,
        },
      })) as PopupStateResponse;
      if (res?.status) {
        renderStatus(res.status);
      }
    })();
  });

  syncBtn.addEventListener('click', () => {
    syncBtn.disabled = true;
    syncBtn.textContent = COPY[currentLang].syncing;
    void (async () => {
      try {
        const res = (await api.runtime.sendMessage({ type: 'POPUP_SYNC_NOW' })) as PopupStateResponse;
        if (res?.status) renderStatus(res.status);
      } finally {
        syncBtn.disabled = false;
        syncBtn.textContent = COPY[currentLang].syncNow;
      }
    })();
  });

  disconnectBtn.addEventListener('click', () => {
    void (async () => {
      const res = (await api.runtime.sendMessage({ type: 'POPUP_DISCONNECT' })) as PopupStateResponse;
      if (res?.status) renderStatus(res.status);
    })();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  void init();
});
