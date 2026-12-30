/**
 * Calendar-date helpers for "YYYY-MM-DD" strings. Dates are plain calendar days: all conversion
 * uses local midnight so the picker never shifts a day across time zones.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses "YYYY-MM-DD" into a local-midnight Date; null for anything that is not a real date. */
export function parseIsoDate(value: string | null | undefined): Date | null {
  const m = ISO_DATE.exec((value ?? '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

export function isValidIsoDate(value: string | null | undefined): boolean {
  return parseIsoDate(value) !== null;
}

/** Local calendar day of `date` as "YYYY-MM-DD". */
export function toIsoDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

/** "2027-03-05" -> "05 Mar 2027"; empty string when not a valid date. */
export function formatDisplayDate(value: string | null | undefined): string {
  const date = parseIsoDate(value);
  if (!date) return '';
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** First and last day of the month containing `month` ("YYYY-MM-01" or any day in it). */
export function monthRange(month: string): { start: string; end: string } | null {
  const date = parseIsoDate(month);
  if (!date) return null;
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

/** True when `value` is a valid date between `min` and `max` (inclusive, either may be omitted). */
export function isWithin(value: string, min?: string, max?: string): boolean {
  if (!isValidIsoDate(value)) return false;
  if (min && value < min) return false;
  if (max && value > max) return false;
  return true;
}
