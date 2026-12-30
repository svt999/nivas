import {
  formatDisplayDate,
  isValidIsoDate,
  isWithin,
  monthRange,
  parseIsoDate,
  toIsoDate,
} from '@/lib/dates';

describe('dates', () => {
  it('shows dates as DD MMM YYYY', () => {
    expect(formatDisplayDate('2027-03-05')).toBe('05 Mar 2027');
    expect(formatDisplayDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatDisplayDate('')).toBe('');
    expect(formatDisplayDate('2027-02-30')).toBe('');
  });

  it('accepts only real calendar dates', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2027-02-29')).toBe(false);
    expect(isValidIsoDate('2027-04-31')).toBe(false);
    expect(isValidIsoDate('05-03-2027')).toBe(false);
    expect(parseIsoDate('2027-13-01')).toBeNull();
  });

  it('round-trips a local calendar day without shifting', () => {
    expect(toIsoDate(parseIsoDate('2027-01-01') as Date)).toBe('2027-01-01');
    expect(toIsoDate(new Date(2027, 2, 31, 23, 59))).toBe('2027-03-31');
  });

  it('gives the first and last day of a month', () => {
    expect(monthRange('2027-02-01')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
    expect(monthRange('2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(monthRange('nope')).toBeNull();
  });

  it('checks a date against a range', () => {
    expect(isWithin('2027-03-05', '2027-03-01', '2027-03-31')).toBe(true);
    expect(isWithin('2027-04-01', '2027-03-01', '2027-03-31')).toBe(false);
    expect(isWithin('2027-02-28', '2027-03-01')).toBe(false);
    expect(isWithin('2027-02-31')).toBe(false);
  });
});
