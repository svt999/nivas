import { z } from 'zod';

import { EMAIL_RE } from '@/features/flats/schemas';
import { isValidMobile } from '@/features/payments/schemas';

/** Mirrors create_apartment / assign_apartment_admin; the database stays the authority. */
export const apartmentFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter the apartment name.').max(120, 'Use up to 120 characters.'),
  address: z.string().trim().min(1, 'Enter the apartment address.'),
  adminEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'This email address is too long.')
    .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address.'),
});

export type ApartmentFormValues = z.infer<typeof apartmentFormSchema>;

// ---------------------------------------------------------------------------
// Feature 012: super admin user management. Same rules as migration 0050.
// ---------------------------------------------------------------------------

export const ROLE_LABELS = {
  apartment_admin: 'Apartment admin',
  block_admin: 'Block admin',
  owner: 'Owner',
} as const;
export type PlatformRole = keyof typeof ROLE_LABELS;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter an email address.')
  .max(254, 'This email address is too long.')
  .refine((v) => EMAIL_RE.test(v), 'Enter a valid email address.');

/** platform_update_user: name 1-100 characters; mobile blank or Rule B (10 digits, 6-9 first). */
export const userEditSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(100, 'Use up to 100 characters.'),
  mobile: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isValidMobile(v),
      'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
    ),
  email,
});
export type UserEditValues = z.infer<typeof userEditSchema>;

/** platform_add_user: owner needs a flat; block admin needs a block. */
export const addUserSchema = z
  .object({
    email,
    role: z.enum(['owner', 'block_admin', 'apartment_admin']),
    blockId: z.string(),
    flatId: z.string(),
  })
  .refine((v) => v.role !== 'owner' || v.flatId !== '', {
    path: ['flatId'],
    message: 'Choose the flat.',
  })
  .refine((v) => v.role !== 'block_admin' || v.blockId !== '', {
    path: ['blockId'],
    message: 'Choose the block.',
  });
export type AddUserValues = z.infer<typeof addUserSchema>;

/** platform_audit filters: both dates optional; "to" not before "from". */
export const auditFilterSchema = z
  .object({ apartmentId: z.string(), from: z.string(), to: z.string() })
  .refine((v) => !v.from || !v.to || v.to >= v.from, {
    path: ['to'],
    message: 'End date must be on or after the start date.',
  });
export type AuditFilterValues = z.infer<typeof auditFilterSchema>;
