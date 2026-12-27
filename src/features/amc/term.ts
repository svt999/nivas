/** Calendar helpers for contract terms ("YYYY-MM-DD" strings, UTC arithmetic). No money maths here. */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad2 = (n: number) => String(n).padStart(2, '0');

function parse(date: string): Date | null {
  const m = DATE_RE.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const real = new Date(Date.UTC(y, mo - 1, d));
  return real.getUTCFullYear() === y && real.getUTCMonth() === mo - 1 && real.getUTCDate() === d
    ? real
    : null;
}

function format(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function isValidDate(date: string): boolean {
  return parse(date) !== null;
}

/** Local calendar date of `now` as "YYYY-MM-DD". */
export function todayString(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * A one-year term starting on `start` and ending the day before the same date next year:
 * 2027-02-15 → 2028-02-14. A 29 February start ends on 28 February of the next year.
 */
export function oneYearTermFrom(start: string): { start: string; end: string } {
  const d = parse(start);
  if (!d) throw new Error(`Expected YYYY-MM-DD, got "${start}"`);
  // Date.UTC rolls 29 Feb of a non-leap year over to 1 Mar; one day earlier is 28 Feb.
  const next = new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  next.setUTCDate(next.getUTCDate() - 1);
  return { start, end: format(next) };
}

/** True when the payment date falls after the contract's end date (a late renewal, FR-007a). */
export function isLatePayment(paidOn: string, endDate: string): boolean {
  return isValidDate(paidOn) && isValidDate(endDate) && paidOn > endDate;
}

/** "15 Feb 2027". */
export function shortDate(date: string): string {
  const d = parse(date);
  if (!d) return date;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
