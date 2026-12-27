import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useBillingSheet, useBills, useOwnBills } from '@/features/billing/api';
import { BillList, type BillLine } from '@/features/billing/components/BillList';
import { previousMonth } from '@/features/billing/reading';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

/** Generated bills for the month. Admins see every flat; an owner sees only their own bill. */
export default function BillsScreen() {
  const params = useLocalSearchParams<{ blockId: string; month?: string }>();
  const { blockId } = params;
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const isAdmin = !!access?.isAdmin;
  const [month, setMonth] = useState(() =>
    /^\d{4}-\d{2}-01$/.test(params.month ?? '')
      ? (params.month as string)
      : previousMonth(new Date()),
  );
  const sheet = useBillingSheet(blockId, month, isAdmin);
  const bills = useBills(blockId, month, isAdmin);
  const own = useOwnBills(month, !!access && !isAdmin);
  useTopBar({ title: isAdmin ? 'Bills' : 'Your bill', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage title="No access" body="You don't have permission to see this block." />
    );
  }

  const query = isAdmin ? (sheet.error ? sheet : bills) : own;
  let summary: { label: string; amount: string; caption?: string } | null = null;
  let body;
  if (query.error) {
    body = <CenteredMessage title="Couldn't load bills" body={userMessage(query.error)} />;
  } else if ((isAdmin && (sheet.isPending || bills.isPending)) || (!isAdmin && own.isPending)) {
    body = <CenteredMessage loading />;
  } else {
    let lines: BillLine[];
    if (isAdmin) {
      const byFlat = new Map((sheet.data ?? []).map((r) => [r.flat_id, r]));
      lines = (bills.data ?? [])
        .map((b) => {
          const r = byFlat.get(b.flat_id);
          return {
            flat_id: b.flat_id,
            flat_number: r?.flat_number ?? '',
            digits: r?.digits ?? 5,
            previous_reading: r?.previous_reading ?? null,
            current_reading: r?.current_reading ?? null,
            litres_used: b.litres_used,
            fixed_maintenance_paise: b.fixed_maintenance_paise,
            water_charge_paise: b.water_charge_paise,
            total_paise: b.total_paise,
          };
        })
        .sort((a, b) => a.flat_number.localeCompare(b.flat_number, undefined, { numeric: true }));
      summary = {
        label: 'Bills generated',
        amount: lines.length === 1 ? '1 bill' : `${lines.length} bills`,
        caption: monthLabel(month),
      };
    } else {
      lines = (own.data ?? []).map((b) => ({ ...b, digits: 5 }));
      const mine = own.data?.[0];
      summary = mine
        ? { label: 'Amount due', amount: formatPaise(mine.total_paise), caption: monthLabel(month) }
        : { label: 'Your bill', amount: '–', caption: 'No bill has been generated yet.' };
    }
    body = <BillList bills={lines} />;
  }

  return (
    <ScrollView contentContainerStyle={s.content}>
      <MonthPicker
        month={month}
        onPrevious={() => setMonth(shiftMonth(month, -1))}
        onNext={() => setMonth(shiftMonth(month, 1))}
      />
      {summary ? (
        <SummaryCard label={summary.label} amount={summary.amount} caption={summary.caption} />
      ) : null}
      {body}
    </ScrollView>
  );
}
