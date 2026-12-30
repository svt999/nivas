import {
  isValidAccountNumber,
  isValidMobile,
  isValidUpiId,
  paymentDetailsSchema,
} from '@/features/payments/schemas';

// Same cases as supabase/tests/150_validation_constraints.test.sql (database is_valid_upi_id and
// is_valid_account_number), so the app and the database accept and refuse the same values.
const upi: [string, boolean][] = [
  ['society.funds@okhdfc', true],
  ['ab@cd', true],
  [`${'a'.repeat(253)}@ok`, true], // 256 characters
  [`${'a'.repeat(254)}@ok`, false], // 257 characters
  ['a@ok', false],
  ['name@b', false],
  [`name@${'b'.repeat(65)}`, false],
  ['nameatbank', false],
  ['na@me@bank', false],
  ['Name@bank', false],
  ['name@1bank', false],
];

const accounts: [string, boolean][] = [
  ['123456789', true],
  ['000000000012345678', true],
  ['12345678', false],
  ['1234567890123456789', false],
  ['12345678a', false],
];

// Same cases as supabase/tests/154_payment_mobile.test.sql (public.is_valid_mobile).
const mobiles: [string, boolean][] = [
  ['9876543210', true],
  ['6000000000', true],
  ['7123456789', true],
  ['8123456789', true],
  ['5876543210', false],
  ['1234567890', false],
  ['0987654321', false],
  ['987654321', false],
  ['98765432101', false],
  ['+919876543210', false],
  ['98765 43210', false],
  ['98765abcde', false],
];

describe('payment mobile number (rule: 10 digits, starting 6-9)', () => {
  it.each(mobiles)('%s -> %s', (value, ok) => {
    expect(isValidMobile(value)).toBe(ok);
  });

  it('is optional in the payment details form', () => {
    const base = {
      accountName: 'Society',
      bankName: 'SBI',
      accountNumber: '000123456789',
      ifsc: 'SBIN0001234',
      upiId: 'ab@cd',
    };
    expect(paymentDetailsSchema.safeParse({ ...base, paymentMobile: '' }).success).toBe(true);
    expect(paymentDetailsSchema.safeParse({ ...base, paymentMobile: ' 9876543210 ' }).success).toBe(
      true,
    );
    const bad = paymentDetailsSchema.safeParse({ ...base, paymentMobile: '1234567890' });
    expect(bad.success).toBe(false);
    if (!bad.success)
      expect(bad.error.issues[0]?.message).toBe(
        'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
      );
  });
});

describe('payment validation matches the database', () => {
  it.each(upi)('UPI ID %s -> %s', (value, ok) => {
    expect(isValidUpiId(value)).toBe(ok);
  });

  it.each(accounts)('account number %s -> %s', (value, ok) => {
    expect(isValidAccountNumber(value)).toBe(ok);
  });

  it('lower-cases the UPI ID before checking, like the database', () => {
    const parsed = paymentDetailsSchema.safeParse({
      accountName: 'Society',
      bankName: 'SBI',
      accountNumber: '000123456789',
      ifsc: 'sbin0001234',
      upiId: ' Society.Funds@OKHDFC ',
      paymentMobile: '',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.upiId).toBe('society.funds@okhdfc');
  });

  it('uses no regex repetition count above 255', () => {
    // The old pattern {2,256} is rejected by PostgreSQL; the app pattern must not reintroduce it.
    const source = String(isValidUpiId) + String(isValidAccountNumber);
    expect(source).not.toMatch(/\{\d*,?(25[6-9]|2[6-9]\d|[3-9]\d\d|\d{4,})\}/);
  });
});
