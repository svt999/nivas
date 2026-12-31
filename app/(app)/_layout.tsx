import { useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ActingBanner } from '@/components/ActingBanner';
import { SecretaryBanner } from '@/components/SecretaryBanner';
import { AppTopBar } from '@/components/AppTopBar';
import { BottomNav } from '@/components/BottomNav';
import { CenteredMessage } from '@/components/CenteredMessage';
import { useMessages } from '@/components/MessageProvider';
import { ScopeSwitcher } from '@/components/ScopeSwitcher';
import { ScreenContainer } from '@/components/ScreenContainer';
import { TopBarProvider, useTopBarInfo } from '@/components/TopBarContext';
import { useAuth } from '@/features/auth/AuthProvider';
import { useClaimInvitations } from '@/features/invitations/api';
import {
  logActingView,
  screenName,
  stopActingQuietly,
  useActingSession,
  useStopActing,
} from '@/features/platform/acting';
import { ownFlatNumbers } from '@/features/scope/api';
import { ScopeProvider, useScope } from '@/features/scope/ScopeProvider';
import { TransferArea } from '@/features/transfer/TransferArea';
import { useStyles } from '@/theme/useAppTheme';

export default function SignedInLayout() {
  const { session, loading, userId } = useAuth();
  // A new sign-in never resumes acting as an apartment admin (feature 012, research R6).
  const queryClient = useQueryClient();
  const endedFor = useRef<string | null>(null);
  useEffect(() => {
    if (userId && endedFor.current !== userId) {
      endedFor.current = userId;
      void stopActingQuietly().then(() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ['acting'] }),
          queryClient.invalidateQueries({ queryKey: ['memberships'] }),
        ]),
      );
    }
  }, [userId, queryClient]);
  // Join any flats this email was invited to, after sign-in and on session restore (FR-015).
  useClaimInvitations(session ? userId : null);

  if (loading) return <CenteredMessage loading />;
  if (!session) return <Redirect href="/sign-in" />;

  return (
    <ScopeProvider>
      <TopBarProvider>
        <SignedInShell />
      </TopBarProvider>
    </ScopeProvider>
  );
}

/** Top bar, the routed screen in a centred column, and the role's bottom navigation. */
function SignedInShell() {
  const router = useRouter();
  const pathname = usePathname();
  const { options, current, setBlock, notice, clearNotice } = useScope();
  const { userId } = useAuth();
  const acting = useActingSession(userId).data ?? null;
  const stopActing = useStopActing();
  const { show } = useMessages();
  // Tells the user why a screen changed after they lost a role.
  useEffect(() => {
    if (notice === null) return;
    show({ type: 'warning', text: notice });
    clearNotice();
  }, [notice, show, clearNotice]);

  // Every screen opened while acting is logged (platform_log_view).
  useEffect(() => {
    if (acting)
      void logActingView(acting.apartment_id, current?.blockId ?? null, screenName(pathname));
  }, [acting, current?.blockId, pathname]);
  const info = useTopBarInfo();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const s = useStyles(() => ({ fill: { flex: 1 } }));

  return (
    <View style={s.fill}>
      {acting ? (
        <ActingBanner
          apartmentName={acting.apartment_name}
          readOnly={acting.apartment_status !== 'active'}
          exiting={stopActing.isPending}
          onExit={() => stopActing.mutate(undefined, { onSettled: () => router.replace('/') })}
        />
      ) : null}
      {current?.secretaryView ? <SecretaryBanner endsOn={current.secretary?.endsOn} /> : null}
      <TransferArea userId={userId} showNotices={pathname === '/'} />
      <AppTopBar
        apartment={current?.apartmentName}
        block={current?.blockName}
        flat={current && !current.isAdmin ? ownFlatNumbers(current).join(', ') : undefined}
        month={info.month}
        title={info.title}
        greeting={info.greeting}
        onBack={router.canGoBack() && pathname !== '/' ? () => router.back() : undefined}
        onSwitchScope={options.length > 1 ? () => setSwitcherOpen(true) : undefined}
      />
      <ScreenContainer>
        <Stack screenOptions={{ headerShown: false }} />
      </ScreenContainer>
      {current ? (
        <BottomNav
          role={current.isAdmin ? 'admin' : 'owner'}
          blockId={current.blockId}
          pathname={pathname}
          onNavigate={(href) => router.push(href as never)}
        />
      ) : null}
      <ScopeSwitcher
        visible={switcherOpen}
        options={options}
        currentBlockId={current?.blockId}
        onDismiss={() => setSwitcherOpen(false)}
        onSelect={(option) => {
          setSwitcherOpen(false);
          setBlock(option.blockId);
          router.replace('/');
        }}
      />
    </View>
  );
}
