import { z } from 'zod';

import { maxReading } from '@/lib/format';

/**
 * Form validation mirroring the database rules for instant feedback; the database stays the
 * authority (research R12). Field rules: data-model.md → flats.flat_number, flats.owner_name,
 * flat_owner_contacts.email, flat_owner_contacts.mobile, meters.digits, meters.starting_reading.
 */

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Same rules as public.normalize_mobile: +91 / 91 / 0 / none; first digit 6–9. Null if invalid. */
export function normalizeMobile(input: string): string | null {
  let v = input.replace(/[\s().-]/g, '');
  if (v === '') return null;
  if (v.startsWith('+91')) v = v.slice(3);
  else if (/^91\d{10}$/.test(v)) v = v.slice(2);
  else if (/^0\d{10}$/.test(v)) v = v.slice(1);
  return /^[6-9]\d{9}$/.test(v) ? `+91${v}` : null;
}

const flatNumber = z
  .string()
  .trim()
  .min(1, 'Enter a flat number.')
  .max(20, 'Use up to 20 characters.');
const ownerName = z
  .string()
  .trim()
  .min(1, "Enter the owner's name.")
  .max(100, 'Use up to 100 characters.');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'This email address is too long.')
  .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address.');
const mobile = z
  .string()
  .refine(
    (v) => v.trim() === '' || normalizeMobile(v) !== null,
    'Enter a 10-digit Indian mobile number.',
  );

/** Owner details only (used when editing an existing flat). */
export const flatOwnerSchema = z.object({ flatNumber, ownerName, email, mobile });

/** Meter digits and starting reading. The reading keeps leading zeros as typed. */
export const meterSchema = z
  .object({
    meterDigits: z
      .string()
      .trim()
      .regex(/^[4-8]$/, 'Meter digits must be between 4 and 8.'),
    startingReading: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Enter the reading in whole litres (digits only).'),
  })
  .superRefine((v, ctx) => {
    if (!/^[4-8]$/.test(v.meterDigits) || !/^\d+$/.test(v.startingReading)) return;
    const digits = Number(v.meterDigits);
    const max = maxReading(digits);
    if (Number(v.startingReading) > max) {
      ctx.addIssue({
        code: 'custom',
        path: ['startingReading'],
        message: `A ${digits}-digit meter reads at most ${max}.`,
      });
    }
  });

/** Add-flat form: owner details + meter. */
export const flatFormSchema = flatOwnerSchema.and(meterSchema);

export type FlatOwnerValues = z.input<typeof flatOwnerSchema>;
export type MeterValues = z.input<typeof meterSchema>;
export type FlatFormValues = z.input<typeof flatFormSchema>;

/** Converts validated owner fields into RPC parameters (empty → null). */
export function toOwnerParams(values: FlatOwnerValues) {
  const parsed = flatOwnerSchema.parse(values);
  return {
    p_flat_number: parsed.flatNumber,
    p_owner_name: parsed.ownerName,
    p_email: parsed.email === '' ? null : parsed.email,
    p_mobile: parsed.mobile.trim() === '' ? null : normalizeMobile(parsed.mobile),
  };
}

/** Converts validated meter fields into RPC parameters ("01234" → 1234 litres). */
export function toMeterParams(values: MeterValues) {
  const parsed = meterSchema.parse(values);
  return {
    p_meter_digits: Number(parsed.meterDigits),
    p_starting_reading: Number(parsed.startingReading),
  };
}

export function toCreateFlatParams(blockId: string, values: FlatFormValues) {
  return {
    p_block_id: blockId,
    ...toOwnerParams(values),
    ...toMeterParams(values),
  };
}
