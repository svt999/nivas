import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useTopBar } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { useScope } from '@/features/scope/ScopeProvider';
import { useStyles } from '@/theme/useAppTheme';

/** Admin Settings hub: links to the existing apartment and block settings, and sign out. */
export default function SettingsScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { current } = useScope();
  useTopBar({ title: 'Settings' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard>
        {current?.isApartmentAdmin ? (
          <IconRow
            icon="office-building-cog"
            label="Apartment settings"
            meta="Defaults for every block"
            onPress={() => router.push('/apartment/settings')}
            testID="settings-apartment"
          />
        ) : null}
        {current ? (
          <IconRow
            icon="cog"
            label="Block settings"
            meta={`Overrides for ${current.blockName}`}
            onPress={() => router.push(`/blocks/${current.blockId}/settings`)}
            testID="settings-block"
          />
        ) : null}
        {current ? (
          <IconRow
            icon="bank"
            label="Payment details"
            meta="Bank account, UPI ID and QR code owners pay to"
            onPress={() => router.push(`/blocks/${current.blockId}/payment-details`)}
            testID="settings-payment-details"
          />
        ) : null}
      </DetailCard>
      <OutlinedButton onPress={() => void signOut()} testID="sign-out">
        Sign out
      </OutlinedButton>
    </ScrollView>
  );
}
