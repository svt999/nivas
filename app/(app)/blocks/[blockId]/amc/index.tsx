import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useTopBar } from '@/components/TopBarContext';
import { useAmcContracts, type AmcRow } from '@/features/amc/api';
import { AmcCard } from '@/features/amc/components/AmcCard';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Lift and generator contracts for the block, newest term first, with status chips. */
export default function AmcListScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const contracts = useAmcContracts(access ? blockId : undefined);
  useTopBar({ title: 'Lift and generator AMC' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    empty: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text, textAlign: 'center' },
  }));

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block's contracts."
      />
    );
  }
  if (contracts.error) {
    return (
      <CenteredMessage error title="Couldn't load contracts" body={userMessage(contracts.error)}>
        <OutlinedButton onPress={() => void contracts.refetch()}>Try again</OutlinedButton>
      </CenteredMessage>
    );
  }
  if (contracts.isPending) return <CenteredMessage loading />;

  const rows = contracts.data ?? [];
  const section = (type: AmcRow['amc_type'], title: string) => {
    const list = rows.filter((r) => r.amc_type === type);
    return list.length === 0 ? null : (
      <DetailCard title={title}>
        {list.map((r) => (
          <AmcCard
            key={r.id}
            row={r}
            onPress={() => router.push(`/blocks/${blockId}/amc/${r.id}`)}
          />
        ))}
      </DetailCard>
    );
  };

  return (
    <ScrollView contentContainerStyle={s.content}>
      {rows.length === 0 ? (
        <Text style={s.empty} testID="empty">
          No contracts yet. Add your lift or generator AMC.
        </Text>
      ) : (
        <>
          {section('lift', 'Lift')}
          {section('generator', 'Generator')}
        </>
      )}
      {access.isAdmin ? (
        <PrimaryButton
          icon="plus"
          onPress={() => router.push(`/blocks/${blockId}/amc/new`)}
          testID="add-amc"
        >
          Add contract
        </PrimaryButton>
      ) : null}
    </ScrollView>
  );
}
