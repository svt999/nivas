import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { compareFlatNumbers } from '@/features/flats/api';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { Handling } from './reading';

export type BillStatus = 'none' | 'current' | 'out_of_date';

/** One active flat for the month: previous reading, the saved reading (if any) and its bill status. */
export type SheetRow = {
  flat_id: string;
  flat_number: string;
  owner_name: string;
  digits: number;
  previous_reading: number;
  reading_id: string | null;
  current_reading: number | null;
  handling: Handling | null;
  new_start_reading: number | null;
  note: string | null;
  litres_used: number | null;
  warning_confirmed: boolean | null;
  photo_path: string | null;
  bill_status: BillStatus;
};

export type SaveArgs = {
  flatId: string;
  current: string;
  handling: Handling;
  newStart?: string;
  /** Replaced meter only: the old meter's last reading. */
  oldFinal?: string;
  note?: string;
  confirm?: boolean;
};

export type SaveResult = { saved: boolean; litres_used: number; warning: 'high' | 'low' | null };

export type BillRow = {
  id: string;
  flat_id: string;
  litres_used: number;
  fixed_maintenance_paise: number;
  water_charge_paise: number;
  total_paise: number;
  /** Feature 014: who last generated the bill. */
  generated_by?: string | null;
};

export type OwnBill = {
  flat_id: string;
  flat_number: string;
  previous_reading: number;
  current_reading: number;
  litres_used: number;
  /** Null for a tenant on a split bill; their total is then the water part only. */
  fixed_maintenance_paise: number | null;
  water_charge_paise: number;
  total_paise: number;
};

export type GenerateRow = {
  flat_id: string;
  flat_number: string;
  status: 'new' | 'changed' | 'unchanged';
  litres_used: number;
  old_water_paise: number | null;
  new_water_paise: number;
  old_total_paise: number | null;
  new_total_paise: number;
};

export const billingKeys = {
  all: ['billing'] as const,
  block: (blockId: string) => ['billing', blockId] as const,
  sheet: (blockId: string, month: string) => ['billing', blockId, month, 'sheet'] as const,
  bills: (blockId: string, month: string) => ['billing', blockId, month, 'bills'] as const,
  own: (month: string) => ['billing', 'own', month] as const,
};

export function useBillingSheet(blockId: string | undefined, month: string, enabled = true) {
  return useQuery({
    queryKey: billingKeys.sheet(blockId ?? '', month),
    enabled: !!blockId && enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('billing_sheet', { p_block_id: blockId, p_month: month }),
      ) as SheetRow[];
      return [...rows].sort(compareFlatNumbers);
    },
  });
}

export function useSaveReading(blockId: string, month: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: SaveArgs): Promise<SaveResult> => {
      const rows = throwIfError(
        await supabase.rpc('save_meter_reading', {
          p_flat_id: args.flatId,
          p_month: month,
          p_current_reading: Number(args.current),
          p_handling: args.handling,
          p_new_start_reading: args.newStart ? Number(args.newStart) : null,
          p_note: args.note?.trim() ? args.note.trim() : null,
          p_confirm: args.confirm ?? false,
          p_old_final_reading:
            args.handling === 'replaced' && args.oldFinal ? Number(args.oldFinal) : null,
        }),
      ) as SaveResult[];
      return rows[0] as SaveResult;
    },
    onSuccess: (result) => {
      if (result.saved)
        void queryClient.invalidateQueries({ queryKey: billingKeys.block(blockId) });
    },
  });
}

/** Stored bills for the month, for people who may see the whole block. */
export function useBills(blockId: string | undefined, month: string, enabled = true) {
  return useQuery({
    queryKey: billingKeys.bills(blockId ?? '', month),
    enabled: !!blockId && enabled,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('bills')
          .select(
            'id, flat_id, litres_used, fixed_maintenance_paise, water_charge_paise, total_paise, generated_by',
          )
          .eq('block_id', blockId as string)
          .eq('billing_month', month),
      ) as BillRow[],
  });
}

/** The caller's own bills for the month, as an owner or a tenant. */
export function useOwnBills(month: string, enabled = true) {
  return useQuery({
    queryKey: billingKeys.own(month),
    enabled,
    queryFn: async () =>
      throwIfError(await supabase.rpc('my_flat_bills', { p_month: month })) as OwnBill[],
  });
}

export function useGenerateBills(blockId: string, month: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      throwIfError(
        await supabase.rpc('generate_bills', { p_block_id: blockId, p_month: month }),
      ) as GenerateRow[],
    onSettled: () => queryClient.invalidateQueries({ queryKey: billingKeys.block(blockId) }),
  });
}
