import { useLocalSearchParams, useRouter } from 'expo-router';

import { ComingSoon } from '@/components/ComingSoon';

/** Placeholder for tiles whose feature is not built yet. */
export default function ComingSoonScreen() {
  const { title } = useLocalSearchParams<{ title?: string }>();
  const router = useRouter();
  return <ComingSoon title={title ?? 'Coming soon'} onBack={() => router.back()} />;
}
