import {
  financialYear,
  monthsBetween,
  periodError,
  periodLabel,
  periodSlug,
} from '@/features/register/period';
import { registerTotals } from '@/features/register/totals';

import { ownerRows, row } from './fixtures';

describe('register period', () => {
  it('counts months inclusively', () => {
    expect(monthsBetween('2026-11-01', '2026-11-01')).toBe(1);
    expect(monthsBetween('2026-04-01', '2027-03-01')).toBe(12);
  });

  it('accepts one month and up to 12 months', () => {
    expect(periodError({ from: '2026-11-01', to: '2026-11-01' })).toBeNull();
    expect(periodError({ from: '2026-04-01', to: '2027-03-01' })).toBeNull();
  });

  it('refuses 13 months and an end before the start', () => {
    expect(periodError({ from: '2026-04-01', to: '2027-04-01' })).toBe('Choose at most 12 months.');
    expect(periodError({ from: '2026-11-01', to: '2026-10-01' })).toBe(
      'The end month must be on or after the start month.',
    );
  });

  it('gives the April–March financial year up to the month', () => {
    expect(financialYear('2026-11-01')).toEqual({ from: '2026-04-01', to: '2026-11-01' });
    expect(financialYear('2027-02-01')).toEqual({ from: '2026-04-01', to: '2027-02-01' });
    expect(financialYear('2026-04-01')).toEqual({ from: '2026-04-01', to: '2026-04-01' });
  });

  it('labels and slugs', () => {
    expect(periodLabel({ from: '2026-11-01', to: '2026-11-01' })).toBe('November 2026');
    expect(periodLabel({ from: '2026-04-01', to: '2026-11-01' })).toBe(
      'April 2026 – November 2026',
    );
    expect(periodSlug({ from: '2026-04-01', to: '2026-11-01' })).toBe('2026-04_2026-11');
  });
});

describe('register totals', () => {
  it('sums whole paise and litres exactly', () => {
    expect(registerTotals(ownerRows)).toEqual({
      litres: '10000',
      water_charge_paise: '100000',
      fixed_maintenance_paise: '200000',
      total_paise: '300000',
    });
  });

  it('stays exact beyond float precision', () => {
    const big = row({ total_paise: '9007199254740993' as unknown as number });
    expect(registerTotals([big, row({ total_paise: 1 })]).total_paise).toBe('9007199254740994');
  });

  it('is zero for no rows', () => {
    expect(registerTotals([]).total_paise).toBe('0');
  });
});
