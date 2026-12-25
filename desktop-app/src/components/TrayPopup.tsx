import { useMemo, useState } from 'react';
import { formatLocalizedNumber, t } from '../i18n';
import type {
  ConnectionInfo,
  DndConfig,
  EmailActionKind,
  EmailMessage,
  LanguageCode,
} from '../types';
import { AccountPills, type DisplayAccount } from './AccountPills';
import { ConnectionBar } from './ConnectionBar';
import { DndMenu } from './DndMenu';
import { EmailList } from './EmailList';
import { EmailPreview } from './EmailPreview';
import { EmptyState } from './EmptyState';
import { FirstRunStepper, type StepItem } from './farsify/FarsifyStepper';
import { MaterialIcon } from './MaterialIcon';

interface TrayPopupProps {
  accounts: DisplayAccount[];
  totalUnread: number;
  connection: ConnectionInfo;
  isSyncing: boolean;
  dnd: DndConfig;
  dndActive: boolean;
  notice: string | null;
  micaEnabled: boolean;
  lang: LanguageCode;
  onRefresh: () => void;
  onDndChange: (next: DndConfig) => void;
  onAction: (action: EmailActionKind, msg: EmailMessage) => void;
  onReply: (msg: EmailMessage, body: string) => Promise<boolean>;
  onMinimize: () => void;
  onOpenSettings: () => void;
  onPopOut: () => void;
  onOpenSetup: () => void;
}

const ONBOARDING_KEY = 'mailhub-desktop-onboarding-v1';

