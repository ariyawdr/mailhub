import { useState } from 'react';
import type { LanguageCode } from '../../types';
import { MaterialIcon } from '../MaterialIcon';

/**
 * Lightweight zero-dependency React 19 Stepper & StatusMark adapted from
 * mmdju/farsify (Farsify Components License v1.0 — see LICENSE.md in this folder).
 * Pure CSS transitions + RTL-first layout with zero external motion/animation bundle.
 */

export interface StepItem {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface FirstRunStepperProps {
  steps: StepItem[];
  lang: LanguageCode;
  onFinish: () => void;
  onDismiss: () => void;
}

export function FirstRunStepper({ steps, lang, onFinish, onDismiss }: FirstRunStepperProps) {
  const [active, setActive] = useState(0);
  const isFa = lang === 'fa';
  const current = steps[active];
  if (!current) return null;
  const isLast = active === steps.length - 1;

  return (
    <section
      aria-label={isFa ? 'راهنمای شروع' : 'Getting started guide'}
      className="mx-3 mb-2 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface-elevated)] p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {steps.map((step, i) => {
            const done = i < active;
            const currentStep = i === active;
            return (
              <button
                key={step.title}
                type="button"
                onClick={() => setActive(i)}
                aria-label={step.title}
                aria-current={currentStep ? 'step' : undefined}
                className={`inline-flex h-5 items-center justify-center rounded-full border text-[10px] font-semibold transition cursor-pointer ${
                  currentStep
                    ? 'w-7 border-[var(--gp-accent)] bg-[var(--gp-accent-solid)] text-[var(--gp-accent-on)]'
                    : done
                      ? 'w-5 border-transparent bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                      : 'w-5 border-[var(--gp-border-strong)] bg-transparent text-[var(--gp-text-muted)]'
                }`}
              >
                {done ? '✓' : isFa ? ['۱', '۲', '۳', '۴'][i] ?? i + 1 : i + 1}
              </button>
            );
          })}
          <span className="ms-1 text-[11px] font-semibold text-[var(--gp-text-secondary)]">
            {isFa ? 'راهنمای سریع شروع' : 'Quick setup'}
          </span>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label={isFa ? 'بستن راهنما' : 'Dismiss guide'}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--gp-text-muted)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)] cursor-pointer"
        >
          <MaterialIcon name="close" size={14} />
        </button>
      </div>

      <p className="m-0 text-[12px] font-semibold text-[var(--gp-text)]">{current.title}</p>
      <p className="mt-0.5 mb-2.5 text-[11px] leading-[1.65] text-[var(--gp-text-secondary)]">
        {current.description}
      </p>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {current.actionLabel && current.onAction && (
            <button
              type="button"
              onClick={current.onAction}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--gp-border-strong)] bg-[var(--gp-surface-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--gp-accent)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
            >
              {current.actionLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {active > 0 && (
            <button
              type="button"
              onClick={() => setActive((s) => Math.max(0, s - 1))}
              className="rounded-lg border border-[var(--gp-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] cursor-pointer"
            >
              {isFa ? 'قبلی' : 'Back'}
            </button>
          )}
          <button
            type="button"
            onClick={() => (isLast ? onFinish() : setActive((s) => s + 1))}
            className="rounded-lg bg-[var(--gp-accent-solid)] px-3 py-1 text-[11px] font-semibold text-[var(--gp-accent-on)] hover:opacity-90 cursor-pointer"
          >
            {isLast ? (isFa ? 'متوجه شدم' : 'Got it') : isFa ? 'مرحله بعد' : 'Next'}
          </button>
        </div>
      </div>
    </section>
  );
}

export function StatusMark({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
        ok
          ? 'bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
          : 'bg-[var(--gp-surface-elevated)] text-[var(--gp-text-muted)]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-[var(--gp-accent)]' : 'bg-[var(--gp-text-muted)]'}`}
      />
      <span>{label}</span>
    </span>
  );
}
