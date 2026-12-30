import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { TransferBanner } from '@/components/TransferBanner';
import { useDismissAllNotices, useDismissNotice, useMyNotices } from '@/features/notices/api';
import { NoticeList } from '@/features/notices/components/NoticeList';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

import { useAcceptTransfer, useCancelTransfer, useDeclineTransfer, useMyTransfers } from './api';

/** Re-renders every minute so the time left stays current. */
function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Pending transfer banners on every screen, and notices on home (feature 013 US3, US5).
 * Loading my_admin_transfers also settles expiry and creates due reminders on the server.
 */
export function TransferArea({
  userId,
  showNotices,
}: {
  userId: string | null;
  showNotices: boolean;
}) {
  const transfers = useMyTransfers(userId);
  const notices = useMyNotices(userId);
  const dismiss = useDismissNotice();
  const dismissAll = useDismissAllNotices();
  const accept = useAcceptTransfer();
  const decline = useDeclineTransfer();
  const cancel = useCancelTransfer();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const now = useNow();
  const s = useStyles((t) => ({
    notices: { maxHeight: t.tokens.size.dialogList },
    noticeContent: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  // Notices can be created by the transfer query (reminders, expiry); refresh them afterwards.
  const transfersUpdated = transfers.dataUpdatedAt;
  const refetchNotices = notices.refetch;
  useEffect(() => {
    if (transfersUpdated) void refetchNotices();
  }, [transfersUpdated, refetchNotices]);

  const pending = (transfers.data ?? []).filter((t) => t.direction !== 'resend');
  const busy = accept.isPending || decline.isPending || cancel.isPending;
  const visibleNotices = showNotices ? (notices.data ?? []) : [];

  const act = async (id: string, action: 'accept' | 'decline' | 'cancel') => {
    setErrors((e) => ({ ...e, [id]: '' }));
    try {
      if (action === 'accept') await accept.mutateAsync(id);
      else if (action === 'decline') await decline.mutateAsync(id);
      else await cancel.mutateAsync(id);
    } catch (e) {
      setErrors((prev) => ({ ...prev, [id]: userMessage(e) }));
    }
  };

  if (pending.length === 0 && visibleNotices.length === 0) return null;

  return (
    <View testID="transfer-area">
      {pending.map((t) => (
        <TransferBanner
          key={t.id}
          direction={t.direction as 'from' | 'to'}
          otherName={t.other_name}
          scopeName={t.scope_name}
          expiresAt={t.expires_at}
          now={now}
          busy={busy}
          error={errors[t.id] || null}
          onAction={(action) => void act(t.id, action)}
        />
      ))}
      {visibleNotices.length > 0 ? (
        <ScrollView style={s.notices} contentContainerStyle={s.noticeContent}>
          <NoticeList
            notices={visibleNotices}
            dismissing={dismiss.isPending || dismissAll.isPending}
            onDismissAll={() => dismissAll.mutate()}
            onDismiss={(id) => dismiss.mutate(id)}
          />
        </ScrollView>
      ) : null}
    </View>
  );
}
