/** First word of a person's name, or null when there is no name. */
export function firstName(full: string | null | undefined): string | null {
  const word = (full ?? '').trim().split(/\s+/)[0];
  return word ? word : null;
}

/** "ravi.kumar@x.in" gives "Ravi"; null when the email has no usable name part. */
export function emailName(email: string | null | undefined): string | null {
  const local = (email ?? '').split('@')[0] ?? '';
  const word = local.split(/[._\-+0-9]+/)[0] ?? '';
  return word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : null;
}

/** "Namaste, Sai", or just "Namaste" when the name is unknown. */
export function greetingFor(name: string | null | undefined): string {
  return name ? `Namaste, ${name}` : 'Namaste';
}
