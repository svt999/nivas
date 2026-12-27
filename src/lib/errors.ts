/**
 * Maps database / Edge Function error codes to plain-language messages
 * (contracts/database-api.md#error-codes). The server raises SQLSTATE P0001 with a stable code in
 * `message` and optional JSON in `details`; RLS refusals arrive as SQLSTATE 42501.
 */

type Details = Record<string, unknown>;

export const SETTING_MESSAGES = {
  fixed_maintenance: 'Fixed maintenance must be ₹0 or more, with up to 2 decimals.',
  tanker_rate: 'Tanker rate must be ₹0 or more, with up to 2 decimals.',
  tanker_capacity:
    'Tanker capacity must be more than 0 KL and at most 50 KL, with up to 3 decimals.',
  meter_digits: 'Meter digits must be between 4 and 8.',
  billing_day: 'Billing day must be between 1 and 28.',
} as const;

const MESSAGES: Record<string, (d: Details) => string> = {
  FLAT_NUMBER_EXISTS: (d) =>
    `Flat ${typeof d.flat_number === 'string' ? d.flat_number : ''} already exists in this block.`.replace(
      'Flat  already',
      'This flat number already',
    ),
  INVALID_FLAT_NUMBER: () => 'Enter a flat number (up to 20 characters).',
  INVALID_OWNER_NAME: () => "Enter the owner's name (up to 100 characters).",
  INVALID_EMAIL: () => 'Enter a valid email address.',
  INVALID_MOBILE: () => 'Enter a 10-digit Indian mobile number.',
  INVALID_METER_DIGITS: () => 'Meter digits must be between 4 and 8.',
  INVALID_READING: (d) =>
    typeof d.digits === 'number'
      ? `Enter the reading in whole litres, with at most ${d.digits} digits.`
      : 'Enter the meter reading in whole litres (0 or more).',
  INVALID_MONTH: () => 'Choose a valid billing month.',
  LOWER_READING_NEEDS_CHOICE: () =>
    'This reading is lower than the last one. Choose rolled over or meter replaced.',
  INVALID_ROLLOVER: () => 'A rollover needs a reading lower than the last one.',
  INVALID_REPLACEMENT: () =>
    "Enter the new meter's starting reading and a note, and keep the reading above it.",
  NO_TANKER_ENTRIES: () => "Add this month's tanker deliveries before generating bills.",
  MISSING_READINGS: (d) =>
    Array.isArray(d.flats) && d.flats.length > 0
      ? `Enter readings for: ${(d.flats as unknown[]).join(', ')}.`
      : 'Enter a reading for every active flat first.',
  INVALID_PHOTO_PATH: () => "This photo doesn't belong to this reading.",
  READING_TOO_LARGE: (d) =>
    typeof d.digits === 'number'
      ? `A ${d.digits}-digit meter reads at most ${'9'.repeat(d.digits)}.`
      : 'The reading is too large for this meter.',
  METER_LOCKED: () => 'This meter already has readings. Record a meter replacement instead.',
  FLAT_HAS_HISTORY: () => 'This flat has history and can only be deactivated.',
  FREE_PLAN_FLAT_LIMIT: () =>
    'The free plan allows 30 flats. The paid plan adds more flats, more blocks, phone sign-in, reminders, PDF and Excel export.',
  INVALID_SETTING: (d) =>
    (typeof d.setting === 'string' && (SETTING_MESSAGES as Record<string, string>)[d.setting]) ||
    'This setting is out of range.',
  NO_EMAIL: () => 'Add an email address for this owner before sending an invitation.',
  TOO_SOON: () => 'An invitation was just sent. Please wait a minute before sending it again.',
  EMAIL_FAILED: () => "The invitation email couldn't be sent. Please try again in a few minutes.",
  NOT_A_JOINED_OWNER: () =>
    'Only an owner of this block who has joined the app can become block admin.',
  INVALID_APARTMENT_NAME: () => 'Enter the apartment name (up to 120 characters).',
  INVALID_APARTMENT_ADDRESS: () => 'Enter the apartment address.',
  INVALID_STATUS: () => 'This status is not valid.',
  DATE_OUT_OF_MONTH: () => 'Choose a date inside the selected month.',
  INVALID_TANKER_COUNT: () => 'Enter a whole number of tankers (1 or more).',
  INVALID_RATE: () => 'Rate must be ₹0 or more, with up to 2 decimals.',
  INVALID_CAPACITY: () => 'Capacity must be more than 0 and at most 50 KL, with up to 3 decimals.',
  INVALID_VENDOR: () => 'Enter the vendor name (up to 100 characters).',
  INVALID_NOTE: () => 'Use up to 500 characters in the note.',
  MONTH_CLOSED: () => "This month is closed and can't be changed.",
  NOT_FOUND: () => 'This item no longer exists.',
  NOT_ALLOWED: () => "You don't have permission to do this.",
  '42501': () => "You don't have permission to do this.",
};

export const GENERIC_ERROR = 'Something went wrong. Please check your connection and try again.';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseDetails(raw: unknown): Details {
  if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return asRecord(parsed) ?? {};
    } catch {
      return {};
    }
  }
  return asRecord(raw) ?? {};
}

/** Returns the app error code (e.g. "FLAT_NUMBER_EXISTS" or "42501"), or null if unknown. */
export function errorCode(err: unknown): string | null {
  const e = asRecord(err);
  if (!e) return null;
  // Edge Function responses: { error: "NO_EMAIL" }
  if (typeof e.error === 'string' && MESSAGES[e.error]) return e.error;
  if (typeof e.message === 'string' && MESSAGES[e.message]) return e.message;
  if (typeof e.code === 'string' && MESSAGES[e.code]) return e.code;
  return null;
}

/** Plain-language message for any error thrown by Supabase calls in this app. */
export function userMessage(err: unknown): string {
  const code = errorCode(err);
  if (!code) return GENERIC_ERROR;
  const e = asRecord(err) ?? {};
  const fn = MESSAGES[code];
  return fn ? fn(parseDetails(e.details)) : GENERIC_ERROR;
}

/** Error class carrying the server error so screens can show `userMessage(err)`. */
export class AppError extends Error {
  readonly code: string | null;
  readonly details: unknown;
  constructor(source: unknown) {
    super(userMessage(source));
    this.name = 'AppError';
    this.code = errorCode(source);
    this.details = asRecord(source)?.details;
  }
}

/** Throws an AppError when a Supabase response contains an error. */
export function throwIfError<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw new AppError(result.error);
  return result.data;
}
