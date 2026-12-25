import type { ActionLinkKind } from '@gmail-pulse/protocol';
import { formatRelativeTime, t } from '../i18n';
import type { EmailActionKind, EmailMessage, LanguageCode } from '../types';
import { CopyButton } from './CopyButton';
import { MaterialIcon } from './MaterialIcon';

interface EmailListProps {
  messages: EmailMessage[];
  accountColors: Record<string, string>;
  showAccountTag: boolean;
  lang: LanguageCode;
  onSelectMessage: (msg: EmailMessage) => void;
  onAction: (action: EmailActionKind, msg: EmailMessage) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

function copyLinkLabelKey(kind: ActionLinkKind) {
  switch (kind) {
    case 'login':
      return 'copyLoginLink' as const;
    case 'verify':
      return 'copyVerifyLink' as const;
    case 'signup':
      return 'copySignupLink' as const;
    case 'reset':
      return 'copyResetLink' as const;
    default:
      return 'copyLink' as const;
  }
}

export function EmailList({
  messages,
  accountColors,
  showAccountTag,
  lang,
  onSelectMessage,
  onAction,
}: EmailListProps) {
  return (
    <ul className="m-0 list-none divide-y divide-[var(--gp-border)] p-0">
      {messages.map((msg) => {
        const badgeColor = accountColors[msg.accountEmail.toLowerCase()] ?? '#1E5F7A';
        const primaryLink = msg.actionLinks?.[0];
        const isInfoMail = msg.accountEmail.toLowerCase().startsWith('info@');

        return (
          <li
            key={msg.id}
            className="gp-email-row group relative px-3.5 py-3 transition hover:bg-[var(--gp-surface-hover)] focus-within:bg-[var(--gp-surface-hover)]"
          >
            <div className="flex items-start gap-3">
              {/* Sender avatar */}
              <div
                className="gp-avatar-badge relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold shadow-sm"
                style={{ '--avatar-bg': badgeColor, backgroundColor: badgeColor } as React.CSSProperties}
                aria-hidden="true"
              >
                {getInitials(msg.author.name)}
              </div>

              {/* Clickable summary */}
              <button
                type="button"
                onClick={() => onSelectMessage(msg)}
                className="min-w-0 flex-1 text-start cursor-pointer bg-transparent border-0 p-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-[var(--gp-text)]">
                    <bdi dir="auto">{msg.author.name}</bdi>
                  </span>
                  <span className="shrink-0 gp-tabular text-[11px] text-[var(--gp-text-muted)]">
                    {formatRelativeTime(msg.receivedAt, lang)}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                  {showAccountTag && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--gp-border-strong)] bg-[var(--gp-surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--gp-text-secondary)]">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: badgeColor }}
                        aria-hidden="true"
                      />
                      <bdi dir="ltr">
                        {isInfoMail ? 'info@' : t(lang, 'gmailSlot', { index: msg.accountIndex })}
                      </bdi>
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-start text-[12.5px] font-medium text-[var(--gp-text)]">
                    <bdi dir="auto">{msg.subject}</bdi>
                  </span>
                </div>

                <p className="mt-0.5 line-clamp-1 text-start text-xs text-[var(--gp-text-secondary)]">
                  <bdi dir="auto">
                    {primaryLink
                      ? msg.snippet.replace(/https?:\/\/\S+/gi, primaryLink.domain).replace(/\s{2,}/g, ' ').trim()
                      : msg.snippet}
                  </bdi>
                </p>
              </button>
            </div>

            {/* Inline Copy OTP & Copy Login/Verify Link WITHOUT opening the message + Quick Actions */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 ps-12">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {msg.otpCode && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-[var(--gp-border)] bg-[var(--gp-accent-soft)] px-2 py-0.5">
                    <MaterialIcon name="key" size={13} className="text-[var(--gp-accent)]" />
                    <span
                      className="gp-tabular font-mono text-[11.5px] font-semibold text-[var(--gp-accent)]"
                      dir="ltr"
                    >
                      {msg.otpCode}
                    </span>
                    <CopyButton
                      value={msg.otpCode}
                      ariaLabel={`${t(lang, 'copyCode')} ${msg.otpCode}`}
                      copiedText={t(lang, 'codeCopied')}
                      failedText={t(lang, 'copyFailed')}
                      className="!min-h-5 !min-w-5 !border-0 !bg-transparent !px-1 !py-0"
                    />
                  </div>
                )}

                {primaryLink && (
                  <CopyButton
                    value={primaryLink.url}
                    label={t(lang, copyLinkLabelKey(primaryLink.kind))}
                    ariaLabel={t(lang, copyLinkLabelKey(primaryLink.kind))}
                    copiedText={t(lang, 'codeCopied')}
                    failedText={t(lang, 'copyFailed')}
                    iconName="link"
                    className="!rounded-md !border-[var(--gp-border-strong)] !bg-[var(--gp-surface-elevated)] !px-2 !py-0.5 !text-[10.5px] !text-[var(--gp-accent)]"
                  />
                )}

                {!msg.otpCode && !primaryLink && (
                  <bdi dir="ltr" className="truncate text-[10.5px] text-[var(--gp-text-muted)]">
                    {msg.accountEmail}
                  </bdi>
                )}
              </div>

              <div className="gp-row-actions flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction('mark_read', msg);
                  }}
                  aria-label={`${t(lang, 'markRead')} — ${msg.subject}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-solid)] hover:text-[var(--gp-accent)] cursor-pointer"
                >
                  <MaterialIcon name="mark_email_read" size={16} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction('archive', msg);
                  }}
                  aria-label={`${t(lang, 'archive')} — ${msg.subject}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-solid)] hover:text-[var(--gp-text)] cursor-pointer"
                >
                  <MaterialIcon name="archive" size={16} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction('delete', msg);
                  }}
                  aria-label={`${t(lang, 'delete')} — ${msg.subject}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--gp-text-secondary)] hover:bg-[var(--gp-danger-soft)] hover:text-[var(--gp-danger)] cursor-pointer"
                >
                  <MaterialIcon name="delete" size={16} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction('open_thread', msg);
                  }}
                  aria-label={`${t(lang, 'openInGmail')} — ${msg.subject}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-solid)] hover:text-[var(--gp-accent)] cursor-pointer"
                >
                  <MaterialIcon name="open_in_new" size={15} />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
