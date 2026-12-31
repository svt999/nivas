import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { useCreateFlat } from '@/features/flats/api';
import { FlatForm, type FlatFormAction } from '@/features/flats/components/FlatForm';
import type { FlatFormValues } from '@/features/flats/schemas';
import { useSendInvite } from '@/features/invitations/api';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { useEffectiveBlockSettings } from '@/features/settings/api';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Add flat (US1): one screen, then back to the list. */
export default function NewFlatScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const settings = useEffectiveBlockSettings(blockId);
  const createFlat = useCreateFlat(blockId);
  const sendInvite = useSendInvite();
  const [serverError, setServerError] = useState<string | null>(null);
  useTopBar({ title: 'Add flat' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!access?.isAdmin) {
    return <CenteredMessage error title="No access" body="Only block admins can add flats." />;
  }

  const onSubmit = async (values: FlatFormValues, action: FlatFormAction) => {
    setServerError(null);
    let flatId: string;
    try {
      flatId = await createFlat.mutateAsync(values);
    } catch (e) {
      setServerError(userMessage(e));
      return;
    }
    if (action === 'save-invite') {
      try {
        await sendInvite.mutateAsync(flatId);
      } catch {
        // The flat is saved; open it so the admin can see the problem and resend.
        router.replace(`/blocks/${blockId}/flats/${flatId}?inviteFailed=1`);
        return;
      }
    }
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <FlatForm
          defaultDigits={settings.data?.meter_digits ?? 5}
          onSubmit={onSubmit}
          submitting={createFlat.isPending || sendInvite.isPending}
          serverError={serverError}
          allowInvite
        />
      </DetailCard>
    </ScrollView>
  );
}
