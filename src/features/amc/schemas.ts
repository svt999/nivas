import { z } from 'zod';

import { AMOUNT_RE } from '@/features/expenses/schemas';

import { isValidDate } from './term';

/**
 * Mirrors the database for instant feedback; the database stays the authority. Field rules:
 * data-model.md → amc_contracts.amc_type, amc_contracts.vendor, amc_contracts.start_date,
 * amc_contracts.end_date, amc_contracts.amount_paise, amc_contracts.note, amc_contracts.paid_on.
 */

export type AmcFormValues = {
  amcType: string;
  vendor: string;
  startDate: string;
  endDate: string;
  amount: string;
  note: string;
};

const dateField = z.string().trim().refine(isValidDate, 'Enter a date as YYYY-MM-DD.');

export const amcFormSchema = z
  .object({
    amcType: z
      .string()
      .refine((v) => v === 'lift' || v === 'generator', 'Choose Lift or Generator.'),
    vendor: z
      .string()
      .trim()
      .min(1, 'Enter the vendor name.')
      .max(100, 'Use up to 100 characters.'),
    startDate: dateField,
    endDate: dateField,
    amount: z
      .string()
      .trim()
      .regex(AMOUNT_RE, 'Enter the amount in rupees, with up to 2 decimals.')
      .refine((v) => /[1-9]/.test(v), 'Enter an amount more than ₹0.'),
    note: z.string().trim().max(500, 'Use up to 500 characters.'),
  })
  .refine((v) => !isValidDate(v.startDate) || !isValidDate(v.endDate) || v.endDate > v.startDate, {
    path: ['endDate'],
    message: 'End date must be after the start date.',
  });

export type MarkPaidValues = { paidOn: string; startDate: string; endDate: string };

export const markPaidSchema = z
  .object({ paidOn: dateField, startDate: dateField, endDate: dateField })
  .refine((v) => !isValidDate(v.startDate) || !isValidDate(v.endDate) || v.endDate > v.startDate, {
    path: ['endDate'],
    message: 'End date must be after the start date.',
  });
