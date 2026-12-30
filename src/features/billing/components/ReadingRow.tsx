import { useState } from 'react';
import { View } from 'react-native';
import { HelperText, Icon, Text, TextInput } from 'react-native-paper';

import { BigButton } from '@/components/BigButton';
import { DetailCard } from '@/components/DetailCard';
import { StatusChip } from '@/components/StatusChip';
import { userMessage } from '@/lib/errors';
import { groupIndian, padReading } from '@/lib/format';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

import type { SaveArgs, SaveResult, SheetRow } from '../api';
import { isLowerReading, previewLitres, type Handling } from '../reading';
import { readingSchema } from '../schemas';
import { LowerReadingDialog } from './LowerReadingDialog';
import { WarningDialog } from './WarningDialog';

type Props = {
  row: SheetRow;
  onSave: (args: SaveArgs) => Promise<SaveResult>;
  /** Feature 014: a secretary who may only generate bills sees readings without editing them. */
  readOnly?: boolean;
  /** Feature 014: name of the person who last entered this reading. */
  enteredBy?: string | null;
};

type Choice = { handling: Handling; newStart?: string; note?: string; oldFinal?: string };

/** One flat: previous reading filled in, a field for the current reading, litres used and status. */
export function ReadingRow({ row, onSave, readOnly = false, enteredBy }: Props) {
  const savedText = row.current_reading === null ? '' : padReading(row.current_reading, row.digits);
  const [text, setText] = useState(savedText);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lowerOpen, setLowerOpen] = useState(false);
  const [pending, setPending] = useState<Choice | null>(null);
  const [warning, setWarning] = useState<{ kind: 'high' | 'low'; litres: number } | null>(null);
  const theme = useAppTheme();
  const s = useStyles((t) => ({
    body: { gap: t.tokens.spacing.xs, paddingVertical: t.tokens.spacing.sm },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: t.tokens.spacing.sm,
    },
    flat: { ...t.tokens.type.title, color: t.tokens.colors.text, fontWeight: '600' },
    owner: { ...t.tokens.type.body, color: t.tokens.colors.muted },
    previous: { ...t.tokens.type.body, color: t.tokens.colors.text },
    input: { ...t.tokens.type.bodyLarge, minHeight: t.tokens.touch.min },
    litres: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    meta: { ...t.tokens.type.body, color: t.tokens.colors.muted },
  }));

  const parsed = readingSchema(row.digits).safeParse({ reading: text });
  const current = parsed.success ? Number(parsed.data.reading) : null;
  const unchanged = text === savedText && row.litres_used !== null;
  const litres =
    unchanged && row.litres_used !== null
      ? row.litres_used
      : current === null
        ? null
        : previewLitres(row.previous_reading, current, row.digits, 'none');

  const submit = async (choice: Choice, confirm = false) => {
    setBusy(true);
    setError(null);
    try {
      const result = await onSave({
        flatId: row.flat_id,
        current: text.trim(),
        handling: choice.handling,
        newStart: choice.newStart,
        oldFinal: choice.oldFinal,
        note: choice.note,
        confirm,
      });
      if (!result.saved && result.warning) {
        setPending(choice);
        setWarning({ kind: result.warning, litres: result.litres_used });
      } else {
        setPending(null);
        setWarning(null);
      }
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onPressSave = () => {
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the reading.');
      return;
    }
    setError(null);
    if (isLowerReading(row.previous_reading, Number(parsed.data.reading))) {
      setLowerOpen(true);
      return;
    }
    void submit({ handling: 'none' });
  };

  const status =
    row.bill_status === 'out_of_date'
      ? { label: 'Bill out of date', tone: 'warn' as const }
      : row.current_reading !== null
        ? { label: 'Saved', tone: 'ok' as const }
        : { label: 'Not entered', tone: 'neutral' as const };

  return (
    <DetailCard testID={`row-${row.flat_number}`}>
      <View style={s.body}>
        <View style={s.head}>
          <Text style={s.flat}>{row.flat_number}</Text>
          <Text style={s.owner}>{row.owner_name}</Text>
          <StatusChip label={status.label} tone={status.tone} />
        </View>
        <View
          style={s.head}
          accessibilityLabel={`Previous reading ${padReading(row.previous_reading, row.digits)}, carried from last month, read only`}
        >
          <Icon source="lock" size={theme.tokens.size.icon} color={theme.tokens.colors.muted} />
          <Text style={s.previous} testID={`previous-${row.flat_number}`}>
            Previous reading: {padReading(row.previous_reading, row.digits)}
          </Text>
        </View>
        <TextInput
          mode="outlined"
          label={`Current reading ${row.flat_number}`}
          accessibilityLabel={`Current reading ${row.flat_number}`}
          value={text}
          onChangeText={setText}
          keyboardType="number-pad"
          maxLength={row.digits}
          editable={!readOnly}
          style={s.input}
          testID={`reading-${row.flat_number}`}
        />
        <Text style={s.litres} testID={`litres-${row.flat_number}`}>
          {litres !== null
            ? `Used: ${groupIndian(String(litres))} litres`
            : current !== null && isLowerReading(row.previous_reading, current)
              ? 'Lower than last time: choose rolled over or replaced on save'
              : 'Used: –'}
        </Text>
        {enteredBy ? (
          <Text style={s.meta} testID={`entered-by-${row.flat_number}`}>
            Entered by {enteredBy}
          </Text>
        ) : null}
        {error ? (
          <HelperText type="error" visible testID={`error-${row.flat_number}`}>
            {error}
          </HelperText>
        ) : null}
        {readOnly ? null : (
          <BigButton
            mode="outlined"
            onPress={onPressSave}
            loading={busy}
            disabled={busy || text.trim() === ''}
            testID={`save-${row.flat_number}`}
          >
            Save reading
          </BigButton>
        )}
      </View>

      <LowerReadingDialog
        visible={lowerOpen}
        previous={row.previous_reading}
        current={current ?? 0}
        digits={row.digits}
        onDismiss={() => setLowerOpen(false)}
        onRolledOver={() => {
          setLowerOpen(false);
          void submit({ handling: 'rollover' });
        }}
        onReplaced={({ newStart, note, oldFinal }) => {
          setLowerOpen(false);
          void submit({ handling: 'replaced', newStart, note, oldFinal });
        }}
      />
      <WarningDialog
        visible={warning !== null}
        warning={warning?.kind ?? 'high'}
        litres={warning?.litres ?? 0}
        onChange={() => {
          setWarning(null);
          setPending(null);
        }}
        onConfirm={() => {
          setWarning(null);
          if (pending) void submit(pending, true);
        }}
      />
    </DetailCard>
  );
}
