import { categoryLabel } from '@/features/expenses/categories';
import { expenseFormSchema } from '@/features/expenses/schemas';

const schema = expenseFormSchema('2026-12-01');
const valid = { category: 'watchman_salary', amount: '12000', date: '2026-12-05', note: '' };

function messages(values: Record<string, string>) {
  const r = schema.safeParse(values);
  return r.success ? [] : r.error.issues.map((i) => i.message);
}

describe('expenseFormSchema', () => {
  it('accepts a valid expense, with or without paise', () => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, amount: '3456.78' }).success).toBe(true);
  });

  it.each([
    ['0', 'Enter an amount more than ₹0.'],
    ['0.00', 'Enter an amount more than ₹0.'],
    ['-5', 'Enter the amount in rupees, with up to 2 decimals.'],
    ['10.001', 'Enter the amount in rupees, with up to 2 decimals.'],
    ['abc', 'Enter the amount in rupees, with up to 2 decimals.'],
  ])('refuses the amount %s', (amount, message) => {
    expect(messages({ ...valid, amount })).toContain(message);
  });

  it('accepts 0.01 as the smallest amount', () => {
    expect(schema.safeParse({ ...valid, amount: '0.01' }).success).toBe(true);
  });

  it('refuses a date outside the month', () => {
    expect(messages({ ...valid, date: '2027-01-02' })[0]).toMatch(/inside the selected month/);
    expect(messages({ ...valid, date: '2026-11-30' })[0]).toMatch(/inside the selected month/);
  });

  it('requires a category from the fixed list (AMC categories are not expenses)', () => {
    expect(messages({ ...valid, category: '' })).toContain('Choose a category.');
    expect(messages({ ...valid, category: 'lift_amc' })).toContain('Choose a category.');
  });

  it('requires a note only for Other', () => {
    expect(messages({ ...valid, category: 'other', note: '  ' })).toContain(
      "Add a short note for 'Other'.",
    );
    expect(schema.safeParse({ ...valid, category: 'other', note: 'Gate lock' }).success).toBe(true);
    expect(schema.safeParse({ ...valid, category: 'repairs', note: '' }).success).toBe(true);
  });

  it('limits the note to 500 characters', () => {
    expect(messages({ ...valid, note: 'x'.repeat(501) })).toContain('Use up to 500 characters.');
  });
});

describe('categoryLabel', () => {
  it('labels expense and AMC categories in plain words', () => {
    expect(categoryLabel('common_electricity')).toBe('Common electricity');
    expect(categoryLabel('lift_amc')).toBe('Lift AMC');
  });
});
