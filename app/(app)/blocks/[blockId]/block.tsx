import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView } from 'react-native';

import { AppMessage } from '@/components/AppMessage';
import { CenteredMessage } from '@/components/CenteredMessage';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useTopBar } from '@/components/TopBarContext';
import { useAmcContracts } from '@/features/amc/api';
import { previousMonth } from '@/features/billing/reading';
import { useSpendingItems, type SpendingItem } from '@/features/expenses/api';
import { receiptUrl } from '@/features/expenses/receipts';
import { useOwnerBlockAccounts } from '@/features/owner/api';
import { BlockAccounts } from '@/features/owner/components/BlockAccounts';
import { TankerEntriesCard } from '@/features/owner/components/TankerEntriesCard';
import { useBlockAccess } from '@/features/scope/ScopeProvider';
import { useDeliveries } from '@/features/tankers/api';
import { MonthPicker } from '@/features/tankers/components/MonthPicker';
import { monthLabel, shiftMonth } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Block tab: the block's accounts for a month, read-only, for every member of the block. */
export default function BlockScreen() {
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const router = useRouter();
  const access = useBlockAccess(blockId);
  const [month, setMonth] = useState(() => previousMonth(new Date()));
  const id = access ? blockId : undefined;
  const accounts = useOwnerBlockAccounts(id, month);
  const deliveries = useDeliveries(id, month);
  const expenses = useSpendingItems(id, month);
  const contracts = useAmcContracts(id);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  useTopBar({ title: 'Block', month: monthLabel(month) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this block."
      />
    );
  }

  const openReceipt = async (item: SpendingItem) => {
    if (!item.receipt_path) return;
    setReceiptError(null);
    try {
      await Linking.openURL(await receiptUrl(item.receipt_path));
    } catch (e) {
      setReceiptError(userMessage(e));
    }
  };

  const error = accounts.error ?? deliveries.error ?? expenses.error ?? contracts.error;
  let body;
  if (error) {
    body = <CenteredMessage error title="Couldn't load the block" body={userMessage(error)} />;
  } else if (!accounts.data || !deliveries.data || !expenses.data || !contracts.data) {
    body = <CenteredMessage loading />;
  } else {
    body = (
      <>
        <BlockAccounts
          accounts={accounts.data}
          expenses={expenses.data}
          contracts={contracts.data}
          onReceipt={openReceipt}
        />
        <TankerEntriesCard accounts={accounts.data} deliveries={deliveries.data} />
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.content}>
      <MonthPicker
        month={month}
        onPrevious={() => setMonth(shiftMonth(month, -1))}
        onNext={() => setMonth(shiftMonth(month, 1))}
      />
      <OutlinedButton
        icon="table"
        onPress={() => router.push(`/blocks/${blockId}/register`)}
        testID="open-register"
      >
        Maintenance Register
      </OutlinedButton>
      <AppMessage type="error" text={receiptError} onClose={() => setReceiptError(null)} />
      {body}
    </ScrollView>
  );
}
