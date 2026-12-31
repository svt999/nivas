import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { AppMessage } from '@/components/AppMessage';
import { useMessages } from '@/components/MessageProvider';
import { StatusChip, type ChipTone } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { userMessage } from '@/lib/errors';
import { groupIndian } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { useStartActing } from './acting';
import { formatAuditTime } from './auditFormat';
import {
  useAddRole,
  useAddUser,
  useApartmentDetail,
  useEndRole,
  useMoveUser,
  useReassignAdmin,
  useUpdateUser,
  useUserAuthAction,
  type ApartmentDetail,
  type DirectoryUser,
} from './directory';
import { AddUserDialog, PickDialog, roleLabel, UserEditDialog } from './components/UserDialogs';

type Modal =
  | { kind: 'actions'; user: DirectoryUser }
  | { kind: 'edit'; user: DirectoryUser }
  | { kind: 'add' }
  | { kind: 'move'; user: DirectoryUser }
  | { kind: 'addRole'; user: DirectoryUser }
  | { kind: 'endRole'; user: DirectoryUser }
  | { kind: 'reassign'; scope: 'block' | 'apartment'; scopeId: string; name: string }
  | { kind: 'confirm'; user: DirectoryUser; action: 'deactivate' | 'reactivate' | 'resend_invite' };

const STATUS: Record<DirectoryUser['status'], { tone: ChipTone; label: string }> = {
  active: { tone: 'ok', label: 'Active' },
  invited: { tone: 'warn', label: 'Not signed in yet' },
  deactivated: { tone: 'neutral', label: 'Deactivated' },
};

function adminOf(detail: ApartmentDetail, blockId: string | null): DirectoryUser | undefined {
  return detail.users.find((u) =>
    u.roles.some((r) =>
      blockId ? r.role === 'block_admin' && r.block_id === blockId : r.role === 'apartment_admin',
    ),
  );
}

/** Owners of the scope: candidates for the primary admin (constitution III). */
function ownersIn(detail: ApartmentDetail, blockId: string | null) {
  return detail.users
    .filter((u) => u.status !== 'deactivated')
    .filter((u) => u.roles.some((r) => r.role === 'owner' && (!blockId || r.block_id === blockId)))
    .map((u) => ({ value: u.user_id, label: `${u.name ?? u.email} · ${u.email}` }));
}

