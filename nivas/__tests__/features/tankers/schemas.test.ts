import { deliveryFormSchema } from '@/features/tankers/schemas';

const valid = {
  date: '2027-03-05',
  tankerCount: '15',
  rate: '1400',
  capacityKl: '10',
  vendor: 'Sri Water',
  note: '',
};
const schema = deliveryFormSchema('2027-03-01');

function messageFor(field: string, input: Record<string, string>) {
  const result = schema.safeParse(input);
  return result.success
    ? null
    : (result.error.issues.find((i) => i.path[0] === field)?.message ?? null);
}

describe('deliveryFormSchema', () => {
  it('accepts valid values', () => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, rate: '1400.50', capacityKl: '7.5' }).success).toBe(true);
  });

  it('rejects a date outside the selected month or not a real date', () => {
    expect(messageFor('date', { ...valid, date: '2027-04-01' })).toMatch(
      /inside the selected month/,
    );
    expect(messageFor('date', { ...valid, date: '2027-02-30' })).toMatch(
      /inside the selected month/,
    );
  });

  it.each([
    ['tankerCount', '0', 'Enter at least 1 tanker.'],
    ['tankerCount', '1.5', 'Enter a whole number of tankers.'],
    ['rate', '-5', 'Enter the rate in rupees, with up to 2 decimals.'],
    ['rate', '10.001', 'Enter the rate in rupees, with up to 2 decimals.'],
    ['capacityKl', '0', 'Capacity must be more than 0 and at most 50 KL.'],
    ['capacityKl', '51', 'Capacity must be more than 0 and at most 50 KL.'],
    ['capacityKl', '1.2345', 'Enter the capacity in KL, with up to 3 decimals.'],
    ['vendor', '   ', 'Enter the vendor name.'],
  ])('rejects %s = "%s"', (field, value, message) => {
    expect(messageFor(field, { ...valid, [field]: value })).toBe(message);
  });

  it('limits the note length', () => {
    expect(messageFor('note', { ...valid, note: 'x'.repeat(501) })).toBe(
      'Use up to 500 characters.',
    );
  });
});
