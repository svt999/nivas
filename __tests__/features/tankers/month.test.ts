import {
  defaultDeliveryDate,
  isInMonth,
  monthLabel,
  monthStart,
  shiftMonth,
} from '@/features/tankers/month';

describe('month helpers', () => {
  it('finds the first day of a month', () => {
    expect(monthStart(new Date(2027, 2, 17))).toBe('2027-03-01');
  });

  it.each([
    ['2027-03-01', -1, '2027-02-01'],
    ['2027-03-01', 1, '2027-04-01'],
    ['2027-01-01', -1, '2026-12-01'],
    ['2026-12-01', 1, '2027-01-01'],
  ])('shifts %s by %i to %s', (month, delta, expected) => {
    expect(shiftMonth(month, delta)).toBe(expected);
  });

  it('labels a month', () => {
    expect(monthLabel('2027-03-01')).toBe('March 2027');
  });

  it.each([
    ['2027-03-01', '2027-03-01', true],
    ['2027-03-31', '2027-03-01', true],
    ['2027-04-01', '2027-03-01', false],
    ['2027-02-28', '2027-03-01', false],
    ['2027-02-30', '2027-02-01', false],
    ['not-a-date', '2027-03-01', false],
  ])('isInMonth(%s, %s) = %s', (date, month, expected) => {
    expect(isInMonth(date, month)).toBe(expected);
  });

  it('defaults to today inside the month and to the first day otherwise', () => {
    expect(defaultDeliveryDate('2027-03-01', new Date(2027, 2, 9))).toBe('2027-03-09');
    expect(defaultDeliveryDate('2027-02-01', new Date(2027, 2, 9))).toBe('2027-02-01');
  });
});
