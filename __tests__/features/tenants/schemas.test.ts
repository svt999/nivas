import {
  emptyTenantForm,
  tenantSchema,
  toTenantParams,
  type TenantFormValues,
} from '@/features/tenants/schemas';

const form = (v: Partial<TenantFormValues>) => ({ ...emptyTenantForm, name: 'Ravi', ...v });
const ok = (v: Partial<TenantFormValues>) => tenantSchema.safeParse(form(v)).success;

describe('tenantSchema (same rules as the tenancies table)', () => {
  it('needs a name of 1 to 100 characters', () => {
    expect(ok({ name: '   ' })).toBe(false);
    expect(ok({ name: 'x'.repeat(100) })).toBe(true);
    expect(ok({ name: 'x'.repeat(101) })).toBe(false);
  });

  it('accepts no email, and checks one that is entered', () => {
    expect(ok({ email: '' })).toBe(true);
    expect(ok({ email: 'ravi@example.com' })).toBe(true);
    expect(ok({ email: 'ravi@' })).toBe(false);
    expect(ok({ email: `${'a'.repeat(250)}@b.co` })).toBe(false);
  });

  it('accepts no mobile, and checks one that is entered', () => {
    expect(ok({ mobile: '' })).toBe(true);
    expect(ok({ mobile: '98765 43210' })).toBe(true);
    expect(ok({ mobile: '12345' })).toBe(false);
  });

  it('lets the tenant pay all by default, and only the three settings', () => {
    expect(emptyTenantForm.payer).toBe('tenant');
    expect(ok({ payer: 'split' })).toBe(true);
    expect(ok({ payer: 'nobody' as never })).toBe(false);
  });

  it('turns empty values into null and tidies the rest', () => {
    expect(toTenantParams(form({}))).toEqual({
      p_name: 'Ravi',
      p_email: null,
      p_mobile: null,
      p_payer: 'tenant',
    });
    expect(
      toTenantParams(form({ name: ' Ravi ', email: ' Ravi@Example.com ', mobile: '09876543210' })),
    ).toMatchObject({ p_name: 'Ravi', p_email: 'ravi@example.com', p_mobile: '+919876543210' });
  });
});
