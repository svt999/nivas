import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { useAddAmc } from '@/features/amc/api';
import { AmcForm } from '@/features/amc/components/AmcForm';
import { oneYearTermFrom, todayString } from '@/features/amc/term';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Add a lift or generator contract. It starts unpaid. */
export default function NewAmcScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const add = useAddAmc(blockId);
  const [serverError, setServerError] = useState<string | null>(null);
  const [term] = useState(() => oneYearTermFrom(todayString()));
  useTopBar({ title: 'Add contract' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!access?.isAdmin) {
    return <CenteredMessage error title="No access" body="Only block admins can add contracts." />;
  }

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <AmcForm
          defaults={{
            amcType: '',
            vendor: '',
            startDate: term.start,
            endDate: term.end,
            amount: '',
            note: '',
          }}
          submitting={add.isPending}
          serverError={serverError}
          onSubmit={async (values) => {
            setServerError(null);
            try {
              await add.mutateAsync(values);
              router.back();
            } catch (e) {
              setServerError(userMessage(e));
            }
          }}
        />
      </DetailCard>
    </ScrollView>
  );
}
