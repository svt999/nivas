import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ScrollView, View } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { AppMessage } from '@/components/AppMessage';
import { DialogButton } from '@/components/DialogButton';
import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { FormField } from '@/components/FormField';
import { useFormSubmit, type ShownMessage } from '@/components/MessageProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import {
  useDeleteFlat,
  useFlatAdmin,
  useFlatAdminList,
  useSetFlatActive,
  useTransferBlockAdmin,
  useUpdateFlat,
  useUpdateFlatMeter,
} from '@/features/flats/api';
import { AuditHistory } from '@/features/audit/AuditHistory';
import { BlockAdminAction } from '@/features/flats/components/BlockAdminAction';
import { MeterSection } from '@/features/flats/components/MeterSection';
import { flatOwnerSchema, type FlatOwnerValues } from '@/features/flats/schemas';
import {
  InvitationChip,
  InviteButton,
  ReplacementWarningDialog,
} from '@/features/invitations/components/InviteButton';
import { isOwnerReplacement, needsReplacementWarning } from '@/features/invitations/rules';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Flat details (admins): owner, invitation, block admin handover, meter, deactivate/delete. */
export default function FlatDetailsScreen() {
  const { blockId, flatId, inviteFailed } = useLocalSearchParams<{
    blockId: string;
    flatId: string;
    inviteFailed?: string;
  }>();
  const router = useRouter();
  const styles = useStyles((t) => ({
    container: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    chips: { flexDirection: 'row', flexWrap: 'wrap' },
    section: { ...t.tokens.type.title, color: t.tokens.colors.text },
    message: { ...t.tokens.type.body },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
  }));
  const access = useBlockAccess(blockId);
  const flat = useFlatAdmin(flatId);
  const updateFlat = useUpdateFlat(flatId);
  const setActive = useSetFlatActive(flatId);
  const deleteFlat = useDeleteFlat(flatId);
  const updateMeter = useUpdateFlatMeter(flatId);
  const transferAdmin = useTransferBlockAdmin(flatId);
  // The block's flat list tells us who the current block admin is (by their flat's owner name).
  const blockFlats = useFlatAdminList(blockId, !!access?.isAdmin);
  const currentAdminFlat = blockFlats.data?.find((f) => f.owner_is_block_admin);

  // Arrives from "Save & invite" when the flat was created but the email failed.
  const [message, setMessage] = useState<ShownMessage | null>(() =>
    inviteFailed
      ? {
          text: "The flat was saved, but the invitation email couldn't be sent. Tap Invite owner to try again.",
          type: 'warning',
        }
      : null,
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingReplacement, setPendingReplacement] = useState<FlatOwnerValues | null>(null);

  const {
    control,
    handleSubmit: submitForm,
    reset,
    formState,
  } = useForm<FlatOwnerValues>({
    resolver: zodResolver(flatOwnerSchema),
    defaultValues: { flatNumber: '', ownerName: '', email: '', mobile: '' },
  });
  const handleSubmit = useFormSubmit(submitForm);

  const row = flat.data;
  useTopBar({ title: row ? `Flat ${row.flat_number}` : 'Flat' });
  useEffect(() => {
    if (row) {
      reset({
        flatNumber: row.flat_number,
        ownerName: row.owner_name,
        email: row.email ?? '',
        mobile: row.mobile ?? '',
      });
    }
  }, [row, reset]);

  if (!access?.isAdmin)
    return (
      <CenteredMessage error title="No access" body="Only block admins can open flat details." />
    );
  if (flat.isPending) return <CenteredMessage loading />;
  if (flat.error)
    return <CenteredMessage error title="Couldn't load this flat" body={userMessage(flat.error)} />;
  if (!row)
    return <CenteredMessage error title="Flat not found" body="It may have been deleted." />;

  const run = async (action: () => Promise<unknown>, success: string) => {
    setMessage(null);
    try {
      await action();
      setMessage({ text: success, type: 'success' });
    } catch (e) {
      setMessage({ text: userMessage(e), type: 'error' });
    }
  };

  const saveValues = (values: FlatOwnerValues) =>
    run(
      () => updateFlat.mutateAsync(values),
      isOwnerReplacement(row, values)
        ? 'Saved. The previous owner no longer has access.'
        : 'Saved.',
    );

  // Warn before a joined owner loses access (FR-016, research R11).
  const save = handleSubmit((values) => {
    if (needsReplacementWarning(row.invitation_status, row, values)) {
      setPendingReplacement(values);
      return;
    }
    return saveValues(values);
  });

  const canDelete = !row.meter_locked && row.invitation_status !== 'joined';

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.chips}>
        <InvitationChip status={row.invitation_status} />
        {row.owner_is_block_admin ? (
          <StatusChip label="Block admin" tone="info" testID="chip-block-admin" />
        ) : null}
        {!row.is_active ? <StatusChip label="Inactive" tone="warn" /> : null}
      </View>

      <Text style={styles.section}>Owner</Text>
      <DetailCard>
        <FormField
          control={control}
          name="flatNumber"
          label="Flat number"
          autoCapitalize="characters"
          maxLength={20}
        />
        <FormField
          control={control}
          name="ownerName"
          label="Owner name"
          autoCapitalize="words"
          maxLength={100}
        />
        <FormField
          control={control}
          name="email"
          label="Owner email (optional)"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <FormField
          control={control}
          name="mobile"
          label="Owner mobile (optional)"
          keyboardType="phone-pad"
        />
        <BigButton
          onPress={() => void save()}
          loading={updateFlat.isPending}
          disabled={!formState.isDirty || updateFlat.isPending}
        >
          Save changes
        </BigButton>
      </DetailCard>

      <AppMessage type={message?.type ?? 'info'} text={message?.text} testID="flat-message" />

      <InviteButton flatId={row.id} email={row.email} status={row.invitation_status} />
      <BlockAdminAction
        canManage={access.isAdmin}
        joined={row.invitation_status === 'joined'}
        isBlockAdmin={!!row.owner_is_block_admin}
        ownerName={row.owner_name}
        blockName={access.blockName}
        currentAdminName={currentAdminFlat?.owner_name ?? null}
        onConfirm={() => transferAdmin.mutateAsync()}
        busy={transferAdmin.isPending}
      />

      <OutlinedButton
        icon="home-account"
        onPress={() => router.push(`/blocks/${blockId}/tenant/${row.id}`)}
        testID="open-tenant"
      >
        Tenant and who pays
      </OutlinedButton>

      <Text style={styles.section}>Water meter</Text>
      <DetailCard>
        {row.meter_digits !== null && row.starting_reading !== null ? (
          <MeterSection
            digits={row.meter_digits}
            startingReading={row.starting_reading}
            locked={row.meter_locked}
            onSave={(values) => updateMeter.mutateAsync(values)}
            saving={updateMeter.isPending}
          />
        ) : (
          <Text style={styles.body}>No meter recorded for this flat.</Text>
        )}
      </DetailCard>

      <Text style={styles.section}>Flat status</Text>
      <BigButton
        mode="outlined"
        onPress={() =>
          void run(
            () => setActive.mutateAsync(!row.is_active),
            row.is_active ? 'Flat deactivated. It will not be billed.' : 'Flat reactivated.',
          )
        }
        loading={setActive.isPending}
      >
        {row.is_active ? 'Deactivate flat' : 'Reactivate flat'}
      </BigButton>
      {canDelete ? (
        <BigButton mode="text" onPress={() => setConfirmDelete(true)}>
          Delete flat
        </BigButton>
      ) : null}

      <AuditHistory tables={['flats', 'flat_owner_contacts']} rowId={row.id} />

      <ReplacementWarningDialog
        visible={pendingReplacement !== null}
        ownerName={row.owner_name}
        ownerIsBlockAdmin={!!row.owner_is_block_admin}
        onDismiss={() => setPendingReplacement(null)}
        onConfirm={() => {
          const values = pendingReplacement;
          setPendingReplacement(null);
          if (values) void saveValues(values);
        }}
      />

      <Portal>
        <Dialog visible={confirmDelete} onDismiss={() => setConfirmDelete(false)}>
          <Dialog.Title>Delete flat {row.flat_number}?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyLarge">
              This removes the flat completely. Flats with history can only be deactivated.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setConfirmDelete(false)}>Cancel</DialogButton>
            <DialogButton
              onPress={async () => {
                setConfirmDelete(false);
                try {
                  await deleteFlat.mutateAsync();
                  router.back();
                } catch (e) {
                  setMessage({ text: userMessage(e), type: 'error' });
                }
              }}
            >
              Delete
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}
