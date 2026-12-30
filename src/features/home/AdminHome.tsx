import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { tilesFor } from '@/components/navigation';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useAmcReminders } from '@/features/amc/api';
import { AmcReminderCard } from '@/features/amc/components/AmcReminderCard';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBillingSheet } from '@/features/billing/api';
import { previousMonth } from '@/features/billing/reading';
import { useMonthSummary } from '@/features/tankers/api';
import { monthLabel, monthStart } from '@/features/tankers/month';
import { formatKl, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { greetingFor, greetingName } from './greeting';

/** Admin Home: greeting, this month's tanker total in the blue card, four tiles and status cards. */
export function AdminHome({ blockId }: { blockId: string }) {
  const router = useRouter();
  const { email, name } = useAuth();
  const month = monthStart(new Date());
  const billingMonth = previousMonth(new Date());
  const tankers = useMonthSummary(blockId, month);
  const sheet = useBillingSheet(blockId, billingMonth);
  const reminders = useAmcReminders(blockId);
  useTopBar({ greeting: greetingFor(greetingName(name, email)) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  const summary = tankers.data;
  const rows = sheet.data ?? [];
  const entered = rows.filter((r) => r.current_reading !== null).length;
  const outOfDate = rows.filter((r) => r.bill_status === 'out_of_date').length;
  const billed = rows.filter((r) => r.bill_status !== 'none').length;
  const tiles = tilesFor('admin').map((tile) => ({
    key: tile.key,
    icon: tile.icon,
    label: tile.label,
    onPress: () => router.push(tile.href(blockId) as never),
  }));

  return (
    <ScrollView contentContainerStyle={s.content}>
      <SummaryCard
        label={`${monthLabel(month)} tanker cost`}
        amount={summary ? formatPaise(summary.total_cost_paise) : '–'}
        caption={
          summary
            ? `${summary.total_tankers} tankers · ${formatKl(summary.total_litres)}`
            : 'Loading tanker totals…'
        }
      />
      <QuickActionTiles tiles={tiles} />
      <AmcReminderCard
        reminders={reminders.data ?? []}
        onOpen={(r) => router.push(`/blocks/${blockId}/amc/${r.amc_id}` as never)}
      />
      <DetailCard title={`Billing for ${monthLabel(billingMonth)}`}>
        <IconRow
          icon="counter"
          label="Readings entered"
          amount={`${entered} of ${rows.length}`}
          testID="home-readings"
        />
        <IconRow
          icon="receipt"
          label="Bills"
          chip={
            outOfDate > 0 ? (
              <StatusChip tone="warn" label={`${outOfDate} out of date`} />
            ) : billed > 0 ? (
              <StatusChip tone="ok" label="Up to date" />
            ) : (
              <StatusChip tone="neutral" label="Not generated" />
            )
          }
          testID="home-bills"
        />
        <IconRow
          icon="view-dashboard"
          label="Month dashboard"
          meta="Collected, spent, balance and month close"
          onPress={() => router.push(`/blocks/${blockId}/dashboard?month=${billingMonth}` as never)}
          testID="home-dashboard"
        />
      </DetailCard>
    </ScrollView>
  );
}
