import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { RefreshControl, ScrollView } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { useFlatAdminList, useFlats, type FlatAdminRow, type FlatRow } from '@/features/flats/api';
import { FlatListItem } from '@/features/flats/components/FlatListItem';
import { InvitationChip } from '@/features/invitations/components/InviteButton';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Flat list (FR-010). Admins see invitation status and can add flats; owners only view. */
export default function FlatListScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const isAdmin = !!access?.isAdmin;
  useTopBar({ title: 'Flats' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  // Keep the header/scope in sync when a block is opened from a link.
  useEffect(() => {
    if (access && scope.current?.blockId !== access.blockId) scope.setBlock(access.blockId);
  }, [access, scope]);

  const adminList = useFlatAdminList(blockId, isAdmin);
  const ownerList = useFlats(blockId, !!access && !isAdmin);
  const query = isAdmin ? adminList : ownerList;

  if (scope.loading) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block. Ask your apartment admin if you think this is a mistake."
      >
        <BigButton mode="outlined" onPress={() => router.replace('/')}>
          Go to my block
        </BigButton>
      </CenteredMessage>
    );
  }
  if (query.isPending) return <CenteredMessage loading />;
  if (query.error) {
    return (
      <CenteredMessage error title="Couldn't load flats" body={userMessage(query.error)}>
        <BigButton onPress={() => void query.refetch()}>Try again</BigButton>
      </CenteredMessage>
    );
  }

  const flats: FlatRow[] = query.data ?? [];
  const joined = isAdmin
    ? (flats as FlatAdminRow[]).filter((f) => f.invitation_status === 'joined').length
    : null;

  return (
    <ScrollView
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <SummaryCard
        label="Flats in this block"
        amount={flats.length === 1 ? '1 flat' : `${flats.length} flats`}
        caption={joined === null ? undefined : `${joined} joined the app`}
      />
      {isAdmin ? (
        <PrimaryButton
          icon="plus"
          onPress={() => router.push(`/blocks/${blockId}/flats/new`)}
          accessibilityLabel="Add flat"
          testID="add-flat"
        >
          Add flat
        </PrimaryButton>
      ) : null}
      {flats.length === 0 ? (
        <CenteredMessage
          title="No flats yet"
          body={
            isAdmin
              ? 'Tap "Add flat" to add the first flat in this block.'
              : "Your block admin hasn't added flats yet."
          }
        />
      ) : (
        <DetailCard>
          {flats.map((item) => (
            <FlatListItem
              key={item.id}
              flat={item}
              onPress={
                isAdmin ? () => router.push(`/blocks/${blockId}/flats/${item.id}`) : undefined
              }
              chips={
                isAdmin ? (
                  <>
                    <InvitationChip status={(item as FlatAdminRow).invitation_status} />
                    {(item as FlatAdminRow).owner_is_block_admin ? (
                      <StatusChip
                        label="Block admin"
                        tone="info"
                        testID={`admin-${item.flat_number}`}
                      />
                    ) : null}
                  </>
                ) : null
              }
            />
          ))}
        </DetailCard>
      )}
      <OutlinedButton
        onPress={() => router.push(`/blocks/${blockId}/tankers`)}
        testID="open-tankers"
      >
        Tanker deliveries
      </OutlinedButton>
      <OutlinedButton
        onPress={() => router.push(`/blocks/${blockId}/billing`)}
        testID="open-billing"
      >
        Water bills
      </OutlinedButton>
    </ScrollView>
  );
}
