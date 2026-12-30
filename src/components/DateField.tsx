import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { HelperText, TextInput } from 'react-native-paper';
import { DatePickerModal } from 'react-native-paper-dates';

import { formatDisplayDate, monthRange, parseIsoDate, toIsoDate } from '@/lib/dates';
import { useStyles } from '@/theme/useAppTheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  /** Limits choices to this month ("YYYY-MM-01"). Combined with minDate / maxDate. */
  month?: string;
  /** Earliest selectable day, "YYYY-MM-DD". */
  minDate?: string;
  /** Latest selectable day, "YYYY-MM-DD". */
  maxDate?: string;
  disabled?: boolean;
  testID?: string;
};

function later(a?: string, b?: string) {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
function earlier(a?: string, b?: string) {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}

/**
 * A date bound to React Hook Form. The value stays "YYYY-MM-DD" (what the server expects); the
 * field shows "DD MMM YYYY" and can only be changed through the calendar, so free text and
 * impossible dates (31 Feb) cannot be entered.
 */
export function DateField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  month,
  minDate,
  maxDate,
  disabled,
  testID,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const styles = useStyles((t) => ({
    wrapper: { marginBottom: t.tokens.spacing.sm },
    input: { ...t.tokens.type.bodyLarge, minHeight: t.tokens.touch.min },
  }));

  const range = month ? monthRange(month) : null;
  const start = later(range?.start, minDate);
  const end = earlier(range?.end, maxDate);
  const startDate = start ? (parseIsoDate(start) ?? undefined) : undefined;
  const endDate = end ? (parseIsoDate(end) ?? undefined) : undefined;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => {
        const current = typeof value === 'string' ? parseIsoDate(value) : null;
        const id = testID ?? `field-${name}`;
        return (
          <View style={styles.wrapper}>
            <Pressable
              onPress={() => !disabled && setOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`${label}. ${current ? formatDisplayDate(value) : 'Not chosen'}. Opens a calendar.`}
              disabled={disabled}
              testID={`${id}-open`}
            >
              <View pointerEvents="none">
                <TextInput
                  mode="outlined"
                  label={label}
                  accessibilityLabel={label}
                  value={current ? formatDisplayDate(value) : ''}
                  placeholder="DD MMM YYYY"
                  editable={false}
                  disabled={disabled}
                  error={!!error}
                  testID={id}
                  right={<TextInput.Icon icon="calendar" />}
                  style={styles.input}
                />
              </View>
            </Pressable>
            {error?.message ? (
              <HelperText type="error" visible testID={`error-${name}`}>
                {error.message}
              </HelperText>
            ) : hint ? (
              <HelperText type="info" visible>
                {hint}
              </HelperText>
            ) : null}
            <DatePickerModal
              locale="en-IN"
              mode="single"
              visible={open}
              date={current ?? startDate}
              validRange={{ startDate, endDate }}
              onDismiss={() => {
                setOpen(false);
                onBlur();
              }}
              onConfirm={({ date }) => {
                setOpen(false);
                if (date) onChange(toIsoDate(date));
                onBlur();
              }}
              label={label}
              saveLabel="Choose"
              presentationStyle="pageSheet"
            />
          </View>
        );
      }}
    />
  );
}
