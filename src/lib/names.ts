/** Splits the name part of an email into capitalised words: "ravi.kumar@x.in" is Ravi Kumar. */
export function nameFromEmail(
  email: string | null | undefined,
): { first: string; last: string; full: string } | null {
  const local = (email ?? '').split('@')[0] ?? '';
  const words = local
    .split(/[._\-+0-9]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  if (words.length === 0) return null;
  const first = words[0] as string;
  const last = words.slice(1).join(' ');
  return { first, last, full: last ? `${first} ${last}` : first };
}

/**
 * The name the database returned, as it is ("Platform Admin" for the platform admin). An email is
 * never shown and never turned into a name.
 */
export function displayPerson(value: string | null | undefined, fallback = ''): string {
  const v = (value ?? '').trim();
  if (!v) return fallback;
  return v.includes('@') ? 'Name not available' : v;
}

/** Shown instead of a platform admin's personal name in every log and history. */
export const PLATFORM_ADMIN = 'Platform Admin';
