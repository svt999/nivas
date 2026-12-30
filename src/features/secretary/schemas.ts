import { z } from 'zod';

import { isValidIsoDate } from '@/lib/dates';

// Matches data-model.md secretary_permissions.can_* (at least one) and .ends_on (optional; today or
// later in India time, checked by appoint_secretary / update_secretary as INVALID_END_DATE).
export type SecretaryFormValues = {
  userId: string;
  readings: boolean;
  tankers: boolean;
  expenses: boolean;
  payments: boolean;
  bills: boolean;
  endsOn: string;
};

export const NO_PERMISSION = 'Choose at least one permission.';
export const PAST_END_DATE = 'Pick today or a later date.';

/** @param today ISO date (India) @param needsMember true when appointing someone new */
export const secretarySchema = (today: string, needsMember: boolean) =>
  z
    .object({
      userId: z.string(),
      readings: z.boolean(),
      tankers: z.boolean(),
      expenses: z.boolean(),
      payments: z.boolean(),
      bills: z.boolean(),
      endsOn: z
        .string()
        .trim()
        .refine((v) => v === '' || isValidIsoDate(v), 'Pick a date from the calendar.')
        .refine((v) => v === '' || v >= today, PAST_END_DATE),
    })
    .refine((v) => !needsMember || v.userId !== '', {
      message: 'Choose who should be the secretary.',
      path: ['userId'],
    })
    .refine((v) => v.readings || v.tankers || v.expenses || v.payments || v.bills, {
      message: NO_PERMISSION,
      path: ['readings'],
    });

export const emptySecretaryForm: SecretaryFormValues = {
  userId: '',
  readings: true,
  tankers: false,
  expenses: false,
  payments: false,
  bills: false,
  endsOn: '',
};
