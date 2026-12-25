import { t } from '../i18n';
import type { LanguageCode } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface EmptyStateProps {
  mode: 'caught_up' | 'offline';
  lang: LanguageCode;
  onOpenSetup?: () => void;
}

export function EmptyState({ mode, lang, onOpenSetup }: EmptyStateProps) {
  const isOffline = mode === 'offline';

  return (
    <div className="flex h-full flex-col items-center justify-center px-7 py-10 text-center">
      <div
        className={`mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl ${
          isOffline
            ? 'bg-[var(--gp-warning-soft)] text-[var(--gp-warning)]'
            : 'bg-[var(--gp-success-soft)] text-[var(--gp-success)]'
        }`}
      >
        <MaterialIcon name={isOffline ? 'power_off' : 'check_circle'} size={24} filled />
      </div>
      <h2 className="m-0 text-sm font-semibold text-[var(--gp-text)]">
        {t(lang, isOffline ? 'offlineTitle' : 'noUnreadTitle')}
      </h2>
      <p className="mt-1.5 max-w-[280px] text-xs leading-relaxed text-[var(--gp-text-secondary)]">
        {t(lang, isOffline ? 'offlineBody' : 'noUnreadBody')}
      </p>
      {isOffline && onOpenSetup && (
        <button
          type="button"
          onClick={onOpenSetup}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--gp-accent-solid)] px-3.5 py-2 text-xs font-medium text-[var(--gp-accent-on)] shadow-sm transition hover:bg-[var(--gp-accent-hover)] cursor-pointer"
        >
          <MaterialIcon name="link" size={16} />
          <span>{t(lang, 'openSetupWizard')}</span>
        </button>
      )}
    </div>
  );
}
