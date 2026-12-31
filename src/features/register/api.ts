import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { RegisterPeriod } from './period';

/** One flat for the period (data-model.md RegisterRow). Never has phone, email or user ids. */
export type RegisterRow = {
  flat_id: string;
  flat_number: string;
  owner_name: string | null;
  previous_reading: number;
  current_reading: number;
  litres: number;
  water_charge_paise: number;
  fixed_maintenance_paise: number;
  total_paise: number;
  months_billed: number;
  meter_replaced: boolean;
  /** Only filled when the caller may see it (own flat, or admin / payments secretary). */
  status: string | null;
  due_paise: number | null;
  /** Feature 017: the tenant in the last billed month, for a rented flat. */
  tenant_name: string | null;
};

export async function fetchRegister(blockId: string, p: RegisterPeriod): Promise<RegisterRow[]> {
  const data = throwIfError(
    await supabase.rpc('block_register', { p_block_id: blockId, p_from: p.from, p_to: p.to }),
  );
  return (data ?? []) as RegisterRow[];
}

export function useRegister(blockId: string, p: RegisterPeriod, enabled = true) {
  return useQuery({
    queryKey: ['register', blockId, p.from, p.to],
    queryFn: () => fetchRegister(blockId, p),
    enabled: enabled && !!blockId,
  });
}
