import { z } from 'zod';

import { EMAIL_RE } from '@/features/flats/schemas';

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
