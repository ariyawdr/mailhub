import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { snoozeUntilMinutes, snoozeUntilTomorrowMorning } from '../services/dnd';
import type { DndConfig, LanguageCode } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface DndMenuProps {
  dnd: DndConfig;
  dndActive: boolean;
  lang: LanguageCode;
  onChange: (next: DndConfig) => void;
}

export function DndMenu({ dnd, dndActive, lang, onChange }: DndMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={dndActive ? t(lang, 'dndActive') : t(lang, 'dnd')}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition ${
          dndActive
            ? 'bg-[var(--gp-warning-soft)] text-[var(--gp-warning)]'
            : 'text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)]'
        }`}
      >
        <MaterialIcon name={dndActive ? 'notifications_off' : 'notifications'} size={19} />
      </button>

      {open && (
        <div
          role="menu"
          className="gp-enter absolute end-0 top-10 z-40 w-56 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-solid)] p-1.5 shadow-xl"
        >
          {dndActive && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onChange({ ...dnd, enabled: false, snoozedUntil: null });
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-medium text-[var(--gp-success)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
            >
              <MaterialIcon name="notifications_active" size={16} />
              <span>{t(lang, 'dndTurnOff')}</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onChange({ ...dnd, enabled: false, snoozedUntil: snoozeUntilMinutes(30) });
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
          >
            <MaterialIcon name="schedule" size={16} className="text-[var(--gp-text-secondary)]" />
            <span>{t(lang, 'dndSnooze30m')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onChange({ ...dnd, enabled: false, snoozedUntil: snoozeUntilMinutes(60) });
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
          >
            <MaterialIcon name="schedule" size={16} className="text-[var(--gp-text-secondary)]" />
            <span>{t(lang, 'dndSnooze1h')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onChange({ ...dnd, enabled: false, snoozedUntil: snoozeUntilTomorrowMorning(8) });
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
          >
            <MaterialIcon name="wb_twilight" size={16} className="text-[var(--gp-text-secondary)]" />
            <span>{t(lang, 'dndSnoozeTomorrow')}</span>
          </button>
          <div className="my-1 border-t border-[var(--gp-border)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onChange({ ...dnd, enabled: !dnd.enabled, snoozedUntil: null });
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
          >
            <MaterialIcon name="bedtime" size={16} className="text-[var(--gp-text-secondary)]" />
            <span>{dnd.enabled ? t(lang, 'dndTurnOff') : t(lang, 'dndTurnOn')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
