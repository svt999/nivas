import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { AppMessage } from '@/components/AppMessage';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { greetingFor, greetingName } from '@/features/home/greeting';
import { userMessage } from '@/lib/errors';
import { groupIndian } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { ManageApartmentDialog } from './components/ManageApartmentDialog';
import {
  useApartmentList,
  usePlatformOverview,
  useSetApartmentStatus,
  type ApartmentRow,
} from './api';

/** Super admin home: four platform counts, the apartment list, suspend and reactivate. */
export function PlatformHome() {
  const router = useRouter();
  const { email, name, signOut } = useAuth();
  const overview = usePlatformOverview();
  const apartments = useApartmentList();
  const setStatus = useSetApartmentStatus();
  const [target, setTarget] = useState<ApartmentRow | null>(null);
  const [manageId, setManageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTopBar({ greeting: greetingFor(greetingName(name, email)) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
  }));

  const loadError = overview.error ?? apartments.error;
  if (loadError) {
    return (
      <CenteredMessage error title="Couldn't load the dashboard" body={userMessage(loadError)} />
    );
  }

  const counts = overview.data;
  const list = apartments.data ?? [];
  const managed = list.find((a) => a.id === manageId) ?? null;
  const suspending = target?.status === 'active';

  const confirm = async () => {
    if (!target) return;
    const status = suspending ? 'suspended' : 'active';
    setError(null);
    try {
      await setStatus.mutateAsync({ apartmentId: target.id, status });
      setTarget(null);
    } catch (e) {
      setError(userMessage(e));
      setTarget(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.content}>
      <SummaryCard
        label="Apartments on Nivas"
        amount={counts ? groupIndian(String(counts.apartments)) : '–'}
        caption="Counts only. Resident details stay private."
        testID="platform-summary"
      />
      <DetailCard title="Platform totals">
        <IconRow
          icon="office-building"
          label="Blocks"
          amount={counts ? groupIndian(String(counts.blocks)) : '–'}
          amountTestID="count-blocks"
        />
        <IconRow
          icon="home"
          label="Flats"
          amount={counts ? groupIndian(String(counts.flats)) : '–'}
          amountTestID="count-flats"
        />
        <IconRow
          icon="account-group"
          label="Active users (last 30 days)"
          amount={counts ? groupIndian(String(counts.active_users)) : '–'}
          amountTestID="count-users"
        />
      </DetailCard>

      <QuickActionTiles
        tiles={[
          {
            key: 'apartments',
            icon: 'office-building-cog',
            label: 'Apartments',
            onPress: () => router.push('/admin/apartments' as never),
            testID: 'tile-apartments',
          },
          {
            key: 'audit',
            icon: 'clipboard-text-clock',
            label: 'Audit log',
            onPress: () => router.push('/admin/audit' as never),
            testID: 'tile-audit',
          },
        ]}
      />

      <PrimaryButton
        icon="plus"
        onPress={() => router.push('/admin/apartments/new')}
        testID="add-apartment"
      >
        Add apartment
      </PrimaryButton>

      <AppMessage type="error" text={error} testID="status-error" />

      <DetailCard title="Apartments">
        {apartments.isPending ? (
          <Text style={s.body}>Loading…</Text>
        ) : list.length === 0 ? (
          <Text style={s.body} testID="no-apartments">
            No apartments yet. Add the first one.
          </Text>
        ) : (
          list.map((a) => (
            <IconRow
              key={a.id}
              icon="office-building"
              label={a.name}
              meta={[
                a.address,
                a.admin_email
                  ? `Admin: ${a.admin_email}`
                  : a.pending_admin_email
                    ? `Invitation pending: ${a.pending_admin_email}`
                    : 'No admin yet',
              ]
                .filter(Boolean)
                .join(' · ')}
              chip={
                <StatusChip
                  tone={a.status === 'active' ? 'ok' : 'neutral'}
                  label={a.status === 'active' ? 'Active' : 'Suspended'}
                />
              }
              onPress={() => setManageId(a.id)}
              accessibilityLabel={`${a.name}, ${a.status}`}
              testID={`apartment-${a.id}`}
            />
          ))
        )}
      </DetailCard>

      <OutlinedButton onPress={() => void signOut()} testID="sign-out">
        Sign out
      </OutlinedButton>

      <Portal>
        <Dialog
          visible={managed !== null}
          onDismiss={() => setManageId(null)}
          testID="manage-dialog"
        >
          {managed ? (
            <ManageApartmentDialog
              key={managed.id}
              apartment={managed}
              onClose={() => setManageId(null)}
              onToggleStatus={() => {
                setTarget(managed);
                setManageId(null);
              }}
            />
          ) : null}
        </Dialog>
        <Dialog visible={target !== null} onDismiss={() => setTarget(null)} testID="status-dialog">
          <Dialog.Title>
            {suspending ? `Suspend ${target?.name}?` : `Reactivate ${target?.name}?`}
          </Dialog.Title>
          <Dialog.Content>
            <Text style={s.body}>
              {suspending
                ? 'Its users will not be able to sign in. All its data is kept.'
                : 'Its users will be able to sign in again, with all their data as it was.'}
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setTarget(null)}>Cancel</DialogButton>
            <DialogButton onPress={() => void confirm()} testID="status-confirm">
              {suspending ? 'Suspend' : 'Reactivate'}
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}
