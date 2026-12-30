// Time left on an admin transfer request (feature 013, research R8). Pure; unit-tested.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * "Expires in 3 days 4 hours", "Expires in 5 hours", "Expires in less than 1 hour", "Expired".
 * Days and hours are rounded down, so the text is never more than an hour optimistic.
 */
export function formatTimeLeft(expiresAt: string | Date, now: Date = new Date()): string {
  const end = typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt;
  const ms = end.getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 'Expired';
  if (ms < HOUR) return 'Expires in less than 1 hour';
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms - days * DAY) / HOUR);
  if (days === 0) return `Expires in ${plural(hours, 'hour')}`;
  if (hours === 0) return `Expires in ${plural(days, 'day')}`;
  return `Expires in ${plural(days, 'day')} ${plural(hours, 'hour')}`;
}
