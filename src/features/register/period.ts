import { z } from 'zod';

import { monthLabel, shiftMonth } from '@/features/tankers/month';

/** Register period (data-model.md RegisterPeriod): first-of-month dates, from ≤ to, ≤ 12 months. */
export type RegisterPeriod = { from: string; to: string };

export const MAX_MONTHS = 12;

const MONTH = /^\d{4}-\d{2}-01$/;

/** Months from `from` to `to` inclusive (1 for a single month). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  return (ty - fy) * 12 + (tm - fm) + 1;
}

export const periodSchema = z
  .object({ from: z.string().regex(MONTH), to: z.string().regex(MONTH) })
  .refine((p) => p.to >= p.from, { message: 'The end month must be on or after the start month.' })
  .refine((p) => monthsBetween(p.from, p.to) <= MAX_MONTHS, {
    message: 'Choose at most 12 months.',
  });

/** Error message for an invalid period, or null when it is valid. */
export function periodError(p: RegisterPeriod): string | null {
  const r = periodSchema.safeParse(p);
  return r.success ? null : (r.error.issues[0]?.message ?? 'Choose a valid period.');
}

/** April–March financial year containing `month`, capped at that month (so no future months). */
export function financialYear(month: string): RegisterPeriod {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const startYear = m >= 4 ? y : y - 1;
  return { from: `${startYear}-04-01`, to: month };
}

export function singleMonth(month: string): RegisterPeriod {
  return { from: month, to: month };
}

/** "Nov 2026" or "Apr 2026 – Nov 2026". */
export function periodLabel(p: RegisterPeriod): string {
  return p.from === p.to ? monthLabel(p.from) : `${monthLabel(p.from)} – ${monthLabel(p.to)}`;
}

/** "2026-11" or "2026-04_2026-11", for file names. */
export function periodSlug(p: RegisterPeriod): string {
  const a = p.from.slice(0, 7);
  const b = p.to.slice(0, 7);
  return a === b ? a : `${a}_${b}`;
}

export { shiftMonth };
