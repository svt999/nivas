import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView } from 'react-native';
import { Checkbox, Dialog, Portal, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DateField } from '@/components/DateField';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { FormError } from '@/components/FormError';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import { ChoiceList } from '@/features/platform/components/ChoiceList';
import type { SecretaryPermissions } from '@/features/scope/api';
import { toIsoDate } from '@/lib/dates';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import {
  useAppointSecretary,
  useBlockSecretary,
  useRemoveSecretary,
  useSecretaryCandidates,
  useUpdateSecretary,
  type BlockSecretary,
} from './api';
import { emptySecretaryForm, secretarySchema, type SecretaryFormValues } from './schemas';
import { PERMISSION_LABELS, PERMISSION_ORDER } from './tiles';

type Confirm = 'replace' | 'remove' | null;

const toForm = (sec: BlockSecretary): SecretaryFormValues => ({
  userId: '',
  ...sec.permissions,
  endsOn: sec.ends_on ?? '',
});

const toChoices = (v: SecretaryFormValues) => ({
  permissions: {
    readings: v.readings,
    tankers: v.tankers,
    expenses: v.expenses,
    payments: v.payments,
    bills: v.bills,
  } satisfies SecretaryPermissions,
  endsOn: v.endsOn === '' ? null : v.endsOn,
});

/** Block admin: appoint one secretary, choose permissions and an optional end date (US1, US2). */
export function SecretaryScreen({ blockId }: { blockId: string }) {
  useTopBar({ title: 'Secretary' });
  const current = useBlockSecretary(blockId);
  const [replacing, setReplacing] = useState(false);
  const appointing = !current.data || replacing;
  const candidates = useSecretaryCandidates(blockId, !current.isPending && appointing);
  const appoint = useAppointSecretary(blockId);
  const update = useUpdateSecretary(blockId);
  const remove = useRemoveSecretary(blockId);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const today = toIsoDate(new Date());
  const schema = useMemo(() => secretarySchema(today, appointing), [today, appointing]);
  const { control, handleSubmit, reset, getValues, formState } = useForm<SecretaryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptySecretaryForm,
  });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
    check: { minHeight: t.tokens.touch.min, paddingHorizontal: 0 },
    checkLabel: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));

  useEffect(() => {
    reset(current.data && !replacing ? toForm(current.data) : emptySecretaryForm);
  }, [current.data, replacing, reset]);

  if (current.isPending) return <CenteredMessage loading />;
  if (current.error) {
    return (
      <CenteredMessage title="Couldn't load the secretary" body={userMessage(current.error)} />
    );
  }

  const sec = current.data;
  const list = candidates.data ?? [];
  const formError =
    formState.errors.userId?.message ??
    formState.errors.readings?.message ??
    formState.errors.endsOn?.message ??
    null;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setError(null);
    setSaved(null);
    try {
      await action();
      setSaved(message);
      setReplacing(false);
    } catch (e) {
      setError(userMessage(e));
    }
  };

  const doAppoint = () =>
    run(() => {
      const v = getValues();
      return appoint.mutateAsync({ userId: v.userId, ...toChoices(v) });
    }, 'Secretary appointed.');

  const onSave = (v: SecretaryFormValues) => {
    if (appointing) {
      if (sec) setConfirm('replace');
      else void doAppoint();
    } else {
      void run(() => update.mutateAsync(toChoices(v)), 'Changes saved.');
    }
  };

  const busy = appoint.isPending || update.isPending || remove.isPending;

  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard title={appointing ? 'Appoint a secretary' : 'Secretary'} testID="secretary-card">
        {sec && !replacing ? (
          <Text style={s.body} testID="secretary-name">
            {sec.name}
            {sec.flat_numbers.length > 0 ? ` · ${sec.flat_numbers.join(', ')}` : ''}
          </Text>
        ) : (
          <>
            <Text style={s.body}>
              The secretary helps with the chosen tasks. They can never change payment options,
              close a month, or change roles, settings or locked values.
            </Text>
            {candidates.isPending ? (
              <Text style={s.body}>Loading…</Text>
            ) : list.length === 0 ? (
              <Text style={s.body} testID="secretary-no-candidates">
                No one can be appointed yet. Members must own a flat here and have signed in.
              </Text>
            ) : (
              <Controller
                control={control}
                name="userId"
                render={({ field }) => (
                  <ChoiceList
                    value={field.value}
                    onChange={field.onChange}
                    choices={list.map((c) => ({
                      value: c.user_id,
                      label: [c.name, c.flat_numbers.join(', ')].filter(Boolean).join(' · '),
                    }))}
                    testID="secretary-candidate"
                  />
                )}
              />
            )}
          </>
        )}

        {PERMISSION_ORDER.map((p) => (
          <Controller
            key={p}
            control={control}
            name={p}
            render={({ field }) => (
              <Checkbox.Item
                label={PERMISSION_LABELS[p]}
                status={field.value ? 'checked' : 'unchecked'}
                onPress={() => field.onChange(!field.value)}
                position="leading"
                style={s.check}
                labelStyle={s.checkLabel}
                testID={`secretary-permission-${p}`}
              />
            )}
          />
        ))}

        <DateField
          control={control}
          name="endsOn"
          label="Access ends on"
          hint="Optional. Leave empty for no end date."
          minDate={today}
          testID="secretary-ends-on"
        />

        <FormError message={formError ?? error} testID="secretary-error" />
        {saved ? (
          <Text style={s.body} testID="secretary-saved">
            {saved}
          </Text>
        ) : null}

        <PrimaryButton
          onPress={() => void handleSubmit(onSave)()}
          loading={appoint.isPending || update.isPending}
          disabled={busy || (appointing && list.length === 0)}
          testID="secretary-save"
        >
          {appointing ? 'Appoint' : 'Save changes'}
        </PrimaryButton>
        {sec && !replacing ? (
          <>
            <OutlinedButton
              icon="account-remove"
              onPress={() => setConfirm('remove')}
              disabled={busy}
              testID="secretary-remove"
            >
              Remove secretary
            </OutlinedButton>
            <OutlinedButton
              icon="account-switch"
              onPress={() => setReplacing(true)}
              disabled={busy}
              testID="secretary-replace"
            >
              Appoint someone else
            </OutlinedButton>
          </>
        ) : null}
        {replacing ? (
          <OutlinedButton onPress={() => setReplacing(false)} testID="secretary-replace-cancel">
            Keep {sec?.name ?? 'the current secretary'}
          </OutlinedButton>
        ) : null}
      </DetailCard>

      <Portal>
        <Dialog visible={confirm !== null} onDismiss={() => setConfirm(null)}>
          <Dialog.Title>
            {confirm === 'remove' ? 'Remove the secretary?' : 'Replace the secretary?'}
          </Dialog.Title>
          <Dialog.Content>
            <Text style={s.body}>
              {sec?.name ?? 'The current secretary'} will lose secretary access straight away. They
              keep their owner role.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setConfirm(null)}>Back</DialogButton>
            <DialogButton
              onPress={() => {
                const action = confirm;
                setConfirm(null);
                if (action === 'remove') {
                  void run(() => remove.mutateAsync(), 'Secretary removed.');
                } else {
                  void doAppoint();
                }
              }}
              testID="secretary-confirm"
            >
              {confirm === 'remove' ? 'Remove' : 'Replace'}
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}
