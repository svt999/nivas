import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { useFormSubmit } from '@/components/MessageProvider';
import { useRouter } from 'expo-router';

import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { AuditHistory } from '@/features/audit/AuditHistory';
import { useScope } from '@/features/scope/ScopeProvider';
import { TransferLink } from '@/features/transfer/TransferScreen';
import { useApartmentSettings, useSetApartmentSettings } from '@/features/settings/api';
import { SettingsFields } from '@/features/settings/components/SettingsFields';
import {
  apartmentSettingsSchema,
  toFormValues,
  type SettingsFormValues,
} from '@/features/settings/schemas';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Apartment default settings (US3). Only apartment admins can open it. */
export default function ApartmentSettingsScreen() {
  const { current, loading } = useScope();
  const router = useRouter();
  const apartmentId = current?.isApartmentAdmin ? current.apartmentId : undefined;
  const settings = useApartmentSettings(apartmentId);
  const save = useSetApartmentSettings(apartmentId ?? '');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  useTopBar({ title: 'Apartment settings' });
  const styles = useStyles((t) => ({
    container: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    intro: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
  }));

  const {
    control,
    handleSubmit: submitForm,
    reset,
    formState,
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(apartmentSettingsSchema),
    defaultValues: toFormValues(null),
  });
  const handleSubmit = useFormSubmit(submitForm);
  const tankerRate = useWatch({ control, name: 'tankerRate' });

  useEffect(() => {
    if (settings.data) reset(toFormValues(settings.data));
  }, [settings.data, reset]);

  if (loading) return <CenteredMessage loading />;
  if (!current?.isApartmentAdmin) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="Only the apartment admin can change apartment settings."
      />
    );
  }
  if (settings.isPending) return <CenteredMessage loading />;
  if (settings.error || !settings.data) {
    return (
      <CenteredMessage error title="Couldn't load settings" body={userMessage(settings.error)} />
    );
  }

  const onSave = handleSubmit(async (values) => {
    setMessage(null);
    try {
      await save.mutateAsync(values);
      setMessage({
        text: 'Saved. Blocks without their own value now use these settings.',
        error: false,
      });
    } catch (e) {
      setMessage({ text: userMessage(e), error: true });
    }
  });

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        Defaults for every block in {current.apartmentName}. A block can set its own value instead.
      </Text>

      <DetailCard>
        <SettingsFields
          control={control}
          hints={{
            tanker_rate:
              tankerRate.trim() === ''
                ? 'Not set. Tanker costs can’t be worked out until you add a rate.'
                : undefined,
            meter_digits: 'Used for new flats. Existing meters keep their own digits.',
            billing_day: 'Between 1 and 28, so every month has this day.',
          }}
        />
      </DetailCard>

      <BigButton
        onPress={() => void onSave()}
        loading={save.isPending}
        disabled={!formState.isDirty || save.isPending}
        testID="save-settings"
      >
        Save settings
      </BigButton>
      <AppMessage
        type={message?.error ? 'error' : 'success'}
        text={message?.text}
        testID="settings-message"
      />

      <TransferLink onPress={() => router.push('/apartment/transfer-admin' as never)} />
      <AuditHistory tables={['apartment_settings']} rowId={current.apartmentId} />
    </ScrollView>
  );
}
