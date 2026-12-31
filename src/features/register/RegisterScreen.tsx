import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SegmentedButtons, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { billStatusTone, type BillStatus } from '@/features/payments/status';
import type { ScopeOption } from '@/features/scope/api';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthStart, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatKl, formatLitres, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { useRegister, type RegisterRow } from './api';
import {
  COLUMN_TITLES,
  downloadRegister,
  hasStatus,
  statusText,
  type RegisterFormat,
} from './files';
import {
  financialYear,
  periodError,
  periodLabel,
  singleMonth,
  type RegisterPeriod,
} from './period';
import { registerTotals } from './totals';

type Mode = 'month' | 'range';

const FORMATS: { key: RegisterFormat; label: string }[] = [
  { key: 'pdf', label: 'PDF' },
  { key: 'csv', label: 'CSV' },
  { key: 'xlsx', label: 'Excel' },
];

type Props = {
  scope: ScopeOption;
  /** For tests: the month the screen opens on. */
  initialMonth?: string;
  /** For tests: "today" used for the generated date. */
  now?: () => Date;
};

/** Maintenance Register (feature 016): every billed flat for a month or range, with downloads. */
export function RegisterScreen({ scope, initialMonth, now = () => new Date() }: Props) {
  const lastMonth = initialMonth ?? shiftMonth(monthStart(now()), -1);
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(lastMonth);
  const [range, setRange] = useState<RegisterPeriod>(() => financialYear(lastMonth));
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const period = mode === 'month' ? singleMonth(month) : range;
  const invalid = periodError(period);
  const register = useRegister(scope.blockId, period, !invalid);
  useTopBar({ title: 'Maintenance Register', month: periodLabel(period) });

  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    label: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
    row: { flexDirection: 'row', alignItems: 'center', minHeight: t.tokens.touch.min },
    rowLine: { borderBottomWidth: 1, borderBottomColor: t.tokens.colors.line },
    cell: {
      width: t.tokens.size.tableColumn,
      paddingHorizontal: t.tokens.spacing.xs,
      ...t.tokens.type.secondary,
      color: t.tokens.colors.text,
    },
    name: { ...t.tokens.type.secondary, color: t.tokens.colors.text },
    head: { fontWeight: '600', color: t.tokens.colors.muted },
    bold: { fontWeight: '700' },
    note: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.tokens.spacing.sm },
  }));

  const rows = register.data ?? [];
  const showStatus = hasStatus(rows);
  const totals = registerTotals(rows);

  const onDownload = async (format: RegisterFormat) => {
    setPicking(false);
    setMessage(null);
    try {
      await downloadRegister(
        rows,
        {
          apartmentName: scope.apartmentName,
          blockName: scope.blockName,
          period,
          generatedOn: now(),
        },
        format,
      );
    } catch (e) {
      setMessage(userMessage(e));
    }
  };

  const cells = (r: RegisterRow) => [
    r.flat_number,
    r.tenant_name ?? r.owner_name ?? '—',
    String(r.previous_reading),
    String(r.current_reading),
    formatLitres(r.litres),
    formatKl(r.litres),
    formatPaise(r.water_charge_paise),
    formatPaise(r.fixed_maintenance_paise),
    formatPaise(r.total_paise),
  ];

  let body;
  if (invalid) {
    body = <AppMessage type="error" text={invalid} testID="server-error" />;
  } else if (register.isError) {
    body = (
      <CenteredMessage
        error
        title="Couldn't load the register"
        body={userMessage(register.error)}
      />
    );
  } else if (register.isPending) {
    body = <CenteredMessage loading />;
  } else if (rows.length === 0) {
    body = <CenteredMessage title={`No bills for ${periodLabel(period)} yet`} />;
  } else {
    body = (
      <DetailCard>
        <ScrollView horizontal testID="register-table">
          <View>
            <View style={[s.row, s.rowLine]}>
              {[...COLUMN_TITLES, ...(showStatus ? ['Status'] : [])].map((h) => (
                <Text key={h} style={[s.cell, s.head]}>
                  {h}
                </Text>
              ))}
            </View>
            {rows.map((r) => (
              <View
                key={r.flat_id}
                style={[s.row, s.rowLine]}
                testID={`register-row-${r.flat_number}`}
              >
                {cells(r).map((c, i) =>
                  i === 1 && r.tenant_name ? (
                    <View key={i} style={s.cell}>
                      <Text style={s.name}>{c}</Text>
                      <StatusChip tone="info" label="Rented" />
                    </View>
                  ) : (
                    <Text key={i} style={s.cell}>
                      {c}
                      {i === 0 && r.meter_replaced ? ' *' : ''}
                    </Text>
                  ),
                )}
                {showStatus ? (
                  <View style={s.cell}>
                    {r.status ? (
                      <StatusChip
                        tone={billStatusTone(r.status as BillStatus)}
                        label={statusText(r)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ))}
            <View style={s.row} testID="register-totals">
              {[
                'Total',
                '',
                '',
                '',
                formatLitres(totals.litres),
                formatKl(totals.litres),
                formatPaise(totals.water_charge_paise),
                formatPaise(totals.fixed_maintenance_paise),
                formatPaise(totals.total_paise),
              ].map((c, i) => (
                <Text key={i} style={[s.cell, s.bold]}>
                  {c}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>
        {rows.some((r) => r.meter_replaced) ? (
          <Text style={s.note}>* Meter replaced in this period</Text>
        ) : null}
      </DetailCard>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content}>
      <SegmentedButtons
        value={mode}
        onValueChange={(v) => setMode(v as Mode)}
        buttons={[
          { value: 'month', label: 'One month' },
          { value: 'range', label: 'Range' },
        ]}
      />
      {mode === 'month' ? (
        <MonthPicker
          month={month}
          onPrevious={() => setMonth(shiftMonth(month, -1))}
          onNext={() => setMonth(shiftMonth(month, 1))}
        />
      ) : (
        <>
          <Text style={s.label}>From</Text>
          <MonthPicker
            month={range.from}
            onPrevious={() => setRange({ ...range, from: shiftMonth(range.from, -1) })}
            onNext={() => setRange({ ...range, from: shiftMonth(range.from, 1) })}
          />
          <Text style={s.label}>To</Text>
          <MonthPicker
            month={range.to}
            onPrevious={() => setRange({ ...range, to: shiftMonth(range.to, -1) })}
            onNext={() => setRange({ ...range, to: shiftMonth(range.to, 1) })}
          />
          <OutlinedButton
            onPress={() => setRange(financialYear(lastMonth))}
            testID="financial-year"
          >
            This financial year
          </OutlinedButton>
        </>
      )}
      {body}
      {picking ? (
        <View style={s.actions}>
          {FORMATS.map((f) => (
            <DialogButton
              key={f.key}
              onPress={() => void onDownload(f.key)}
              testID={`download-${f.key}`}
            >
              {f.label}
            </DialogButton>
          ))}
        </View>
      ) : (
        <OutlinedButton
          icon="download"
          disabled={!!invalid || rows.length === 0}
          onPress={() => setPicking(true)}
          testID="download"
        >
          Download
        </OutlinedButton>
      )}
      <AppMessage type="error" text={message} testID="server-error" />
    </ScrollView>
  );
}
