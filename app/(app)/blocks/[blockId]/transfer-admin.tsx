import { useLocalSearchParams } from 'expo-router';

import { TransferScreen } from '@/features/transfer/TransferScreen';

/** Block admin: hand the block admin role to another member (feature 013). */
export default function BlockTransferRoute() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  return <TransferScreen scope="block" scopeId={blockId} />;
}
