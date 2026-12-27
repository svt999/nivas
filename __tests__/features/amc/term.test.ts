import { isLatePayment, isValidDate, oneYearTermFrom, shortDate } from '@/features/amc/term';

describe('oneYearTermFrom', () => {
  it.each([
    ['2027-02-15', '2028-02-14'],
    ['2027-01-01', '2027-12-31'],
    ['2027-03-01', '2028-02-29'],
    ['2028-02-29', '2029-02-28'],
    ['2026-12-31', '2027-12-30'],
  ])('a term starting %s ends %s', (start, end) => {
    expect(oneYearTermFrom(start)).toEqual({ start, end });
  });

  it('rejects an invalid date', () => {
    expect(() => oneYearTermFrom('2027-02-30')).toThrow();
  });
});

describe('isLatePayment', () => {
  it('is true only when paid after the end date', () => {
    expect(isLatePayment('2027-02-15', '2026-12-31')).toBe(true);
    expect(isLatePayment('2026-12-31', '2026-12-31')).toBe(false);
    expect(isLatePayment('2026-12-20', '2027-12-31')).toBe(false);
    expect(isLatePayment('2027-02', '2026-12-31')).toBe(false);
  });
});

describe('date helpers', () => {
  it('validates calendar dates', () => {
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2027-02-29')).toBe(false);
    expect(isValidDate('27-02-01')).toBe(false);
  });

  it('formats short dates', () => {
    expect(shortDate('2027-01-20')).toBe('20 Jan 2027');
  });
});
