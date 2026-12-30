import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import { removeReceipt, uploadReceipt, type PickedPhoto } from './receipts';
import type { ExpenseFormValues } from './schemas';

/** One line of a month's spending: an expense, or a paid AMC counted in its payment month. */
export type SpendingItem = {
  item_id: string;
  source: 'expense' | 'amc';
  category: string;
  item_date: string;
  amount_paise: number;
  note: string | null;
  vendor: string | null;
  receipt_path: string | null;
};

/** Calculated by the database; zero-filled, fixed order, month total repeated on every row. */
export type SpendingTotal = { category: string; total_paise: number; month_total_paise: number };

export type ExpenseRow = {
  id: string;
  block_id: string;
  apartment_id: string;
  category: string;
  amount_paise: number;
  expense_date: string;
  note: string | null;
  receipt_path: string | null;
  /** Feature 014: who entered and who last changed it. */
  created_by?: string | null;
  updated_by?: string | null;
};

export type HistoryRow = {
  id: number;
  table_name: string;
  row_id: string;
  action: 'insert' | 'update' | 'delete';
  created_at: string;
  actor_email: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
};

/** Raised when the photo could not be uploaded; nothing was saved, so the form can retry. */
export class ReceiptUploadError extends Error {
  constructor(readonly reason: unknown) {
    super("The receipt photo couldn't be uploaded. Try again, or save without the photo.");
    this.name = 'ReceiptUploadError';
  }
}

export const spendingKeys = {
  block: (blockId: string) => ['spending', blockId] as const,
  items: (blockId: string, month: string) => ['spending', blockId, month, 'items'] as const,
  totals: (blockId: string, month: string) => ['spending', blockId, month, 'totals'] as const,
  expense: (blockId: string, id: string) => ['spending', blockId, 'expense', id] as const,
  history: (blockId: string) => ['spending', blockId, 'history'] as const,
};

export function useSpendingItems(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: spendingKeys.items(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('block_month_spending_items', { p_block_id: blockId, p_month: month }),
      ) as SpendingItem[],
  });
}

export function useSpendingTotals(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: spendingKeys.totals(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('block_month_spending_totals', { p_block_id: blockId, p_month: month }),
      ) as SpendingTotal[],
  });
}

export function useExpense(blockId: string | undefined, expenseId: string | undefined) {
  return useQuery({
    queryKey: spendingKeys.expense(blockId ?? '', expenseId ?? ''),
    enabled: !!blockId && !!expenseId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('expenses')
          .select(
            'id, block_id, apartment_id, category, amount_paise, expense_date, note, receipt_path, created_by, updated_by',
          )
          .eq('id', expenseId as string)
          .maybeSingle(),
      ) as ExpenseRow | null,
  });
}

export function useSpendingHistory(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: spendingKeys.history(blockId ?? ''),
    enabled: !!blockId && enabled,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('spending_history', { p_block_id: blockId, p_limit: 100 }),
      ) as HistoryRow[],
  });
}

function fields(month: string, v: ExpenseFormValues, receiptPath: string | null) {
  return {
    p_month: month,
    p_category: v.category,
    p_amount: v.amount.trim(),
    p_expense_date: v.date.trim(),
    p_note: v.note.trim() === '' ? null : v.note.trim(),
    p_receipt_path: receiptPath,
  };
}

export type SaveExpenseInput = {
  values: ExpenseFormValues;
  /** A newly picked photo to upload, if any. */
  photo: PickedPhoto | null;
  /** The photo already stored for this expense (kept unless removed or replaced). */
  keptPath: string | null;
};

/** Uploads a new photo first; if the save then fails, the uploaded photo is removed again. */
async function withReceipt(
  apartmentId: string,
  blockId: string,
  input: SaveExpenseInput,
  save: (path: string | null) => Promise<void>,
) {
  let uploaded: string | null = null;
  if (input.photo) {
    try {
      uploaded = await uploadReceipt(input.photo, apartmentId, blockId);
    } catch (e) {
      throw new ReceiptUploadError(e);
    }
  }
  try {
    await save(uploaded ?? input.keptPath);
  } catch (e) {
    await removeReceipt(uploaded).catch(() => undefined);
    throw e;
  }
}

export function useAddExpense(apartmentId: string, blockId: string, month: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveExpenseInput) =>
      withReceipt(apartmentId, blockId, input, async (path) => {
        throwIfError(
          await supabase.rpc('add_expense', {
            p_block_id: blockId,
            ...fields(month, input.values, path),
          }),
        );
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: spendingKeys.block(blockId) }),
  });
}

export function useUpdateExpense(apartmentId: string, blockId: string, expense: ExpenseRow) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveExpenseInput & { month: string }) => {
      await withReceipt(apartmentId, blockId, input, async (path) => {
        throwIfError(
          await supabase.rpc('update_expense', {
            p_expense_id: expense.id,
            ...fields(input.month, input.values, path),
          }),
        );
      });
      // The old photo is only removed once the row no longer points at it.
      if (expense.receipt_path && expense.receipt_path !== (input.photo ? null : input.keptPath)) {
        await removeReceipt(expense.receipt_path).catch(() => undefined);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spendingKeys.block(blockId) }),
  });
}

export function useDeleteExpense(blockId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (expense: ExpenseRow) => {
      throwIfError(await supabase.rpc('delete_expense', { p_expense_id: expense.id }));
      await removeReceipt(expense.receipt_path).catch(() => undefined);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spendingKeys.block(blockId) }),
  });
}
