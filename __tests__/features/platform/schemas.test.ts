import { apartmentFormSchema } from '@/features/platform/schemas';

const valid = { name: 'Green Park', address: '1 Lake Road', adminEmail: 'Admin@Example.com' };

describe('apartmentFormSchema', () => {
  it('accepts valid values and lowercases the email', () => {
    const result = apartmentFormSchema.safeParse(valid);
    expect(result.success && result.data.adminEmail).toBe('admin@example.com');
  });

  it('allows the admin email to be left empty', () => {
    expect(apartmentFormSchema.safeParse({ ...valid, adminEmail: '' }).success).toBe(true);
  });

  it.each([
    ['name', { ...valid, name: '  ' }, 'Enter the apartment name.'],
    ['name', { ...valid, name: 'x'.repeat(121) }, 'Use up to 120 characters.'],
    ['address', { ...valid, address: '' }, 'Enter the apartment address.'],
    ['adminEmail', { ...valid, adminEmail: 'nope' }, 'Enter a valid email address.'],
  ])('rejects a bad %s', (field, input, message) => {
    const result = apartmentFormSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.find((i) => i.path[0] === field)?.message).toBe(message);
    }
  });
});