export function TrayPopup({
  accounts,
  totalUnread,
  connection,
  isSyncing,
  dnd,
  dndActive,
  notice,
  micaEnabled,
  lang,
  onRefresh,
  onDndChange,
  onAction,
  onReply,
  onMinimize,
  onOpenSettings,
  onPopOut,
  onOpenSetup,
}: TrayPopupProps) {
  const [selectedAccount, setSelectedAccount] = useState<string>('__all__');
  const [previewMsgId, setPreviewMsgId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARDING_KEY) !== 'done';
    } catch {
      return true;
    }
  });

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARDING_KEY, 'done');
    } catch {
      // Ignore storage errors.
    }
  };

  const onboardingSteps: StepItem[] = useMemo(
    () =>
      lang === 'fa'
        ? [
            {
              title: '۱. افزونه مرورگر را نصب کنید',
              description:
                'برای شناسایی خودکار حساب‌های جیمیل باز در Chrome، Edge، Brave یا Firefox، افزونه همراه MailHub را از بخش راهنما بارگذاری کنید.',
              actionLabel: 'باز کردن راهنمای اتصال',
              onAction: onOpenSetup,
            },
            {
              title: '۲. توکن جفت‌سازی را بچسبانید',
              description:
                'از تنظیمات ← مرورگر و جفت‌سازی، توکن محلی را کپی کنید و داخل پاپ‌آپ افزونه مرورگر بزنید تا اتصال برقرار شود.',
              actionLabel: 'باز کردن تنظیمات',
              onAction: onOpenSettings,
            },
            {
              title: '۳. آماده استفاده و دریافت اعلان',
              description:
                'از اینجا کدهای ورود و لینک‌ها را با یک کلیک کپی کنید، سریع پاسخ دهید و حتی پس از بستن پنجره از سینی سیستم اعلان بگیرید.',
            },
          ]
        : [
            {
              title: '1. Load the browser companion',
              description:
                'Open the Setup guide to load the lightweight MailHub extension in Chrome, Edge, Brave, or Firefox.',
              actionLabel: 'Open setup guide',
              onAction: onOpenSetup,
            },
            {
              title: '2. Paste your pairing token',
              description:
                'Copy the local token from Settings → Browser & Pairing and paste it into the extension popup to link your accounts.',
              actionLabel: 'Open settings',
              onAction: onOpenSettings,
            },
            {
              title: '3. Copy codes & stay notified',
              description:
                'Use 1-click OTP/link copy, reply inline, and close the window anytime to keep MailHub monitoring in the system tray.',
            },
          ],
    [lang, onOpenSetup, onOpenSettings],
  );

  const accountColors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const snap of accounts) {
      map[snap.account.email.toLowerCase()] = snap.account.color ?? '#1E5F7A';
    }
    return map;
  }, [accounts]);

  const allEnabledMessages = useMemo(
    () => accounts.filter((a) => a.enabled).flatMap((a) => a.messages),
    [accounts],
  );

  // Derive previewMsg live from state so newly sent replies immediately render inside the open thread.
  const previewMsg = useMemo(
    () => (previewMsgId ? allEnabledMessages.find((m) => m.id === previewMsgId) ?? null : null),
    [previewMsgId, allEnabledMessages],
  );

  const visibleMessages = useMemo(() => {
    const enabled = accounts.filter((a) => a.enabled);
    const list =
      selectedAccount === '__all__'
        ? enabled.flatMap((a) => a.messages)
        : enabled.find((a) => a.account.email === selectedAccount)?.messages ?? [];

    const q = query.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (m) =>
            m.subject.toLowerCase().includes(q) ||
            m.snippet.toLowerCase().includes(q) ||
            m.author.name.toLowerCase().includes(q) ||
            m.author.email.toLowerCase().includes(q) ||
            (m.otpCode?.includes(q) ?? false),
        )
      : list;

    return [...filtered].sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
  }, [accounts, selectedAccount, query]);

  const handleAction = (action: EmailActionKind, msg: EmailMessage) => {
    onAction(action, msg);
    if (action !== 'open_thread' && previewMsgId === msg.id) {
      setPreviewMsgId(null);
    }
  };

  return (
    <div
      className={`flex h-[610px] w-[430px] max-w-full flex-col overflow-hidden rounded-2xl border border-[var(--gp-border-strong)] shadow-[var(--gp-shadow-popup)] ${
        micaEnabled ? 'gp-mica-panel' : 'gp-solid-panel'
      }`}
    >
      {/* Top Window Header */}
      <header className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3" data-tauri-drag-region>
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/favicon.png"
            alt={t(lang, 'appName')}
            className="h-8 w-8 shrink-0 rounded-lg border border-[var(--gp-border)] bg-white object-cover"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="m-0 truncate text-sm font-semibold tracking-tight text-[var(--gp-text)]">
                {t(lang, 'appName')}
              </h1>
              {totalUnread > 0 && (
                <span className="gp-tabular rounded-full bg-[var(--gp-accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--gp-accent)]">
                  {formatLocalizedNumber(totalUnread, lang)}
                </span>
              )}
            </div>
            <p className="m-0 truncate text-[11px] text-[var(--gp-text-muted)]">
              {dndActive ? t(lang, 'dndActive') : t(lang, 'unifiedInboxLabel')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onRefresh}
            aria-label={t(lang, 'refresh')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer transition"
          >
            <MaterialIcon
              name="refresh"
              size={19}
              className={isSyncing ? 'gp-spin text-[var(--gp-accent)]' : ''}
            />
          </button>

          <DndMenu dnd={dnd} dndActive={dndActive} lang={lang} onChange={onDndChange} />

          <button
            type="button"
            onClick={onPopOut}
            aria-label={t(lang, 'popOut')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer transition"
          >
            <MaterialIcon name="open_in_new" size={18} />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t(lang, 'settings')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer transition"
          >
            <MaterialIcon name="settings" size={19} />
          </button>

          <button
            type="button"
            onClick={onMinimize}
            aria-label={t(lang, 'minimizeToTray')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer transition"
          >
            <MaterialIcon name="minimize" size={19} />
          </button>
        </div>
      </header>

      {/* Account Switcher Tabs & Search */}
      {!previewMsg && (
        <>
          <AccountPills
            accounts={accounts}
            selectedEmail={selectedAccount}
            totalUnread={totalUnread}
            lang={lang}
            onSelect={(email) => {
              setSelectedAccount(email);
              setPreviewMsgId(null);
            }}
          />

          {accounts.some((a) => a.enabled && a.messages.length > 0) && (
            <div className="border-b border-[var(--gp-border)] px-3 py-2">
              <div className="relative flex items-center">
                <MaterialIcon
                  name="search"
                  size={16}
                  className="pointer-events-none absolute start-2.5 text-[var(--gp-text-muted)]"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(lang, 'searchPlaceholder')}
                  aria-label={t(lang, 'searchPlaceholder')}
                  className="w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] py-1.5 pe-3 ps-8 text-xs text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)]"
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Non-intrusive live notice banner */}
      {notice && (
        <div
          role="status"
          className="border-b border-[var(--gp-border)] bg-[var(--gp-accent-soft)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--gp-accent)]"
        >
          {notice}
        </div>
      )}

      {/* First-run step-by-step onboarding (Farsify Stepper pattern) */}
      {!previewMsg && showOnboarding && (
        <div className="pt-2">
          <FirstRunStepper
            steps={onboardingSteps}
            lang={lang}
            onFinish={dismissOnboarding}
            onDismiss={dismissOnboarding}
          />
        </div>
      )}

      {/* Main Content */}
      <main className="gp-scroller min-h-0 flex-1 overflow-y-auto">
        {previewMsg ? (
          <EmailPreview
            message={previewMsg}
            badgeColor={accountColors[previewMsg.accountEmail.toLowerCase()] ?? '#1E5F7A'}
            lang={lang}
            onBack={() => setPreviewMsgId(null)}
            onAction={handleAction}
            onReply={onReply}
          />
        ) : !connection.connected && accounts.length === 0 ? (
          <EmptyState mode="offline" lang={lang} onOpenSetup={onOpenSetup} />
        ) : visibleMessages.length === 0 ? (
          <EmptyState mode="caught_up" lang={lang} />
        ) : (
          <EmailList
            messages={visibleMessages}
            accountColors={accountColors}
            showAccountTag={selectedAccount === '__all__'}
            lang={lang}
            onSelectMessage={(msg) => setPreviewMsgId(msg.id)}
            onAction={handleAction}
          />
        )}
      </main>

      <ConnectionBar connection={connection} lang={lang} onOpenSetup={onOpenSetup} />
    </div>
  );
}
