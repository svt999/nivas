/** Months are plain "YYYY-MM-01" strings, matching the `date` the database expects. No money maths here. */

const MONTH_RE = /^(\d{4})-(\d{2})-01$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const pad2 = (n: number) => String(n).padStart(2, '0');

/** First day of the month containing `date` (local time). */
export function monthStart(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-01`;
}

/** Previous (-1) or next (+1) month of a "YYYY-MM-01" value. */
export function shiftMonth(month: string, delta: number): string {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error(`Expected YYYY-MM-01, got "${month}"`);
  const index = Number(m[1]) * 12 + (Number(m[2]) - 1) + delta;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${pad2((index % 12) + 1)}-01`;
}

/** "March 2027". */
export function monthLabel(month: string): string {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error(`Expected YYYY-MM-01, got "${month}"`);
  return `${NAMES[Number(m[2]) - 1]} ${m[1]}`;
}

/** True when `date` ("YYYY-MM-DD") is a real calendar date inside the month. */
export function isInMonth(date: string, month: string): boolean {
  const d = DATE_RE.exec(date);
  if (!d || !MONTH_RE.test(month)) return false;
  const [year, mon, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const real = new Date(Date.UTC(year, mon - 1, day));
  if (
    real.getUTCFullYear() !== year ||
    real.getUTCMonth() !== mon - 1 ||
    real.getUTCDate() !== day
  ) {
    return false;
  }
  return date.slice(0, 7) === month.slice(0, 7);
}

/** Today when it falls inside the month, otherwise the first day of the month. */
export function defaultDeliveryDate(month: string, today: Date): string {
  const t = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
  return isInMonth(t, month) ? t : month;
}
