import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { HelperText, TextInput } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
  testID?: string;
} & Pick<
  ComponentProps<typeof TextInput>,
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoComplete'
  | 'placeholder'
  | 'maxLength'
  | 'secureTextEntry'
>;

/** A labelled text field bound to React Hook Form, with the validation message underneath. */
export function FormField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  prefix,
  suffix,
  disabled,
  testID,
  ...inputProps
}: Props<T>) {
  const styles = useStyles((t) => ({
    wrapper: { marginBottom: t.tokens.spacing.sm },
    input: { ...t.tokens.type.bodyLarge, minHeight: t.tokens.touch.min },
  }));
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
        <View style={styles.wrapper}>
          <TextInput
            mode="outlined"
            label={label}
            accessibilityLabel={label}
            value={value === null || value === undefined ? '' : String(value)}
            onChangeText={onChange}
            onBlur={onBlur}
            disabled={disabled}
            error={!!error}
            testID={testID ?? `field-${name}`}
            left={prefix ? <TextInput.Affix text={prefix} /> : undefined}
            right={suffix ? <TextInput.Affix text={suffix} /> : undefined}
            style={styles.input}
            {...inputProps}
          />
          {error?.message ? (
            <HelperText type="error" visible testID={`error-${name}`}>
              {error.message}
            </HelperText>
          ) : hint ? (
            <HelperText type="info" visible>
              {hint}
            </HelperText>
          ) : null}
        </View>
      )}
    />
  );
}
