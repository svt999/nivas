import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { useTopBar } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { greetingFor, greetingName } from '@/features/home/greeting';
import type { SecretaryAccess } from '@/features/scope/api';
import { useStyles } from '@/theme/useAppTheme';

import { permissionSummary, secretaryTiles } from './tiles';

/** Feature 014 US3: the secretary view's home, with only the allowed tasks. */
export function SecretaryHome({
  blockId,
  blockName,
  secretary,
}: {
  blockId: string;
  blockName: string;
  secretary: SecretaryAccess;
}) {
  const router = useRouter();
  const { email, name } = useAuth();
  useTopBar({ greeting: greetingFor(greetingName(name, email)) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));
  const tiles = secretaryTiles(secretary.permissions).map((tile) => ({
    key: tile.key,
    icon: tile.icon,
    label: tile.label,
    onPress: () => router.push(tile.href(blockId) as never),
  }));

  return (
    <ScrollView contentContainerStyle={s.content}>
      <QuickActionTiles tiles={tiles} />
      <DetailCard title={`Secretary of ${blockName}`} testID="secretary-home">
        <Text style={s.body}>You can: {permissionSummary(secretary.permissions)}.</Text>
        <Text style={s.body}>
          Everything you enter shows your name, and the block admin is told about each change.
        </Text>
      </DetailCard>
    </ScrollView>
  );
}
