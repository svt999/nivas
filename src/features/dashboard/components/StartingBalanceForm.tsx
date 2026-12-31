import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useStyles } from '@/theme/useAppTheme';

import { startingBalanceSchema, type StartingBalanceValues } from '../schemas';

type Props = {
  defaults: StartingBalanceValues;
  fixedStartMonth?: string | null;
  onSubmit: (values: StartingBalanceValues) => Promise<void> | void;
  submitting?: boolean;
  serverError?: string | null;
};

/** The money the association already holds, and the first month the app tracks. */
export function StartingBalanceForm({
  defaults,
  fixedStartMonth,
  onSubmit,
  submitting,
  serverError,
}: Props) {
  const { control, handleSubmit: submitForm } = useForm<StartingBalanceValues>({
    resolver: zodResolver(startingBalanceSchema),
    defaultValues: defaults,
  });
  const handleSubmit = useFormSubmit(submitForm);
  const s = useStyles((t) => ({
    body: { ...t.tokens.type.body, color: t.tokens.colors.text, marginBottom: t.tokens.spacing.sm },
  }));
  return (
    <DetailCard title="Starting balance" testID="starting-balance">
      <Text style={s.body}>
        Enter the money the association holds at the start of the first month you track here.
      </Text>
      {fixedStartMonth ? (
        <Text testID="fixed-start-month">First tracked month: {fixedStartMonth}</Text>
      ) : (
        <FormField
          control={control}
          name="startMonth"
          label="First month"
          hint="YYYY-MM"
          maxLength={7}
        />
      )}
      <FormField
        control={control}
        name="amount"
        label="Balance at the start"
        prefix="₹"
        hint="Start with − if the association owes money."
        keyboardType="numbers-and-punctuation"
        maxLength={16}
      />
      <AppMessage type="error" text={serverError} testID="server-error" />
      <PrimaryButton
        onPress={() => void handleSubmit((v) => onSubmit(v))()}
        loading={submitting}
        disabled={submitting}
        testID="save-starting-balance"
      >
        Save starting balance
      </PrimaryButton>
    </DetailCard>
  );
}
