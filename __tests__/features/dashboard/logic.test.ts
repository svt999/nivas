import type { MonthSummary, ReportRow } from '@/features/dashboard/api';
import { closeWarnings } from '@/features/dashboard/components/CloseMonthDialog';
import { waterDifferenceText } from '@/features/dashboard/components/WaterBalanceCard';
import { reportFileName, reportToRows, reportTotals } from '@/features/dashboard/excel';
import { adjustmentSchema, startingBalanceSchema } from '@/features/dashboard/schemas';

jest.mock('xlsx', () => ({}));

const row = (over: Partial<ReportRow>): ReportRow => ({
  month: '2026-11-01',
  billed_paise: 4800000,
  collected_paise: 4000000,
  pending_paise: 800000,
  spent_paise: 4560000,
  tanker_count: 23,
  avg_rate_paise: 133043,
  cost_per_kl_paise: 13304,
  opening_paise: 1000000,
  closing_paise: 440000,
  is_closed: false,
  can_export: true,
  ...over,
});

describe('Excel rows', () => {
  it('converts paise to exact rupee numbers and adds a totals row', () => {
    const rows = [
      row({ month: '2026-10-01', opening_paise: -25050, closing_paise: 1000000, is_closed: true }),
      row({}),
    ];
    const sheet = reportToRows(rows, reportTotals(rows));
    expect(sheet[0]?.[0]).toBe('Month');
    expect(sheet[1]).toEqual([
      'October 2026',
      48000,
      40000,
      8000,
      45600,
      23,
      1330.43,
      133.04,
      -250.5,
      10000,
      'Closed',
    ]);
    expect(sheet[3]).toEqual(['Total', 96000, 80000, '', 91200, 46, '', '', '', '', '']);
  });

  it('leaves missing values empty', () => {
    const rows = [
      row({
        avg_rate_paise: null,
        cost_per_kl_paise: null,
        opening_paise: null,
        closing_paise: null,
      }),
    ];
    const sheet = reportToRows(rows, reportTotals(rows));
    expect(sheet[1]?.slice(6, 10)).toEqual(['', '', '', '']);
  });

  it('builds a safe file name', () => {
    expect(reportFileName('Block A / Tower', '2026-01-01', '2026-12-01')).toBe(
      'Block-A-Tower-report-2026-01-to-2026-12.xlsx',
    );
  });
});

describe('water difference text', () => {
  const base = { water_difference_pct: 7.6 } as MonthSummary;
  it('shows litres not accounted for with the percentage', () => {
    expect(waterDifferenceText({ ...base, water_difference_litres: 17500 })).toBe(
      '17.5 KL not accounted for (7.6%)',
    );
  });
  it('describes over-use without calling it a loss', () => {
    expect(waterDifferenceText({ ...base, water_difference_litres: -12000 })).toBe(
      'Used 12 KL more than delivered',
    );
  });
});

describe('close warnings', () => {
  it('lists only the problems that exist', () => {
    expect(
      closeWarnings({
        can_close: true,
        blocker: null,
        waiting_payments: 2,
        out_of_date_bills: 0,
        flats_without_reading: 1,
        summary: {} as MonthSummary,
      }),
    ).toEqual([
      '2 payment(s) are still waiting for verification.',
      '1 flat(s) have no reading this month.',
    ]);
  });
});

describe('schemas', () => {
  it('starting balance accepts negative and zero, refuses 3 decimals', () => {
    expect(startingBalanceSchema.safeParse({ startMonth: '2026-10', amount: '-500' }).success).toBe(
      true,
    );
    expect(startingBalanceSchema.safeParse({ startMonth: '2026-10', amount: '0' }).success).toBe(
      true,
    );
    expect(
      startingBalanceSchema.safeParse({ startMonth: '2026-10', amount: '1.005' }).success,
    ).toBe(false);
    expect(startingBalanceSchema.safeParse({ startMonth: '2026-13', amount: '1' }).success).toBe(
      false,
    );
  });

  it('adjustment: not zero, reason required, corrected month before the entry month', () => {
    const schema = adjustmentSchema('2026-12-01');
    expect(
      schema.safeParse({ amount: '-500', reason: 'Twice', correctsMonth: '2026-11' }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ amount: '0.00', reason: 'x', correctsMonth: '' }).error?.issues[0]
        ?.message,
    ).toBe('The amount cannot be ₹0.');
    expect(
      schema.safeParse({ amount: '5', reason: ' ', correctsMonth: '' }).error?.issues[0]?.message,
    ).toBe('Give a reason for the adjustment.');
    expect(
      schema.safeParse({ amount: '5', reason: 'x', correctsMonth: '2026-12' }).error?.issues[0]
        ?.message,
    ).toBe('Choose a month before this one.');
  });
});
