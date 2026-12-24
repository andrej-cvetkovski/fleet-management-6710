import { DrivingInterval, aetrStatus } from './aetr';
import { drivingLeft, estimateArrival, isUpdateTooOld, minutesLate, stopsText } from './arrival';

const MIN = 60_000;
/** Wednesday 23 Dec 2026, 12:00 UTC. */
const NOW = Date.UTC(2026, 11, 23, 12, 0);

/** Drive, stop, drive, stop… in minutes, ending now (same idea as in aetr.spec.ts). */
function statusAfter(...steps: number[]) {
  let t = NOW - steps.reduce((a, b) => a + b, 0) * MIN;
  const intervals: DrivingInterval[] = [];
  steps.forEach((length, i) => {
    if (i % 2 === 0) intervals.push({ start: t, end: t + length * MIN });
    t += length * MIN;
  });
  return aetrStatus(intervals, NOW);
}

/** The estimate, with the arrival as minutes from now. */
function estimate(drivingMin: number, steps: number[] = [], onBreak = false, now = NOW) {
  const e = estimateArrival(drivingMin, statusAfter(...steps), onBreak, now);
  return { ...e, inMin: (e.arrival - now) / MIN };
}

describe('drivingLeft', () => {
  it('uses 70 km/h and takes off what was driven since the position', () => {
    expect(drivingLeft(140, 0)).toBe(120);
    expect(drivingLeft(140, 30)).toBe(90);
    expect(drivingLeft(140, 500)).toBe(0);
  });
});

describe('isUpdateTooOld', () => {
  const ago = (minutes: number) => new Date(NOW - minutes * MIN).toISOString();

  it('is after 4 h 30 of driving without an update', () => {
    expect(isUpdateTooOld({ phase: 'driving', lastEventAt: ago(270) }, NOW)).toBe(false);
    expect(isUpdateTooOld({ phase: 'driving', lastEventAt: ago(271) }, NOW)).toBe(true);
  });

  it('does not apply to a driver who is resting', () => {
    expect(isUpdateTooOld({ phase: 'resting', lastEventAt: ago(600) }, NOW)).toBe(false);
  });
});

describe('estimateArrival', () => {
  it('needs no stop for up to 4 h 30 of driving', () => {
    expect(estimate(270)).toMatchObject({ inMin: 270, breaks: 0, dailyRests: 0 });
  });

  it('adds a 45-minute break after 4 h 30', () => {
    expect(estimate(271)).toMatchObject({ inMin: 271 + 45, breaks: 1, dailyRests: 0 });
  });

  it('adds an 11-hour rest after 9 hours of driving', () => {
    expect(estimate(540)).toMatchObject({ inMin: 540 + 45, breaks: 1, dailyRests: 0 });
    expect(estimate(600)).toMatchObject({ inMin: 600 + 45 + 660, breaks: 1, dailyRests: 1 });
  });

  it('handles a trip of several days', () => {
    // 9 h + rest + 9 h + rest + 2 h, with one break in each full day.
    expect(estimate(1200)).toMatchObject({ inMin: 1200 + 2 * 45 + 2 * 660, breaks: 2, dailyRests: 2 });
  });

  it('counts the driving already done', () => {
    expect(estimate(60, [240])).toMatchObject({ inMin: 60 + 45, breaks: 1 });
    expect(estimate(60, [270, 45, 270])).toMatchObject({ inMin: 60 + 660, breaks: 0, dailyRests: 1 });
  });

  it('stops at once when a break is overdue', () => {
    expect(estimate(60, [300])).toMatchObject({ inMin: 60 + 45, breaks: 1 });
  });

  it('first finishes the break the driver is on', () => {
    expect(estimate(60, [240, 20], true)).toMatchObject({ inMin: 60 + 25, breaks: 1 });
    expect(estimate(60, [240, 50], true)).toMatchObject({ inMin: 60, breaks: 0 });
  });

  it('takes a long stop as the daily rest and finishes it', () => {
    expect(estimate(120, [240, 45, 240, 300], true)).toMatchObject({ inMin: 120 + 360, dailyRests: 1 });
    expect(estimate(120, [240, 45, 240, 600], true)).toMatchObject({ inMin: 120 + 60, dailyRests: 1 });
    expect(estimate(120, [240, 45, 240, 700], true)).toMatchObject({ inMin: 120, dailyRests: 0 });
  });

  it('does not turn a long wait at the border into a daily rest', () => {
    expect(estimate(120, [240, 300], false)).toMatchObject({ inMin: 120, breaks: 0, dailyRests: 0 });
  });

  it('is now when no driving is left', () => {
    expect(estimate(0, [240, 20], true)).toMatchObject({ inMin: 0, breaks: 0 });
  });

  it('warns when the weekly limit comes before the arrival, but not after Monday', () => {
    const tired = { ...statusAfter(), weeklyMin: 55 * 60, fortnightMin: 80 * 60 };
    expect(estimateArrival(120, tired, false, NOW).weeklyLimitAhead).toBe(true);
    expect(estimateArrival(30, tired, false, NOW).weeklyLimitAhead).toBe(false);

    // Sunday 23:30: the first stretch is before Monday, the one after the 45-minute break is not.
    const sunday = Date.UTC(2026, 11, 27, 23, 30);
    const nearBreak = { ...tired, continuousMin: 240 };
    expect(estimateArrival(120, nearBreak, false, sunday).weeklyLimitAhead).toBe(false);
  });
});

describe('texts', () => {
  it('names the stops', () => {
    expect(stopsText({ breaks: 2, dailyRests: 1 })).toBe('2 breaks and 1 daily rest');
    expect(stopsText({ breaks: 0, dailyRests: 2 })).toBe('2 daily rests');
    expect(stopsText({ breaks: 0, dailyRests: 0 })).toBe('no stops needed');
  });

  it('says how late the arrival is', () => {
    expect(minutesLate(NOW, new Date(NOW - 90 * MIN).toISOString())).toBe(90);
    expect(minutesLate(NOW, new Date(NOW + 90 * MIN).toISOString())).toBe(0);
    expect(minutesLate(NOW, null)).toBe(0);
  });
});
