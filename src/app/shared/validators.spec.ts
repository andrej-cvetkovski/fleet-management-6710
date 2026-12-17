import { formatIban, isValidIban, isValidSwift } from './validators';

describe('IBAN', () => {
  it('accepts valid IBANs from different countries, with or without spaces', () => {
    expect(isValidIban('DE19700202700658214930')).toBe(true);
    expect(isValidIban('mk33 3000 0004 1287 327')).toBe(true);
    expect(isValidIban('NL89 RABO 0318 2746 59')).toBe(true);
  });

  it('rejects a typo (wrong check digits)', () => {
    expect(isValidIban('DE19700202700658214931')).toBe(false);
  });

  it('rejects wrong shapes', () => {
    expect(isValidIban('')).toBe(false);
    expect(isValidIban('1234')).toBe(false);
    expect(isValidIban('DEXX700202700658214930')).toBe(false);
  });

  it('formats in groups of four', () => {
    expect(formatIban('de19700202700658214930')).toBe('DE19 7002 0270 0658 2149 30');
  });
});

describe('SWIFT', () => {
  it('accepts 8 and 11 character codes', () => {
    expect(isValidSwift('VFKUMK22')).toBe(true);
    expect(isValidSwift('bkmudemmxxx')).toBe(true);
  });

  it('rejects other lengths and digits in the bank code', () => {
    expect(isValidSwift('VFKUMK2')).toBe(false);
    expect(isValidSwift('VFKUMK22X')).toBe(false);
    expect(isValidSwift('1FKUMK22')).toBe(false);
  });
});
