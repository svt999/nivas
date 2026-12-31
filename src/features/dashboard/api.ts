import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { AdjustmentValues, StartingBalanceValues } from './schemas';

/** Every figure is calculated by the database in whole paise / litres (data-model.md). */
export type MonthSummary = {
  month: string;
  billed_paise: number;
  collected_paise: number;
  pending_paise: number;
  unpaid_flats: { flat_id: string; flat_number: string; due_paise: number; status: string }[];
  spent_by_category: { category: string; total_paise: number }[];
  spent_paise: number;
  tanker_count: number;
  avg_rate_paise: number | null;
  cost_per_kl_paise: number | null;
  delivered_litres: number;
  used_litres: number;
  water_difference_litres: number;
  water_difference_pct: number | null;
  adjustments_paise: number;
  balance_started: boolean;
  opening_paise: number | null;
  closing_paise: number | null;
  is_closed: boolean;
  closed_at: string | null;
  closed_by_email: string | null;
};

export type ClosePreview = {
  can_close: boolean;
  blocker: string | null;
  waiting_payments: number;
  out_of_date_bills: number;
  flats_without_reading: number;
  summary: MonthSummary;
};

export type Adjustment = {
  id: string;
  entry_month: string;
  amount_paise: number;
  reason: string;
  corrects_month: string | null;
  created_at: string;
  created_by_email: string | null;
};

export type StartingBalance = { start_month: string; opening_paise: number; updated_at: string };

export type ReportRow = {
  month: string;
  billed_paise: number;
  collected_paise: number;
  pending_paise: number;
  spent_paise: number;
  tanker_count: number;
  avg_rate_paise: number | null;
  cost_per_kl_paise: number | null;
  opening_paise: number | null;
  closing_paise: number | null;
  is_closed: boolean;
  can_export: boolean;
};

export const dashboardKeys = {
  block: (blockId: string) => ['dashboard', blockId] as const,
  summary: (blockId: string, month: string) => ['dashboard', blockId, 'summary', month] as const,
  preview: (blockId: string, month: string) => ['dashboard', blockId, 'preview', month] as const,
  trackingStartMonth: (blockId: string) =>
    ['dashboard', blockId, 'tracking-start-month'] as const,
  adjustments: (blockId: string, month: string) =>
    ['dashboard', blockId, 'adjustments', month] as const,
  start: (blockId: string) => ['dashboard', blockId, 'start'] as const,
  report: (blockId: string, from: string, to: string) =>
    ['dashboard', blockId, 'report', from, to] as const,
};

function useInvalidateBlock(blockId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: dashboardKeys.block(blockId) });
}

// ---------------------------------------------------------------- US1

export function useMonthSummary(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: dashboardKeys.summary(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('block_month_summary', { p_block_id: blockId, p_month: month }),
      ) as MonthSummary,
  });
}

// ---------------------------------------------------------------- US2

export function useStartingBalance(blockId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.start(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('block_starting_balance', { p_block_id: blockId }),
      ) as StartingBalance[] | null;
      return rows?.[0] ?? null;
    },
  });
}

export function useTrackingStartMonth(blockId: string | undefined) {
  return useQuery({
    queryKey: dashboardKeys.trackingStartMonth(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('block_tracking_start_month', { p_block_id: blockId }),
      ) as { tracking_start_month: string | null }[] | null;
      return rows?.[0]?.tracking_start_month ?? null;
    },
  });
}

export function useSetStartingBalance(blockId: string) {
  const invalidate = useInvalidateBlock(blockId);
  return useMutation({
    mutationFn: async (v: StartingBalanceValues) => {
      throwIfError(
        await supabase.rpc('set_starting_balance', {
          p_block_id: blockId,
          p_start_month: `${v.startMonth.trim()}-01`,
          p_amount: v.amount.trim(),
        }),
      );
    },
    onSettled: invalidate,
  });
}

// ---------------------------------------------------------------- US3

export function useClosePreview(blockId: string, month: string, enabled: boolean) {
  return useQuery({
    queryKey: dashboardKeys.preview(blockId, month),
    enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('close_month_preview', { p_block_id: blockId, p_month: month }),
      ) as ClosePreview[] | null;
      return rows?.[0] ?? null;
    },
  });
}

export function useCloseMonth(blockId: string) {
  const invalidate = useInvalidateBlock(blockId);
  return useMutation({
    mutationFn: async (month: string) => {
      throwIfError(await supabase.rpc('close_month', { p_block_id: blockId, p_month: month }));
    },
    onSettled: invalidate,
  });
}

// ---------------------------------------------------------------- US4

export function useAdjustments(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: dashboardKeys.adjustments(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('list_adjustments', { p_block_id: blockId, p_month: month }),
      ) as Adjustment[],
  });
}

const correctsMonth = (v: AdjustmentValues) =>
  v.correctsMonth.trim() === '' ? null : `${v.correctsMonth.trim()}-01`;

export function useSaveAdjustment(blockId: string, month: string) {
  const invalidate = useInvalidateBlock(blockId);
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: AdjustmentValues }) => {
      if (id) {
        throwIfError(
          await supabase.rpc('update_adjustment', {
            p_adjustment_id: id,
            p_amount: values.amount.trim(),
            p_reason: values.reason.trim(),
            p_corrects_month: correctsMonth(values),
          }),
        );
      } else {
        throwIfError(
          await supabase.rpc('add_adjustment', {
            p_block_id: blockId,
            p_entry_month: month,
            p_amount: values.amount.trim(),
            p_reason: values.reason.trim(),
            p_corrects_month: correctsMonth(values),
          }),
        );
      }
    },
    onSettled: invalidate,
  });
}

export function useDeleteAdjustment(blockId: string) {
  const invalidate = useInvalidateBlock(blockId);
  return useMutation({
    mutationFn: async (id: string) => {
      throwIfError(await supabase.rpc('delete_adjustment', { p_adjustment_id: id }));
    },
    onSettled: invalidate,
  });
}

// ---------------------------------------------------------------- US5

export function useMonthReport(blockId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: dashboardKeys.report(blockId ?? '', from, to),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('block_month_report', {
          p_block_id: blockId,
          p_from_month: from,
          p_to_month: to,
        }),
      ) as ReportRow[],
  });
}
