import { z } from 'zod';

import { isValidDate } from '@/features/amc/term';
import { AMOUNT_RE } from '@/features/expenses/schemas';

/**
 * Mirrors the database for instant feedback; the database stays the authority. Field rules:
 * data-model.md → block_payment_details.* and payments.amount_paise, payments.paid_on,
 * payments.upi_ref, payments.note, payments.reason.
 */

export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
/** Format only; lengths are checked separately, as in the database (0042 is_valid_upi_id). */
export const UPI_ID_RE = /^[a-z0-9._-][a-z0-9._-]+@[a-z][a-z0-9]+$/;
export const UPI_REF_RE = /^\d{12}$/;

/** Same rule as public.is_valid_upi_id: 3-256 characters, name@handle, handle up to 64. */
export function isValidUpiId(value: string): boolean {
  const handle = value.split('@')[1] ?? '';
  return (
    value === value.toLowerCase() &&
    value.length >= 3 &&
    value.length <= 256 &&
    UPI_ID_RE.test(value) &&
    handle.length <= 64
  );
}

/** Same rule as public.is_valid_account_number: 9-18 characters, digits only. */
export function isValidAccountNumber(value: string): boolean {
  return value.length >= 9 && value.length <= 18 && /^[0-9]+$/.test(value);
}

/** Same rule as public.is_valid_mobile: an Indian mobile, exactly 10 digits starting with 6-9. */
export function isValidMobile(value: string): boolean {
  return value.length === 10 && /^[6-9][0-9]+$/.test(value);
}

export type PaymentDetailsValues = {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  /** Optional; only the apartment admin can set or change it. */
  paymentMobile: string;
};

export const paymentDetailsSchema = z.object({
  accountName: z
    .string()
    .trim()
    .min(1, 'Enter the account name.')
    .max(100, 'Use up to 100 characters.'),
  bankName: z.string().trim().min(1, 'Enter the bank name.').max(100, 'Use up to 100 characters.'),
  accountNumber: z
    .string()
    .trim()
    .refine(isValidAccountNumber, 'Enter the account number (9 to 18 digits).'),
  ifsc: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(IFSC_RE, 'Enter a valid IFSC, for example SBIN0001234.')),
  upiId: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .pipe(z.string().refine(isValidUpiId, 'Enter a valid UPI ID, for example name@bank.')),
  paymentMobile: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isValidMobile(v),
      'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
    ),
});

const amountField = z
  .string()
  .trim()
  .regex(AMOUNT_RE, 'Enter the amount in rupees, with up to 2 decimals.')
  .refine((v) => /[1-9]/.test(v), 'Enter an amount more than ₹0.');

const paidOnField = (today: string) =>
  z
    .string()
    .trim()
    .refine(isValidDate, 'Enter a date as YYYY-MM-DD.')
    .refine((v) => v <= today, 'The payment date cannot be in the future.');

export type ReportPaymentValues = { amount: string; paidOn: string; upiRef: string };

export const reportPaymentSchema = (today: string) =>
  z.object({
    amount: amountField,
    paidOn: paidOnField(today),
    upiRef: z.string().trim().regex(UPI_REF_RE, 'Enter the 12-digit UPI transaction reference.'),
  });

export type CashValues = { amount: string; paidOn: string; note: string };

export const cashSchema = (today: string) =>
  z.object({
    amount: amountField,
    paidOn: paidOnField(today),
    note: z.string().trim().max(500, 'Use up to 500 characters.'),
  });

export type ReasonValues = { reason: string };

export const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Give a reason so the owner knows what to fix.')
    .max(300, 'Use up to 300 characters.'),
});
