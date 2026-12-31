import { useLocalSearchParams } from 'expo-router';

import { CenteredMessage } from '@/components/CenteredMessage';
import { RegisterScreen } from '@/features/register/RegisterScreen';
import { useBlockAccess } from '@/features/scope/ScopeProvider';

/** Maintenance Register for every member of the block (owners, secretaries, admins). */
export default function RegisterRoute() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const access = useBlockAccess(blockId);
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block."
      />
    );
  }
  return <RegisterScreen scope={access} />;
}
