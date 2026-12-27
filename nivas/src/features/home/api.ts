import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type OwnBillSummary = {
  billing_month: string;
  litres_used: number;
  water_charge_paise: number;
  fixed_maintenance_paise: number;
  total_paise: number;
};

export const homeKeys = {
  ownerName: (flatId: string) => ['home', 'owner-name', flatId] as const,
  latestBill: ['home', 'latest-bill'] as const,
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

/** The newest generated bill the owner can see (RLS limits it to their own flat). */
export function useLatestOwnBill(enabled = true) {
  return useQuery({
    queryKey: homeKeys.latestBill,
    enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase
          .from('bills')
          .select(
            'billing_month, litres_used, water_charge_paise, fixed_maintenance_paise, total_paise',
          )
          .order('billing_month', { ascending: false })
          .limit(1),
      ) as OwnBillSummary[];
      return rows[0] ?? null;
    },
  });
}
