import {
  cashSchema,
  paymentDetailsSchema,
  reasonSchema,
  reportPaymentSchema,
} from '@/features/payments/schemas';
import { billStatusLabel, billStatusTone } from '@/features/payments/status';
import { launchUpiApp, upiLink, upiNote } from '@/features/payments/upi';

describe('bill status labels', () => {
  it.each([
    ['unpaid', 310000, false, 'Unpaid', 'warn'],
    ['waiting', 310000, false, 'Waiting for verification', 'warn'],
    ['partly_paid', 110000, false, 'Partly paid · ₹1,100 due', 'warn'],
    ['paid', 0, false, 'Paid', 'ok'],
    ['paid', 0, true, 'Paid (cash)', 'ok'],
    ['rejected', 310000, false, 'Rejected', 'bad'],
  ] as const)('%s → %s', (status, due, cash, label, tone) => {
    expect(billStatusLabel(status, due, cash)).toBe(label);
    expect(billStatusTone(status)).toBe(tone);
  });
});

describe('UPI link', () => {
  it('builds the note from flat and month', () => {
    expect(upiNote('A-101', '2026-11-01')).toBe('A-101 Nov 2026 maintenance');
  });

  it('encodes every parameter and passes the server amount text unchanged', () => {
    const url = upiLink(
      { upi_id: 'blocka@sbi', account_name: 'Block A & Co' },
      '3100.50',
      'A-101 Nov 2026 maintenance',
    );
    expect(url).toBe(
      'upi://pay?pa=blocka%40sbi&pn=Block%20A%20%26%20Co&am=3100.50&cu=INR&tn=A-101%20Nov%202026%20maintenance',
    );
  });

  it('navigates the current web tab to the UPI URI', async () => {
    const openNative = jest.fn(async () => true);
    const navigateWeb = jest.fn();
    await launchUpiApp('upi://pay?pa=assoc%40bank', true, openNative, navigateWeb);
    expect(navigateWeb).toHaveBeenCalledWith('upi://pay?pa=assoc%40bank');
    expect(openNative).not.toHaveBeenCalled();
  });
});

describe('payment details schema', () => {
  const valid = {
    accountName: ' Block A Association ',
    bankName: 'SBI',
    accountNumber: '00123456789',
    ifsc: 'sbin0001234',
    upiId: 'Assoc.A@SBI',
    paymentMobile: '',
  };

  it('normalises IFSC to upper case and UPI ID to lower case', () => {
    const out = paymentDetailsSchema.parse(valid);
    expect(out.ifsc).toBe('SBIN0001234');
    expect(out.upiId).toBe('assoc.a@sbi');
    expect(out.accountNumber).toBe('00123456789');
  });

  it.each([
    ['accountNumber', '12345678', 'Enter the account number (9 to 18 digits).'],
    ['ifsc', 'SBIN1001234', 'Enter a valid IFSC, for example SBIN0001234.'],
    ['upiId', 'assoc', 'Enter a valid UPI ID, for example name@bank.'],
    ['accountName', '  ', 'Enter the account name.'],
  ])('refuses a bad %s', (field, value, message) => {
    const result = paymentDetailsSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('report payment schema', () => {
  const schema = reportPaymentSchema('2026-12-27');

  it('accepts a 12-digit reference and a past date', () => {
    expect(
      schema.safeParse({ amount: '3100', paidOn: '2026-12-20', upiRef: '123456789012' }).success,
    ).toBe(true);
  });

  it.each([
    [{ upiRef: '12345' }, 'Enter the 12-digit UPI transaction reference.'],
    [{ paidOn: '2026-12-28' }, 'The payment date cannot be in the future.'],
    [{ amount: '0' }, 'Enter an amount more than ₹0.'],
    [{ amount: '10.001' }, 'Enter the amount in rupees, with up to 2 decimals.'],
  ])('refuses %o', (change, message) => {
    const result = schema.safeParse({
      amount: '3100',
      paidOn: '2026-12-20',
      upiRef: '123456789012',
      ...change,
    });
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('cash and reason schemas', () => {
  it('cash needs an amount and a date not in the future', () => {
    const schema = cashSchema('2026-12-27');
    expect(schema.safeParse({ amount: '1700', paidOn: '2026-12-27', note: '' }).success).toBe(true);
    expect(schema.safeParse({ amount: '', paidOn: '2026-12-27', note: '' }).success).toBe(false);
  });

  it('a reason is required', () => {
    expect(reasonSchema.safeParse({ reason: '  ' }).error?.issues[0]?.message).toBe(
      'Give a reason so the owner knows what to fix.',
    );
  });
});
