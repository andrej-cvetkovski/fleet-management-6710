import { AETR, DrivingInterval, aetrStatus, drivingIntervals, nextStopSeverity, weekStart } from './aetr';
import { RoadEvent, RoadEventKind } from './load.model';

const MIN = 60_000;
/** Saturday 26 Dec 2026, 12:00 UTC. The week started on Monday 21 Dec. */
const NOW = Date.UTC(2026, 11, 26, 12, 0);

let seq = 0;
function ev(kind: RoadEventKind, minutesAgo: number, loadId = 'l-1'): RoadEvent {
  return { id: `e-${++seq}`, loadId, kind, at: new Date(NOW - minutesAgo * MIN).toISOString(), place: null, note: '', createdAt: '' };
}

/** Builds a timeline backwards from NOW: [drive 120, stop 45, drive 60] ends right now. */
function timeline(...steps: number[]): DrivingInterval[] {
  const total = steps.reduce((a, b) => a + b, 0);
  let t = NOW - total * MIN;
  const out: DrivingInterval[] = [];
  steps.forEach((length, i) => {
    if (i % 2 === 0) out.push({ start: t, end: t + length * MIN });
    t += length * MIN;
  });
  return out;
}

/** Driving on a given day of December 2026, UTC. */
function on(day: number, hour: number, minutes: number): DrivingInterval {
  const start = Date.UTC(2026, 11, day, hour);
  return { start, end: start + minutes * MIN };
}

describe('drivingIntervals', () => {
  it('counts driving from departure until the next stop, and up to now when still driving', () => {
    const events = [ev('departed', 300), ev('position', 240), ev('break', 180), ev('resumed', 135), ev('position', 20)];
    expect(drivingIntervals([events], NOW)).toEqual([
      { start: NOW - 300 * MIN, end: NOW - 180 * MIN },
      { start: NOW - 135 * MIN, end: NOW },
    ]);
  });

  it('stops counting at the border and after unloading', () => {
    const events = [ev('departed', 200), ev('at_border', 140), ev('border_crossed', 100), ev('unloaded', 40)];
    expect(drivingIntervals([events], NOW)).toEqual([
      { start: NOW - 200 * MIN, end: NOW - 140 * MIN },
      { start: NOW - 100 * MIN, end: NOW - 40 * MIN },
    ]);
  });

  it('combines the loads of one driver in time order, whatever order the events come in', () => {
    const first = [ev('unloaded', 600, 'a'), ev('departed', 700, 'a')];
    const second = [ev('departed', 60, 'b')];
    expect(drivingIntervals([second, first], NOW)).toEqual([
      { start: NOW - 700 * MIN, end: NOW - 600 * MIN },
      { start: NOW - 60 * MIN, end: NOW },
    ]);
  });
});

describe('aetrStatus', () => {
  it('assumes a rested driver when nothing is logged', () => {
    const s = aetrStatus([], NOW);
    expect(s.hasData).toBe(false);
    expect(s.next).toEqual({ kind: 'break', inMin: AETR.continuousMax });
  });

  it('counts down to the 45-minute break while driving', () => {
    const s = aetrStatus(timeline(230), NOW);
    expect(s.driving).toBe(true);
    expect(s.continuousMin).toBe(230);
    expect(s.next).toEqual({ kind: 'break', inMin: 40 });
  });

  it('a 45-minute break resets the 4.5 hours', () => {
    const s = aetrStatus(timeline(120, 45, 60), NOW);
    expect(s.continuousMin).toBe(60);
    expect(s.next.inMin).toBe(210);
    expect(s.dailyMin).toBe(180);
  });

  it('a shorter stop does not', () => {
    const s = aetrStatus(timeline(120, 40, 60), NOW);
    expect(s.continuousMin).toBe(180);
  });

  it('accepts a split break of 15 then 30 minutes', () => {
    const s = aetrStatus(timeline(120, 15, 60, 30, 50), NOW);
    expect(s.continuousMin).toBe(50);
  });

  it('does not accept the split the other way round (30 then 15)', () => {
    const s = aetrStatus(timeline(100, 30, 60, 15, 50), NOW);
    expect(s.continuousMin).toBe(210);
  });

  it('shows when the break is overdue', () => {
    const s = aetrStatus(timeline(300), NOW);
    expect(s.next.inMin).toBe(-30);
    expect(nextStopSeverity(s.next.inMin)).toBe('expired');
    expect(nextStopSeverity(20)).toBe('due');
    expect(nextStopSeverity(31)).toBe('ok');
  });

  it('during a break, says how much longer it must last', () => {
    const s = aetrStatus(timeline(240, 20), NOW);
    expect(s.driving).toBe(false);
    expect(s.restingMin).toBe(20);
    expect(s.breakStillNeededMin).toBe(25);
  });

  it('after an earlier 15-minute stop, only 30 minutes are needed', () => {
    const s = aetrStatus(timeline(120, 15, 120, 20), NOW);
    expect(s.breakStillNeededMin).toBe(10);
  });

  it('once the break is long enough, the full 4.5 hours are available again', () => {
    const s = aetrStatus(timeline(240, 50), NOW);
    expect(s.breakStillNeededMin).toBe(0);
    expect(s.next).toEqual({ kind: 'break', inMin: 270 });
  });

  it('warns before the 9-hour daily limit', () => {
    const s = aetrStatus(timeline(240, 45, 240, 45, 40), NOW);
    expect(s.dailyMin).toBe(520);
    expect(s.next).toEqual({ kind: 'daily_rest', inMin: 20 });
  });

  it('a long rest starts a new day', () => {
    const s = aetrStatus(timeline(240, 45, 240, 11 * 60, 30), NOW);
    expect(s.dailyMin).toBe(30);
    expect(s.continuousMin).toBe(30);
  });

  it('allows 10 hours on two days of the week', () => {
    // Monday and Tuesday were 10-hour days; today (Saturday) already 9 h 10.
    const intervals = [on(21, 6, 300), on(21, 12, 300), on(22, 6, 300), on(22, 12, 300), ...timeline(270, 45, 280)];
    const s = aetrStatus(intervals, NOW);
    expect(s.extensionsLeft).toBe(0);
    expect(s.dailyLimitMin).toBe(AETR.dailyMax);
    expect(s.next).toEqual({ kind: 'daily_rest', inMin: -10 });
  });

  it('uses the 10-hour limit when an extension is still free', () => {
    const s = aetrStatus(timeline(270, 45, 280), NOW);
    expect(s.dailyLimitMin).toBe(AETR.dailyExtended);
    expect(s.extensionsLeft).toBe(1);
    expect(s.next.kind).toBe('break');
  });

  it('adds up this week and the last two weeks', () => {
    const lastWeek = [14, 15, 16, 17, 18, 19].map((d) => on(d, 6, 540)); // 54 h
    const thisWeek = [21, 22, 23, 24].map((d) => on(d, 6, 540)); // 36 h
    const s = aetrStatus([...lastWeek, ...thisWeek], NOW);
    expect(s.weeklyMin).toBe(36 * 60);
    expect(s.fortnightMin).toBe(90 * 60);
    expect(s.next).toEqual({ kind: 'fortnight_limit', inMin: 0 });
  });

  it('starts the week on Monday 00:00 UTC', () => {
    expect(new Date(weekStart(NOW)).toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(weekStart(Date.UTC(2026, 11, 21, 0, 0))).toBe(Date.UTC(2026, 11, 21));
  });
});
