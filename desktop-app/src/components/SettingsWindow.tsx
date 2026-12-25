import { ACCOUNT_BADGE_PALETTE, type LinkedWorkAccount, type WorkAccountKind } from '@gmail-pulse/protocol';
import { useState } from 'react';
import { t } from '../i18n';
import { playNotificationSound, speakAlert } from '../services/sound';
import type {
  AppConfig,
  ConnectionInfo,
  LanguageCode,
  SoundPreset,
  ThemeMode,
} from '../types';
import type { DisplayAccount } from './AccountPills';
import { CopyButton } from './CopyButton';
import { MaterialIcon } from './MaterialIcon';

type SettingsTab = 'bridge' | 'accounts' | 'notifications' | 'general';

interface SettingsWindowProps {
  config: AppConfig;
  accounts: DisplayAccount[];
  connection: ConnectionInfo;
  customSoundUrls: Record<string, string>;
  onCustomSoundUpload: (key: string, dataUrl: string, fileName: string) => void;
  onUpdateConfig: (patch: Partial<AppConfig> | ((prev: AppConfig) => AppConfig)) => void;
  onAddWorkAccount: (work: LinkedWorkAccount) => void;
  onRemoveWorkAccount: (id: string, email: string) => void;
  onRegenerateToken: () => void;
  onTestAlert: () => void;
  onOpenSetup: () => void;
  onClose?: () => void;
}

