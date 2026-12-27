import { View } from 'react-native';
import { HelperText, Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { formatLitres, formatPaise, padReading } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

export type BillLine = {
  flat_id: string;
  flat_number: string;
  digits: number;
  previous_reading: number | null;
  current_reading: number | null;
  litres_used: number;
  fixed_maintenance_paise: number;
  water_charge_paise: number;
  total_paise: number;
};

/** Display only: every amount comes from the database. */
export function BillList({ bills }: { bills: BillLine[] }) {
  const s = useStyles((t) => ({
    wrap: { gap: t.tokens.spacing.md },
    empty: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text, textAlign: 'center' },
  }));
  if (bills.length === 0) {
    return (
      <Text style={s.empty} testID="no-bills">
        No bills generated for this month yet.
      </Text>
    );
  }
  return (
    <View style={s.wrap}>
      {bills.map((b) => (
        <DetailCard key={b.flat_id} title={b.flat_number} testID={`bill-${b.flat_number}`}>
          <IconRow
            icon="counter"
            label={`Reading ${
              b.previous_reading === null ? '–' : padReading(b.previous_reading, b.digits)
            } to ${b.current_reading === null ? '–' : padReading(b.current_reading, b.digits)} · ${formatLitres(b.litres_used)}`}
          />
          <IconRow
            icon="water"
            label="Water"
            amount={formatPaise(b.water_charge_paise)}
            amountTestID={`water-${b.flat_number}`}
          />
          <IconRow
            icon="home-city"
            label="Fixed maintenance"
            amount={formatPaise(b.fixed_maintenance_paise)}
          />
          <IconRow
            icon="receipt"
            label="Total"
            amount={formatPaise(b.total_paise)}
            amountTestID={`total-${b.flat_number}`}
          />
        </DetailCard>
      ))}
    </View>
  );
}

type GenerateBarProps = {
  /** Flat numbers still missing a reading. */
  missing: string[];
  hasTankerEntries: boolean;
  busy?: boolean;
  regenerate?: boolean;
  onGenerate: () => void;
};

/** Generate is disabled, with the reason shown, until the month is ready. */
export function GenerateBar({
  missing,
  hasTankerEntries,
  busy,
  regenerate,
  onGenerate,
}: GenerateBarProps) {
  const s = useStyles((t) => ({ bar: { gap: t.tokens.spacing.xs } }));
  const reason = !hasTankerEntries
    ? "Add this month's tanker deliveries before generating bills."
    : missing.length > 0
      ? `Enter readings for: ${missing.join(', ')}.`
      : null;
  return (
    <View style={s.bar}>
      {reason ? (
        <HelperText type="info" visible testID="generate-reason">
          {reason}
        </HelperText>
      ) : null}
      <PrimaryButton
        onPress={onGenerate}
        disabled={reason !== null || busy}
        loading={busy}
        testID="generate"
      >
        {regenerate ? 'Regenerate bills' : 'Generate bills'}
      </PrimaryButton>
    </View>
  );
}
