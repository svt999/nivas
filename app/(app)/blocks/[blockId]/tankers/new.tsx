import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { canDo } from '@/features/scope/api';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { useAddDelivery, usePrefill } from '@/features/tankers/api';
import { DeliveryForm } from '@/features/tankers/components/DeliveryForm';
import { defaultDeliveryDate, monthLabel, monthStart } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { litresToKlInput, paiseToRupeeInput } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

/** Add a tanker delivery: rate and capacity come pre-filled, so only count and vendor are needed. */
export default function NewDeliveryScreen() {
  const params = useLocalSearchParams<{ blockId: string; month?: string }>();
  const { blockId } = params;
  const month = /^\d{4}-\d{2}-01$/.test(params.month ?? '')
    ? (params.month as string)
    : monthStart(new Date());
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const prefill = usePrefill(blockId, canDo(access, 'tankers'));
  const add = useAddDelivery(blockId, month);
  const [serverError, setServerError] = useState<string | null>(null);
  useTopBar({ title: 'Add delivery', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!canDo(access, 'tankers')) {
    return <CenteredMessage error title="No access" body="Only block admins can add deliveries." />;
  }
  if (prefill.isPending) return <CenteredMessage loading />;
  if (prefill.error) {
    return (
      <CenteredMessage error title="Couldn't load defaults" body={userMessage(prefill.error)} />
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <DeliveryForm
          month={month}
          defaults={{
            date: defaultDeliveryDate(month, new Date()),
            rate: paiseToRupeeInput(prefill.data?.rate_paise),
            capacityKl: litresToKlInput(prefill.data?.capacity_litres),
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
