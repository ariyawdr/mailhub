import { useEffect, useState } from 'react';
import { MaterialIcon } from './components/MaterialIcon';
import { SetupWizard } from './components/SetupWizard';
import { SettingsWindow } from './components/SettingsWindow';
import { TrayPopup } from './components/TrayPopup';
import { usePulseApp } from './hooks/usePulseApp';
import { formatLocalizedNumber, t } from './i18n';
import { safeInvoke } from './services/tauri-bridge';
import type { LanguageCode } from './types';

export function App() {
  const pulse = usePulseApp();
  const initialView =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'settings'
      ? 'settings'
      : 'popup';

  const [view, setView] = useState<'popup' | 'settings'>(initialView);
  const [setupOpen, setSetupOpen] = useState(false);

  useEffect(() => {
    if (pulse.isTauri && initialView === 'popup') {
      document.body.classList.add('tauri-popup-mode');
      return () => document.body.classList.remove('tauri-popup-mode');
    }
  }, [pulse.isTauri, initialView]);

  const handleOpenSettings = () => {
    if (pulse.isTauri) {
      void safeInvoke('open_settings_window');
    } else {
      setView('settings');
    }
  };

  const handlePopOut = () => {
    if (pulse.isTauri) {
      void safeInvoke('pop_out_popup');
    } else {
      setView(view === 'popup' ? 'settings' : 'popup');
    }
  };

  const toggleLanguage = () => {
    const next: LanguageCode = pulse.config.language === 'fa' ? 'en' : 'fa';
    void pulse.updateConfig({ language: next });
  };

  const lang = pulse.config.language;

  // Floating toast stack rendered for every new email (works even while minimized!)
  const alertStack = pulse.alerts.length > 0 && (
    <div
      className="fixed bottom-4 end-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      aria-live="polite"
    >
      {pulse.alerts.map(({ id, message }) => (
        <div
          key={id}
          className="gp-enter flex items-start gap-2.5 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-solid)] p-3 shadow-2xl"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]">
            <MaterialIcon name="notifications_active" size={18} filled />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11.5px] font-semibold text-[var(--gp-text)]">
                <bdi dir="auto">{message.author.name}</bdi>
              </span>
              <button
                type="button"
                onClick={() => pulse.dismissAlert(id)}
                aria-label={t(lang, 'close')}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--gp-text-muted)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
              >
                <MaterialIcon name="close" size={14} />
              </button>
            </div>
            <p className="m-0 mt-0.5 truncate text-[11px] font-medium text-[var(--gp-text)]">
              <bdi dir="auto">{message.subject}</bdi>
            </p>
            <p dir="ltr" className="m-0 mt-0.5 truncate text-[10px] text-[var(--gp-text-muted)]">
              {message.accountEmail}
            </p>
          </div>
        </div>
      ))}
    </div>
  );

  // Native Tauri window rendering
  if (pulse.isTauri) {
    return (
      <>
        {initialView === 'settings' ? (
          <div className="flex h-full w-full items-center justify-center bg-[var(--gp-canvas)] p-2">
            <SettingsWindow
              config={pulse.config}
              accounts={pulse.accounts}
              connection={pulse.connection}
              customSoundUrls={pulse.customSoundUrls}
              onCustomSoundUpload={(key, dataUrl) =>
                pulse.setCustomSoundUrls((prev) => ({ ...prev, [key]: dataUrl }))
              }
              onUpdateConfig={(patch) => void pulse.updateConfig(patch)}
              onAddWorkAccount={(w) => void pulse.addWorkAccount(w)}
              onRemoveWorkAccount={(id, email) => void pulse.removeWorkAccount(id, email)}
              onRegenerateToken={() => void pulse.regenerateToken()}
              onTestAlert={pulse.testAlertAndSound}
              onOpenSetup={() => setSetupOpen(true)}
            />
          </div>
        ) : (
          <TrayPopup
            accounts={pulse.accounts}
            totalUnread={pulse.totalUnread}
            connection={pulse.connection}
            isSyncing={pulse.isSyncing}
            dnd={pulse.config.dnd}
            dndActive={pulse.dndActive}
            notice={pulse.notice}
            micaEnabled={pulse.config.micaEnabled}
            lang={lang}
            onRefresh={() => void pulse.refreshNow()}
            onDndChange={(dnd) => void pulse.updateConfig({ dnd })}
            onAction={(action, msg) => void pulse.performAction(action, msg)}
            onReply={(msg, body) => pulse.replyToMessage(msg, body)}
            onMinimize={pulse.minimizeWindow}
            onOpenSettings={handleOpenSettings}
            onPopOut={handlePopOut}
            onOpenSetup={() => setSetupOpen(true)}
          />
        )}

        <SetupWizard
          open={setupOpen}
          pairingToken={pulse.config.pairingToken}
          bridgePort={pulse.config.bridgePort}
          connection={pulse.connection}
          lang={lang}
          onClose={() => setSetupOpen(false)}
          onRegenerateToken={() => void pulse.regenerateToken()}
        />
        {alertStack}
      </>
    );
  }

  // Clean web preview frame when running outside Tauri
  return (
    <div className="gp-preview-backdrop flex min-h-full flex-col items-center justify-center gap-4 p-4">
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] px-2 py-1.5 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            pulse.setIsMinimized(false);
            setView('popup');
          }}
          className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer transition ${
            !pulse.isMinimized && view === 'popup'
              ? 'bg-[var(--gp-accent-solid)] text-[var(--gp-accent-on)]'
              : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)]'
          }`}
        >
          {t(lang, 'viewPopup')}
        </button>
        <button
          type="button"
          onClick={() => {
            pulse.setIsMinimized(false);
            setView('settings');
          }}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium cursor-pointer transition ${
            !pulse.isMinimized && view === 'settings'
              ? 'bg-[var(--gp-accent-solid)] text-[var(--gp-accent-on)]'
              : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)]'
          }`}
        >
          <MaterialIcon name="settings" size={14} />
          <span>{t(lang, 'viewSettings')}</span>
        </button>
        <span className="mx-0.5 h-4 w-px bg-[var(--gp-border-strong)]" aria-hidden="true" />
        <button
          type="button"
          onClick={toggleLanguage}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer transition"
          aria-label="Switch language Persian / English"
        >
          <MaterialIcon name="translate" size={15} />
          <span>{lang === 'fa' ? 'EN' : 'FA'}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            void pulse.updateConfig({
              theme: pulse.config.theme === 'dark' ? 'light' : 'dark',
            })
          }
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer transition"
          aria-label="Toggle light/dark theme"
        >
          <MaterialIcon name={pulse.config.theme === 'dark' ? 'light_mode' : 'dark_mode'} size={16} />
        </button>
      </div>

      {pulse.isMinimized ? (
        <div className="gp-enter flex flex-col items-center gap-3 rounded-2xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] p-6 text-center shadow-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--gp-success-soft)] text-[var(--gp-success)]">
            <MaterialIcon name="mark_email_unread" size={26} filled />
          </div>
          <h2 className="m-0 text-sm font-semibold text-[var(--gp-text)]">
            {t(lang, 'minimizedStatus')}
          </h2>
          <p className="m-0 max-w-[260px] text-xs text-[var(--gp-text-secondary)]">
            {t(lang, 'minimizeOnCloseHint')}
          </p>
          <button
            type="button"
            onClick={() => pulse.setIsMinimized(false)}
            className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--gp-accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--gp-accent-on)] shadow-sm hover:bg-[var(--gp-accent-hover)] cursor-pointer"
          >
            <MaterialIcon name="mail" size={16} filled />
            <span>{t(lang, 'restoreWindow')}</span>
            <span className="gp-tabular rounded-full bg-current/15 px-1.5 py-0.5 text-[10.5px]">
              {formatLocalizedNumber(pulse.totalUnread, lang)}
            </span>
          </button>
        </div>
      ) : view === 'popup' ? (
        <TrayPopup
          accounts={pulse.accounts}
          totalUnread={pulse.totalUnread}
          connection={pulse.connection}
          isSyncing={pulse.isSyncing}
          dnd={pulse.config.dnd}
          dndActive={pulse.dndActive}
          notice={pulse.notice}
          micaEnabled={pulse.config.micaEnabled}
          lang={lang}
          onRefresh={() => void pulse.refreshNow()}
          onDndChange={(dnd) => void pulse.updateConfig({ dnd })}
          onAction={(action, msg) => void pulse.performAction(action, msg)}
          onReply={(msg, body) => pulse.replyToMessage(msg, body)}
          onMinimize={pulse.minimizeWindow}
          onOpenSettings={handleOpenSettings}
          onPopOut={handlePopOut}
          onOpenSetup={() => setSetupOpen(true)}
        />
      ) : (
        <SettingsWindow
          config={pulse.config}
          accounts={pulse.accounts}
          connection={pulse.connection}
          customSoundUrls={pulse.customSoundUrls}
          onCustomSoundUpload={(key, dataUrl) =>
            pulse.setCustomSoundUrls((prev) => ({ ...prev, [key]: dataUrl }))
          }
          onUpdateConfig={(patch) => void pulse.updateConfig(patch)}
          onAddWorkAccount={(w) => void pulse.addWorkAccount(w)}
          onRemoveWorkAccount={(id, email) => void pulse.removeWorkAccount(id, email)}
          onRegenerateToken={() => void pulse.regenerateToken()}
          onTestAlert={pulse.testAlertAndSound}
          onOpenSetup={() => setSetupOpen(true)}
          onClose={() => setView('popup')}
        />
      )}

      <SetupWizard
        open={setupOpen}
        pairingToken={pulse.config.pairingToken}
        bridgePort={pulse.config.bridgePort}
        connection={pulse.connection}
        lang={lang}
        onClose={() => setSetupOpen(false)}
        onRegenerateToken={() => void pulse.regenerateToken()}
      />

      {alertStack}
    </div>
  );
}
export default App;
