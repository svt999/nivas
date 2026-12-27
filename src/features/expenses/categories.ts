/** Spending categories (data-model.md → expenses.category, plus the two AMC categories). */

export const EXPENSE_CATEGORIES = [
  'common_electricity',
  'watchman_salary',
  'mops',
  'phenyl',
  'repairs',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type SpendingCategory = ExpenseCategory | 'lift_amc' | 'generator_amc';

const LABELS: Record<SpendingCategory, string> = {
  common_electricity: 'Common electricity',
  watchman_salary: 'Watchman salary',
  mops: 'Mops',
  phenyl: 'Phenyl',
  repairs: 'Repairs',
  other: 'Other',
  lift_amc: 'Lift AMC',
  generator_amc: 'Generator AMC',
};

const ICONS: Record<SpendingCategory, string> = {
  common_electricity: 'flash',
  watchman_salary: 'account-tie',
  mops: 'broom',
  phenyl: 'spray-bottle',
  repairs: 'wrench',
  other: 'dots-horizontal',
  lift_amc: 'elevator',
  generator_amc: 'engine',
};

export function categoryLabel(category: string): string {
  return (LABELS as Record<string, string>)[category] ?? category;
}

export function categoryIcon(category: string): string {
  return (ICONS as Record<string, string>)[category] ?? 'cash';
}
