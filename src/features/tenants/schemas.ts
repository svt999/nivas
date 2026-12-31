import { z } from 'zod';

import { EMAIL_RE, normalizeMobile } from '@/features/flats/schemas';

/** Who pays the bills of a rented flat (data-model.md tenancies.payer_setting). */
export const PAYER_SETTINGS = ['tenant', 'owner', 'split'] as const;
export type PayerSetting = (typeof PAYER_SETTINGS)[number];

/** Tenant form, mirroring data-model.md tenancies.tenant_name, email, mobile and payer_setting. */
export const tenantSchema = z.object({
  name: z.string().trim().min(1, "Enter the tenant's name.").max(100, 'Use up to 100 characters.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'This email address is too long.')
    .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address.'),
  mobile: z
    .string()
    .refine(
      (v) => v.trim() === '' || normalizeMobile(v) !== null,
      'Enter a 10-digit Indian mobile number.',
    ),
  payer: z.enum(PAYER_SETTINGS, { error: 'Choose who pays the bill.' }),
});

export type TenantFormValues = z.input<typeof tenantSchema>;

export const emptyTenantForm: TenantFormValues = {
  name: '',
  email: '',
  mobile: '',
  payer: 'tenant',
};

/** Validated values as RPC parameters (empty becomes null). */
export function toTenantParams(values: TenantFormValues) {
  const v = tenantSchema.parse(values);
  return {
    p_name: v.name,
    p_email: v.email === '' ? null : v.email,
    p_mobile: normalizeMobile(v.mobile),
    p_payer: v.payer,
  };
}
