import { daysUntil, expiryStatus, expiryText, isoInDays } from './expiry';

// Fixed "now" so the tests don't depend on the day they run. Late evening, to catch off-by-one errors.
const now = new Date(2026, 11, 17, 23, 30);

describe('expiry rules', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(daysUntil('2026-12-17', now)).toBe(0);
    expect(daysUntil('2026-12-18', now)).toBe(1);
    expect(daysUntil('2026-12-16', now)).toBe(-1);
    expect(daysUntil('2027-01-16', now)).toBe(30);
  });

  it('works across a daylight-saving change', () => {
    const march = new Date(2027, 2, 27, 12);
    expect(daysUntil('2027-03-29', march)).toBe(2);
  });

  it('marks missing, expired, due and ok', () => {
    expect(expiryStatus(null, now)).toBe('missing');
    expect(expiryStatus('', now)).toBe('missing');
    expect(expiryStatus('2026-12-16', now)).toBe('expired');
    expect(expiryStatus('2026-12-17', now)).toBe('due'); // valid through today
    expect(expiryStatus('2027-01-16', now)).toBe('due'); // exactly 30 days
    expect(expiryStatus('2027-01-17', now)).toBe('ok'); // 31 days
  });

  it('builds dates relative to today', () => {
    expect(isoInDays(0, now)).toBe('2026-12-17');
    expect(isoInDays(15, now)).toBe('2027-01-01');
    expect(isoInDays(-17, now)).toBe('2026-11-30');
  });

  it('describes the time left in words', () => {
    expect(expiryText(null, now)).toBe('No date');
    expect(expiryText('2026-12-11', now)).toBe('Expired 6 days ago');
    expect(expiryText('2026-12-16', now)).toBe('Expired yesterday');
    expect(expiryText('2026-12-17', now)).toBe('Expires today');
    expect(expiryText('2026-12-26', now)).toBe('In 9 days');
  });
});
