import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { useAuth } from '@/features/auth/AuthProvider';
import { AdminHome } from '@/features/home/AdminHome';
import { OwnerHome } from '@/features/home/OwnerHome';
import { useIsPlatformAdmin } from '@/features/platform/api';
import { PlatformHome } from '@/features/platform/PlatformHome';
import { useScope } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';

/** Role Home: super admin dashboard, or the owner and admin home with greeting and summary. */
export default function Home() {
  const { current, loading, error, refresh } = useScope();
  const { email, signOut } = useAuth();
  const platform = useIsPlatformAdmin(!loading && !error && !current);

  if (loading) return <CenteredMessage loading />;
  if (error) {
    return (
      <CenteredMessage title="Couldn't load your blocks" body={userMessage(error)}>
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
  return current.isAdmin ? (
    <AdminHome blockId={current.blockId} />
  ) : (
    <OwnerHome blockId={current.blockId} flatId={current.ownedFlatIds[0]} />
  );
}
