import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useBillingSheet, useBills } from '@/features/billing/api';
import { BillList, type BillLine } from '@/features/billing/components/BillList';
import { previousMonth } from '@/features/billing/reading';
import { fetchStatement, useOwnerBlockBills } from '@/features/owner/api';
import { OwnerBillsList } from '@/features/owner/components/OwnerBillsList';
import { shareStatement } from '@/features/owner/pdf';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

/**
 * Generated bills for the month. Admins see the full sheet; owners see every flat's bill by flat
 * number only (no names or contacts), their own flat first, with a statement download.
 */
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
  const own = useOwnerBlockBills(access && !isAdmin ? blockId : undefined, month);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [statementNote, setStatementNote] = useState<string | null>(null);
  useTopBar({ title: 'Bills', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage title="No access" body="You don't have permission to see this block." />
    );
  }

  const downloadStatement = async (flatId: string, flatNumber: string) => {
    setPreparing(flatNumber);
    setStatementNote(null);
    try {
      const st = await fetchStatement(flatId, month);
      if (!st.can_download) {
        setStatementNote(userMessage({ message: 'PDF_PAID_PLAN' }));
        return;
      }
      await shareStatement(st);
    } catch (e) {
      setStatementNote(userMessage(e));
    } finally {
      setPreparing(null);
    }
  };

  const query = isAdmin ? (sheet.error ? sheet : bills) : own;
  let summary: { label: string; amount: string; caption?: string } | null = null;
  let body;
  if (query.error) {
    body = <CenteredMessage title="Couldn't load bills" body={userMessage(query.error)} />;
  } else if ((isAdmin && (sheet.isPending || bills.isPending)) || (!isAdmin && own.isPending)) {
    body = <CenteredMessage loading />;
  } else if (isAdmin) {
    const byFlat = new Map((sheet.data ?? []).map((r) => [r.flat_id, r]));
    const lines: BillLine[] = (bills.data ?? [])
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
    body = <BillList bills={lines} />;
  } else {
    const rows = own.data ?? [];
    const mine = rows.filter((r) => r.is_mine);
    const first = mine[0];
    summary = first
      ? {
          label: mine.length === 1 ? 'Your bill' : 'Your bills',
          amount: formatPaise(first.total_paise),
          caption: `${mine.map((r) => r.flat_number).join(', ')} · ${monthLabel(month)}`,
        }
      : { label: 'Your bill', amount: '–', caption: 'No bill for your flat this month.' };
    body = <OwnerBillsList rows={rows} onStatement={downloadStatement} preparing={preparing} />;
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
      {statementNote ? (
        <Text style={s.note} testID="statement-note">
          {statementNote}
        </Text>
      ) : null}
      {body}
    </ScrollView>
  );
}
