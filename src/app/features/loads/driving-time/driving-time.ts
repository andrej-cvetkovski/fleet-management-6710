import { AETR, AetrStatus, NextStopKind, nextStopSeverity } from '../aetr';
import { formatMinutes } from '../load.model';

const SHORT: Record<NextStopKind, string> = {
  break: 'Break',
  daily_rest: 'Daily rest',
  weekly_limit: 'Weekly limit',
  fortnight_limit: '2-week limit',
};

export interface DrivingSummary {
  text: string;
  /** Pill class: ok / due / expired, or "" for neutral. */
  tone: 'ok' | 'due' | 'expired' | '';
  icon: string;
}

/** One line for tables and the dashboard: "Break in 30 min", "On a break · 25 min to go"… */
export function drivingSummary(s: AetrStatus): DrivingSummary {
  const { kind, inMin } = s.next;
  if (!s.driving && s.breakStillNeededMin > 0) {
    return { text: `On a break · ${formatMinutes(s.breakStillNeededMin)} to go`, tone: 'due', icon: 'coffee' };
  }
  if (inMin <= 0) {
    return { text: `${SHORT[kind]} needed now`, tone: 'expired', icon: 'error' };
  }
  if (s.driving) {
    const tone = nextStopSeverity(inMin);
    return { text: `${SHORT[kind]} in ${formatMinutes(inMin)}`, tone, icon: tone === 'ok' ? 'check_circle' : 'schedule' };
  }
  return { text: `${formatMinutes(inMin)} driving left`, tone: 'ok', icon: 'check_circle' };
}

/** A limit as a bar: "6 h 50 min of 9 h". */
export interface DrivingMeter {
  label: string;
  used: number;
  limit: number;
  text: string;
  percent: number;
  tone: 'ok' | 'due' | 'expired';
}

export function drivingMeters(s: AetrStatus): DrivingMeter[] {
  const meter = (label: string, used: number, limit: number): DrivingMeter => {
    const left = limit - used;
    return {
      label,
      used,
      limit,
      text: `${formatMinutes(used)} of ${formatMinutes(limit)}`,
      percent: Math.min(100, Math.round((used / limit) * 100)),
      tone: nextStopSeverity(left),
    };
  };
  return [
    meter('Since last break', s.continuousMin, AETR.continuousMax),
    meter('Today', s.dailyMin, s.dailyLimitMin),
    meter('This week', s.weeklyMin, AETR.weeklyMax),
    meter('Last two weeks', s.fortnightMin, AETR.fortnightMax),
  ];
}
