import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { ReceiptUploadError, useAddExpense } from '@/features/expenses/api';
import { ExpenseForm } from '@/features/expenses/components/ExpenseForm';
import { canDo } from '@/features/scope/api';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { defaultDeliveryDate, monthLabel, monthStart } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Add an expense: pick a category, type the amount, optionally attach the receipt, save. */
export default function NewExpenseScreen() {
  const params = useLocalSearchParams<{ blockId: string; month?: string }>();
  const { blockId } = params;
  const month = /^\d{4}-\d{2}-01$/.test(params.month ?? '')
    ? (params.month as string)
    : monthStart(new Date());
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const add = useAddExpense(access?.apartmentId ?? '', blockId, month);
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  useTopBar({ title: 'Add expense', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!canDo(access, 'expenses')) {
    return <CenteredMessage error title="No access" body="Only block admins can add expenses." />;
  }

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <ExpenseForm
          month={month}
          defaults={{
            category: '',
            amount: '',
            date: defaultDeliveryDate(month, new Date()),
            note: '',
          }}
          submitting={add.isPending}
          serverError={serverError}
          uploadFailed={uploadFailed}
          onSubmit={async (input) => {
            setServerError(null);
            setUploadFailed(false);
            try {
              await add.mutateAsync(input);
              router.back();
            } catch (e) {
              setUploadFailed(e instanceof ReceiptUploadError);
              setServerError(e instanceof ReceiptUploadError ? e.message : userMessage(e));
            }
          }}
        />
      </DetailCard>
    </ScrollView>
  );
}
