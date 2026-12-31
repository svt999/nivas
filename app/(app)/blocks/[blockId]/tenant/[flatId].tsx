import { useLocalSearchParams } from 'expo-router';

import { CenteredMessage } from '@/components/CenteredMessage';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { TenantScreen } from '@/features/tenants/TenantScreen';

/** Tenant of one flat, for the block's admins and the flat's owner. */
export default function TenantRoute() {
  const { blockId, flatId } = useLocalSearchParams<{ blockId: string; flatId: string }>();
  const access = useBlockAccess(blockId);
  if (!access || !(access.isAdmin || access.ownedFlatIds.includes(flatId))) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="Only the flat's owner and block admins can manage its tenant."
      />
    );
  }
  return <TenantScreen flatId={flatId} isAdmin={access.isAdmin} />;
}
