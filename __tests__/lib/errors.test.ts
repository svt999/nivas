import {
  AppError,
  errorCode,
  errorField,
  GENERIC_ERROR,
  throwIfError,
  userMessage,
} from '@/lib/errors';

describe('errorCode', () => {
  it('reads the code from a Postgres error message', () => {
    expect(errorCode({ code: 'P0001', message: 'FLAT_NUMBER_EXISTS', details: null })).toBe(
      'FLAT_NUMBER_EXISTS',
    );
  });

  it('reads RLS refusals by SQLSTATE', () => {
    expect(
      errorCode({ code: '42501', message: 'new row violates row-level security policy' }),
    ).toBe('42501');
  });

  it('reads Edge Function error bodies', () => {
    expect(errorCode({ error: 'NO_EMAIL' })).toBe('NO_EMAIL');
  });

  it('returns null for unknown errors', () => {
    expect(errorCode(new Error('network'))).toBeNull();
    expect(errorCode(null)).toBeNull();
    expect(errorCode('oops')).toBeNull();
  });
});

describe('userMessage', () => {
  it.each([
    ['DATE_OUT_OF_MONTH', 'Choose a date inside the selected month.'],
    ['INVALID_TANKER_COUNT', 'Enter a whole number of tankers (1 or more).'],
    ['MONTH_CLOSED', "This month is closed and can't be changed."],
    ['NO_METERED_USAGE', 'Enter positive water usage before generating bills.'],
  ])('explains %s in plain language', (code, text) => {
    expect(userMessage({ code: 'P0001', message: code })).toBe(text);
  });

  it('fills the flat number from JSON details', () => {
    expect(
      userMessage({
        code: 'P0001',
        message: 'FLAT_NUMBER_EXISTS',
        details: '{"flat_number":"A-101"}',
      }),
    ).toBe('Flat A-101 already exists in this block.');
  });

  it('still reads well without details', () => {
    expect(userMessage({ message: 'FLAT_NUMBER_EXISTS' })).toBe(
      'This flat number already exists in this block.',
    );
  });

  it('explains the meter maximum for the digit count', () => {
    expect(userMessage({ message: 'READING_TOO_LARGE', details: '{"digits":5}' })).toBe(
      'A 5-digit meter reads at most 99999.',
    );
  });

  it('names the setting that is out of range', () => {
    expect(userMessage({ message: 'INVALID_SETTING', details: '{"setting":"billing_day"}' })).toBe(
      'Billing day must be between 1 and 28.',
    );
  });

  it('explains what the paid plan adds at the free limit', () => {
    expect(userMessage({ message: 'FREE_PLAN_FLAT_LIMIT' })).toMatch(/free plan allows 30 flats/);
    expect(userMessage({ message: 'FREE_PLAN_FLAT_LIMIT' })).toMatch(/paid plan adds/);
  });

  it('uses a permission message for RLS refusals', () => {
    expect(userMessage({ code: '42501' })).toBe("You don't have permission to do this.");
  });

  it('falls back to a generic message', () => {
    expect(userMessage(new Error('boom'))).toBe(GENERIC_ERROR);
  });

  it('covers every code in the contract', () => {
    for (const code of [
      'FLAT_NUMBER_EXISTS',
      'INVALID_EMAIL',
      'INVALID_MOBILE',
      'READING_TOO_LARGE',
      'METER_LOCKED',
      'FLAT_HAS_HISTORY',
      'FREE_PLAN_FLAT_LIMIT',
      'INVALID_SETTING',
      'NOT_A_JOINED_OWNER',
      'NO_EMAIL',
      'TOO_SOON',
      'EMAIL_FAILED',
    ]) {
      expect(userMessage({ message: code })).not.toBe(GENERIC_ERROR);
    }
  });
});

describe('tenant and payer errors (feature 017)', () => {
  it.each([
    ['TENANT_EXISTS', null],
    ['TENANT_IS_OWNER', 'email'],
    ['TENANT_HAS_ROLE', 'email'],
    ['TENANT_NOT_ELIGIBLE', null],
    ['TENANT_JOINED', 'email'],
    ['TENANCY_ENDED', null],
    ['INVALID_PAYER', 'payer'],
    ['NOT_PAYER', null],
    ['PARTY_REQUIRED', 'party'],
    ['PAYER_LOCKED', null],
  ])('%s has its own text and field', (code, field) => {
    expect(userMessage({ message: code })).not.toBe(GENERIC_ERROR);
    expect(errorField({ message: code })).toBe(field);
    expect(errorField(new AppError({ message: code }))).toBe(field);
  });
});

describe('throwIfError', () => {
  it('returns data when there is no error', () => {
    expect(throwIfError({ data: [1], error: null })).toEqual([1]);
  });

  it('throws an AppError with the friendly message', () => {
    expect(() => throwIfError({ data: null, error: { message: 'METER_LOCKED' } })).toThrow(
      AppError,
    );
    try {
      throwIfError({ data: null, error: { message: 'METER_LOCKED' } });
    } catch (e) {
      expect((e as AppError).code).toBe('METER_LOCKED');
      expect((e as AppError).message).toMatch(/meter replacement/);
    }
  });
});
