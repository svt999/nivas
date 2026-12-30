import { useLocalSearchParams } from 'expo-router';

import { ApartmentDetailScreen } from '@/features/platform/ApartmentDetailScreen';

/** Super admin: one apartment's blocks, flats and users (feature 012 US2, US3, US5). */
export default function ApartmentDetailRoute() {
  const { apartmentId } = useLocalSearchParams<{ apartmentId: string }>();
  return <ApartmentDetailScreen apartmentId={apartmentId} />;
}
