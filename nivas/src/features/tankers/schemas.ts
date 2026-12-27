import { z } from 'zod';

import { isInMonth } from './month';

/**
 * Form validation mirroring the database for instant feedback; the database stays the authority.
 * Field rules: data-model.md → tanker_deliveries.delivery_date, tanker_deliveries.tanker_count,
 * tanker_deliveries.rate_paise, tanker_deliveries.capacity_litres, tanker_deliveries.vendor,
 * tanker_deliveries.note. Amounts stay strings so no floating-point money exists in the app.
 */

export type DeliveryFormValues = {
  date: string;
  tankerCount: string;
  rate: string;
  capacityKl: string;
  vendor: string;
  note: string;
};

export function deliveryFormSchema(month: string) {
  return z.object({
    date: z
      .string()
      .trim()
      .refine((v) => isInMonth(v, month), 'Choose a date inside the selected month (YYYY-MM-DD).'),
    tankerCount: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Enter a whole number of tankers.')
      .refine((v) => Number(v) >= 1, 'Enter at least 1 tanker.')
      .refine((v) => Number(v) <= 1000000, 'That is too many tankers.'),
    rate: z
      .string()
      .trim()
      .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter the rate in rupees, with up to 2 decimals.'),
    capacityKl: z
      .string()
      .trim()
      .regex(/^\d{1,2}(\.\d{1,3})?$/, 'Enter the capacity in KL, with up to 3 decimals.')
      .refine(
        (v) => Number(v) > 0 && Number(v) <= 50,
        'Capacity must be more than 0 and at most 50 KL.',
      ),
    vendor: z
      .string()
      .trim()
      .min(1, 'Enter the vendor name.')
      .max(100, 'Use up to 100 characters.'),
    note: z.string().trim().max(500, 'Use up to 500 characters.'),
  });
}