/** Super admin: one apartment's blocks, flats and users, with user management (US2, US3, US5). */
export function ApartmentDetailScreen({ apartmentId }: { apartmentId: string | undefined }) {
  const router = useRouter();
  const detail = useApartmentDetail(apartmentId);
  const id = apartmentId ?? '';
  const addUser = useAddUser(id);
  const updateUser = useUpdateUser(id);
  const addRole = useAddRole(id);
  const endRole = useEndRole(id);
  const moveUser = useMoveUser(id);
  const reassign = useReassignAdmin(id);
  const authAction = useUserAuthAction(id);
  const startActing = useStartActing();
  const [modal, setModal] = useState<Modal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { show } = useMessages();
  useTopBar({ title: detail.data?.apartment.name ?? 'Apartment' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const },
  }));

  if (detail.error) {
    return (
      <CenteredMessage
        error
        title="Couldn't load this apartment"
        body={userMessage(detail.error)}
      />
    );
  }
  if (!detail.data) return <CenteredMessage loading />;
  const d = detail.data;

  const close = () => {
    setModal(null);
    setError(null);
  };
  /** Runs a change; closes the dialog and shows `message`, or keeps it open with the error. */
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await fn();
      setModal(null);
      show({ type: 'success', text: message });
    } catch (e) {
      setError(userMessage(e));
    }
  };
  const busy =
    addUser.isPending ||
    updateUser.isPending ||
    addRole.isPending ||
    endRole.isPending ||
    moveUser.isPending ||
    reassign.isPending ||
    authAction.isPending;

  const actOnApartment = async () => {
    setError(null);
    try {
      await startActing.mutateAsync(d.apartment.id);
      router.replace('/');
    } catch (e) {
      show({ type: 'error', text: userMessage(e) });
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard title={d.apartment.name}>
        <View style={s.chips}>
          <StatusChip tone="info" label={d.apartment.plan === 'paid' ? 'Paid plan' : 'Free plan'} />
          <StatusChip
            tone={d.apartment.status === 'active' ? 'ok' : 'neutral'}
            label={d.apartment.status === 'active' ? 'Active' : 'Suspended'}
          />
        </View>
        {d.apartment.address ? <Text style={s.body}>{d.apartment.address}</Text> : null}
        <IconRow
          icon="shield-account"
          label="Apartment admin"
          meta={adminOf(d, null)?.email ?? 'No admin yet'}
          onPress={() =>
            setModal({
              kind: 'reassign',
              scope: 'apartment',
              scopeId: d.apartment.id,
              name: d.apartment.name,
            })
          }
          accessibilityLabel="Reassign the apartment admin"
          testID="reassign-apartment"
        />
      </DetailCard>

      <PrimaryButton
        icon="account-switch"
        onPress={() => void actOnApartment()}
        loading={startActing.isPending}
        disabled={startActing.isPending}
        testID="act-as-admin"
      >
        Act as admin
      </PrimaryButton>

      <DetailCard title="Blocks">
        {d.blocks.map((b) => (
          <IconRow
            key={b.id}
            icon="office-building"
            label={b.name}
            meta={`${groupIndian(String(b.flats))} flats · Admin: ${adminOf(d, b.id)?.email ?? 'none'}`}
            onPress={() =>
              setModal({ kind: 'reassign', scope: 'block', scopeId: b.id, name: b.name })
            }
            accessibilityLabel={`Block ${b.name}. Reassign its admin`}
            testID={`block-${b.id}`}
          />
        ))}
      </DetailCard>

      <PrimaryButton
        icon="account-plus"
        onPress={() => setModal({ kind: 'add' })}
        testID="add-user"
      >
        Add user
      </PrimaryButton>

      <DetailCard title={`Users (${groupIndian(String(d.users.length))})`}>
        {d.users.length === 0 ? (
          <Text style={s.body}>No users yet.</Text>
        ) : (
          d.users.map((u) => (
            <IconRow
              key={u.user_id}
              icon="account"
              label={u.name ?? u.email}
              meta={[
                u.email,
                u.mobile,
                u.last_sign_in_at
                  ? `Last sign-in ${formatAuditTime(u.last_sign_in_at)}`
                  : 'Never signed in',
              ]
                .filter(Boolean)
                .join(' · ')}
              chip={
                <>
                  {u.roles.map((r) => (
                    <StatusChip key={r.membership_id} tone="info" label={roleLabel(r)} />
                  ))}
                  <StatusChip tone={STATUS[u.status].tone} label={STATUS[u.status].label} />
                </>
              }
              onPress={() => setModal({ kind: 'actions', user: u })}
              accessibilityLabel={`${u.name ?? u.email}. Manage`}
              testID={`user-${u.user_id}`}
            />
          ))
        )}
      </DetailCard>

      {d.invitations.length > 0 ? (
        <DetailCard title="Pending invitations">
          {d.invitations.map((i) => (
            <IconRow
              key={i.id}
              icon="email-outline"
              label={i.email}
              meta={`${i.role === 'owner' ? 'Owner' : i.role === 'block_admin' ? 'Block admin' : 'Apartment admin'}`}
              testID={`invite-${i.id}`}
            />
          ))}
        </DetailCard>
      ) : null}

      <Portal>
        <Dialog visible={modal !== null} onDismiss={close} testID="user-dialog">
          {modal?.kind === 'actions' ? (
            <>
              <Dialog.Title>{modal.user.name ?? modal.user.email}</Dialog.Title>
              <Dialog.Content>
                {(
                  [
                    ['edit', 'Edit name, mobile or email'],
                    ['addRole', 'Add a role'],
                    ['endRole', 'Remove a role'],
                    ['move', 'Move to another flat'],
                    ...(modal.user.status === 'invited'
                      ? [['resend_invite', 'Resend invitation']]
                      : []),
                    modal.user.status === 'deactivated'
                      ? ['reactivate', 'Reactivate sign-in']
                      : ['deactivate', 'Deactivate'],
                  ] as [string, string][]
                ).map(([key, label]) => (
                  <OutlinedButton
                    key={key}
                    testID={`action-${key}`}
                    onPress={() => {
                      const user = modal.user;
                      setError(null);
                      if (key === 'deactivate' || key === 'reactivate' || key === 'resend_invite') {
                        setModal({ kind: 'confirm', user, action: key });
                      } else {
                        setModal({ kind: key as 'edit' | 'addRole' | 'endRole' | 'move', user });
                      }
                    }}
                  >
                    {label}
                  </OutlinedButton>
                ))}
              </Dialog.Content>
              <Dialog.Actions>
                <DialogButton onPress={close}>Close</DialogButton>
              </Dialog.Actions>
            </>
          ) : null}

          {modal?.kind === 'edit' ? (
            <UserEditDialog
              user={modal.user}
              submitting={busy}
              serverError={error}
              onCancel={close}
              onSubmit={(v) =>
                run(() => updateUser.mutateAsync({ user: modal.user, ...v }), 'User updated.')
              }
            />
          ) : null}

          {modal?.kind === 'add' ? (
            <AddUserDialog
              detail={d}
              submitting={busy}
              serverError={error}
              onCancel={close}
              onSubmit={async (v) => {
                setError(null);
                try {
                  const emailed = await addUser.mutateAsync(v);
                  setModal(null);
                  show(
                    emailed
                      ? { type: 'success', text: 'Invitation sent.' }
                      : {
                          type: 'warning',
                          text: "Invitation saved, but the email couldn't be sent. They can still sign in with this email.",
                        },
                  );
                } catch (e) {
                  setError(userMessage(e));
                }
              }}
            />
          ) : null}

          {modal?.kind === 'move' ? (
            <MoveDialog
              user={modal.user}
              detail={d}
              busy={busy}
              error={error}
              onCancel={close}
              onMove={(from, to) =>
                run(
                  () =>
                    moveUser.mutateAsync({
                      userId: modal.user.user_id,
                      fromFlatId: from,
                      toFlatId: to,
                    }),
                  'User moved.',
                )
              }
            />
          ) : null}

          {modal?.kind === 'addRole' ? (
            <PickDialog
              title="Add a role"
              body="Admin roles are changed with Reassign admin on the apartment or block."
              choices={d.flats
                .filter((f) => !modal.user.roles.some((r) => r.flat_id === f.id))
                .map((f) => ({ value: f.id, label: `Owner · ${f.block_name} · ${f.flat_number}` }))}
              confirmLabel="Add role"
              submitting={busy}
              serverError={error}
              onCancel={close}
              testID="add-role-pick"
              onConfirm={(flatId) =>
                run(
                  () =>
                    addRole.mutateAsync({
                      userId: modal.user.user_id,
                      role: 'owner',
                      blockId: null,
                      flatId,
                    }),
                  'Role added.',
                )
              }
            />
          ) : null}

          {modal?.kind === 'endRole' ? (
            <PickDialog
              title="Remove a role"
              body="An admin role can only be handed to someone else, with Reassign admin."
              choices={modal.user.roles
                .filter((r) => r.role === 'owner')
                .map((r) => ({ value: r.membership_id, label: roleLabel(r) }))}
              confirmLabel="Remove role"
              submitting={busy}
              serverError={error}
              onCancel={close}
              testID="end-role-pick"
              onConfirm={(membershipId) =>
                run(() => endRole.mutateAsync(membershipId), 'Role removed.')
              }
            />
          ) : null}

          {modal?.kind === 'reassign' ? (
            <PickDialog
              title={`New admin for ${modal.name}`}
              body="The new admin must own a flat here. The previous admin keeps only their owner role."
              choices={ownersIn(d, modal.scope === 'block' ? modal.scopeId : null)}
              confirmLabel="Reassign admin"
              submitting={busy}
              serverError={error}
              onCancel={close}
              testID="reassign-pick"
              onConfirm={(toUserId) =>
                run(
                  () =>
                    reassign.mutateAsync({ scope: modal.scope, scopeId: modal.scopeId, toUserId }),
                  'Admin reassigned.',
                )
              }
            />
          ) : null}

          {modal?.kind === 'confirm' ? (
            <>
              <Dialog.Title>
                {modal.action === 'deactivate'
                  ? `Deactivate ${modal.user.name ?? modal.user.email}?`
                  : modal.action === 'reactivate'
                    ? `Reactivate ${modal.user.name ?? modal.user.email}?`
                    : `Resend the invitation to ${modal.user.email}?`}
              </Dialog.Title>
              <Dialog.Content>
                <Text style={s.body}>
                  {modal.action === 'deactivate'
                    ? 'They will not be able to sign in, and their roles end. Their history is kept.'
                    : modal.action === 'reactivate'
                      ? 'They will be able to sign in again. Add their roles again if needed.'
                      : 'They will get a new sign-in email.'}
                </Text>
                <AppMessage type="error" text={error} testID="confirm-error" />
              </Dialog.Content>
              <Dialog.Actions>
                <DialogButton onPress={close}>Cancel</DialogButton>
                <DialogButton
                  loading={busy}
                  disabled={busy}
                  testID="confirm-action"
                  onPress={() =>
                    void run(
                      () =>
                        authAction.mutateAsync({
                          action: modal.action,
                          userId: modal.user.user_id,
                        }),
                      modal.action === 'deactivate'
                        ? 'User deactivated.'
                        : modal.action === 'reactivate'
                          ? 'User reactivated.'
                          : 'Invitation sent.',
                    )
                  }
                >
                  {modal.action === 'deactivate'
                    ? 'Deactivate'
                    : modal.action === 'reactivate'
                      ? 'Reactivate'
                      : 'Send'}
                </DialogButton>
              </Dialog.Actions>
            </>
          ) : null}
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

/** Choose which owned flat to move from (when several) and the flat to move to. */
function MoveDialog({
  user,
  detail,
  busy,
  error,
  onCancel,
  onMove,
}: {
  user: DirectoryUser;
  detail: ApartmentDetail;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onMove: (fromFlatId: string, toFlatId: string) => Promise<void>;
}) {
  const owned = user.roles.filter((r) => r.role === 'owner' && r.flat_id);
  const from = owned[0]?.flat_id ?? '';
  return (
    <PickDialog
      title={owned[0] ? `Move from ${owned[0].flat_number}` : 'Move to another flat'}
      body={
        owned.length === 0
          ? 'This person owns no flat in this apartment.'
          : 'Users can only move within this apartment.'
      }
      choices={
        owned.length === 0
          ? []
          : detail.flats
              .filter((f) => f.id !== from)
              .map((f) => ({ value: f.id, label: `${f.block_name} · ${f.flat_number}` }))
      }
      confirmLabel="Move"
      submitting={busy}
      serverError={error}
      onCancel={onCancel}
      testID="move-pick"
      onConfirm={(to) => onMove(from, to)}
    />
  );
}
