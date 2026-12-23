/**
 * Expiry rules for vehicle documents (and later driver documents).
 * Pure functions with no Angular dependency, so they are easy to unit-test.
 *
 * A document dated D is valid through the end of D:
 *   - expired: D is before today
 *   - due:     D is today or within the next 30 days
 *   - ok:      D is more than 30 days away
 *   - missing: no date entered
 */

export type ExpiryStatus = 'missing' | 'expired' | 'due' | 'ok';

export const DUE_SOON_DAYS = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Today's date as "YYYY-MM-DD" in local time. */
export function todayIso(now = new Date()): string {
  return toIsoDate(now);
}

/** The date `days` from today as "YYYY-MM-DD" (negative = in the past). */
export function isoInDays(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return toIsoDate(d);
}

/** "2026-12-23" + 30 -> "2027-01-22". Calendar days, unaffected by time zones and daylight saving. */
export function addDays(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Whole calendar days from today until the date (negative when it has passed). */
export function daysUntil(dateIso: string, now = new Date()): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / MS_PER_DAY);
}

export function expiryStatus(dateIso: string | null | undefined, now = new Date()): ExpiryStatus {
  if (!dateIso) return 'missing';
  const days = daysUntil(dateIso, now);
  if (days < 0) return 'expired';
  if (days <= DUE_SOON_DAYS) return 'due';
  return 'ok';
}

/** Worst first: expired, due, missing, ok. */
export const STATUS_SEVERITY: Record<ExpiryStatus, number> = { expired: 3, due: 2, missing: 1, ok: 0 };

/** "Expired 6 days ago", "Expires today", "In 9 days", "No date" */
export function expiryText(dateIso: string | null | undefined, now = new Date()): string {
  if (!dateIso) return 'No date';
  const days = daysUntil(dateIso, now);
  if (days < -1) return `Expired ${-days} days ago`;
  if (days === -1) return 'Expired yesterday';
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  return `In ${days} days`;
}

export const EXPIRY_LABELS: Record<ExpiryStatus, string> = {
  expired: 'Expired',
  due: 'Due within 30 days',
  missing: 'No date',
  ok: 'OK',
};

function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
