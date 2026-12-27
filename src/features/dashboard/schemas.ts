import { z } from 'zod';

/**
 * Mirrors the database for instant feedback; the database stays the authority. Field rules:
 * data-model.md → block_balance_starts.start_month, block_balance_starts.opening_paise,
 * balance_adjustments.amount_paise, balance_adjustments.reason, balance_adjustments.corrects_month.
 */

/** Signed rupees with up to 2 decimals: "-500", "0", "1234.50". */
export const SIGNED_AMOUNT_RE = /^-?\d{1,12}(\.\d{1,2})?$/;
export const MONTH_INPUT_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const signedAmount = z
  .string()
  .trim()
  .regex(SIGNED_AMOUNT_RE, 'Enter rupees, with up to 2 decimals. Start with − for money owed.');

export type StartingBalanceValues = { startMonth: string; amount: string };

export const startingBalanceSchema = z.object({
  startMonth: z.string().trim().regex(MONTH_INPUT_RE, 'Enter the month as YYYY-MM.'),
  amount: signedAmount,
});

export type AdjustmentValues = { amount: string; reason: string; correctsMonth: string };

/** `entryMonth` is "YYYY-MM-01"; a corrected month must come before it. */
export const adjustmentSchema = (entryMonth: string) =>
  z.object({
    amount: signedAmount.refine((v) => /[1-9]/.test(v), 'The amount cannot be ₹0.'),
    reason: z
      .string()
      .trim()
      .min(1, 'Give a reason for the adjustment.')
      .max(300, 'Use up to 300 characters.'),
    correctsMonth: z
      .string()
      .trim()
      .refine((v) => v === '' || MONTH_INPUT_RE.test(v), 'Enter the month as YYYY-MM.')
      .refine((v) => v === '' || `${v}-01` < entryMonth, 'Choose a month before this one.'),
  });
