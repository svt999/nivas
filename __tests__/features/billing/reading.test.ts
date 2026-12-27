import { isLowerReading, previewLitres, previousMonth } from '@/features/billing/reading';

describe('previewLitres', () => {
  it('subtracts for a normal reading', () => {
    expect(previewLitres(1234, 2234, 5, 'none')).toBe(1000);
    expect(previewLitres(500, 500, 5, 'none')).toBe(0);
  });

  it('needs a choice for a lower reading', () => {
    expect(previewLitres(92500, 7500, 5, 'none')).toBeNull();
  });

  it('rolls over using 10 to the power of the digits', () => {
    expect(previewLitres(92500, 7500, 5, 'rollover')).toBe(15000);
    expect(previewLitres(992500, 7500, 6, 'rollover')).toBe(15000);
    expect(previewLitres(100, 200, 5, 'rollover')).toBeNull();
  });

  it('uses the new starting reading for a replaced meter', () => {
    expect(previewLitres(9000, 600, 5, 'replaced', 100)).toBe(500);
    expect(previewLitres(9000, 50, 5, 'replaced', 100)).toBeNull();
    expect(previewLitres(9000, 600, 5, 'replaced', null)).toBeNull();
  });

  it('rejects readings that do not fit the meter', () => {
    expect(previewLitres(1, 100000, 5, 'none')).toBeNull();
    expect(previewLitres(1, -1, 5, 'none')).toBeNull();
  });
});

describe('isLowerReading', () => {
  it('is true only when current is below previous', () => {
    expect(isLowerReading(100, 99)).toBe(true);
    expect(isLowerReading(100, 100)).toBe(false);
  });
});

describe('previousMonth', () => {
  it('is the month before today, so on 1 December it is November', () => {
    expect(previousMonth(new Date(2027, 11, 1))).toBe('2027-11-01');
    expect(previousMonth(new Date(2027, 0, 15))).toBe('2026-12-01');
  });
});
