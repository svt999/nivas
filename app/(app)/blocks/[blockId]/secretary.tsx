import { useLocalSearchParams } from 'expo-router';

import { CenteredMessage } from '@/components/CenteredMessage';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { SecretaryScreen } from '@/features/secretary/SecretaryScreen';

/** Block admin: appoint, change or remove the block secretary (feature 014). */
export default function BlockSecretaryRoute() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  if (scope.loading) return <CenteredMessage loading />;
  if (access?.role !== 'block_admin') {
    return (
      <CenteredMessage
        error
        title="No access"
        body="Only the block admin can choose the block secretary."
      />
    );
  }
  return <SecretaryScreen blockId={blockId} />;
}
