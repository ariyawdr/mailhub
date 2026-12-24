import { useEffect, useRef, useState } from 'react';
import { MaterialIcon } from './MaterialIcon';

interface CopyButtonProps {
  value: string;
  label?: string;
  ariaLabel: string;
  copiedText?: string;
  failedText?: string;
  iconName?: string;
  className?: string;
  size?: 'sm' | 'md';
}

let lastAnnounced = '';

function fallbackCopy(text: string): boolean {
  const prev = document.activeElement as HTMLElement | null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    prev?.focus({ preventScroll: true });
  }
}

export function CopyButton({
  value,
  label,
  ariaLabel,
  copiedText = 'Copied',
  failedText = 'Copy failed',
  iconName = 'content_copy',
  className = '',
  size = 'sm',
}: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [announcement, setAnnouncement] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      ok = fallbackCopy(value);
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    setState(ok ? 'copied' : 'failed');

    let msg = ok ? copiedText : failedText;
    if (msg === lastAnnounced) msg += '\u00A0';
    lastAnnounced = msg;
    setAnnouncement(msg);

    timerRef.current = setTimeout(() => {
      setState('idle');
      setAnnouncement('');
    }, 1900);
  };

  const iconSize = size === 'sm' ? 14 : 16;

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => void handleCopy(e)}
        aria-label={label ? undefined : ariaLabel}
        data-copied={state === 'copied' ? '' : undefined}
        data-failed={state === 'failed' ? '' : undefined}
        className={`inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md border border-[var(--gp-border)] bg-[var(--gp-surface-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--gp-text)] transition hover:bg-[var(--gp-surface-hover)] cursor-pointer ${className}`}
      >
        <MaterialIcon
          name={state === 'copied' ? 'check' : state === 'failed' ? 'close' : iconName}
          size={iconSize}
          className={
            state === 'copied'
              ? 'text-[var(--gp-success)]'
              : state === 'failed'
                ? 'text-[var(--gp-danger)]'
                : ''
          }
        />
        {label && (
          <span className="whitespace-nowrap">
            {state === 'copied' ? copiedText : state === 'failed' ? failedText : label}
          </span>
        )}
      </button>
      <span
        role="status"
        className={`pointer-events-none absolute -top-7 start-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--gp-text)] px-2 py-0.5 text-[11px] font-medium text-[var(--gp-surface-solid)] shadow-sm transition-opacity ${
          !label && announcement ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {announcement}
      </span>
    </span>
  );
}
