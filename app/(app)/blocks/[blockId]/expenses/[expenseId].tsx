import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView } from 'react-native';
import { Dialog, Portal, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { DialogButton } from '@/components/DialogButton';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { useTopBar } from '@/components/TopBarContext';
import {
  ReceiptUploadError,
  useDeleteExpense,
  useExpense,
  useSpendingHistory,
  useUpdateExpense,
  type ExpenseRow,
} from '@/features/expenses/api';
import { categoryIcon, categoryLabel } from '@/features/expenses/categories';
import { ExpenseForm } from '@/features/expenses/components/ExpenseForm';
import { receiptUrl } from '@/features/expenses/receipts';
import { canDo } from '@/features/scope/api';
import { useBlockAccess, useScope } from '@/features/scope/ScopeProvider';
import { lastEditor, useEnteredBy } from '@/features/secretary/useEnteredBy';
import { monthLabel } from '@/features/tankers/month';
import { userMessage } from '@/lib/errors';
import { formatPaise, paiseToRupeeInput } from '@/lib/format';
import { displayPerson } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

/** View an expense (everyone in the block) or edit and delete it (admins). */
export default function ExpenseScreen() {
  const { blockId, expenseId } = useLocalSearchParams<{ blockId: string; expenseId: string }>();
  const scope = useScope();
  const access = useBlockAccess(blockId);
  const expense = useExpense(access ? blockId : undefined, expenseId);
  const row = expense.data;
  const nameOf = useEnteredBy(access ? blockId : undefined, row ? [lastEditor(row)] : []);
  const enteredBy = row ? nameOf(lastEditor(row)) : null;
  const receipt = useQuery({
    queryKey: ['receipt-url', row?.receipt_path ?? ''],
    enabled: !!row?.receipt_path,
    staleTime: 5 * 60 * 1000,
    queryFn: () => receiptUrl(row?.receipt_path as string),
  });
  useTopBar({
    title: canDo(access, 'expenses') ? 'Edit expense' : 'Expense',
    month: row ? monthLabel(`${row.expense_date.slice(0, 7)}-01`) : undefined,
  });

  if (scope.loading || expense.isPending) return <CenteredMessage loading />;
  if (!access) {
    return (
      <CenteredMessage
        error
        title="No access"
        body="You don't have permission to see this expense."
      />
    );
  }
  if (expense.error) {
    return (
      <CenteredMessage error title="Couldn't load the expense" body={userMessage(expense.error)} />
    );
  }
  if (!row) return <CenteredMessage error title="Not found" body="This item no longer exists." />;

  return canDo(access, 'expenses') ? (
    <EditExpense
      blockId={blockId}
      canSeeHistory={access.isAdmin}
      enteredBy={enteredBy}
      apartmentId={access.apartmentId}
      row={row}
      receiptUri={receipt.data ?? null}
    />
  ) : (
    <ViewExpense row={row} receiptUri={receipt.data ?? null} enteredBy={enteredBy} />
  );
}

function ViewExpense({
  row,
  receiptUri,
  enteredBy,
}: {
  row: ExpenseRow;
  receiptUri: string | null;
  enteredBy: string | null;
}) {
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    preview: {
      width: t.tokens.size.receiptPreview,
      height: t.tokens.size.receiptPreview,
      borderRadius: t.tokens.radius.input,
    },
  }));
  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard>
        <IconRow
          icon={categoryIcon(row.category)}
          label={categoryLabel(row.category)}
          meta={row.expense_date}
          amount={formatPaise(row.amount_paise)}
        />
        {row.note ? <IconRow icon="note-text-outline" label={row.note} /> : null}
        {enteredBy ? (
          <IconRow icon="account-edit" label={`Entered by ${enteredBy}`} testID="entered-by" />
        ) : null}
      </DetailCard>
      {receiptUri ? (
        <DetailCard title="Receipt">
          <Image
            source={{ uri: receiptUri }}
            style={s.preview}
            resizeMode="contain"
            accessibilityLabel="Receipt photo"
            testID="receipt-view"
          />
        </DetailCard>
      ) : null}
    </ScrollView>
  );
}

function EditExpense({
  blockId,
  canSeeHistory,
  enteredBy,
  apartmentId,
  row,
  receiptUri,
}: {
  blockId: string;
  /** The change history is admin-only (feature 014: a secretary edits without it). */
  canSeeHistory: boolean;
  enteredBy: string | null;
  apartmentId: string;
  row: ExpenseRow;
  receiptUri: string | null;
}) {
  const router = useRouter();
  const month = `${row.expense_date.slice(0, 7)}-01`;
  const update = useUpdateExpense(apartmentId, blockId, row);
  const remove = useDeleteExpense(blockId);
  const history = useSpendingHistory(blockId, canSeeHistory);
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));
  const changes = (history.data ?? []).filter((h) => h.row_id === row.id);

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {enteredBy ? (
        <DetailCard>
          <IconRow icon="account-edit" label={`Entered by ${enteredBy}`} testID="entered-by" />
        </DetailCard>
      ) : null}
      <DetailCard>
        <ExpenseForm
          month={month}
          defaults={{
            category: row.category,
            amount: paiseToRupeeInput(row.amount_paise),
            date: row.expense_date,
            note: row.note ?? '',
          }}
          existingReceipt={row.receipt_path ? { path: row.receipt_path, url: receiptUri } : null}
          submitting={update.isPending}
          serverError={serverError}
          uploadFailed={uploadFailed}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            setServerError(null);
            setUploadFailed(false);
            try {
              await update.mutateAsync({ ...input, month });
              router.back();
            } catch (e) {
              setUploadFailed(e instanceof ReceiptUploadError);
              setServerError(e instanceof ReceiptUploadError ? e.message : userMessage(e));
            }
          }}
        />
      </DetailCard>
      <OutlinedButton icon="delete" onPress={() => setConfirmDelete(true)} testID="delete-expense">
        Delete expense
      </OutlinedButton>
      {changes.length > 0 ? (
        <DetailCard title="Changes">
          {changes.map((h) => (
            <IconRow
              key={h.id}
              icon="history"
              label={`${h.action === 'insert' ? 'Added' : h.action === 'update' ? 'Changed' : 'Deleted'} by ${displayPerson(h.actor_email, 'unknown')}`}
              meta={new Date(h.created_at).toLocaleString()}
            />
          ))}
        </DetailCard>
      ) : null}

      <Portal>
        <Dialog
          visible={confirmDelete}
          onDismiss={() => setConfirmDelete(false)}
          testID="delete-dialog"
        >
          <Dialog.Title>Delete this expense?</Dialog.Title>
          <Dialog.Content>
            <Text style={s.body}>
              {categoryLabel(row.category)} of {formatPaise(row.amount_paise)} on {row.expense_date}{' '}
              will be removed from {monthLabel(month)}. The change is kept in the history.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <DialogButton onPress={() => setConfirmDelete(false)}>Cancel</DialogButton>
            <DialogButton
              testID="confirm-delete"
              onPress={async () => {
                setConfirmDelete(false);
                setServerError(null);
                try {
                  await remove.mutateAsync(row);
                  router.back();
                } catch (e) {
                  setServerError(userMessage(e));
                }
              }}
            >
              Delete
            </DialogButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}
