import { formatRelativeTime, t } from '../i18n';
import type { ConnectionInfo, LanguageCode } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface ConnectionBarProps {
  connection: ConnectionInfo;
  lang: LanguageCode;
  onOpenSetup: () => void;
}

export function ConnectionBar({ connection, lang, onOpenSetup }: ConnectionBarProps) {
  const browserName =
    connection.browser && connection.browser !== 'unknown'
      ? `${connection.browser.charAt(0).toUpperCase()}${connection.browser.slice(1)}`
      : 'Browser';

  return (
    <footer className="flex items-center justify-between gap-2 border-t border-[var(--gp-border)] px-3.5 py-2 text-[11px] text-[var(--gp-text-muted)]">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            connection.connected ? 'bg-[var(--gp-success)]' : 'bg-[var(--gp-warning)]'
          }`}
          aria-hidden="true"
        />
        <span className="truncate font-medium text-[var(--gp-text-secondary)]">
          {connection.connected
            ? t(lang, 'linkedBrowser', { browser: browserName })
            : t(lang, 'disconnected')}
        </span>
        {connection.lastSyncedAt && (
          <span className="truncate opacity-80">
            · {t(lang, 'lastSync', { time: formatRelativeTime(connection.lastSyncedAt, lang) })}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenSetup}
        className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[var(--gp-accent)] hover:bg-[var(--gp-accent-soft)] cursor-pointer transition"
      >
        <MaterialIcon name="link" size={14} />
        <span>{t(lang, 'openSetupWizard')}</span>
      </button>
    </footer>
  );
}
