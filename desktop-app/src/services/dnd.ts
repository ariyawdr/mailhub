import type { DndConfig } from '../types';

function parseMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match?.[1] || !match[2]) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isDndCurrentlyActive(dnd: DndConfig, now = new Date()): boolean {
  if (dnd.enabled) return true;

  if (dnd.snoozedUntil) {
    const target = Date.parse(dnd.snoozedUntil);
    if (Number.isFinite(target) && target > now.getTime()) {
      return true;
    }
  }

  if (dnd.quietHoursEnabled) {
    const start = parseMinutes(dnd.quietHoursStart);
    const end = parseMinutes(dnd.quietHoursEnd);
    if (start !== null && end !== null) {
      const current = now.getHours() * 60 + now.getMinutes();
      if (start <= end) {
        if (current >= start && current < end) return true;
      } else if (current >= start || current < end) {
        // Overnight window (e.g., 22:00 -> 08:00)
        return true;
      }
    }
  }

  return false;
}

export function snoozeUntilMinutes(minutes: number, now = new Date()): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

export function snoozeUntilTomorrowMorning(hour = 8, now = new Date()): string {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  next.setHours(hour, 0, 0, 0);
  return next.toISOString();
}
