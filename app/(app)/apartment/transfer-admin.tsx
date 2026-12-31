import { CenteredMessage } from '@/components/CenteredMessage';
import { useScope } from '@/features/scope/ScopeProvider';
import { TransferScreen } from '@/features/transfer/TransferScreen';

/** Apartment admin: hand the apartment admin role to another owner (feature 013). */
export default function ApartmentTransferRoute() {
  const { base, loading } = useScope();
  if (loading) return <CenteredMessage loading />;
  if (!base?.isApartmentAdmin) {
    return <CenteredMessage error title="Only the apartment admin can open this." />;
  }
  return <TransferScreen scope="apartment" scopeId={base.apartmentId} />;
}
