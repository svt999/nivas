import { monthStart, shiftMonth } from '@/features/tankers/month';

export type Handling = 'none' | 'rollover' | 'replaced';

/** The month bills are generated for: the month before today's month, as "YYYY-MM-01". */
export function previousMonth(today: Date): string {
  return shiftMonth(monthStart(today), -1);
}

/**
 * Litres-used preview while typing. It mirrors public.meter_litres_used (plain subtraction, no money);
 * the database recomputes and stays the authority. Returns null when a choice or a value is missing.
 */
export function previewLitres(
  previous: number,
  current: number,
  digits: number,
  handling: Handling,
  newStart?: number | null,
): number | null {
  const limit = 10 ** digits;
  if (!Number.isInteger(current) || current < 0 || current >= limit) return null;
  if (handling === 'none') return current >= previous ? current - previous : null;
  if (handling === 'rollover') return current < previous ? limit - previous + current : null;
  if (newStart === null || newStart === undefined || newStart < 0 || newStart >= limit) return null;
  return current >= newStart ? current - newStart : null;
}

/** True when the typed reading is below the previous one and needs a rollover or replacement choice. */
export function isLowerReading(previous: number, current: number): boolean {
  return current < previous;
}
