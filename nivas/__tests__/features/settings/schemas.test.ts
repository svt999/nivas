// T050: settings form rules (data-model.md → apartment_settings.*; research R6).
import {
  apartmentSettingsSchema,
  blockSettingsSchema,
  toFormValues,
  toSettingsParams,
  type SettingsFormValues,
} from '@/features/settings/schemas';

const valid: SettingsFormValues = {
  fixedMaintenance: '1000',
  tankerCapacityKl: '10',
  tankerRate: '',
  meterDigits: '5',
  billingDay: '1',
};

function errorsFor(values: Partial<SettingsFormValues>, schema = apartmentSettingsSchema) {
  const result = schema.safeParse({ ...valid, ...values });
  return result.success ? [] : result.error.issues.map((i) => String(i.path[0]));
}

describe('apartmentSettingsSchema', () => {
  it('accepts the defaults with no tanker rate', () => {
    expect(errorsFor({})).toEqual([]);
  });

  it.each(['1000', '1000.5', '1000.50', '0', '0.1'])('accepts the amount %s', (amount) => {
    expect(errorsFor({ fixedMaintenance: amount, tankerRate: amount })).toEqual([]);
  });

  it.each(['10.005', '-1', '1,000', 'abc', '1e3', '.5'])('refuses the amount %s', (amount) => {
    expect(errorsFor({ fixedMaintenance: amount })).toEqual(['fixedMaintenance']);
    expect(errorsFor({ tankerRate: amount })).toEqual(['tankerRate']);
  });

  it('requires fixed maintenance but not the tanker rate', () => {
    expect(errorsFor({ fixedMaintenance: '' })).toEqual(['fixedMaintenance']);
    expect(errorsFor({ tankerRate: '  ' })).toEqual([]);
  });

  it.each([
    ['10', true],
    ['12.5', true],
    ['0.001', true],
    ['50', true],
    ['0', false],
    ['51', false],
    ['10.0005', false],
    ['', false],
  ])('tanker capacity %s KL valid=%s', (kl, ok) => {
    expect(errorsFor({ tankerCapacityKl: kl })).toEqual(ok ? [] : ['tankerCapacityKl']);
  });

  it('checks meter digits 4–8 and billing day 1–28', () => {
    expect(errorsFor({ meterDigits: '4', billingDay: '28' })).toEqual([]);
    expect(errorsFor({ meterDigits: '3' })).toEqual(['meterDigits']);
    expect(errorsFor({ meterDigits: '9' })).toEqual(['meterDigits']);
    expect(errorsFor({ billingDay: '0' })).toEqual(['billingDay']);
    expect(errorsFor({ billingDay: '29' })).toEqual(['billingDay']);
    expect(errorsFor({ billingDay: '1.5' })).toEqual(['billingDay']);
  });

  it('uses the plain-language messages', () => {
    const r = apartmentSettingsSchema.safeParse({ ...valid, billingDay: '31' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Billing day must be between 1 and 28.');
  });
});

describe('blockSettingsSchema', () => {
  it('allows every field to be empty (use the apartment value)', () => {
    const empty = {
      fixedMaintenance: '',
      tankerCapacityKl: '',
      tankerRate: '',
      meterDigits: '',
      billingDay: '',
    };
    expect(blockSettingsSchema.safeParse(empty).success).toBe(true);
  });

  it('still checks values that are entered', () => {
    expect(errorsFor({ billingDay: '29' }, blockSettingsSchema)).toEqual(['billingDay']);
  });
});

describe('conversion helpers', () => {
  it('turns stored paise and litres into form text without arithmetic', () => {
    expect(
      toFormValues({
        fixed_maintenance_paise: 100050,
        tanker_capacity_litres: 12500,
        tanker_rate_paise: null,
        meter_digits: 5,
        billing_day: 1,
      }),
    ).toEqual({
      fixedMaintenance: '1000.50',
      tankerCapacityKl: '12.5',
      tankerRate: '',
      meterDigits: '5',
      billingDay: '1',
    });
  });

  it('sends amounts as strings and blanks as null', () => {
    expect(
      toSettingsParams({ ...valid, fixedMaintenance: ' 1000.50 ', tankerCapacityKl: '12.5' }),
    ).toEqual({
      p_fixed_maintenance: '1000.50',
      p_tanker_capacity_kl: '12.5',
      p_tanker_rate: null,
      p_meter_digits: 5,
      p_billing_day: 1,
    });
  });
});
