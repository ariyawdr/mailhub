import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyLanguageToDocument, applyThemeToDocument, t } from '../i18n';
import { BrowserBridgeProvider } from '../providers/browser-bridge-provider';
import { MockPreviewProvider, createDefaultConfig } from '../providers/mock-provider';
import { isDndCurrentlyActive } from '../services/dnd';
import { playNotificationSound, speakAlert } from '../services/sound';
import { isTauriRuntime, safeInvoke, safeListen } from '../services/tauri-bridge';
import type {
  AppConfig,
  ConnectionInfo,
  EmailActionKind,
  EmailMessage,
  LinkedWorkAccount,
  MailboxSyncPayload,
} from '../types';

export interface ActiveToastAlert {
  id: string;
  message: EmailMessage;
  createdAt: number;
}

export function usePulseApp() {
  const isTauri = isTauriRuntime();
  const providerRef = useRef(isTauri ? new BrowserBridgeProvider() : new MockPreviewProvider());
  const [config, setConfig] = useState<AppConfig>(createDefaultConfig);
  const configRef = useRef(config);
  configRef.current = config;

  const [snapshot, setSnapshot] = useState<MailboxSyncPayload | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo>({
    connected: false,
    browser: 'unknown',
    clientCount: 0,
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<ActiveToastAlert[]>([]);
  const [customSoundUrls, setCustomSoundUrls] = useState<Record<string, string>>({});
  const customSoundUrlsRef = useRef(customSoundUrls);
  customSoundUrlsRef.current = customSoundUrls;
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 3400);
  }, []);

  const dismissAlert = useCallback((alertId: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const triggerIncomingAlert = useCallback((msg: EmailMessage) => {
    const cfg = configRef.current;
    if (!cfg.notificationsEnabled || isDndCurrentlyActive(cfg.dnd)) {
      return;
    }

    if (cfg.playSoundOnMessage) {
      const accPref = cfg.accounts[msg.accountEmail.toLowerCase()];
      const preset = accPref?.soundPreset ?? cfg.defaultSoundPreset;
      const customUrl =
        customSoundUrlsRef.current[msg.accountEmail] ?? customSoundUrlsRef.current['default'];
      void playNotificationSound(preset, customUrl);
    }

    if (cfg.ttsEnabled) {
      void speakAlert(`${msg.author.name}: ${msg.subject}`);
    }

    const alertId = `${msg.id}_${Date.now()}`;
    setAlerts((prev) => [{ id: alertId, message: msg, createdAt: Date.now() }, ...prev].slice(0, 4));
    setTimeout(() => {
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    }, 6500);
  }, []);

  useEffect(() => {
    applyThemeToDocument(config.theme);
  }, [config.theme]);

  useEffect(() => {
    applyLanguageToDocument(config.language);
  }, [config.language]);

  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    let unlistenDnd: (() => void) | undefined;

    void (async () => {
      try {
        if (isTauri) {
          const loadedCfg = await safeInvoke<AppConfig>('get_config');
          if (active) setConfig(loadedCfg);
        }
        const [conn, snap] = await Promise.all([
          providerRef.current.getConnectionInfo(),
          providerRef.current.getSnapshot(),
        ]);
        if (!active) return;
        setConnection(conn);
        setSnapshot(snap);

        cleanup = await providerRef.current.subscribe({
          onConnectionChanged: (next) => {
            if (active) setConnection(next);
          },
          onMailboxUpdated: (nextSnap) => {
            if (active) setSnapshot(nextSnap);
          },
          onNewEmailAlert: (msg) => {
            if (active) triggerIncomingAlert(msg);
          },
          onActionResult: (res) => {
            if (!active) return;
            if (res.fallbackOpened) {
              showNotice(res.message || t(configRef.current.language, 'actionNoticeFallback'));
            } else if (res.message) {
              showNotice(res.message);
            }
          },
        });

        unlistenDnd = await safeListen('pulse://toggle-dnd', () => {
          setConfig((prev) => ({
            ...prev,
            dnd: { ...prev.dnd, enabled: !prev.dnd.enabled, snoozedUntil: null },
          }));
        });
      } catch {
        // Keep defaults gracefully if IPC is unavailable.
      }
    })();

    return () => {
      active = false;
      cleanup?.();
      unlistenDnd?.();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [isTauri, showNotice, triggerIncomingAlert]);

  const updateConfig = useCallback(
    async (patch: Partial<AppConfig> | ((prev: AppConfig) => AppConfig)) => {
      let computed: AppConfig | null = null;
      setConfig((prev) => {
        const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
        computed = next;
        return next;
      });
      if (isTauri && computed) {
        try {
          await safeInvoke<AppConfig>('save_config', { config: computed });
        } catch {
          // Ignore transient IPC error.
        }
      }
    },
    [isTauri],
  );

  const regenerateToken = useCallback(async () => {
    if (isTauri) {
      const next = await safeInvoke<AppConfig>('regenerate_pairing_token');
      setConfig(next);
      return;
    }
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await updateConfig((prev) => ({ ...prev, pairingToken: hex }));
  }, [isTauri, updateConfig]);

  const refreshNow = useCallback(async () => {
    setIsSyncing(true);
    try {
      await providerRef.current.refresh();
    } finally {
      setTimeout(() => setIsSyncing(false), 380);
    }
  }, []);

  const performAction = useCallback(
    async (action: EmailActionKind, message: EmailMessage) => {
      const res = await providerRef.current.executeAction(action, message);
      if (res.fallbackOpened) {
        showNotice(res.message || t(configRef.current.language, 'actionNoticeFallback'));
      } else if (res.ok && action !== 'open_thread') {
        showNotice(t(configRef.current.language, 'actionNoticeDone'));
      } else if (res.message) {
        showNotice(res.message);
      }
    },
    [showNotice],
  );

  const replyToMessage = useCallback(
    async (message: EmailMessage, body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      const res = await providerRef.current.replyMessage(message, trimmed);
      if (res.ok) {
        showNotice(
          res.fallbackOpened
            ? t(configRef.current.language, 'replyOpenedInBrowser')
            : t(configRef.current.language, 'replySent'),
        );
      } else if (res.message) {
        showNotice(res.message);
      }
      return res.ok;
    },
    [showNotice],
  );

  const addWorkAccount = useCallback(
    async (work: LinkedWorkAccount) => {
      await updateConfig((prev) => ({
        ...prev,
        linkedWorkAccounts: [...prev.linkedWorkAccounts, work],
        accounts: {
          ...prev.accounts,
          [work.email.toLowerCase()]: {
            enabled: work.enabled,
            color: work.color,
            label: work.labelOrQuery || 'inbox',
            soundPreset: (work.soundPreset as AppConfig['defaultSoundPreset']) || undefined,
          },
        },
      }));
      if (providerRef.current instanceof MockPreviewProvider) {
        providerRef.current.addLinkedAccount(work);
      }
      showNotice(t(configRef.current.language, 'workAccountAdded', { email: work.email }));
    },
    [showNotice, updateConfig],
  );

  const removeWorkAccount = useCallback(
    async (id: string, email: string) => {
      await updateConfig((prev) => ({
        ...prev,
        linkedWorkAccounts: prev.linkedWorkAccounts.filter((w) => w.id !== id),
      }));
      if (providerRef.current instanceof MockPreviewProvider) {
        providerRef.current.removeLinkedAccount(email);
      }
    },
    [updateConfig],
  );

  const minimizeWindow = useCallback(() => {
    if (isTauri) {
      void safeInvoke('minimize_to_tray');
    } else {
      setIsMinimized(true);
    }
  }, [isTauri]);

  const testAlertAndSound = useCallback(() => {
    if (isTauri) {
      void safeInvoke('test_notification');
    }
    const sample: EmailMessage = {
      id: `test_${Date.now()}`,
      threadId: 'test',
      accountEmail: 'info@studio-aria.ir',
      accountIndex: 0,
      label: 'inbox',
      author: { name: t(configRef.current.language, 'appName'), email: 'alerts@localhost' },
      subject: t(configRef.current.language, 'newMailAlertTitle'),
      snippet: t(configRef.current.language, 'playSoundHint'),
      receivedAt: new Date().toISOString(),
      threadUrl: 'https://mail.google.com/mail/u/0/#inbox',
      isUnread: true,
    };
    triggerIncomingAlert(sample);
  }, [isTauri, triggerIncomingAlert]);

  const dndActive = useMemo(() => isDndCurrentlyActive(config.dnd), [config.dnd]);

  const accounts = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.accounts.map((snap) => {
      const pref = config.accounts[snap.account.email.toLowerCase()];
      return {
        ...snap,
        enabled: pref?.enabled ?? true,
        account: {
          ...snap.account,
          color: pref?.color ?? snap.account.color ?? '#1E5F7A',
          label: pref?.label || snap.account.label,
        },
      };
    });
  }, [snapshot, config.accounts]);

  const totalUnread = useMemo(
    () => accounts.filter((a) => a.enabled).reduce((sum, a) => sum + a.account.unreadCount, 0),
    [accounts],
  );

  return {
    isTauri,
    config,
    snapshot,
    accounts,
    totalUnread,
    connection,
    isSyncing,
    isMinimized,
    setIsMinimized,
    dndActive,
    notice,
    alerts,
    dismissAlert,
    customSoundUrls,
    setCustomSoundUrls,
    updateConfig,
    regenerateToken,
    refreshNow,
    performAction,
    replyToMessage,
    addWorkAccount,
    removeWorkAccount,
    minimizeWindow,
    testAlertAndSound,
    showNotice,
  };
}
