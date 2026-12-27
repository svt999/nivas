import { emailName, firstName, greetingFor } from '@/features/home/greeting';

describe('greeting', () => {
  it('uses the first word of an owner name', () => {
    expect(firstName('Sai Kumar Reddy')).toBe('Sai');
    expect(firstName('  Ravi ')).toBe('Ravi');
    expect(firstName('')).toBeNull();
    expect(firstName(null)).toBeNull();
  });

  it('uses the name part of an email for admins', () => {
    expect(emailName('ravi.kumar@example.com')).toBe('Ravi');
    expect(emailName('SAI_admin@x.in')).toBe('Sai');
    expect(emailName('aa.x@test.local')).toBe('Aa');
    expect(emailName('12345@x.in')).toBeNull();
    expect(emailName(null)).toBeNull();
  });

  it('falls back to plain Namaste', () => {
    expect(greetingFor('Sai')).toBe('Namaste, Sai');
    expect(greetingFor(null)).toBe('Namaste');
    expect(greetingFor(undefined)).toBe('Namaste');
  });
});
