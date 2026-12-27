/**
 * Display-only formatting (research R6). These functions never do money arithmetic: amounts arrive
 * from the server as whole paise / whole litres and are turned into text with string operations.
 */

type Whole = number | bigint | string;

function wholeDigits(value: Whole): { negative: boolean; digits: string } {
  const text = typeof value === 'string' ? value.trim() : value.toString();
  if (!/^-?\d+$/.test(text)) {
    throw new Error(`Expected a whole number, got "${text}"`);
  }
  const negative = text.startsWith('-');
  const digits = (negative ? text.slice(1) : text).replace(/^0+(?=\d)/, '');
  return { negative, digits };
}

/** Indian digit grouping: 12345678 → "1,23,45,678". */
export function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

/** 100000 → "₹1,000"; 100050 → "₹1,000.50"; null → "Not set". */
export function formatPaise(paise: Whole | null | undefined): string {
  if (paise === null || paise === undefined) return 'Not set';
  const { negative, digits } = wholeDigits(paise);
  const padded = digits.padStart(3, '0');
  const rupees = padded.slice(0, -2);
  const fraction = padded.slice(-2);
  const body = fraction === '00' ? groupIndian(rupees) : `${groupIndian(rupees)}.${fraction}`;
  return `${negative ? '-' : ''}₹${body}`;
}

/** Paise → editable rupee string for forms: 100000 → "1000"; 100050 → "1000.50". */
export function paiseToRupeeInput(paise: Whole | null | undefined): string {
  if (paise === null || paise === undefined) return '';
  const { negative, digits } = wholeDigits(paise);
  const padded = digits.padStart(3, '0');
  const rupees = padded.slice(0, -2);
  const fraction = padded.slice(-2);
  return `${negative ? '-' : ''}${fraction === '00' ? rupees : `${rupees}.${fraction}`}`;
}

/** Litres → editable KL string: 10000 → "10"; 10500 → "10.5". */
export function litresToKlInput(litres: Whole | null | undefined): string {
  if (litres === null || litres === undefined) return '';
  const { digits } = wholeDigits(litres);
  const padded = digits.padStart(4, '0');
  const whole = padded.slice(0, -3);
  const fraction = padded.slice(-3).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/** Litres → "10 KL" / "10.5 KL" / "1,15,000 KL" (Indian digit grouping). */
export function formatKl(litres: Whole | null | undefined): string {
  if (litres === null || litres === undefined) return 'Not set';
  const [whole = '0', fraction] = litresToKlInput(litres).split('.');
  const grouped = groupIndian(whole);
  return `${fraction ? `${grouped}.${fraction}` : grouped} KL`;
}

/** Litres → "45,200 L" (Indian digit grouping). */
export function formatLitres(litres: Whole | null | undefined): string {
  if (litres === null || litres === undefined) return 'Not set';
  const { negative, digits } = wholeDigits(litres);
  return `${negative ? '-' : ''}${groupIndian(digits)} L`;
}

/** Like formatPaise, but a dash when there is nothing to show (e.g. an average of zero tankers). */
export function formatPaiseOrDash(paise: Whole | null | undefined): string {
  return paise === null || paise === undefined ? '–' : formatPaise(paise);
}

/** Like formatKl, but a dash for a missing value. */
export function formatKlOrDash(litres: Whole | null | undefined): string {
  return litres === null || litres === undefined ? '–' : formatKl(litres);
}

/** Meter reading padded to the meter's digit count: (1234, 5) → "01234". */
export function padReading(litres: Whole, digits: number): string {
  return wholeDigits(litres).digits.padStart(digits, '0');
}

/** Largest reading a meter with `digits` digits can show: 5 → 99999. */
export function maxReading(digits: number): number {
  return Number('9'.repeat(digits));
}
