import { z } from 'zod';

import { isInMonth } from '@/features/tankers/month';

import { EXPENSE_CATEGORIES } from './categories';

/**
 * Form validation mirroring the database for instant feedback; the database stays the authority.
 * Field rules: data-model.md → expenses.category, expenses.amount_paise, expenses.expense_date,
 * expenses.note (required on the client too when the category is Other). Amounts stay strings so no
 * floating-point money exists in the app.
 */

export type ExpenseFormValues = {
  category: string;
  amount: string;
  date: string;
  note: string;
};

export const AMOUNT_RE = /^\d{1,12}(\.\d{1,2})?$/;

export function expenseFormSchema(month: string) {
  return z
    .object({
      category: z
        .string()
        .refine((v) => (EXPENSE_CATEGORIES as readonly string[]).includes(v), 'Choose a category.'),
      amount: z
        .string()
        .trim()
        .regex(AMOUNT_RE, 'Enter the amount in rupees, with up to 2 decimals.')
        .refine((v) => /[1-9]/.test(v), 'Enter an amount more than ₹0.'),
      date: z
        .string()
        .trim()
        .refine(
          (v) => isInMonth(v, month),
          'Choose a date inside the selected month (YYYY-MM-DD).',
        ),
      note: z.string().trim().max(500, 'Use up to 500 characters.'),
    })
    .refine((v) => v.category !== 'other' || v.note.trim().length > 0, {
      path: ['note'],
      message: "Add a short note for 'Other'.",
    });
}
