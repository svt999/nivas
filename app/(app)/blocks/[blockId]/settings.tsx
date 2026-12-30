import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ScrollView } from 'react-native';
import { Dialog, Divider, HelperText, Portal, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { FormField } from '@/components/FormField';
import { useTopBar } from '@/components/TopBarContext';
import { AuditHistory } from '@/features/audit/AuditHistory';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { TransferLink } from '@/features/transfer/TransferScreen';
import { useEffectiveBlockSettings, useSetBlockSettings } from '@/features/settings/api';
import { BlockSettingRow } from '@/features/settings/components/BlockSettingRow';
import {
  SETTINGS,
  blockOverridesFrom,
  blockSettingsSchema,
  toFormValues,
  type SettingsFormValues,
} from '@/features/settings/schemas';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

type Meta = (typeof SETTINGS)[number];

/** Block settings (US4): admins override or inherit each setting; owners see two values read-only. */
export default function BlockSettingsScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const access = useBlockAccess(blockId);
  const router = useRouter();
  const settings = useEffectiveBlockSettings(access ? blockId : undefined);
  const save = useSetBlockSettings(blockId);
  const [editing, setEditing] = useState<Meta | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  useTopBar({ title: 'Block settings' });
  const styles = useStyles((t) => ({
    container: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    intro: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    message: { ...t.tokens.type.body },
  }));

  const { control, handleSubmit, reset } = useForm<SettingsFormValues>({
    resolver: zodResolver(blockSettingsSchema),
    defaultValues: toFormValues(null),
  });

  if (!access)
    return <CenteredMessage title="No access" body="You don't have access to this block." />;
  if (settings.isPending) return <CenteredMessage loading />;
  if (settings.error || !settings.data) {
    return <CenteredMessage title="Couldn't load settings" body={userMessage(settings.error)} />;
  }

  const row = settings.data;
  const isAdmin = access.isAdmin;
  const visible = isAdmin ? SETTINGS : SETTINGS.filter((s) => s.ownerVisible);
  const overrides = blockOverridesFrom(row);

  const submit = async (values: SettingsFormValues, success: string) => {
    setMessage(null);
    try {
      await save.mutateAsync(values);
      setMessage({ text: success, error: false });
      return true;
    } catch (e) {
      setMessage({ text: userMessage(e), error: true });
      return false;
    }
  };

  const openEditor = (meta: Meta) => {
    // Start from the current overrides; pre-fill this field with the value in use now.
    reset({ ...overrides, [meta.field]: toFormValues(row)[meta.field] });
    setEditing(meta);
  };

  const onSaveEdit = handleSubmit(async (values) => {
    const meta = editing;
    if (!meta) return;
    if (await submit(values, `${meta.label} saved for block ${access.blockName}.`))
      setEditing(null);
  });

  const inherit = (meta: Meta) =>
    void submit({ ...overrides, [meta.field]: '' }, `${meta.label} now uses the apartment value.`);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        {isAdmin
          ? 'Each setting comes from the apartment unless this block sets its own value.'
          : 'Maintenance and billing for your block.'}
      </Text>

      {message ? (
        <HelperText
          type={message.error ? 'error' : 'info'}
          visible
          style={styles.message}
          testID="settings-message"
        >
          {message.text}
        </HelperText>
      ) : null}

      <DetailCard>
        {visible.map((meta, i) => (
          <Fragment key={meta.key}>
            {i > 0 ? <Divider /> : null}
            <BlockSettingRow
              settingKey={meta.key}
              label={meta.label}
              value={meta.display(row)}
              overridden={isAdmin ? meta.overridden(row) : null}
              onEdit={isAdmin ? () => openEditor(meta) : undefined}
              onUseApartmentValue={isAdmin ? () => inherit(meta) : undefined}
              busy={save.isPending}
            />
          </Fragment>
        ))}
      </DetailCard>

      <AuditHistory tables={['block_settings']} rowId={blockId} enabled={isAdmin} />

      <Portal>
        <Dialog visible={editing !== null} onDismiss={() => setEditing(null)}>
          <Dialog.Title>
            {editing ? `${editing.label} for block ${access.blockName}` : ''}
          </Dialog.Title>
          <Dialog.Content>
            {editing ? (
              <FormField
                control={control}
                name={editing.field}
                label={editing.label}
                prefix={editing.prefix}
                suffix={editing.suffix}
                keyboardType={editing.keyboardType}
                hint="Leave empty to use the apartment value."
              />
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setEditing(null)}>Cancel</DialogButton>
            <DialogButton
              onPress={() => void onSaveEdit()}
              loading={save.isPending}
              testID="save-setting"
            >
              Save
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      {access?.isAdmin ? (
        <>
          <OutlinedButton
            icon="account-tie"
            onPress={() => router.push(`/blocks/${blockId}/secretary` as never)}
            testID="open-secretary"
          >
            Secretary
          </OutlinedButton>
          {access.role === 'block_admin' ? (
            <TransferLink
              onPress={() => router.push(`/blocks/${blockId}/transfer-admin` as never)}
            />
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}
