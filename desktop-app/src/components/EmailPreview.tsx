import type { ActionLinkKind } from '@gmail-pulse/protocol';
import { useState } from 'react';
import { formatRelativeTime, t } from '../i18n';
import type { EmailActionKind, EmailMessage, LanguageCode } from '../types';
import { CopyButton } from './CopyButton';
import { MaterialIcon } from './MaterialIcon';

interface EmailPreviewProps {
  message: EmailMessage;
  badgeColor: string;
  lang: LanguageCode;
  onBack: () => void;
  onAction: (action: EmailActionKind, msg: EmailMessage) => void;
  onReply: (msg: EmailMessage, body: string) => Promise<boolean>;
}

const URL_SPLIT_RE = /(https?:\/\/[^\s<>"'()\[\]{}]+)/gi;

function renderSafeBodyWithLinks(text: string): React.ReactNode {
  const parts = text.split(URL_SPLIT_RE);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      const cleaned = part.replace(/[.,;:!?،؛»›"'`]+$/u, '');
      const trailing = part.slice(cleaned.length);
      return (
        <span key={idx}>
          <a
            href={cleaned}
            target="_blank"
            rel="noopener noreferrer"
            dir="ltr"
            className="inline break-all font-medium text-[var(--gp-accent)] underline underline-offset-2 hover:opacity-85"
          >
            {cleaned}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function linkKindLabel(kind: ActionLinkKind, lang: LanguageCode): string {
  switch (kind) {
    case 'login':
      return t(lang, 'linkKindLogin');
    case 'verify':
      return t(lang, 'linkKindVerify');
    case 'signup':
      return t(lang, 'linkKindSignup');
    case 'reset':
      return t(lang, 'linkKindReset');
    default:
      return t(lang, 'linkKindGeneral');
  }
}

export function EmailPreview({
  message,
  badgeColor,
  lang,
  onBack,
  onAction,
  onReply,
}: EmailPreviewProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const handleSendReply = async () => {
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      const ok = await onReply(message, replyText);
      if (ok) {
        setReplyText('');
        setReplyOpen(false);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="gp-enter flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--gp-border)] px-3 py-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer"
        >
          <MaterialIcon name="arrow_back" size={16} flipInRtl />
          <span>{t(lang, 'backToInbox')}</span>
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setReplyOpen((v) => !v)}
            aria-label={t(lang, 'reply')}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer transition ${
              replyOpen
                ? 'bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-accent)]'
            }`}
          >
            <MaterialIcon name="reply" size={18} flipInRtl />
          </button>
          <button
            type="button"
            onClick={() => onAction('mark_read', message)}
            aria-label={t(lang, 'markRead')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-accent)] cursor-pointer"
          >
            <MaterialIcon name="mark_email_read" size={17} />
          </button>
          <button
            type="button"
            onClick={() => onAction('archive', message)}
            aria-label={t(lang, 'archive')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer"
          >
            <MaterialIcon name="archive" size={17} />
          </button>
          <button
            type="button"
            onClick={() => onAction('delete', message)}
            aria-label={t(lang, 'delete')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-danger-soft)] hover:text-[var(--gp-danger)] cursor-pointer"
          >
            <MaterialIcon name="delete" size={17} />
          </button>
        </div>
      </div>

      {/* Preview Body */}
      <div className="gp-scroller flex-1 overflow-y-auto px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gp-border-strong)] bg-[var(--gp-surface-elevated)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--gp-text-secondary)]">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: badgeColor }} aria-hidden="true" />
            <bdi dir="ltr">
              {message.accountEmail} · {t(lang, 'gmailSlot', { index: message.accountIndex })}
            </bdi>
          </span>
        </div>

        <h2 dir="auto" className="mt-2.5 text-start text-[15px] font-semibold leading-snug text-[var(--gp-text)]">
          {message.subject}
        </h2>

        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--gp-text-secondary)]">
          <div className="min-w-0 truncate">
            <span dir="auto" className="font-semibold text-[var(--gp-text)]">
              {message.author.name}
            </span>
            {message.author.email && (
              <bdi dir="ltr" className="ms-1.5 text-[var(--gp-text-muted)]">
                &lt;{message.author.email}&gt;
              </bdi>
            )}
          </div>
          <span className="shrink-0 gp-tabular text-[11px] text-[var(--gp-text-muted)]">
            {formatRelativeTime(message.receivedAt, lang)}
          </span>
        </div>

        {/* Dedicated OTP / Verification Code Card */}
        {message.otpCode && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-accent-soft)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--gp-surface-solid)] text-[var(--gp-accent)]">
                <MaterialIcon name="key" size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[var(--gp-text-secondary)]">
                  {t(lang, 'verificationCode')}
                </div>
                <div className="gp-tabular font-mono text-base font-bold tracking-wider text-[var(--gp-accent)]" dir="ltr">
                  {message.otpCode}
                </div>
              </div>
            </div>
            <CopyButton
              value={message.otpCode}
              label={t(lang, 'copyCode')}
              ariaLabel={`${t(lang, 'copyCode')} ${message.otpCode}`}
              copiedText={t(lang, 'codeCopied')}
              failedText={t(lang, 'copyFailed')}
              size="md"
            />
          </div>
        )}

        {/* Extracted Login / Verification / Signup Links */}
        {message.actionLinks && message.actionLinks.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--gp-text-secondary)]">
              {t(lang, 'detectedLinks')}
            </div>
            {message.actionLinks.map((lnk) => (
              <div
                key={lnk.url}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MaterialIcon
                    name={lnk.kind === 'login' ? 'login' : lnk.kind === 'verify' ? 'verified_user' : 'link'}
                    size={16}
                    className="text-[var(--gp-accent)]"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--gp-text)]">
                      {linkKindLabel(lnk.kind, lang)}
                    </div>
                    <div dir="ltr" className="truncate font-mono text-[10.5px] text-[var(--gp-text-muted)]">
                      {lnk.domain}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <CopyButton
                    value={lnk.url}
                    label={t(lang, 'copyLink')}
                    ariaLabel={t(lang, 'copyLink')}
                    copiedText={t(lang, 'codeCopied')}
                    failedText={t(lang, 'copyFailed')}
                  />
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t(lang, 'openLink')}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-accent)]"
                  >
                    <MaterialIcon name="open_in_new" size={14} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Message body with safe clickable links */}
        <div
          dir="auto"
          className="mt-4 whitespace-pre-wrap rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 text-start text-[13px] leading-relaxed text-[var(--gp-text)]"
        >
          {renderSafeBodyWithLinks(message.body || message.snippet)}
        </div>

        {/* Sent replies history inside thread */}
        {message.sentReplies && message.sentReplies.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="text-[11px] font-semibold text-[var(--gp-text-secondary)]">
              {t(lang, 'sentRepliesHeading')}
            </div>
            {message.sentReplies.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-accent-soft)] p-3 text-xs text-[var(--gp-text)]"
              >
                <div className="mb-1 flex items-center justify-between text-[10.5px] text-[var(--gp-text-secondary)]">
                  <bdi dir="ltr">{rep.fromEmail}</bdi>
                  <span>{formatRelativeTime(rep.sentAt, lang)}</span>
                </div>
                <div dir="auto" className="whitespace-pre-wrap">
                  {rep.body}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* In-App Quick Reply Composer */}
        {replyOpen && (
          <div className="gp-enter mt-4 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-solid)] p-3">
            <label htmlFor="gp-reply-box" className="sr-only">
              {t(lang, 'replyPlaceholder')}
            </label>
            <textarea
              id="gp-reply-box"
              rows={3}
              autoFocus
              dir="auto"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSendReply();
                }
              }}
              placeholder={t(lang, 'replyPlaceholder')}
              className="w-full resize-none rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-2.5 text-xs text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)]"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-[var(--gp-text-muted)]">
                {t(lang, 'replyHintCtrlEnter')}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReplyOpen(false)}
                  className="rounded-lg border border-[var(--gp-border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="button"
                  disabled={!replyText.trim() || sending}
                  onClick={() => void handleSendReply()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--gp-accent-solid)] px-3 py-1.5 text-[11px] font-semibold text-[var(--gp-accent-on)] hover:bg-[var(--gp-accent-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <MaterialIcon name="send" size={14} flipInRtl />
                  <span>{t(lang, 'sendReply')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions: Reply inside app + Open in Gmail */}
      <div className="flex items-center gap-2 border-t border-[var(--gp-border)] px-4 py-3">
        <button
          type="button"
          onClick={() => setReplyOpen((v) => !v)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--gp-border-strong)] bg-[var(--gp-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--gp-text)] transition hover:bg-[var(--gp-surface-hover)] cursor-pointer"
        >
          <MaterialIcon name="reply" size={16} flipInRtl />
          <span>{t(lang, 'reply')}</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('open_thread', message)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--gp-accent-solid)] px-3 py-2 text-xs font-semibold text-[var(--gp-accent-on)] shadow-sm transition hover:bg-[var(--gp-accent-hover)] cursor-pointer"
        >
          <MaterialIcon name="open_in_new" size={16} />
          <span>{t(lang, 'openInGmail')}</span>
        </button>
      </div>
    </div>
  );
}
