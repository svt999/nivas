import { View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { ViewSwitch } from '@/components/ViewSwitch';
import { useAuth } from '@/features/auth/AuthProvider';
import { AdminHome } from '@/features/home/AdminHome';
import { OwnerHome } from '@/features/home/OwnerHome';
import { useIsPlatformAdmin } from '@/features/platform/api';
import { PlatformHome } from '@/features/platform/PlatformHome';
import { ownFlatIds, viewChoices } from '@/features/scope/api';
import { useScope } from '@/features/scope/ScopeProvider';
import { SecretaryHome } from '@/features/secretary/SecretaryHome';
import { useStyles } from '@/theme/useAppTheme';
import { userMessage } from '@/lib/errors';

/** Role Home: super admin dashboard, or the owner and admin home with greeting and summary. */
export default function Home() {
  const { current, loading, error, refresh, base, canSwitch, view, setView } = useScope();
  const s = useStyles((t) => ({
    fill: { flex: 1 },
    switch: { paddingHorizontal: t.tokens.spacing.lg, paddingTop: t.tokens.spacing.md },
  }));
  const { email, signOut } = useAuth();
  const platform = useIsPlatformAdmin(!loading && !error && !current);

  if (loading) return <CenteredMessage loading />;
  if (error) {
    return (
      <CenteredMessage error title="Couldn't load your blocks" body={userMessage(error)}>
        <BigButton onPress={() => void refresh()}>Try again</BigButton>
      </CenteredMessage>
    );
  }
  if (!current) {
    if (platform.isPending) return <CenteredMessage loading />;
    if (platform.data) return <PlatformHome />;
    return (
      <CenteredMessage
        title="No block yet"
        body={`${email ?? 'This account'} isn't linked to any apartment block yet. Ask your block admin to add your flat and send you an invitation, then sign in with the same email.`}
      >
        <BigButton mode="outlined" onPress={() => void refresh()}>
          Check again
        </BigButton>
        <BigButton mode="text" onPress={() => void signOut()}>
          Sign out
        </BigButton>
      </CenteredMessage>
    );
  }
  const home = current.isAdmin ? (
    <AdminHome blockId={current.blockId} />
  ) : current.secretaryView && current.secretary ? (
    <SecretaryHome
      blockId={current.blockId}
      blockName={current.blockName}
      secretary={current.secretary}
    />
  ) : (
    <OwnerHome
      blockId={current.blockId}
      flatId={ownFlatIds(current)[0]}
      isTenant={current.ownedFlatIds.length === 0 && current.rentedFlatIds.length > 0}
    />
  );
  if (!canSwitch || !base) return home;
  // Feature 013 US1 / 014 US3: admins and secretaries who own a flat here switch views.
  return (
    <View style={s.fill}>
      <View style={s.switch}>
        <ViewSwitch choices={viewChoices(base)} value={view} onChange={setView} />
      </View>
      {home}
    </View>
  );
}
