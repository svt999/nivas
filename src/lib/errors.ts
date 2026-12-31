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
  NO_METERED_USAGE: () => 'Enter positive water usage before generating bills.',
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
  STARTING_VALUE_LOCKED: () =>
    'The starting balance is locked after the first bill. Add an adjustment to correct it.',
  MISSING_STARTING_READING: (d) =>
    Array.isArray(d.flats) && d.flats.length > 0
      ? `Enter a starting meter reading for: ${(d.flats as unknown[]).join(', ')}.`
      : 'Enter a starting meter reading for every active flat first.',
  FLAT_HAS_HISTORY: () => 'This flat has history and can only be deactivated.',
  FREE_PLAN_FLAT_LIMIT: () =>
    'The free plan allows 30 flats. The paid plan adds more flats, more blocks, phone sign-in, reminders, PDF and Excel export.',
  INVALID_SETTING: (d) =>
    (typeof d.setting === 'string' && (SETTING_MESSAGES as Record<string, string>)[d.setting]) ||
    'This setting is out of range.',
  NO_EMAIL: () => 'Add an email address before sending an invitation.',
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
  INVALID_CATEGORY: () => 'Choose a category.',
  INVALID_AMOUNT: () => 'Enter an amount more than ₹0, with up to 2 decimals.',
  NOTE_REQUIRED: () => "Add a short note for 'Other'.",
  INVALID_RECEIPT_PATH: () => "This receipt photo doesn't belong to this block.",
  INVALID_AMC_TYPE: () => 'Choose Lift or Generator.',
  INVALID_DATES: () => 'End date must be after the start date.',
  ALREADY_PAID: () => 'This contract is already paid.',
  NOT_PAID: () => 'This contract is not paid.',
  INVALID_ACCOUNT_NAME: () => 'Enter the account name.',
  INVALID_BANK_NAME: () => 'Enter the bank name.',
  INVALID_ACCOUNT_NUMBER: () => 'Enter the account number (9 to 18 digits).',
  INVALID_IFSC: () => 'Enter a valid IFSC, for example SBIN0001234.',
  INVALID_UPI_ID: () => 'Enter a valid UPI ID, for example name@bank.',
  INVALID_QR_PATH: () => "This image doesn't belong to this block.",
  INVALID_SCREENSHOT_PATH: () => "This image doesn't belong to this block.",
  NO_PAYMENT_DETAILS: () =>
    'Payment details have not been added yet. Please contact your block admin.',
  INVALID_UPI_REF: () => 'Enter the 12-digit UPI transaction reference.',
  DUPLICATE_UPI_REF: () => 'This transaction reference has already been used.',
  INVALID_PAYMENT_DATE: () => 'Enter the date you paid (not in the future).',
  PAYMENT_WAITING: () => 'A payment for this bill is already waiting for the admin.',
  BILL_ALREADY_PAID: () => 'This bill is already paid.',
  REASON_REQUIRED: () => 'Give a reason so the owner knows what to fix.',
  INVALID_STATE: () => 'This payment has already been handled.',
  NO_STARTING_BALANCE: () => 'Set the starting balance first.',
  BEFORE_START: () => 'This month is before the starting balance month.',
  PREVIOUS_OPEN: () => 'Close the previous month first.',
  ALREADY_CLOSED: () => 'This month is already closed.',
  FUTURE_MONTH: () => "You can't close a month that hasn't started.",
  PAID_PLAN_REQUIRED: () =>
    'Excel export is part of the paid plan, along with more blocks and flats, phone sign-in, reminders and PDF statements.',
  PDF_PAID_PLAN: () =>
    'PDF statements are part of the paid plan, along with more blocks and flats, phone sign-in, reminders and Excel export.',
  MONTH_CLOSED: () => "This month is closed and can't be changed.",
  NOT_FOUND: () => 'This item no longer exists.',
  // Feature 013: admin role transfer.
  TRANSFER_PENDING: () =>
    'A transfer request is already waiting for an answer. Cancel it before sending a new one.',
  TRANSFER_NOT_PENDING: () => 'This request is no longer waiting for an answer.',
  NOT_ELIGIBLE: () =>
    'This person cannot take over: they must own a flat here, have signed in, and be active.',
  SUPERSEDED: () => 'This request ended because the admin changed.',
  // Feature 014: block secretary.
  NO_PERMISSION_CHOSEN: () => 'Choose at least one permission.',
  INVALID_END_DATE: () => 'Pick today or a later date.',
  // Feature 012: super admin control.
  LAST_ADMIN: () =>
    'Every block and apartment needs an admin. Reassign the admin to someone else first.',
  ADMIN_EXISTS: () => 'This already has an admin. Use "Reassign admin" to change who it is.',
  CROSS_APARTMENT: () => 'Users can only be moved within the same apartment.',
  NOT_OWNER_IN_SCOPE: () => 'The new admin must own a flat there. Add them as an owner first.',
  NOT_ACTING: () => "You are no longer acting as this apartment's admin.",
  AUDIT_IMMUTABLE: () => "Audit log entries can't be changed or removed.",
  ALREADY_JOINED: () => 'This person has already signed in, so no invitation is needed.',
  ALREADY_MEMBER: () => 'This person already has that role.',
  INVALID_ROLE: () => 'Choose a valid role for this person.',
  // Feature 017: tenants and payers.
  TENANT_EXISTS: () => 'This flat already has a tenant. End the current tenancy first.',
  TENANT_IS_OWNER: () => "The tenant's email must be different from the owner's.",
  TENANT_HAS_ROLE: () => 'This person is an admin or secretary here. Hand over that role first.',
  TENANT_NOT_ELIGIBLE: () =>
    "A tenant can't be an admin or secretary of the block where they rent.",
  TENANT_JOINED: () =>
    "The tenant has joined, so the email can't be changed. End the tenancy to add someone else.",
  TENANCY_ENDED: () => 'This tenancy has ended.',
  INVALID_PAYER: () => 'Choose who pays the bill.',
  NOT_PAYER: () => 'You are not the person who pays this bill.',
  PARTY_REQUIRED: () => 'Choose whether the owner or the tenant paid.',
  PAYER_LOCKED: () => "The payer can't be changed because this bill already has a payment.",
  INVALID_NAME: () => 'Enter a name of 1 to 100 characters.',
  EMAIL_TAKEN: () => 'Another account already uses this email.',
  AUTH_FAILED: () => "Sign-in settings couldn't be changed. Please try again.",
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

/** Form fields for errors that are about one field, so the message also appears under it. */
const ERROR_FIELDS: Record<string, string> = {
  INVALID_NAME: 'name',
  INVALID_EMAIL: 'email',
  INVALID_MOBILE: 'mobile',
  TENANT_IS_OWNER: 'email',
  TENANT_HAS_ROLE: 'email',
  TENANT_JOINED: 'email',
  INVALID_PAYER: 'payer',
  PARTY_REQUIRED: 'party',
};

/** The form field a server error is about, or null when it is about the whole action. */
export function errorField(err: unknown): string | null {
  const code = err instanceof AppError ? err.code : errorCode(err);
  return (code && ERROR_FIELDS[code]) || null;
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
