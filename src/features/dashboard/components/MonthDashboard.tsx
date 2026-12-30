import { View } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { categoryIcon, categoryLabel } from '@/features/expenses/categories';
import { monthLabel } from '@/features/tankers/month';
import { formatPaise, formatPaiseOrDash } from '@/lib/format';
import { displayPerson } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

import type { MonthSummary } from '../api';

import { UnpaidFlatsCard } from './UnpaidFlatsCard';
import { WaterBalanceCard } from './WaterBalanceCard';

export function closedLabel(s: MonthSummary): string {
  if (!s.is_closed) return 'Open';
  const date = s.closed_at ? s.closed_at.slice(0, 10) : '';
  return `Closed on ${date}${s.closed_by_email ? ` by ${displayPerson(s.closed_by_email)}` : ''}`;
}

/** Every figure of one month, as calculated by the database. */
export function MonthDashboard({ summary }: { summary: MonthSummary }) {
  const s = useStyles((t) => ({ wrap: { gap: t.tokens.spacing.md } }));
  const spentRows = summary.spent_by_category.filter(
    (c) => c.category === 'tankers' || Number(c.total_paise) !== 0,
  );

  return (
    <View style={s.wrap}>
      <SummaryCard
        label={`${monthLabel(summary.month)} closing balance`}
        amount={summary.balance_started ? formatPaise(summary.closing_paise) : 'Not set'}
        caption={
          summary.balance_started
            ? `Opening ${formatPaise(summary.opening_paise)}`
            : 'Set the starting balance to see balances.'
        }
        chip={
          <StatusChip
            tone={summary.is_closed ? 'ok' : 'info'}
            label={closedLabel(summary)}
            testID="month-status"
          />
        }
        amountTestID="closing-balance"
      />

      <DetailCard title="Money">
        <IconRow
          icon="bank"
          label="Opening balance"
          amount={summary.balance_started ? formatPaise(summary.opening_paise) : 'Not set'}
        />
        <IconRow
          icon="cash-plus"
          label="Collected"
          amount={formatPaise(summary.collected_paise)}
          amountTestID="collected"
        />
        <IconRow
          icon="cash-minus"
          label="Spent"
          amount={formatPaise(summary.spent_paise)}
          amountTestID="spent"
        />
        {Number(summary.adjustments_paise) !== 0 ? (
          <IconRow
            icon="scale-balance"
            label="Adjustments"
            amount={formatPaise(summary.adjustments_paise)}
            amountTestID="adjustments"
          />
        ) : null}
        <IconRow
          icon="bank-check"
          label="Closing balance"
          amount={summary.balance_started ? formatPaise(summary.closing_paise) : 'Not set'}
        />
      </DetailCard>

      <DetailCard title="Billing">
        <IconRow
          icon="receipt"
          label="Billed"
          amount={formatPaise(summary.billed_paise)}
          amountTestID="billed"
        />
        <IconRow
          icon="cash-check"
          label="Collected"
          amount={formatPaise(summary.collected_paise)}
        />
        <IconRow
          icon="clock-alert"
          label="Pending"
          amount={formatPaise(summary.pending_paise)}
          amountTestID="pending"
        />
      </DetailCard>
      <UnpaidFlatsCard flats={summary.unpaid_flats} />

      <DetailCard title="Spending">
        {spentRows.map((c) => (
          <IconRow
            key={c.category}
            icon={c.category === 'tankers' ? 'truck' : categoryIcon(c.category)}
            label={c.category === 'tankers' ? 'Tankers' : categoryLabel(c.category)}
            amount={formatPaise(c.total_paise)}
            testID={`spent-${c.category}`}
          />
        ))}
      </DetailCard>

      <DetailCard title="Tankers">
        <IconRow icon="truck" label="Tankers" amount={String(summary.tanker_count)} />
        <IconRow
          icon="cash"
          label="Average rate per tanker"
          amount={formatPaiseOrDash(summary.avg_rate_paise)}
          amountTestID="avg-rate"
        />
        <IconRow
          icon="water"
          label="Cost per KL"
          amount={formatPaiseOrDash(summary.cost_per_kl_paise)}
          amountTestID="cost-per-kl"
        />
      </DetailCard>

      <WaterBalanceCard summary={summary} />
    </View>
  );
}
