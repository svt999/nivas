/**
 * Statement content as plain sections of label/value lines, shared by the web PDF and the native
 * HTML print. Only formats numbers the database already calculated; no money maths here.
 */
import { categoryLabel } from '@/features/expenses/categories';
import { partyText } from '@/features/payments/payer';
import { billStatusLabel, paymentStatusLabel } from '@/features/payments/status';
import { monthLabel } from '@/features/tankers/month';
import { formatKl, formatLitres, formatPaise } from '@/lib/format';

import type { Statement } from './api';

export type StatementLine = { label: string; value: string };
export type StatementSection = { title: string; lines: StatementLine[] };

/**
 * "Rs 3,100.00": the PDF's built-in fonts have no rupee sign, so the symbol is spelt out.
 * Reuses the app formatter so grouping and rounding are identical to the screens.
 */
export function rupeesText(paise: number | string | null | undefined): string {
  if (paise === null || paise === undefined) return '-';
  return formatPaise(paise).replace('₹', 'Rs ');
}

export function statementTitle(st: Pick<Statement, 'flat_number' | 'month'>): string {
  return `Statement · ${st.flat_number} · ${monthLabel(st.month)}`;
}

export function statementSections(st: Statement): StatementSection[] {
  const a = st.accounts;
  // A tenant on a split bill gets the water part only.
  const onlyPart = st.bill.fixed_maintenance_paise === null;
  const sections: StatementSection[] = [
    {
      title: 'Flat',
      lines: [
        { label: 'Apartment', value: st.apartment_name },
        { label: 'Block', value: st.block_name },
        { label: 'Flat', value: st.flat_number },
        { label: 'Month', value: monthLabel(st.month) },
        {
          label: 'Figures',
          value: st.is_closed ? 'Month closed' : 'Month still open – figures may change',
        },
      ],
    },
    {
      title: 'Your bill',
      lines: [
        ...(st.bill.previous_reading !== null && st.bill.current_reading !== null
          ? [
              {
                label: 'Meter reading',
                value: `${st.bill.previous_reading} → ${st.bill.current_reading}`,
              },
            ]
          : []),
        {
          label: 'Water used',
          value: `${formatLitres(st.bill.litres_used)} (${formatKl(st.bill.litres_used)})`,
        },
        { label: 'Water charge', value: rupeesText(st.bill.water_charge_paise) },
        ...(onlyPart
          ? []
          : [{ label: 'Fixed maintenance', value: rupeesText(st.bill.fixed_maintenance_paise) }]),
        { label: onlyPart ? 'Your part (water)' : 'Total', value: rupeesText(st.bill.total_paise) },
        ...(st.payer === 'split' && !onlyPart
          ? [
              { label: 'Your part (maintenance)', value: rupeesText(st.part_paise) },
              { label: 'Your part due', value: rupeesText(st.part_due_paise) },
            ]
          : []),
        ...(st.payer === 'tenant' || (st.payer === 'owner' && st.party === 'tenant')
          ? [{ label: 'Payer', value: partyText(st.payer, st.payer_name) }]
          : []),
        { label: 'Paid (verified)', value: rupeesText(st.verified_paise) },
        { label: 'Amount due', value: rupeesText(st.due_paise) },
        { label: 'Status', value: billStatusLabel(st.status, st.due_paise, false) },
      ],
    },
    {
      title: 'Payments',
      lines:
        st.payments.length === 0
          ? [{ label: 'None', value: '' }]
          : st.payments.map((p) => ({
              label: [
                p.paid_on,
                p.method === 'cash' ? 'Cash' : `UPI ${p.upi_ref ?? ''}`.trim(),
                st.payer === 'owner' ? null : p.payer_name,
              ]
                .filter(Boolean)
                .join(' · '),
              value: `${rupeesText(p.amount_paise)} · ${paymentStatusLabel(p.status)}${
                p.reason ? ` (${p.reason})` : ''
              }`,
            })),
    },
    {
      title: 'Block accounts',
      lines: [
        { label: 'Collected', value: rupeesText(a.collected_paise) },
        { label: 'Spent', value: rupeesText(a.spent_paise) },
        ...a.spent_by_category
          .filter((c) => Number(c.total_paise) !== 0)
          .map((c) => ({
            label: `  ${c.category === 'tankers' ? 'Water tankers' : categoryLabel(c.category)}`,
            value: rupeesText(c.total_paise),
          })),
        { label: 'Tankers', value: String(a.tanker_count) },
        { label: 'Average rate per tanker', value: rupeesText(a.avg_rate_paise) },
        { label: 'Cost per KL', value: rupeesText(a.cost_per_kl_paise) },
        ...(Number(a.adjustments_paise) !== 0
          ? [{ label: 'Adjustments', value: rupeesText(a.adjustments_paise) }]
          : []),
        {
          label: 'Closing balance',
          value: a.balance_started ? rupeesText(a.closing_paise) : 'Not available yet',
        },
      ],
    },
  ];
  return sections;
}

/** "A-101-2026-11-statement.pdf" (safe characters only). */
export function statementFileName(flatNumber: string, month: string): string {
  const safe = flatNumber.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'flat';
  return `${safe}-${month.slice(0, 7)}-statement.pdf`;
}
