import { useRef } from 'react';
import { formatLocalizedNumber, isRtlLanguage, t } from '../i18n';
import type { AccountSnapshot, LanguageCode } from '../types';
import { MaterialIcon } from './MaterialIcon';

export interface DisplayAccount extends AccountSnapshot {
  enabled: boolean;
}

interface AccountPillsProps {
  accounts: DisplayAccount[];
  selectedEmail: string;
  totalUnread: number;
  lang: LanguageCode;
  onSelect: (email: string) => void;
}

export function AccountPills({
  accounts,
  selectedEmail,
  totalUnread,
  lang,
  onSelect,
}: AccountPillsProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const enabledAccounts = accounts.filter((a) => a.enabled);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
    );
    if (buttons.length === 0) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (idx === -1) return;

    const isRtl = isRtlLanguage(lang);
    let nextIdx = idx;
    if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = buttons.length - 1;
    else if (e.key === (isRtl ? 'ArrowLeft' : 'ArrowRight')) {
      nextIdx = (idx + 1) % buttons.length;
    } else if (e.key === (isRtl ? 'ArrowRight' : 'ArrowLeft')) {
      nextIdx = (idx - 1 + buttons.length) % buttons.length;
    }

    e.preventDefault();
    const target = buttons[nextIdx];
    target?.focus();
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    target?.click();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={t(lang, 'unifiedInboxLabel')}
      onKeyDown={handleKeyDown}
      className="gp-tab-scroller flex items-center gap-1 border-b border-[var(--gp-border)] px-3 pt-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedEmail === '__all__'}
        onClick={() => onSelect('__all__')}
        className={`gp-tab inline-flex min-h-9 items-center gap-1.5 rounded-t-md px-2.5 pb-2 pt-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition ${
          selectedEmail === '__all__'
            ? 'text-[var(--gp-accent)]'
            : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)]'
        }`}
      >
        <MaterialIcon name="inbox" size={16} />
        <span>{t(lang, 'unifiedInbox')}</span>
        <span className="gp-tabular rounded-full bg-[var(--gp-surface-hover)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--gp-text)]">
          {formatLocalizedNumber(totalUnread, lang)}
        </span>
      </button>

      {enabledAccounts.map(({ account }) => {
        const active = selectedEmail === account.email;
        const parenMatch = /\(([^)]+)\)/.exec(account.displayName);
        const firstWord = account.displayName.split(' ')[0] || '';
        const hasDuplicateFirstWord =
          firstWord !== '' &&
          enabledAccounts.filter(
            (other) => (other.account.displayName.split(' ')[0] || '') === firstWord,
          ).length > 1;
        const shortLabel = hasDuplicateFirstWord
          ? (parenMatch?.[1] ?? account.email.split('@')[0] ?? account.email)
          : account.email.startsWith('info@')
            ? 'info@'
            : parenMatch?.[1] ?? (firstWord || account.email.split('@')[0] || account.email);

        return (
          <button
            key={account.email}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={(e) => {
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              onSelect(account.email);
            }}
            className={`gp-tab inline-flex min-h-9 items-center gap-1.5 rounded-t-md px-2.5 pb-2 pt-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition ${
              active
                ? 'text-[var(--gp-accent)]'
                : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)]'
            }`}
          >
            {account.isWorkAccount ? (
              <MaterialIcon
                name="work"
                size={13}
                filled
                style={{ color: account.color ?? '#D97706' }}
              />
            ) : (
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: account.color ?? '#1E5F7A' }}
                aria-hidden="true"
              />
            )}
            <span dir={account.email.startsWith('info@') ? 'ltr' : 'auto'} className="max-w-[100px] truncate">
              {shortLabel}
            </span>
            {account.unreadCount > 0 && (
              <span className="gp-tabular rounded-full bg-[var(--gp-surface-hover)] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[var(--gp-text)]">
                {formatLocalizedNumber(account.unreadCount, lang)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
