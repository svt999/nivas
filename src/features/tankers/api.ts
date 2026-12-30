import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import { shiftMonth } from './month';
import type { DeliveryFormValues } from './schemas';

export type DeliveryRow = {
  id: string;
  block_id: string;
  delivery_date: string;
  tanker_count: number;
  rate_paise: number;
  capacity_litres: number;
  vendor: string;
  note: string | null;
  /** Feature 014: who entered and who last changed it. */
  created_by?: string | null;
  updated_by?: string | null;
};

/** Calculated by the database from totals; whole paise / litres, averages rounded once there. */
export type MonthSummary = {
  total_tankers: number;
  total_cost_paise: number;
  total_litres: number;
  avg_rate_paise: number | null;
  cost_per_kl_paise: number | null;
};

export type Prefill = {
  rate_paise: number | null;
  capacity_litres: number;
  source: 'last_entry' | 'block_default';
};

export const tankerKeys = {
  all: ['tankers'] as const,
  block: (blockId: string) => ['tankers', blockId] as const,
  month: (blockId: string, month: string) => ['tankers', blockId, month] as const,
  summary: (blockId: string, month: string) => ['tankers', blockId, month, 'summary'] as const,
  prefill: (blockId: string) => ['tankers', blockId, 'prefill'] as const,
};

export function useDeliveries(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: tankerKeys.month(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('tanker_deliveries')
          .select(
            'id, block_id, delivery_date, tanker_count, rate_paise, capacity_litres, vendor, note, created_by, updated_by',
          )
          .eq('block_id', blockId as string)
          .gte('delivery_date', month)
          .lt('delivery_date', shiftMonth(month, 1))
          .order('delivery_date', { ascending: true })
          .order('created_at', { ascending: true }),
      ) as DeliveryRow[],
  });
}

export function useMonthSummary(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: tankerKeys.summary(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('tanker_month_summary', { p_block_id: blockId, p_month: month }),
      ) as MonthSummary[];
      return rows[0];
    },
  });
}

/** Rate and capacity to pre-fill: the block's last entry, else its defaults (admins only). */
export function usePrefill(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: tankerKeys.prefill(blockId ?? ''),
    enabled: !!blockId && enabled,
    gcTime: 0,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('tanker_prefill', { p_block_id: blockId }),
      ) as Prefill[];
      return rows[0] ?? null;
    },
  });
}

export function toAddParams(blockId: string, month: string, v: DeliveryFormValues) {
  return {
    p_block_id: blockId,
    p_month: month,
    p_delivery_date: v.date.trim(),
    p_tanker_count: Number(v.tankerCount),
    p_rate: v.rate.trim(),
    p_capacity_kl: v.capacityKl.trim(),
    p_vendor: v.vendor.trim(),
    p_note: v.note.trim() === '' ? null : v.note.trim(),
  };
}

export function useAddDelivery(blockId: string, month: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: DeliveryFormValues) =>
      throwIfError(
        await supabase.rpc('add_tanker_delivery', toAddParams(blockId, month, values)),
      ) as string,
    onSettled: () => queryClient.invalidateQueries({ queryKey: tankerKeys.block(blockId) }),
  });
}
