import { z } from 'zod';

/**
 * Form validation mirroring the database for instant feedback; the database stays the authority.
 * Field rules: data-model.md → meter_readings.current_reading, meter_readings.new_start_reading,
 * meter_readings.note. Readings stay strings so leading zeros are kept as typed.
 */

export function readingSchema(digits: number) {
  return z.object({
    reading: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Enter the reading in whole litres (digits only).')
      .refine((v) => v.length <= digits, `This meter shows at most ${digits} digits.`),
  });
}

export function replacementSchema(digits: number, previous?: number) {
  return z.object({
    oldFinal: z
      .string()
      .trim()
      .default('')
      .refine(
        (v) => v === '' || /^\d+$/.test(v),
        "Enter the old meter's last reading (digits only).",
      )
      .refine((v) => v.length <= digits, `This meter shows at most ${digits} digits.`)
      .refine(
        (v) => v === '' || previous === undefined || Number(v) >= previous,
        "The old meter's last reading cannot be lower than the previous reading.",
      ),
    newStart: z
      .string()
      .trim()
      .regex(/^\d+$/, "Enter the new meter's starting reading (digits only).")
      .refine((v) => v.length <= digits, `This meter shows at most ${digits} digits.`),
    note: z
      .string()
      .trim()
      .min(1, 'Add a note about the replacement.')
      .max(500, 'Use up to 500 characters.'),
  });
}
