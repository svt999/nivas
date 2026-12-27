import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { useAuth } from '@/features/auth/AuthProvider';
import { AdminHome } from '@/features/home/AdminHome';
import { OwnerHome } from '@/features/home/OwnerHome';
import { useScope } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';

/** Role Home: greeting, blue summary card, four tiles and detail cards. */
export default function Home() {
  const { current, loading, error, refresh } = useScope();
  const { email, signOut } = useAuth();

  if (loading) return <CenteredMessage loading />;
  if (error) {
    return (
      <CenteredMessage title="Couldn't load your blocks" body={userMessage(error)}>
        <BigButton onPress={() => void refresh()}>Try again</BigButton>
      </CenteredMessage>
    );
  }
  if (!current) {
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
