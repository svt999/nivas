import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { NameCard } from '@/features/auth/NameCard';
import { SetPasswordCard } from '@/features/auth/SetPasswordCard';
import { emailName } from '@/features/home/greeting';
import { useOwnerName } from '@/features/home/api';
import { describeScope } from '@/components/ScopeSwitcher';
import { useScope } from '@/features/scope/ScopeProvider';
import { useStyles } from '@/theme/useAppTheme';

/** Profile: who is signed in, their role, switching apartment or block, and sign out. */
export default function ProfileScreen() {
  const router = useRouter();
  const { email, name: savedName, signOut } = useAuth();
  const { current, base, options, setBlock } = useScope();
  const ownerName = useOwnerName(current && !current.isAdmin ? current.ownedFlatIds[0] : undefined);
  useTopBar({ title: 'Profile' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  const name = savedName ?? ownerName.data ?? emailName(email) ?? 'Resident';
  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard>
        <IconRow icon="account" label={name} meta={email ?? undefined} />
        {current ? <IconRow icon="shield-account" label={describeScope(current)} /> : null}
      </DetailCard>
      {options.length > 1 ? (
        <DetailCard title="Your apartments and blocks">
          {options.map((o) => (
            <IconRow
              key={o.blockId}
              icon={o.blockId === current?.blockId ? 'check-circle' : 'home-city-outline'}
              label={`${o.apartmentName} · ${o.blockName}`}
              meta={describeScope(o)}
              chip={
                o.blockId === current?.blockId ? (
                  <StatusChip tone="ok" label="Current" />
                ) : undefined
              }
              onPress={() => {
                setBlock(o.blockId);
                router.replace('/');
              }}
              testID={`profile-scope-${o.blockId}`}
            />
          ))}
        </DetailCard>
      ) : null}
      {base && base.ownedFlatIds.length > 0 ? (
        <DetailCard title="Rent out your flat">
          {base.ownedFlatIds.map((flatId, i) => (
            <IconRow
              key={flatId}
              icon="home-account"
              label={`Tenant of ${base.ownedFlatNumbers[i] ?? 'your flat'}`}
              meta="Add a tenant and choose who pays"
              onPress={() => router.push(`/blocks/${base.blockId}/tenant/${flatId}`)}
              testID={`profile-tenant-${flatId}`}
            />
          ))}
        </DetailCard>
      ) : null}
      <NameCard />
      <SetPasswordCard />
      <OutlinedButton onPress={() => void signOut()} testID="sign-out">
        Sign out
      </OutlinedButton>
    </ScrollView>
  );
}
