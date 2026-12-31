import type { Statement } from '@/features/owner/api';
import { pdfSafe, statementHtml } from '@/features/owner/pdf';
import {
  rupeesText,
  statementFileName,
  statementSections,
  statementTitle,
} from '@/features/owner/statement';

const statement = (over: Partial<Statement> = {}): Statement => ({
  apartment_name: 'Green Park',
  block_name: 'A',
  flat_number: 'A-101',
  month: '2026-11-01',
  bill: {
    litres_used: 15000,
    previous_reading: 1000,
    current_reading: 1015,
    water_charge_paise: 210000,
    fixed_maintenance_paise: 100000,
    total_paise: 310000,
  },
  payments: [
    {
      id: 'p1',
      paid_on: '2026-11-20',
      method: 'upi',
      amount_paise: 10000,
      upi_ref: '111111111111',
      status: 'verified',
      reason: null,
      party: 'owner',
      payer_name: 'Asha',
    },
  ],
  party: 'owner',
  payer: 'owner',
  payer_name: 'Asha',
  part_paise: 310000,
  part_due_paise: 300000,
  verified_paise: 10000,
  due_paise: 300000,
  status: 'partly_paid',
  accounts: {
    month: '2026-11-01',
    billed_paise: 4800000,
    collected_paise: 4000000,
    spent_by_category: [
      { category: 'tankers', total_paise: 3060000 },
      { category: 'mops', total_paise: 0 },
    ],
    spent_paise: 3060000,
    tanker_count: 23,
    avg_rate_paise: 133043,
    cost_per_kl_paise: 13304,
    delivered_litres: 230000,
    used_litres: 212500,
    water_difference_litres: 17500,
    water_difference_pct: 7.6,
    adjustments_paise: -10000,
    balance_started: true,
    opening_paise: 1000000,
    closing_paise: 1930000,
    is_closed: false,
    closed_at: null,
  },
  is_closed: false,
  generated_at: '2026-12-27T10:15:00Z',
  can_download: true,
  ...over,
});

const find = (st: Statement, title: string, label: string) =>
  statementSections(st)
    .find((s) => s.title === title)
    ?.lines.find((l) => l.label === label)?.value;

describe('rupeesText', () => {
  it('uses Rs with Indian grouping and paise only when needed', () => {
    expect(rupeesText(310000)).toBe('Rs 3,100');
    expect(rupeesText(133043)).toBe('Rs 1,330.43');
    expect(rupeesText(1234567800)).toBe('Rs 1,23,45,678');
    expect(rupeesText(-10000)).toBe('-Rs 100');
    expect(rupeesText(null)).toBe('-');
  });
});

describe('statementSections', () => {
  it('has the bill, payments and block accounts', () => {
    const st = statement();
    expect(statementSections(st).map((s) => s.title)).toEqual([
      'Flat',
      'Your bill',
      'Payments',
      'Block accounts',
    ]);
    expect(find(st, 'Your bill', 'Water used')).toBe('15,000 L (15 KL)');
    expect(find(st, 'Your bill', 'Total')).toBe('Rs 3,100');
    expect(find(st, 'Your bill', 'Amount due')).toBe('Rs 3,000');
    expect(find(st, 'Your bill', 'Meter reading')).toBe('1000 → 1015');
    expect(find(st, 'Payments', '2026-11-20 · UPI 111111111111')).toBe('Rs 100 · Verified');
    expect(find(st, 'Block accounts', 'Cost per KL')).toBe('Rs 133.04');
    expect(find(st, 'Block accounts', 'Adjustments')).toBe('-Rs 100');
    expect(find(st, 'Block accounts', 'Closing balance')).toBe('Rs 19,300');
    expect(find(st, 'Flat', 'Figures')).toBe('Month still open – figures may change');
  });

  it('gives a tenant on a split bill their part only', () => {
    const st = statement({
      party: 'tenant',
      payer: 'split',
      payer_name: null,
      bill: { ...statement().bill, fixed_maintenance_paise: null, total_paise: 210000 },
      part_paise: 210000,
      part_due_paise: 210000,
      due_paise: 210000,
    });
    expect(find(st, 'Your bill', 'Your part (water)')).toBe('Rs 2,100');
    expect(find(st, 'Your bill', 'Fixed maintenance')).toBeUndefined();
    expect(find(st, 'Your bill', 'Total')).toBeUndefined();
    expect(statementHtml(st)).not.toContain('Rs 3,100');
  });

  it('gives the owner the whole split bill and their own part', () => {
    const st = statement({ payer: 'split', part_paise: 100000, part_due_paise: 100000 });
    expect(find(st, 'Your bill', 'Total')).toBe('Rs 3,100');
    expect(find(st, 'Your bill', 'Your part (maintenance)')).toBe('Rs 1,000');
    expect(find(st, 'Payments', '2026-11-20 · UPI 111111111111 · Asha')).toBe('Rs 100 · Verified');
  });

  it('names the payer when the tenant pays', () => {
    const st = statement({ payer: 'tenant', payer_name: 'Ravi', part_paise: null });
    expect(find(st, 'Your bill', 'Payer')).toBe('Ravi (tenant)');
  });

  it('hides zero categories and shows closed months and missing balance', () => {
    const st = statement({
      is_closed: true,
      payments: [],
      accounts: { ...statement().accounts, balance_started: false, closing_paise: null },
    });
    const block = statementSections(st).find((s) => s.title === 'Block accounts');
    expect(block?.lines.some((l) => l.label.includes('Mops'))).toBe(false);
    expect(find(st, 'Block accounts', 'Closing balance')).toBe('Not available yet');
    expect(find(st, 'Flat', 'Figures')).toBe('Month closed');
    expect(find(st, 'Payments', 'None')).toBe('');
  });
});

describe('file name, title and text helpers', () => {
  it('builds a safe file name', () => {
    expect(statementFileName('A-101', '2026-11-01')).toBe('A-101-2026-11-statement.pdf');
    expect(statementFileName('Flat 2/B', '2026-11-01')).toBe('Flat-2-B-2026-11-statement.pdf');
  });

  it('titles and PDF-safe text', () => {
    expect(statementTitle(statement())).toBe('Statement · A-101 · November 2026');
    expect(pdfSafe('a · b → c – d ₹5')).toBe('a - b -> c - d Rs 5');
  });

  it('escapes HTML for the native print', () => {
    const html = statementHtml(statement({ flat_number: '<A>' }));
    expect(html).toContain('&lt;A&gt;');
    expect(html).not.toContain('<A>');
  });
});
