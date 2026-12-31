import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type OwnBillSummary = {
  billing_month: string;
  litres_used: number;
  water_charge_paise: number;
  /** Null for a tenant on a split bill, who sees the water part only. */
  fixed_maintenance_paise: number | null;
  total_paise: number;
};

export const homeKeys = {
  ownerName: (flatId: string) => ['home', 'owner-name', flatId] as const,
  latestBill: (blockId: string, flatId: string) =>
    ['home', 'latest-bill', blockId, flatId] as const,
};

/** The owner's name for their flat (block members may read flats). */
export function useOwnerName(flatId: string | undefined) {
  return useQuery({
    queryKey: homeKeys.ownerName(flatId ?? ''),
    enabled: !!flatId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase
          .from('flats')
          .select('owner_name')
          .eq('id', flatId as string)
          .limit(1),
      ) as { owner_name: string }[];
      return rows[0]?.owner_name ?? null;
    },
  });
}

/**
 * The newest bill the person may see for their flat, as an owner or a tenant. Read through functions
 * that leave out earlier residents' bills and the owner's part of a split bill.
 */
export function useLatestOwnBill(blockId: string, flatId: string | undefined) {
  return useQuery({
    queryKey: homeKeys.latestBill(blockId, flatId ?? ''),
    queryFn: async () => {
      const latest = throwIfError(
        await supabase.rpc('my_bill_payments', { p_block_id: blockId, p_month: null }),
      ) as { flat_id: string; billing_month: string }[];
      const bill = latest.find((b) => b.flat_id === flatId) ?? latest[0];
      if (!bill) return null;
      const rows = throwIfError(
        await supabase.rpc('my_flat_bills', { p_month: bill.billing_month }),
      ) as (Omit<OwnBillSummary, 'billing_month'> & { flat_id: string })[];
      const row = rows.find((r) => r.flat_id === bill.flat_id);
      return row ? { ...row, billing_month: bill.billing_month } : null;
    },
  });
}
