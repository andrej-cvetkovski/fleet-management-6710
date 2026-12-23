import { RoadEvent, isDrivingAfter } from './load.model';

/**
 * Driving-time estimate under the AETR rules (the same limits as EU Regulation 561/2006).
 *
 * It works only from the dispatcher's updates, not from the tachograph: the driver counts as
 * driving from a "departed", "position", "driving again" or "crossed the border" update until
 * the next update that stops the truck (break, border, unloaded). Any stop counts as rest.
 * Before the first update we know nothing, so the driver is assumed to be rested.
 */
export const AETR = {
  /** Driving allowed before a break. */
  continuousMax: 4.5 * 60,
  /** A full break; or 15 min followed later by 30 min (split break). */
  breakFull: 45,
  splitFirst: 15,
  splitSecond: 30,
  /** Daily driving: 9 h, or 10 h on at most two days a week. */
  dailyMax: 9 * 60,
  dailyExtended: 10 * 60,
  extensionsPerWeek: 2,
  /** A stop at least this long counts as the daily rest (reduced daily rest is 9 h). */
  dailyRest: 9 * 60,
  /** 56 h in a week (Monday 00:00 to Sunday 24:00, UTC), 90 h in two consecutive weeks. */
  weeklyMax: 56 * 60,
  fortnightMax: 90 * 60,
} as const;

export interface DrivingInterval {
  start: number;
  end: number;
}

export type NextStopKind = 'break' | 'daily_rest' | 'weekly_limit' | 'fortnight_limit';

export interface AetrStatus {
  /** Any driving logged at all. */
  hasData: boolean;
  /** Behind the wheel right now (according to the last update). */
  driving: boolean;
  /** Minutes stopped so far, when not driving. */
  restingMin: number | null;
  /** Driving since the last qualifying break. */
  continuousMin: number;
  /** Driving since the last daily rest. */
  dailyMin: number;
  /** 9 h, or 10 h when today is (already) one of the two extended days. */
  dailyLimitMin: number;
  /** 10-hour days still available this week. */
  extensionsLeft: number;
  weeklyMin: number;
  fortnightMin: number;
  /** The first limit the driver will reach, and how much driving is left until then (negative = over). */
  next: { kind: NextStopKind; inMin: number };
  /** While on a break that isn't long enough yet: minutes still needed. Otherwise 0. */
  breakStillNeededMin: number;
}

export const NEXT_STOP_LABELS: Record<NextStopKind, string> = {
  break: '45-minute break',
  daily_rest: 'daily rest',
  weekly_limit: 'weekly driving limit (56 h)',
  fortnight_limit: 'two-week driving limit (90 h)',
};

/**
 * The driving periods of one driver, from the road events of each of their loads.
 * `eventsByLoad` holds one list per load; the order inside a list doesn't matter.
 */
export function drivingIntervals(eventsByLoad: readonly (readonly RoadEvent[])[], now: number): DrivingInterval[] {
  const raw: DrivingInterval[] = [];
  for (const events of eventsByLoad) {
    const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    sorted.forEach((event, i) => {
      if (!isDrivingAfter(event.kind)) return;
      const start = Date.parse(event.at);
      const end = Math.min(i + 1 < sorted.length ? Date.parse(sorted[i + 1].at) : now, now);
      if (end > start) raw.push({ start, end });
    });
  }
  // Merge overlaps (e.g. a "position" update inside a driving stretch, or two loads at once).
  raw.sort((a, b) => a.start - b.start);
  const merged: DrivingInterval[] = [];
  for (const iv of raw) {
    const last = merged.at(-1);
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else merged.push({ ...iv });
  }
  return merged;
}

/** Monday 00:00 UTC of the week that contains `t`. */
export function weekStart(t: number): number {
  const d = new Date(t);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMonday);
}

const minutes = (ms: number) => ms / 60_000;

export function aetrStatus(intervals: readonly DrivingInterval[], now: number): AetrStatus {
  let continuous = 0;
  let had15 = false;
  let day = { start: null as number | null, minutes: 0 };
  const finishedDays: { start: number; minutes: number }[] = [];

  const rest = (length: number) => {
    if (length >= AETR.dailyRest) {
      if (day.start !== null) finishedDays.push({ start: day.start, minutes: day.minutes });
      day = { start: null, minutes: 0 };
      continuous = 0;
      had15 = false;
    } else if (length >= AETR.breakFull || (had15 && length >= AETR.splitSecond)) {
      continuous = 0;
      had15 = false;
    } else if (length >= AETR.splitFirst) {
      had15 = true;
    }
  };

  let previousEnd: number | null = null;
  for (const iv of intervals) {
    if (iv.start >= now) break;
    const end = Math.min(iv.end, now);
    if (previousEnd !== null) rest(minutes(iv.start - previousEnd));
    const length = minutes(end - iv.start);
    continuous += length;
    day.start ??= iv.start;
    day.minutes += length;
    previousEnd = end;
  }

  const hasData = previousEnd !== null;
  const driving = hasData && previousEnd! >= now;
  let restingMin: number | null = null;
  let breakStillNeededMin = 0;
  if (hasData && !driving) {
    restingMin = minutes(now - previousEnd!);
    const neededBefore = had15 ? AETR.splitSecond : AETR.breakFull;
    const drovenBefore = continuous;
    rest(restingMin);
    if (drovenBefore > 0 && continuous > 0) breakStillNeededMin = Math.max(0, neededBefore - restingMin);
  }

  const thisWeek = weekStart(now);
  const lastWeek = thisWeek - 7 * 24 * 60 * 60_000;
  const extensionsUsed = finishedDays.filter((d) => d.start >= thisWeek && d.minutes > AETR.dailyMax).length;
  const extensionsLeft = Math.max(0, AETR.extensionsPerWeek - extensionsUsed);
  const dailyLimitMin = day.minutes > AETR.dailyMax && extensionsLeft > 0 ? AETR.dailyExtended : AETR.dailyMax;

  const drivenSince = (from: number) =>
    intervals.reduce((sum, iv) => sum + Math.max(0, minutes(Math.min(iv.end, now) - Math.max(iv.start, from))), 0);
  const weeklyMin = drivenSince(thisWeek);
  const fortnightMin = drivenSince(lastWeek);

  // The first limit reached wins; on a tie the longer stop (it covers the shorter one).
  const candidates: { kind: NextStopKind; inMin: number }[] = [
    { kind: 'break', inMin: AETR.continuousMax - continuous },
    { kind: 'daily_rest', inMin: dailyLimitMin - day.minutes },
    { kind: 'weekly_limit', inMin: AETR.weeklyMax - weeklyMin },
    { kind: 'fortnight_limit', inMin: AETR.fortnightMax - fortnightMin },
  ];
  const next = candidates.reduce((best, c) => (c.inMin <= best.inMin ? c : best));

  return {
    hasData,
    driving,
    restingMin,
    continuousMin: continuous,
    dailyMin: day.minutes,
    dailyLimitMin,
    extensionsLeft: day.minutes > AETR.dailyMax ? Math.max(0, extensionsLeft - 1) : extensionsLeft,
    weeklyMin,
    fortnightMin,
    next,
    breakStillNeededMin,
  };
}

/** Pill colour for "break in …": ok, due (30 min or less), expired (now or over). */
export function nextStopSeverity(inMin: number): 'ok' | 'due' | 'expired' {
  return inMin <= 0 ? 'expired' : inMin <= 30 ? 'due' : 'ok';
}