export function SettingsWindow({
  config,
  accounts,
  connection,
  customSoundUrls,
  onCustomSoundUpload,
  onUpdateConfig,
  onAddWorkAccount,
  onRemoveWorkAccount,
  onRegenerateToken,
  onTestAlert,
  onOpenSetup,
  onClose,
}: SettingsWindowProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('accounts');
  const [showToken, setShowToken] = useState(false);
  const [customSoundName, setCustomSoundName] = useState<string | null>(null);
  const [oauthClientId, setOauthClientId] = useState('');

  // Add Work Email / info@ form state
  const [workKind, setWorkKind] = useState<WorkAccountKind>('workspace_alias');
  const [workEmail, setWorkEmail] = useState('');
  const [workName, setWorkName] = useState('');
  const [workParentIndex, setWorkParentIndex] = useState(0);
  const [workLabel, setWorkLabel] = useState('');
  const [workColor, setWorkColor] = useState<string>('#D97706');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState(993);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState(465);
  const [workUsername, setWorkUsername] = useState('');

  const lang = config.language;

  const navItems: Array<{ id: SettingsTab; label: string; icon: string }> = [
    { id: 'bridge', label: t(lang, 'tabBridge'), icon: 'link' },
    { id: 'accounts', label: t(lang, 'tabAccounts'), icon: 'group' },
    { id: 'notifications', label: t(lang, 'tabNotifications'), icon: 'notifications' },
    { id: 'general', label: t(lang, 'tabGeneral'), icon: 'tune' },
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCustomSoundUpload('default', reader.result, file.name);
        setCustomSoundName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddWorkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const email = workEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) return;
    const newAccount: LinkedWorkAccount = {
      id: `work_${Date.now()}`,
      email,
      displayName: workName.trim() || email,
      kind: workKind,
      color: workColor,
      enabled: true,
      parentAccountIndex: workKind === 'workspace_alias' ? workParentIndex : undefined,
      labelOrQuery: workLabel.trim() || (email.startsWith('info@') ? `to:${email}` : 'inbox'),
      imapHost: workKind === 'custom_imap' ? imapHost.trim() : undefined,
      imapPort: workKind === 'custom_imap' ? imapPort : undefined,
      smtpHost: workKind === 'custom_imap' ? smtpHost.trim() : undefined,
      smtpPort: workKind === 'custom_imap' ? smtpPort : undefined,
      useTls: workKind === 'custom_imap' ? true : undefined,
      username: workKind === 'custom_imap' ? (workUsername.trim() || email) : undefined,
    };
    onAddWorkAccount(newAccount);
    setWorkEmail('');
    setWorkName('');
    setWorkLabel('');
    setImapHost('');
    setSmtpHost('');
    setWorkUsername('');
  };

  return (
    <div className="flex h-[620px] w-full max-w-[850px] overflow-hidden rounded-2xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-solid)] shadow-[var(--gp-shadow-popup)]">
      {/* Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-e border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3">
        <div className="flex items-center justify-between px-2 pb-3 pt-1">
          <h1 className="m-0 text-sm font-semibold text-[var(--gp-text)]">
            {t(lang, 'settingsTitle')}
          </h1>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t(lang, 'close')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
            >
              <MaterialIcon name="close" size={17} />
            </button>
          )}
        </div>

        <nav aria-label={t(lang, 'settingsTitle')} className="flex flex-col gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-medium cursor-pointer transition ${
                  active
                    ? 'bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                    : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)]'
                }`}
              >
                <MaterialIcon name={item.icon} size={17} filled={active} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] p-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connection.connected ? 'bg-[var(--gp-success)]' : 'bg-[var(--gp-warning)]'
              }`}
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold text-[var(--gp-text)]">
              {connection.connected ? t(lang, 'connected') : t(lang, 'disconnected')}
            </span>
          </div>
          <p className="m-0 mt-1 text-[10px] text-[var(--gp-text-muted)]">
            {t(lang, 'localAssetsBadge')}
          </p>
          <button
            type="button"
            onClick={onOpenSetup}
            className="mt-2 w-full rounded-md bg-[var(--gp-surface-elevated)] py-1 text-[11px] font-medium text-[var(--gp-accent)] hover:bg-[var(--gp-accent-soft)] cursor-pointer transition"
          >
            {t(lang, 'openSetupWizard')}
          </button>
        </div>
      </aside>

      {/* Main settings panel */}
      <main className="gp-scroller flex-1 overflow-y-auto p-6">
        {activeTab === 'bridge' && (
          <div className="gp-enter space-y-5">
            <div>
              <h2 className="m-0 text-base font-semibold text-[var(--gp-text)]">
                {t(lang, 'tabBridge')}
              </h2>
              <p className="mt-1 text-xs text-[var(--gp-text-secondary)]">
                {t(lang, 'setupWizardSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
                <label htmlFor="s-port" className="block text-[11px] font-medium text-[var(--gp-text-secondary)]">
                  {t(lang, 'bridgePortLabel')}
                </label>
                <input
                  id="s-port"
                  type="number"
                  min={1024}
                  max={65535}
                  value={config.bridgePort}
                  onChange={(e) =>
                    onUpdateConfig({ bridgePort: Number.parseInt(e.target.value, 10) || 48921 })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)] gp-tabular"
                />
              </div>

              <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
                <label htmlFor="s-poll" className="block text-[11px] font-medium text-[var(--gp-text-secondary)]">
                  {t(lang, 'pollIntervalLabel')}
                </label>
                <input
                  id="s-poll"
                  type="number"
                  min={30}
                  max={600}
                  value={config.pollIntervalSeconds}
                  onChange={(e) =>
                    onUpdateConfig({
                      pollIntervalSeconds: Math.max(30, Number.parseInt(e.target.value, 10) || 30),
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)] gp-tabular"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'pairingTokenLabel')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    aria-label={showToken ? t(lang, 'hideToken') : t(lang, 'showToken')}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                  >
                    <MaterialIcon name={showToken ? 'visibility_off' : 'visibility'} size={14} />
                  </button>
                  <CopyButton
                    value={config.pairingToken}
                    ariaLabel={t(lang, 'copyToken')}
                    copiedText={t(lang, 'codeCopied')}
                    failedText={t(lang, 'copyFailed')}
                  />
                  <button
                    type="button"
                    onClick={onRegenerateToken}
                    aria-label={t(lang, 'regenerateToken')}
                    className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2 text-[11px] font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                  >
                    <MaterialIcon name="refresh" size={13} />
                    <span>{t(lang, 'regenerateToken')}</span>
                  </button>
                </div>
              </div>
              <code
                dir="ltr"
                className="mt-2 block truncate rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-3 py-2 font-mono text-[11.5px] text-[var(--gp-text)]"
              >
                {showToken ? config.pairingToken : '•'.repeat(32)}
              </code>
            </div>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-2.5">
              <label htmlFor="s-provider" className="block text-xs font-semibold text-[var(--gp-text)]">
                {t(lang, 'providerModeLabel')}
              </label>
              <select
                id="s-provider"
                value={config.providerMode}
                onChange={(e) =>
                  onUpdateConfig({ providerMode: e.target.value as AppConfig['providerMode'] })
                }
                className="w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-2 text-xs text-[var(--gp-text)]"
              >
                <option value="browser_bridge">{t(lang, 'providerBridge')}</option>
                <option value="gmail_oauth">{t(lang, 'providerOAuth')}</option>
              </select>
              {config.providerMode === 'gmail_oauth' && (
                <div className="space-y-1.5 pt-1">
                  <p className="m-0 text-[11px] leading-relaxed text-[var(--gp-text-secondary)]">
                    {t(lang, 'providerOAuthNote')}
                  </p>
                  <label htmlFor="s-oauth-id" className="block text-[11px] font-medium text-[var(--gp-text-secondary)]">
                    {t(lang, 'oauthClientIdLabel')}
                  </label>
                  <input
                    id="s-oauth-id"
                    type="text"
                    value={oauthClientId}
                    onChange={(e) => setOauthClientId(e.target.value)}
                    placeholder="123456-abc.apps.googleusercontent.com"
                    className="w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--gp-text)]"
                  />
                </div>
              )}
              <p className="m-0 text-[11px] text-[var(--gp-text-muted)]">
                {t(lang, 'nativeMessagingHint')}{' '}
                <code dir="ltr" className="inline-block font-mono text-[10.5px] text-[var(--gp-text-secondary)]">
                  browser-extension/native-messaging/
                </code>
              </p>
            </div>
          </div>
        )}

        {activeTab === 'accounts' && (
          <div className="gp-enter space-y-5">
            <div>
              <h2 className="m-0 text-base font-semibold text-[var(--gp-text)]">
                {t(lang, 'tabAccounts')}
              </h2>
              <p className="mt-1 text-xs text-[var(--gp-text-secondary)]">
                {t(lang, 'accountsSubtitle')}
              </p>
            </div>

            {/* Add Work Email (info@, Workspace Alias, or Custom IMAP/SMTP) */}
            <form
              onSubmit={handleAddWorkSubmit}
              className="rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gp-text)]">
                <MaterialIcon name="add_business" size={17} className="text-[var(--gp-accent)]" />
                <span>{t(lang, 'workAccountTitle')}</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="w-kind" className="block text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'workAccountTypeLabel')}
                  </label>
                  <select
                    id="w-kind"
                    value={workKind}
                    onChange={(e) => setWorkKind(e.target.value as WorkAccountKind)}
                    className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                  >
                    <option value="workspace_alias">{t(lang, 'workTypeAlias')}</option>
                    <option value="custom_imap">{t(lang, 'workTypeImap')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="w-email" className="block text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'workEmailLabel')}
                  </label>
                  <input
                    id="w-email"
                    type="email"
                    dir="ltr"
                    required
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="info@company.com"
                    className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                  />
                </div>

                <div>
                  <label htmlFor="w-name" className="block text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'workDisplayNameLabel')}
                  </label>
                  <input
                    id="w-name"
                    type="text"
                    value={workName}
                    onChange={(e) => setWorkName(e.target.value)}
                    placeholder={t(lang, 'workDisplayNamePlaceholder')}
                    className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                  />
                </div>

                {workKind === 'workspace_alias' ? (
                  <>
                    <div>
                      <label htmlFor="w-idx" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workParentIndexLabel')}
                      </label>
                      <input
                        id="w-idx"
                        type="number"
                        min={0}
                        max={9}
                        value={workParentIndex}
                        onChange={(e) => setWorkParentIndex(Number.parseInt(e.target.value, 10) || 0)}
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)] gp-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-lbl" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workLabelQueryLabel')}
                      </label>
                      <input
                        id="w-lbl"
                        type="text"
                        dir="ltr"
                        value={workLabel}
                        onChange={(e) => setWorkLabel(e.target.value)}
                        placeholder="to:info@company.com"
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="w-imap" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workImapHostLabel')}
                      </label>
                      <input
                        id="w-imap"
                        type="text"
                        dir="ltr"
                        value={imapHost}
                        onChange={(e) => setImapHost(e.target.value)}
                        placeholder="mail.company.com"
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-imap-port" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workPortLabel')} (IMAP)
                      </label>
                      <input
                        id="w-imap-port"
                        type="number"
                        value={imapPort}
                        onChange={(e) => setImapPort(Number.parseInt(e.target.value, 10) || 993)}
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)] gp-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-smtp" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workSmtpHostLabel')}
                      </label>
                      <input
                        id="w-smtp"
                        type="text"
                        dir="ltr"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="smtp.company.com"
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-smtp-port" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workPortLabel')} (SMTP)
                      </label>
                      <input
                        id="w-smtp-port"
                        type="number"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(Number.parseInt(e.target.value, 10) || 465)}
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)] gp-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="w-user" className="block text-[11px] text-[var(--gp-text-secondary)]">
                        {t(lang, 'workUsernameLabel')}
                      </label>
                      <input
                        id="w-user"
                        type="text"
                        dir="ltr"
                        value={workUsername}
                        onChange={(e) => setWorkUsername(e.target.value)}
                        placeholder="info@company.com"
                        className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  {ACCOUNT_BADGE_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Color ${hex}`}
                      onClick={() => setWorkColor(hex)}
                      className={`h-5 w-5 rounded-full cursor-pointer transition ${
                        workColor === hex
                          ? 'ring-2 ring-[var(--gp-text)] ring-offset-2 ring-offset-[var(--gp-surface-elevated)]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gp-accent-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--gp-accent-on)] hover:bg-[var(--gp-accent-hover)] cursor-pointer"
                >
                  <MaterialIcon name="add" size={16} />
                  <span>{t(lang, 'workAddButton')}</span>
                </button>
              </div>
            </form>

            {/* Linked Work Accounts list */}
            {config.linkedWorkAccounts.length > 0 && (
              <div className="space-y-2">
                <h3 className="m-0 text-xs font-semibold text-[var(--gp-text-secondary)]">
                  {t(lang, 'linkedWorkAccountsHeading')}
                </h3>
                {config.linkedWorkAccounts.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MaterialIcon name="work" size={16} filled style={{ color: w.color }} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span dir="ltr" className="truncate text-xs font-semibold text-[var(--gp-text)]">
                            {w.email}
                          </span>
                          <span className="rounded bg-[var(--gp-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gp-accent)]">
                            {t(lang, 'workBadge')}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[var(--gp-text-muted)]">
                          {w.kind === 'custom_imap'
                            ? `IMAP: ${w.imapHost || '—'}:${w.imapPort || 993}`
                            : `${t(lang, 'gmailSlot', { index: w.parentAccountIndex ?? 0 })} · ${w.labelOrQuery || 'inbox'}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveWorkAccount(w.id, w.email)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--gp-border)] px-2 py-1 text-[11px] text-[var(--gp-danger)] hover:bg-[var(--gp-danger-soft)] cursor-pointer"
                    >
                      <MaterialIcon name="delete" size={14} />
                      <span>{t(lang, 'removeAccount')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Auto-detected & active accounts */}
            {accounts.length === 0 ? (
              <p className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-4 text-xs text-[var(--gp-text-secondary)]">
                {t(lang, 'noAccountsDetected')}
              </p>
            ) : (
              <div className="space-y-3">
                {accounts.map(({ account, enabled }) => {
                  const key = account.email.toLowerCase();
                  const pref = config.accounts[key] ?? { enabled: true };
                  return (
                    <div
                      key={account.email}
                      className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: account.color ?? '#1E5F7A' }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div dir="ltr" className="truncate text-start text-xs font-semibold text-[var(--gp-text)]">
                              {account.email}
                            </div>
                            <div className="text-[11px] text-[var(--gp-text-muted)]">
                              {t(lang, 'gmailSlot', { index: account.index })} · {account.displayName}
                            </div>
                          </div>
                        </div>

                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--gp-text)]">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) =>
                              onUpdateConfig((prev) => ({
                                ...prev,
                                accounts: {
                                  ...prev.accounts,
                                  [key]: { ...pref, enabled: e.target.checked },
                                },
                              }))
                            }
                            className="h-4 w-4 rounded"
                          />
                          <span>{t(lang, 'monitorAccount')}</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] text-[var(--gp-text-secondary)]">
                            {t(lang, 'labelOverride')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={pref.label ?? account.label}
                            placeholder="inbox, important, unread"
                            onChange={(e) =>
                              onUpdateConfig((prev) => ({
                                ...prev,
                                accounts: {
                                  ...prev.accounts,
                                  [key]: { ...pref, enabled, label: e.target.value },
                                },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-[var(--gp-text-secondary)]">
                            {t(lang, 'soundOverride')}
                          </label>
                          <select
                            value={pref.soundPreset ?? config.defaultSoundPreset}
                            onChange={(e) =>
                              onUpdateConfig((prev) => ({
                                ...prev,
                                accounts: {
                                  ...prev.accounts,
                                  [key]: {
                                    ...pref,
                                    enabled,
                                    soundPreset: e.target.value as SoundPreset,
                                  },
                                },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                          >
                            <option value="chime">{t(lang, 'soundChime')}</option>
                            <option value="pulse">{t(lang, 'soundPulse')}</option>
                            <option value="glass">{t(lang, 'soundGlass')}</option>
                            <option value="none">{t(lang, 'soundNone')}</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="gp-enter space-y-4">
            <h2 className="m-0 text-base font-semibold text-[var(--gp-text)]">
              {t(lang, 'tabNotifications')}
            </h2>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'desktopToasts')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'desktopToastsHint')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onTestAlert}
                  className="rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                >
                  {t(lang, 'testToast')}
                </button>
                <input
                  type="checkbox"
                  aria-label={t(lang, 'desktopToasts')}
                  checked={config.notificationsEnabled}
                  onChange={(e) => onUpdateConfig({ notificationsEnabled: e.target.checked })}
                  className="h-4 w-4 cursor-pointer"
                />
              </div>
            </div>

            <label className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'notifyEveryMessage')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'notifyEveryMessageHint')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.notifyOnEveryMessage}
                onChange={(e) => onUpdateConfig({ notifyOnEveryMessage: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
              />
            </label>

            <label className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'playSoundLabel')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'playSoundHint')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.playSoundOnMessage}
                onChange={(e) => onUpdateConfig({ playSoundOnMessage: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
              />
            </label>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="s-sound" className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'defaultSound')}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    void playNotificationSound(config.defaultSoundPreset, customSoundUrls['default'])
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2 py-1 text-[11px] font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                >
                  <MaterialIcon name="play_arrow" size={14} filled />
                  <span>{t(lang, 'previewSound')}</span>
                </button>
              </div>
              <select
                id="s-sound"
                value={config.defaultSoundPreset}
                onChange={(e) =>
                  onUpdateConfig({ defaultSoundPreset: e.target.value as SoundPreset })
                }
                className="w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-2 text-xs text-[var(--gp-text)]"
              >
                <option value="chime">{t(lang, 'soundChime')}</option>
                <option value="pulse">{t(lang, 'soundPulse')}</option>
                <option value="glass">{t(lang, 'soundGlass')}</option>
                <option value="none">{t(lang, 'soundNone')}</option>
              </select>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[var(--gp-border-strong)] px-3 py-2 text-xs text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)]">
                <MaterialIcon name="upload_file" size={16} />
                <span>
                  {customSoundName
                    ? t(lang, 'customSoundLoaded', { name: customSoundName })
                    : t(lang, 'uploadCustomSound')}
                </span>
                <input
                  type="file"
                  accept=".wav,.mp3,audio/*"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--gp-text)]">
                  <MaterialIcon name="volume_up" size={16} />
                  <span>{t(lang, 'ttsLabel')}</span>
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'ttsHint')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void speakAlert('پیام جدید دریافت شد')}
                  className="rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
                >
                  {t(lang, 'testTts')}
                </button>
                <input
                  type="checkbox"
                  aria-label={t(lang, 'ttsLabel')}
                  checked={config.ttsEnabled}
                  onChange={(e) => onUpdateConfig({ ttsEnabled: e.target.checked })}
                  className="h-4 w-4 cursor-pointer"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--gp-text)]">
                    {t(lang, 'quietHours')}
                  </div>
                  <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'quietHoursHint')}
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label={t(lang, 'quietHours')}
                  checked={config.dnd.quietHoursEnabled}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      dnd: { ...prev.dnd, quietHoursEnabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="q-start" className="block text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'quietStart')}
                  </label>
                  <input
                    id="q-start"
                    type="time"
                    value={config.dnd.quietHoursStart}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        dnd: { ...prev.dnd, quietHoursStart: e.target.value },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                  />
                </div>
                <div>
                  <label htmlFor="q-end" className="block text-[11px] text-[var(--gp-text-secondary)]">
                    {t(lang, 'quietEnd')}
                  </label>
                  <input
                    id="q-end"
                    type="time"
                    value={config.dnd.quietHoursEnd}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        dnd: { ...prev.dnd, quietHoursEnd: e.target.value },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-solid)] px-2.5 py-1.5 text-xs text-[var(--gp-text)]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'general' && (
          <div className="gp-enter space-y-4">
            <h2 className="m-0 text-base font-semibold text-[var(--gp-text)]">
              {t(lang, 'tabGeneral')}
            </h2>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--gp-text)]">
                <MaterialIcon name="language" size={16} />
                <span>{t(lang, 'languageLabel')}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { code: 'fa', label: 'فارسی (RTL)' },
                    { code: 'en', label: 'English (LTR)' },
                  ] as Array<{ code: LanguageCode; label: string }>
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => onUpdateConfig({ language: item.code })}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer transition ${
                      config.language === item.code
                        ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                        : 'border-[var(--gp-border)] bg-[var(--gp-surface-solid)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 space-y-2.5">
              <span className="block text-xs font-semibold text-[var(--gp-text)]">
                {t(lang, 'themeLabel')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'system', label: t(lang, 'themeSystem'), icon: 'contrast' },
                    { id: 'light', label: t(lang, 'themeLight'), icon: 'light_mode' },
                    { id: 'dark', label: t(lang, 'themeDark'), icon: 'dark_mode' },
                  ] as Array<{ id: ThemeMode; label: string; icon: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateConfig({ theme: opt.id })}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer transition ${
                      config.theme === opt.id
                        ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                        : 'border-[var(--gp-border)] bg-[var(--gp-surface-solid)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
                    }`}
                  >
                    <MaterialIcon name={opt.icon} size={15} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'minimizeOnCloseLabel')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'minimizeOnCloseHint')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.minimizeToTrayOnClose}
                onChange={(e) => onUpdateConfig({ minimizeToTrayOnClose: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
              />
            </label>

            <label className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'autostartLabel')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'autostartHint')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.autostart}
                onChange={(e) => onUpdateConfig({ autostart: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
              />
            </label>

            <label className="rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--gp-text)]">
                  {t(lang, 'micaLabel')}
                </div>
                <p className="m-0 mt-0.5 text-[11px] text-[var(--gp-text-secondary)]">
                  {t(lang, 'micaHint')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.micaEnabled}
                onChange={(e) => onUpdateConfig({ micaEnabled: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
              />
            </label>
          </div>
        )}
      </main>
    </div>
  );
}
