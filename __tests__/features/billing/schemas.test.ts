import { readingSchema, replacementSchema } from '@/features/billing/schemas';

describe('readingSchema', () => {
  const schema = readingSchema(5);

  it('accepts digits up to the meter size and keeps leading zeros', () => {
    const result = schema.safeParse({ reading: ' 07500 ' });
    expect(result.success && result.data.reading).toBe('07500');
  });

  it.each([
    ['', 'Enter the reading in whole litres (digits only).'],
    ['12a', 'Enter the reading in whole litres (digits only).'],
    ['-5', 'Enter the reading in whole litres (digits only).'],
    ['123456', 'This meter shows at most 5 digits.'],
  ])('rejects "%s"', (reading, message) => {
    const result = schema.safeParse({ reading });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toBe(message);
  });
});

describe('replacementSchema', () => {
  const schema = replacementSchema(5);

  it('needs a new starting reading and a note', () => {
    expect(schema.safeParse({ newStart: '00100', note: 'New meter fitted' }).success).toBe(true);
    expect(schema.safeParse({ newStart: '', note: 'x' }).success).toBe(false);
    expect(schema.safeParse({ newStart: '100', note: '  ' }).success).toBe(false);
  });

  it('limits the digits and the note length', () => {
    expect(schema.safeParse({ newStart: '123456', note: 'x' }).success).toBe(false);
    expect(schema.safeParse({ newStart: '1', note: 'x'.repeat(501) }).success).toBe(false);
  });
});
