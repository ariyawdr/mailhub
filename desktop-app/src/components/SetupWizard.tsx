import { useEffect, useRef } from 'react';
import { t } from '../i18n';
import type { ConnectionInfo, LanguageCode } from '../types';
import { CopyButton } from './CopyButton';
import { MaterialIcon } from './MaterialIcon';

interface SetupWizardProps {
  open: boolean;
  pairingToken: string;
  bridgePort: number;
  connection: ConnectionInfo;
  lang: LanguageCode;
  onClose: () => void;
  onRegenerateToken: () => void;
}

export function SetupWizard({
  open,
  pairingToken,
  bridgePort,
  connection,
  lang,
  onClose,
  onRegenerateToken,
}: SetupWizardProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="gp-dialog"
      aria-labelledby="setup-wizard-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="setup-wizard-heading" className="m-0 text-base font-semibold text-[var(--gp-text)]">
              {t(lang, 'setupWizardTitle')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--gp-text-secondary)]">
              {t(lang, 'setupWizardSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
          >
            <MaterialIcon name="close" size={18} />
          </button>
        </div>

        <ol className="m-0 mt-4 list-none space-y-3 p-0">
          <li className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
            <h3 className="m-0 text-xs font-semibold text-[var(--gp-text)]">
              {t(lang, 'setupStep1Title')}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--gp-text-secondary)]">
              <bdi dir="auto">{t(lang, 'setupStep1Body')}</bdi>
            </p>
          </li>

          <li className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
            <h3 className="m-0 text-xs font-semibold text-[var(--gp-text)]">
              {t(lang, 'setupStep2Title')}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--gp-text-secondary)]">
              {t(lang, 'setupStep2Body')}
            </p>
            <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[var(--gp-text)]" dir="ltr">
                {pairingToken}
              </code>
              <CopyButton
                value={pairingToken}
                label={t(lang, 'copyToken')}
                ariaLabel={t(lang, 'copyToken')}
                copiedText={t(lang, 'codeCopied')}
                failedText={t(lang, 'copyFailed')}
              />
              <button
                type="button"
                onClick={onRegenerateToken}
                aria-label={t(lang, 'regenerateToken')}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--gp-border)] text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
              >
                <MaterialIcon name="refresh" size={14} />
              </button>
            </div>
          </li>

          <li className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-xs font-semibold text-[var(--gp-text)]">
                {t(lang, 'setupStep3Title')}
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  connection.connected
                    ? 'bg-[var(--gp-success-soft)] text-[var(--gp-success)]'
                    : 'bg-[var(--gp-warning-soft)] text-[var(--gp-warning)]'
                }`}
              >
                <MaterialIcon name={connection.connected ? 'check_circle' : 'error'} size={13} filled />
                {connection.connected ? t(lang, 'connected') : t(lang, 'disconnected')}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-[1.7] text-[var(--gp-text-secondary)]">
              {t(lang, 'setupStep3Body', { port: bridgePort })
                .split(`ws://127.0.0.1:${bridgePort}/ws`)
                .map((part, idx, arr) => (
                  <span key={idx}>
                    {part}
                    {idx < arr.length - 1 && (
                      <code dir="ltr" className="inline-block rounded bg-[var(--gp-surface-hover)] px-1 font-mono text-[10.5px] text-[var(--gp-text)]">
                        {`ws://127.0.0.1:${bridgePort}/ws`}
                      </code>
                    )}
                  </span>
                ))}
            </p>
          </li>
        </ol>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--gp-accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--gp-accent-on)] hover:bg-[var(--gp-accent-hover)] cursor-pointer"
          >
            {t(lang, 'close')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
