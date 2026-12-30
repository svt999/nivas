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

/** A person's name for display: a real name is kept; an email becomes a name made from it. */
export function displayPerson(value: string | null | undefined, fallback = ''): string {
  const v = (value ?? '').trim();
  if (!v) return fallback;
  if (!v.includes('@')) return v;
  return nameFromEmail(v)?.full ?? fallback;
}
