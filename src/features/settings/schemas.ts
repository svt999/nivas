import { z } from 'zod';

import { SETTING_MESSAGES } from '@/lib/errors';
import { formatKl, formatPaise, litresToKlInput, paiseToRupeeInput } from '@/lib/format';

/**
 * Settings form validation, mirroring data-model.md → apartment_settings.fixed_maintenance_paise,
 * apartment_settings.tanker_capacity_litres, apartment_settings.tanker_rate_paise,
 * apartment_settings.meter_digits, apartment_settings.billing_day (and the same block_settings
 * fields). Amounts stay strings: the database converts rupees → paise and KL → litres (research R6).
 */

export type SettingKey =
  'fixed_maintenance' | 'tanker_capacity' | 'tanker_rate' | 'meter_digits' | 'billing_day';

export const MONEY_RE = /^\d+(\.\d{1,2})?$/;
export const KL_RE = /^\d+(\.\d{1,3})?$/;
const WHOLE_RE = /^\d+$/;

const blank = (v: string) => v.trim() === '';

/** Range check on a validated decimal string. Comparison only; nothing is computed from it. */
function klInRange(v: string): boolean {
  const n = Number(v);
  return n > 0 && n <= 50;
}

function wholeInRange(v: string, min: number, max: number): boolean {
  const n = Number(v);
  return n >= min && n <= max;
}

/** Each field rule; `optional` allows '' (not set / use the apartment value). */
function fieldSchemas(optional: Record<SettingKey, boolean>) {
  const rule = (key: SettingKey, valid: (v: string) => boolean) =>
    z
      .string()
      .trim()
      .refine((v) => (blank(v) ? optional[key] : valid(v)), SETTING_MESSAGES[key]);

  return {
    fixedMaintenance: rule('fixed_maintenance', (v) => MONEY_RE.test(v)),
    tankerCapacityKl: rule('tanker_capacity', (v) => KL_RE.test(v) && klInRange(v)),
    tankerRate: rule('tanker_rate', (v) => MONEY_RE.test(v)),
    meterDigits: rule('meter_digits', (v) => WHOLE_RE.test(v) && wholeInRange(v, 4, 8)),
    billingDay: rule('billing_day', (v) => WHOLE_RE.test(v) && wholeInRange(v, 1, 28)),
  };
}

/** Apartment defaults: everything required except the tanker rate ("not set"). */
export const apartmentSettingsSchema = z.object(
  fieldSchemas({
    fixed_maintenance: false,
    tanker_capacity: false,
    tanker_rate: true,
    meter_digits: false,
    billing_day: false,
  }),
);

/** Block overrides: every field optional; '' means "use the apartment value". */
export const blockSettingsSchema = z.object(
  fieldSchemas({
    fixed_maintenance: true,
    tanker_capacity: true,
    tanker_rate: true,
    meter_digits: true,
    billing_day: true,
  }),
);

export type SettingsFormValues = z.input<typeof apartmentSettingsSchema>;

/** Stored values (paise, litres) for one scope; null = not set / inherited. */
export type StoredSettings = {
  fixed_maintenance_paise: number | string | null;
  tanker_capacity_litres: number | string | null;
  tanker_rate_paise: number | string | null;
  meter_digits: number | null;
  billing_day: number | null;
};

export function toFormValues(s: StoredSettings | null | undefined): SettingsFormValues {
  return {
    fixedMaintenance: paiseToRupeeInput(s?.fixed_maintenance_paise ?? null),
    tankerCapacityKl: litresToKlInput(s?.tanker_capacity_litres ?? null),
    tankerRate: paiseToRupeeInput(s?.tanker_rate_paise ?? null),
    meterDigits:
      s?.meter_digits === null || s?.meter_digits === undefined ? '' : String(s.meter_digits),
    billingDay:
      s?.billing_day === null || s?.billing_day === undefined ? '' : String(s.billing_day),
  };
}

/** Effective settings row (subset of the effective_block_settings view). */
export type EffectiveValues = StoredSettings & {
  fixed_maintenance_overridden: boolean;
  tanker_capacity_overridden: boolean;
  tanker_rate_overridden: boolean;
  meter_digits_overridden: boolean;
  billing_day_overridden: boolean;
};

type FieldName = keyof SettingsFormValues;

/** Display metadata for each setting, in screen order. */
export const SETTINGS: {
  key: SettingKey;
  field: FieldName;
  label: string;
  ownerVisible: boolean;
  prefix?: string;
  suffix?: string;
  keyboardType: 'decimal-pad' | 'number-pad';
  display: (s: StoredSettings) => string;
  overridden: (s: EffectiveValues) => boolean;
}[] = [
  {
    key: 'fixed_maintenance',
    field: 'fixedMaintenance',
    label: 'Fixed monthly maintenance',
    ownerVisible: true,
    prefix: '₹',
    keyboardType: 'decimal-pad',
    display: (s) => formatPaise(s.fixed_maintenance_paise),
    overridden: (s) => s.fixed_maintenance_overridden,
  },
  {
    key: 'tanker_capacity',
    field: 'tankerCapacityKl',
    label: 'Tanker capacity',
    ownerVisible: false,
    suffix: 'KL',
    keyboardType: 'decimal-pad',
    display: (s) => formatKl(s.tanker_capacity_litres),
    overridden: (s) => s.tanker_capacity_overridden,
  },
  {
    key: 'tanker_rate',
    field: 'tankerRate',
    label: 'Tanker rate (per tanker)',
    ownerVisible: false,
    prefix: '₹',
    keyboardType: 'decimal-pad',
    display: (s) => formatPaise(s.tanker_rate_paise),
    overridden: (s) => s.tanker_rate_overridden,
  },
  {
    key: 'meter_digits',
    field: 'meterDigits',
    label: 'Meter digits',
    ownerVisible: false,
    keyboardType: 'number-pad',
    display: (s) => (s.meter_digits === null ? 'Not set' : `${s.meter_digits} digits`),
    overridden: (s) => s.meter_digits_overridden,
  },
  {
    key: 'billing_day',
    field: 'billingDay',
    label: 'Billing day of the month',
    ownerVisible: true,
    keyboardType: 'number-pad',
    display: (s) => (s.billing_day === null ? 'Not set' : `Day ${s.billing_day}`),
    overridden: (s) => s.billing_day_overridden,
  },
];

/** The block's current overrides as form text ('' where the apartment value is used). */
export function blockOverridesFrom(s: EffectiveValues): SettingsFormValues {
  const all = toFormValues(s);
  const out = { ...all };
  for (const meta of SETTINGS) {
    if (!meta.overridden(s)) out[meta.field] = '';
  }
  return out;
}

const textOrNull = (v: string) => (blank(v) ? null : v.trim());
const intOrNull = (v: string) => (blank(v) ? null : parseInt(v.trim(), 10));

/** RPC parameters: amounts as strings (exact), whole numbers as integers, '' as null. */
export function toSettingsParams(values: SettingsFormValues) {
  return {
    p_fixed_maintenance: textOrNull(values.fixedMaintenance),
    p_tanker_capacity_kl: textOrNull(values.tankerCapacityKl),
    p_tanker_rate: textOrNull(values.tankerRate),
    p_meter_digits: intOrNull(values.meterDigits),
    p_billing_day: intOrNull(values.billingDay),
  };
}
