import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { AppMessage } from '@/components/AppMessage';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { useMonthReport } from '@/features/dashboard/api';
import {
  exportReport,
  reportFileName,
  reportToRows,
  reportTotals,
} from '@/features/dashboard/excel';
import { useScope } from '@/features/scope/ScopeProvider';
import { monthLabel, monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise, formatPaiseOrDash } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

const PAID_PLAN_MESSAGE = userMessage({ message: 'PAID_PLAN_REQUIRED' });

/** Admin Reports tab: month-by-month collections, spending, tanker rates and balance. */
export default function ReportsScreen() {
  const router = useRouter();
  const { current } = useScope();
  const blockId = current?.isAdmin ? current.blockId : undefined;
  const [to, setTo] = useState(() => shiftMonth(monthStart(new Date()), -1));
  const from = shiftMonth(to, -11);
  const report = useMonthReport(blockId, from, to);
  const [message, setMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  useTopBar({ title: 'Reports' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    range: { ...t.tokens.type.body, color: t.tokens.colors.text },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
  }));

  if (!current?.isAdmin || !blockId) {
    return <CenteredMessage error title="No access" body="Only block admins can see reports." />;
  }
  if (report.isPending) return <CenteredMessage loading />;
  if (report.isError) {
    return <CenteredMessage error title="Couldn't load" body={userMessage(report.error)} />;
  }

  const rows = report.data ?? [];
  const totals = reportTotals(rows);
  const canExport = rows[0]?.can_export ?? false;

  const onExport = async () => {
    setMessage(null);
    if (!canExport) {
      setMessage(PAID_PLAN_MESSAGE);
      return;
    }
    setExporting(true);
    try {
      await exportReport(reportToRows(rows, totals), reportFileName(current.blockName, from, to));
    } catch {
      setMessage("The file couldn't be created. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content}>
      <OutlinedButton
        icon="table"
        onPress={() => router.push(`/blocks/${blockId}/register`)}
        testID="open-register"
      >
        Maintenance Register
      </OutlinedButton>
      <Text style={s.range}>
        {monthLabel(from)} to {monthLabel(to)} · {current.blockName}
      </Text>
      <View style={s.row}>
        <OutlinedButton icon="chevron-left" onPress={() => setTo((m) => shiftMonth(m, -12))}>
          Earlier
        </OutlinedButton>
        <OutlinedButton icon="chevron-right" onPress={() => setTo((m) => shiftMonth(m, 12))}>
          Later
        </OutlinedButton>
      </View>
      {rows.map((r) => (
        <DetailCard key={r.month} title={monthLabel(r.month)} testID={`report-${r.month}`}>
          <IconRow
            icon="receipt"
            label="Billed · Collected"
            amount={`${formatPaise(r.billed_paise)} · ${formatPaise(r.collected_paise)}`}
            chip={
              <StatusChip
                tone={r.is_closed ? 'ok' : 'info'}
                label={r.is_closed ? 'Closed' : 'Open'}
              />
            }
            onPress={() => router.push(`/blocks/${blockId}/dashboard?month=${r.month}` as never)}
          />
          <IconRow icon="clock-alert" label="Pending" amount={formatPaise(r.pending_paise)} />
          <IconRow icon="cash-minus" label="Spent" amount={formatPaise(r.spent_paise)} />
          <IconRow
            icon="truck"
            label={`${r.tanker_count} tankers · avg rate`}
            amount={formatPaiseOrDash(r.avg_rate_paise)}
          />
          <IconRow
            icon="water"
            label="Cost per KL"
            amount={formatPaiseOrDash(r.cost_per_kl_paise)}
          />
          <IconRow
            icon="bank"
            label="Opening → closing"
            amount={
              r.opening_paise === null
                ? 'Not set'
                : `${formatPaise(r.opening_paise)} → ${formatPaise(r.closing_paise)}`
            }
          />
        </DetailCard>
      ))}
      <DetailCard title="Total" testID="report-totals">
        <IconRow icon="receipt" label="Billed" amount={formatPaise(totals.billed_paise)} />
        <IconRow icon="cash-plus" label="Collected" amount={formatPaise(totals.collected_paise)} />
        <IconRow icon="cash-minus" label="Spent" amount={formatPaise(totals.spent_paise)} />
        <IconRow icon="truck" label="Tankers" amount={String(totals.tanker_count)} />
      </DetailCard>
      <AppMessage
        type={message === PAID_PLAN_MESSAGE ? 'info' : 'error'}
        text={message}
        onClose={() => setMessage(null)}
        testID="export-message"
      />
      <PrimaryButton
        icon="microsoft-excel"
        onPress={() => void onExport()}
        loading={exporting}
        disabled={exporting}
        testID="export-excel"
      >
        Export to Excel
      </PrimaryButton>
    </ScrollView>
  );
}
