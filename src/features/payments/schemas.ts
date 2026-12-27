import { z } from 'zod';

import { isValidDate } from '@/features/amc/term';
import { AMOUNT_RE } from '@/features/expenses/schemas';

/**
 * Mirrors the database for instant feedback; the database stays the authority. Field rules:
 * data-model.md → block_payment_details.* and payments.amount_paise, payments.paid_on,
 * payments.upi_ref, payments.note, payments.reason.
 */

export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UPI_ID_RE = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/;
export const UPI_REF_RE = /^\d{12}$/;

export type PaymentDetailsValues = {
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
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
    .regex(/^\d{9,18}$/, 'Enter the account number (9 to 18 digits).'),
  ifsc: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(IFSC_RE, 'Enter a valid IFSC, for example SBIN0001234.')),
  upiId: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .pipe(z.string().regex(UPI_ID_RE, 'Enter a valid UPI ID, for example name@bank.')),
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
