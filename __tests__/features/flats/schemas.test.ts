import {
  flatFormSchema,
  meterSchema,
  normalizeMobile,
  toCreateFlatParams,
  toOwnerParams,
  type FlatFormValues,
} from '@/features/flats/schemas';

const valid: FlatFormValues = {
  flatNumber: ' A-101 ',
  ownerName: ' Ravi Kumar ',
  email: ' Ravi@Example.COM ',
  mobile: '+91 98765 43210',
  meterDigits: '5',
  startingReading: '01234',
};

function messages(values: FlatFormValues): Record<string, string> {
  const result = flatFormSchema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe('normalizeMobile (mirrors public.normalize_mobile)', () => {
  it.each([
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['98765-43210', '+919876543210'],
    ['(987) 654-3210', '+919876543210'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeMobile(input)).toBe(expected);
  });

  it.each(['12345', '5876543210', '+1 415 555 0100', 'abcdefghij', ''])('rejects %p', (input) => {
    expect(normalizeMobile(input)).toBeNull();
  });
});

describe('flatFormSchema', () => {
  it('accepts a complete flat', () => {
    expect(flatFormSchema.safeParse(valid).success).toBe(true);
  });

  it('requires flat number and owner name', () => {
    expect(messages({ ...valid, flatNumber: '  ', ownerName: '' })).toEqual({
      flatNumber: 'Enter a flat number.',
      ownerName: "Enter the owner's name.",
    });
  });

  it('limits flat number to 20 characters', () => {
    expect(messages({ ...valid, flatNumber: 'X'.repeat(21) }).flatNumber).toBe(
      'Use up to 20 characters.',
    );
  });

  it('allows empty email and mobile', () => {
    expect(flatFormSchema.safeParse({ ...valid, email: '', mobile: '' }).success).toBe(true);
  });

  it('validates email and mobile when given', () => {
    expect(messages({ ...valid, email: 'not-an-email', mobile: '12345' })).toEqual({
      email: 'Enter a valid email address.',
      mobile: 'Enter a 10-digit Indian mobile number.',
    });
  });

  it('checks meter digits range', () => {
    expect(messages({ ...valid, meterDigits: '9' }).meterDigits).toBe(
      'Meter digits must be between 4 and 8.',
    );
    expect(messages({ ...valid, meterDigits: '3' }).meterDigits).toBe(
      'Meter digits must be between 4 and 8.',
    );
  });

  it('limits the reading to 10^digits − 1', () => {
    expect(
      messages({ ...valid, meterDigits: '5', startingReading: '123456' }).startingReading,
    ).toBe('A 5-digit meter reads at most 99999.');
    expect(
      flatFormSchema.safeParse({ ...valid, meterDigits: '6', startingReading: '123456' }).success,
    ).toBe(true);
    expect(
      flatFormSchema.safeParse({ ...valid, meterDigits: '5', startingReading: '99999' }).success,
    ).toBe(true);
  });

  it('accepts only whole litres', () => {
    expect(messages({ ...valid, startingReading: '12.5' }).startingReading).toBe(
      'Enter the reading in whole litres (digits only).',
    );
    expect(messages({ ...valid, startingReading: '' }).startingReading).toBe(
      'Enter the reading in whole litres (digits only).',
    );
  });
});

describe('meterSchema', () => {
  it('keeps leading zeros valid', () => {
    expect(meterSchema.safeParse({ meterDigits: '5', startingReading: '00000' }).success).toBe(
      true,
    );
  });
});

describe('RPC parameters', () => {
  it('trims, lowercases, normalises and parses the reading on submit', () => {
    expect(toCreateFlatParams('block-1', valid)).toEqual({
      p_block_id: 'block-1',
      p_flat_number: 'A-101',
      p_owner_name: 'Ravi Kumar',
      p_email: 'ravi@example.com',
      p_mobile: '+919876543210',
      p_meter_digits: 5,
      p_starting_reading: 1234,
    });
  });

  it('sends null for empty contact fields', () => {
    expect(
      toOwnerParams({ flatNumber: 'A-1', ownerName: 'X', email: ' ', mobile: '' }),
    ).toMatchObject({
      p_email: null,
      p_mobile: null,
    });
  });
});
