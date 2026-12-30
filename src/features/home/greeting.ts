import { nameFromEmail } from '@/lib/names';

/** First word of a person's name, or null when there is no name. */
export function firstName(full: string | null | undefined): string | null {
  const word = (full ?? '').trim().split(/\s+/)[0];
  return word ? word : null;
}

/** "ravi.kumar@x.in" gives "Ravi"; null when the email has no usable name part. */
export function emailName(email: string | null | undefined): string | null {
  return nameFromEmail(email)?.first ?? null;
}

/** First name from the saved full name; the email's name part only when no name is saved. */
export function greetingName(
  fullName: string | null | undefined,
  email: string | null | undefined,
): string | null {
  return firstName(fullName) ?? emailName(email);
}

/** Hour of the day (0-23) in India time (UTC+05:30, no daylight saving). */
export function istHour(now: Date): number {
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes() + 330;
  return Math.floor((minutes % 1440) / 60);
}

/** "Good morning" 05:00-11:59, "Good afternoon" 12:00-16:59, otherwise "Good evening" (India time). */
export function timeOfDayGreeting(now: Date = new Date()): string {
  const h = istHour(now);
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** "Good morning, Sai", or just "Good morning" when the name is unknown. */
export function greetingFor(name: string | null | undefined, now: Date = new Date()): string {
  const g = timeOfDayGreeting(now);
  return name ? `${g}, ${name}` : g;
}
