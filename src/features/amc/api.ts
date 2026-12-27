import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { spendingKeys } from '@/features/expenses/api';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { AmcFormValues, MarkPaidValues } from './schemas';

export type AmcStatus = 'upcoming' | 'active' | 'ending_soon' | 'ended';

/** One contract with its status, computed by the database in India time. */
export type AmcRow = {
  id: string;
  block_id: string;
  amc_type: 'lift' | 'generator';
  vendor: string;
  start_date: string;
  end_date: string;
  amount_paise: number;
  note: string | null;
  paid_on: string | null;
  status: AmcStatus;
  days_left: number;
  is_superseded: boolean;
};

export type AmcReminder = {
  amc_id: string;
  amc_type: 'lift' | 'generator';
  vendor: string;
  end_date: string;
  days_left: number;
};

export const amcKeys = {
  block: (blockId: string) => ['amc', blockId] as const,
  list: (blockId: string) => ['amc', blockId, 'list'] as const,
  reminders: (blockId: string) => ['amc', blockId, 'reminders'] as const,
};

export function useAmcContracts(blockId: string | undefined) {
  return useQuery({
    queryKey: amcKeys.list(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(await supabase.rpc('list_amc_contracts', { p_block_id: blockId })) as AmcRow[],
  });
}

/** Contracts ending within 30 days without a renewal. Empty for anyone but the block's admins. */
export function useAmcReminders(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: amcKeys.reminders(blockId ?? ''),
    enabled: !!blockId && enabled,
    queryFn: async () =>
      throwIfError(await supabase.rpc('amc_reminders', { p_block_id: blockId })) as AmcReminder[],
  });
}

function amcParams(v: AmcFormValues) {
  return {
    p_amc_type: v.amcType,
    p_vendor: v.vendor.trim(),
    p_start_date: v.startDate.trim(),
    p_end_date: v.endDate.trim(),
    p_amount: v.amount.trim(),
    p_note: v.note.trim() === '' ? null : v.note.trim(),
  };
}

/** Any AMC change can move spending between months and change reminders. */
function useInvalidate(blockId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: amcKeys.block(blockId) }),
      queryClient.invalidateQueries({ queryKey: spendingKeys.block(blockId) }),
    ]);
}

export function useAddAmc(blockId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async (values: AmcFormValues) =>
      throwIfError(
        await supabase.rpc('add_amc', { p_block_id: blockId, ...amcParams(values) }),
      ) as string,
    onSettled: invalidate,
  });
}

export function useUpdateAmc(blockId: string, amcId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async (values: AmcFormValues) => {
      throwIfError(await supabase.rpc('update_amc', { p_amc_id: amcId, ...amcParams(values) }));
    },
    onSettled: invalidate,
  });
}

export function useMarkAmcPaid(blockId: string, amcId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async (v: MarkPaidValues) => {
      throwIfError(
        await supabase.rpc('mark_amc_paid', {
          p_amc_id: amcId,
          p_paid_on: v.paidOn.trim(),
          p_start_date: v.startDate.trim(),
          p_end_date: v.endDate.trim(),
        }),
      );
    },
    onSettled: invalidate,
  });
}

export function useMarkAmcUnpaid(blockId: string, amcId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async () => {
      throwIfError(await supabase.rpc('mark_amc_unpaid', { p_amc_id: amcId }));
    },
    onSettled: invalidate,
  });
}

export function useDeleteAmc(blockId: string, amcId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async () => {
      throwIfError(await supabase.rpc('delete_amc', { p_amc_id: amcId }));
    },
    onSettled: invalidate,
  });
}
