import { displayPerson, nameFromEmail } from '@/lib/names';

describe('nameFromEmail', () => {
  it('splits first and last name from the email', () => {
    expect(nameFromEmail('ravi.kumar@x.in')).toEqual({
      first: 'Ravi',
      last: 'Kumar',
      full: 'Ravi Kumar',
    });
    expect(nameFromEmail('sai_p-rao2@x.in')?.full).toBe('Sai P Rao');
  });

  it('handles a single word and missing values', () => {
    expect(nameFromEmail('admin@x.in')).toEqual({ first: 'Admin', last: '', full: 'Admin' });
    expect(nameFromEmail('123@x.in')).toBeNull();
    expect(nameFromEmail(null)).toBeNull();
  });
});

describe('displayPerson', () => {
  it("shows the database's name as it is, never an email, and uses the fallback", () => {
    expect(displayPerson('Asha Rao')).toBe('Asha Rao');
    expect(displayPerson('Platform Admin')).toBe('Platform Admin');
    expect(displayPerson('asha.rao@x.in')).toBe('Name not available');
    expect(displayPerson(null, 'System')).toBe('System');
    expect(displayPerson('  ', 'Unknown')).toBe('Unknown');
  });
});
