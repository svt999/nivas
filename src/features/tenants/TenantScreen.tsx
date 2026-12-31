import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Switch, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useMessages } from '@/components/MessageProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useTopBar } from '@/components/TopBarContext';
import { AuditHistory } from '@/features/audit/AuditHistory';
import { InvitationChip } from '@/features/invitations/components/InviteButton';
import { errorCode, userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import { useEndTenancy, useFlatTenancy, useInviteTenant, useSaveTenant } from './api';
import { EndTenancyDialog } from './EndTenancyDialog';
import type { TenantFormValues } from './schemas';
import { TenantForm } from './TenantForm';

const EMAIL_FAILED = "Tenant saved, but the invitation couldn't be sent. Tap Resend invitation.";
const NO_EMAIL = 'Tenant saved but not invited because no email was entered';

type Props = {
  flatId: string;
  /** Admins also see the change history. */
  isAdmin: boolean;
};

/** Marks a flat as rented, saves and invites its tenant, and ends the tenancy (feature 017). */
export function TenantScreen({ flatId, isAdmin }: Props) {
  useTopBar({ title: 'Tenant' });
  const { show, clear } = useMessages();
  const query = useFlatTenancy(flatId);
  const save = useSaveTenant(flatId);
  const invite = useInviteTenant(flatId);
  const end = useEndTenancy();
  const [adding, setAdding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: t.tokens.touch.min,
    },
    label: { ...t.tokens.type.rowTitle, color: t.tokens.colors.text, flex: 1 },
    body: { ...t.tokens.type.body, color: t.tokens.colors.muted },
    chips: { flexDirection: 'row' },
  }));

  if (query.isPending) return <CenteredMessage loading />;
  if (query.error) {
    return (
      <CenteredMessage error title="Couldn't load the tenant" body={userMessage(query.error)} />
    );
  }
  const tenancy = query.data;
  const rented = !!tenancy || adding;

  const onSave = async (values: TenantFormValues, sendInvite: boolean) => {
    clear(NO_EMAIL);
    clear(EMAIL_FAILED);
    await save.mutateAsync({ tenancyId: tenancy?.tenancy_id ?? null, values });
    setAdding(false);
    if (sendInvite) {
      try {
        await invite.mutateAsync();
        show({ type: 'success', text: `Invitation sent to ${values.email.trim().toLowerCase()}` });
      } catch (e) {
        const text = errorCode(e) === 'EMAIL_FAILED' ? EMAIL_FAILED : null;
        show({ type: 'warning', text: text ?? `Tenant saved, but not invited. ${userMessage(e)}` });
      }
    } else if (values.email.trim() === '') {
      show({ type: 'warning', text: NO_EMAIL });
    } else {
      show({ type: 'success', text: 'Tenant saved.' });
    }
  };

  const resend = async () => {
    clear(EMAIL_FAILED);
    try {
      await invite.mutateAsync();
      show({ type: 'success', text: `Invitation sent to ${tenancy?.email}` });
    } catch (e) {
      show({ type: 'error', text: userMessage(e) });
    }
  };

  const endTenancy = async () => {
    if (!tenancy) return;
    setConfirmEnd(false);
    try {
      await end.mutateAsync(tenancy.tenancy_id);
      setAdding(false);
      show({
        type: 'success',
        text: `Tenancy ended. ${tenancy.tenant_name} no longer has access.`,
      });
    } catch (e) {
      show({ type: 'error', text: userMessage(e) });
    }
  };

  const toggle = (on: boolean) => {
    if (on) setAdding(true);
    else if (tenancy) setConfirmEnd(true);
    else setAdding(false);
  };

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <View style={s.row}>
          <Text style={s.label}>Flat is rented</Text>
          <Switch
            value={rented}
            onValueChange={toggle}
            accessibilityLabel="Flat is rented"
            testID="tenant-switch"
          />
        </View>
        {!rented ? (
          <Text style={s.body}>Turn this on to add the tenant and choose who pays the bill.</Text>
        ) : null}
      </DetailCard>

      {rented ? (
        <DetailCard title="Tenant" testID="tenant-card">
          {tenancy ? (
            <View style={s.chips}>
              <InvitationChip status={tenancy.invitation_status} />
            </View>
          ) : null}
          <TenantForm
            key={tenancy?.tenancy_id ?? 'new'}
            tenancy={tenancy}
            busy={save.isPending || invite.isPending}
            onSave={onSave}
          />
        </DetailCard>
      ) : null}

      {tenancy ? (
        <>
          {tenancy.email && tenancy.invitation_status !== 'joined' ? (
            <OutlinedButton
              icon="email-fast-outline"
              onPress={() => void resend()}
              disabled={invite.isPending}
              testID="tenant-resend"
            >
              Resend invitation
            </OutlinedButton>
          ) : null}
          <OutlinedButton
            icon="account-remove"
            onPress={() => setConfirmEnd(true)}
            disabled={end.isPending}
            testID="tenant-end"
          >
            End tenancy
          </OutlinedButton>
          <EndTenancyDialog
            visible={confirmEnd}
            tenantName={tenancy.tenant_name}
            unpaidPaise={tenancy.unpaid_paise}
            busy={end.isPending}
            onConfirm={() => void endTenancy()}
            onDismiss={() => setConfirmEnd(false)}
          />
          <AuditHistory tables={['tenancies']} rowId={tenancy.tenancy_id} enabled={isAdmin} />
        </>
      ) : null}
    </ScrollView>
  );
}
