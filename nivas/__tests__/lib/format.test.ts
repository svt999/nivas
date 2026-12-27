import {
  formatKl,
  formatKlOrDash,
  formatLitres,
  formatPaise,
  formatPaiseOrDash,
  groupIndian,
  litresToKlInput,
  maxReading,
  padReading,
  paiseToRupeeInput,
} from '@/lib/format';

describe('tanker summary formatting', () => {
  it('formats the worked example', () => {
    expect(formatPaiseOrDash(3060000)).toBe('₹30,600');
    expect(formatKlOrDash(230000)).toBe('230 KL');
    expect(formatPaiseOrDash(133043)).toBe('₹1,330.43');
    expect(formatPaiseOrDash(13304)).toBe('₹133.04');
  });

  it('shows a dash when there is no value', () => {
    expect(formatPaiseOrDash(null)).toBe('–');
    expect(formatKlOrDash(undefined)).toBe('–');
  });
});

describe('formatPaise', () => {
  it.each([
    [100000, '₹1,000'],
    [100050, '₹1,000.50'],
    [5, '₹0.05'],
    [0, '₹0'],
    [10000000, '₹1,00,000'],
    [1234567890, '₹1,23,45,678.90'],
    ['3060000', '₹30,600'],
    [BigInt(140000), '₹1,400'],
  ])('%p → %s', (paise, expected) => {
    expect(formatPaise(paise)).toBe(expected);
  });

  it('shows "Not set" for missing amounts', () => {
    expect(formatPaise(null)).toBe('Not set');
    expect(formatPaise(undefined)).toBe('Not set');
  });

  it('rejects non-whole input instead of rounding it', () => {
    expect(() => formatPaise(10.5)).toThrow();
    expect(() => formatPaise('12.3')).toThrow();
  });
});

describe('paiseToRupeeInput', () => {
  it.each([
    [100000, '1000'],
    [100050, '1000.50'],
    [7, '0.07'],
    [null, ''],
  ])('%p → %p', (paise, expected) => {
    expect(paiseToRupeeInput(paise)).toBe(expected);
  });
});

describe('litres and KL', () => {
  it.each([
    [10000, '10'],
    [10500, '10.5'],
    [500, '0.5'],
    [1, '0.001'],
    [50000, '50'],
  ])('%p litres → %p KL', (litres, kl) => {
    expect(litresToKlInput(litres)).toBe(kl);
    expect(formatKl(litres)).toBe(`${kl} KL`);
  });
});

describe('meter readings', () => {
  it('pads to the meter digit count', () => {
    expect(padReading(1234, 5)).toBe('01234');
    expect(padReading(0, 4)).toBe('0000');
    expect(padReading(123456, 6)).toBe('123456');
  });

  it('knows the largest reading per digit count', () => {
    expect(maxReading(5)).toBe(99999);
    expect(maxReading(8)).toBe(99999999);
  });
});

describe('groupIndian', () => {
  it('groups lakhs and crores', () => {
    expect(groupIndian('999')).toBe('999');
    expect(groupIndian('1000')).toBe('1,000');
    expect(groupIndian('100000')).toBe('1,00,000');
    expect(groupIndian('10000000')).toBe('1,00,00,000');
  });
});

describe('Indian grouping for litres and KL', () => {
  it.each([
    [45200, '45,200 L'],
    [1500000, '15,00,000 L'],
    [999, '999 L'],
    [0, '0 L'],
  ])('formatLitres(%p) = %s', (litres, expected) => {
    expect(formatLitres(litres)).toBe(expected);
  });

  it('shows a placeholder for a missing value', () => {
    expect(formatLitres(null)).toBe('Not set');
  });

  it.each([
    [230000, '230 KL'],
    [10500, '10.5 KL'],
    [115000000, '1,15,000 KL'],
    [7500, '7.5 KL'],
  ])('formatKl(%p) = %s', (litres, expected) => {
    expect(formatKl(litres)).toBe(expected);
  });
});
