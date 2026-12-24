import { AETR, AetrStatus, weekStart } from './aetr';
import { Load } from './load.model';

/**
 * Arrival estimate that includes the driver's breaks and rests.
 *
 * It plays the rest of the trip forward from now: drive until the next AETR limit, stop as long
 * as the rule asks, and repeat until the remaining driving is done.
 * Not included: waiting at borders, traffic, and time spent at stops along the way.
 */
export const PLAN = {
  /** Average truck speed while driving. */
  speedKmh: 70,
  /** Plan the regular 11 h daily rest; the reduced 9 h is allowed only a few times. */
  dailyRest: 11 * 60,
  /** A driver already stopped this long is on the daily rest, not on a break. */
  longStop: 3 * 60,
} as const;

export interface ArrivalEstimate {
  /** Epoch milliseconds. */
  arrival: number;
  /** Driving still to do, in minutes. */
  drivingMin: number;
  /** Stops still ahead, including one the driver is on now. */
  breaks: number;
  dailyRests: number;
  /** The weekly or two-week driving limit may come first, which would mean a longer rest. */
  weeklyLimitAhead: boolean;
}

/** Minutes of driving for a distance, less what was driven since the position was recorded. */
export function drivingLeft(km: number, drivenSinceMin: number): number {
  return Math.max(0, (km / PLAN.speedKmh) * 60 - drivenSinceMin);
}

/**
 * "Driving" with no update for 4 h 30: the driver must have stopped by now without it being recorded,
 * so we no longer know where the truck is and an estimate would be a guess.
 */
export function isUpdateTooOld(load: Pick<Load, 'phase' | 'lastEventAt'>, now: number): boolean {
  return load.phase === 'driving' && !!load.lastEventAt && now - Date.parse(load.lastEventAt) > AETR.continuousMax * 60_000;
}

/** `onBreak` is true only for a break the dispatcher recorded, not for waiting at a border. */
export function estimateArrival(drivingMin: number, status: AetrStatus, onBreak: boolean, now: number): ArrivalEstimate {
  let waited = 0;
  let driven = 0;
  let breaks = 0;
  let dailyRests = 0;
  let sinceBreak = status.continuousMin;
  let today = status.dailyMin;
  let todayLimit: number = status.dailyLimitMin;
  let weeklyLimitAhead = false;

  const takeBreak = (length: number) => {
    waited += length;
    breaks++;
    sinceBreak = 0;
  };
  const takeDailyRest = (length: number) => {
    waited += length;
    dailyRests++;
    sinceBreak = 0;
    today = 0;
    todayLimit = AETR.dailyMax;
  };

  // First finish the stop the driver is on now.
  const rested = status.restingMin ?? 0;
  if (onBreak && drivingMin > 0) {
    if (rested >= PLAN.longStop || today >= todayLimit) {
      if (rested < PLAN.dailyRest) takeDailyRest(PLAN.dailyRest - rested);
    } else if (status.breakStillNeededMin > 0) {
      takeBreak(status.breakStillNeededMin);
    }
  }

  const minutesToMonday = (weekStart(now) + 7 * 24 * 60 * 60_000 - now) / 60_000;
  const weekLeft = Math.min(AETR.weeklyMax - status.weeklyMin, AETR.fortnightMax - status.fortnightMin);

  while (driven < drivingMin) {
    if (today >= todayLimit) {
      takeDailyRest(PLAN.dailyRest);
    } else if (sinceBreak >= AETR.continuousMax) {
      takeBreak(AETR.breakFull);
    } else {
      const stretch = Math.min(drivingMin - driven, todayLimit - today, AETR.continuousMax - sinceBreak);
      // The weekly totals start again on Monday, so only driving before then counts.
      if (waited + driven < minutesToMonday && driven + stretch > weekLeft) weeklyLimitAhead = true;
      driven += stretch;
      sinceBreak += stretch;
      today += stretch;
    }
  }

  return { arrival: now + (waited + drivingMin) * 60_000, drivingMin, breaks, dailyRests, weeklyLimitAhead };
}

/** "2 breaks and 1 daily rest", or "no stops needed". */
export function stopsText(e: Pick<ArrivalEstimate, 'breaks' | 'dailyRests'>): string {
  const count = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
  return [count(e.breaks, 'break'), count(e.dailyRests, 'daily rest')].filter(Boolean).join(' and ') || 'no stops needed';
}

/** Whole minutes after the planned time; 0 when on time or when nothing is planned. */
export function minutesLate(arrival: number, plannedAt: string | null | undefined): number {
  return plannedAt ? Math.max(0, Math.round((arrival - Date.parse(plannedAt)) / 60_000)) : 0;
}
