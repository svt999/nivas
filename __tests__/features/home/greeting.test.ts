import { emailName, firstName, greetingFor, greetingName } from '@/features/home/greeting';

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

  // 09:00 IST = 03:30 UTC
  const ist = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 30, h, m) - 330 * 60000);

  it('greets by India time of day', () => {
    expect(greetingFor('Sai', ist(9))).toBe('Good morning, Sai');
    expect(greetingFor(null, ist(13))).toBe('Good afternoon');
    expect(greetingFor(undefined, ist(20))).toBe('Good evening');
  });

  it.each([
    [4, 59, 'Good evening'],
    [5, 0, 'Good morning'],
    [11, 59, 'Good morning'],
    [12, 0, 'Good afternoon'],
    [16, 59, 'Good afternoon'],
    [17, 0, 'Good evening'],
    [0, 0, 'Good evening'],
  ])('%i:%i IST is %s', (h, m, expected) => {
    expect(greetingFor(null, ist(h, m))).toBe(expected);
  });
});

describe('greetingName', () => {
  it('prefers the saved full name, then the email name', () => {
    expect(greetingName('Sai Kumar', 'x.y@z.in')).toBe('Sai');
    expect(greetingName(null, 'ravi.kumar@x.in')).toBe('Ravi');
    expect(greetingName('  ', null)).toBeNull();
  });
});
