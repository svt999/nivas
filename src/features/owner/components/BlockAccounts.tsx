import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { SummaryCard } from '@/components/SummaryCard';
import type { AmcRow } from '@/features/amc/api';
import { AmcCard } from '@/features/amc/components/AmcCard';
import type { SpendingItem } from '@/features/expenses/api';
import { categoryIcon, categoryLabel } from '@/features/expenses/categories';
import { ExpenseListItem } from '@/features/expenses/components/ExpenseListItem';
import { monthLabel } from '@/features/tankers/month';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import type { OwnerAccounts } from '../api';

type Props = {
  accounts: OwnerAccounts;
  expenses: SpendingItem[];
  contracts: AmcRow[];
  onReceipt?: (item: SpendingItem) => void;
};

export function balanceText(a: Pick<OwnerAccounts, 'balance_started' | 'closing_paise'>): string {
  return a.balance_started ? formatPaise(a.closing_paise) : 'Not available yet';
}

export function monthStateText(a: Pick<OwnerAccounts, 'is_closed' | 'month'>): string {
  return a.is_closed
    ? `${monthLabel(a.month)} is closed`
    : `${monthLabel(a.month)} is still open – figures may change`;
}

/** Block accounts for owners: same figures as the dashboard, without who hasn't paid. */
export function BlockAccounts({ accounts: a, expenses, contracts, onReceipt }: Props) {
  const s = useStyles((t) => ({
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));
  const categories = a.spent_by_category.filter((c) => Number(c.total_paise) !== 0);
  const current = contracts.filter((c) => !c.is_superseded);
  return (
    <>
      <SummaryCard
        label="Remaining balance"
        amount={balanceText(a)}
        caption={monthStateText(a)}
        amountTestID="owner-balance"
      />
      <DetailCard title="Money">
        <IconRow icon="cash-plus" label="Collected" amount={formatPaise(a.collected_paise)} />
        <IconRow icon="cash-minus" label="Spent" amount={formatPaise(a.spent_paise)} />
        {Number(a.adjustments_paise) !== 0 ? (
          <IconRow
            icon="scale-balance"
            label="Adjustments"
            amount={formatPaise(a.adjustments_paise)}
          />
        ) : null}
        {a.balance_started ? (
          <IconRow icon="bank" label="Opening balance" amount={formatPaise(a.opening_paise)} />
        ) : null}
      </DetailCard>
      <DetailCard title="Spending by category">
        {categories.length === 0 ? (
          <Text style={s.note}>Nothing spent this month.</Text>
        ) : (
          categories.map((c) => (
            <IconRow
              key={c.category}
              icon={c.category === 'tankers' ? 'truck' : categoryIcon(c.category)}
              label={c.category === 'tankers' ? 'Water tankers' : categoryLabel(c.category)}
              amount={formatPaise(c.total_paise)}
            />
          ))
        )}
      </DetailCard>
      <DetailCard title="Expenses">
        {expenses.length === 0 ? (
          <Text style={s.note}>No expenses this month.</Text>
        ) : (
          expenses.map((e) => (
            <ExpenseListItem
              key={e.item_id}
              item={e}
              onPress={e.receipt_path && onReceipt ? () => onReceipt(e) : undefined}
            />
          ))
        )}
      </DetailCard>
      <DetailCard title="Maintenance contracts (AMC)" testID="owner-amc">
        {current.length === 0 ? (
          <Text style={s.note}>No contracts recorded.</Text>
        ) : (
          current.map((c) => <AmcCard key={c.id} row={c} />)
        )}
      </DetailCard>
    </>
  );
}
