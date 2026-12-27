import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import { toSettingsParams, type SettingsFormValues } from './schemas';

/** Row of the effective_block_settings view (money in paise, capacity in litres). */
export type EffectiveBlockSettings = {
  apartment_id: string;
  block_id: string;
  fixed_maintenance_paise: number;
  tanker_capacity_litres: number;
  tanker_rate_paise: number | null;
  meter_digits: number;
  billing_day: number;
  fixed_maintenance_overridden: boolean;
  tanker_capacity_overridden: boolean;
  tanker_rate_overridden: boolean;
  meter_digits_overridden: boolean;
  billing_day_overridden: boolean;
};

export const settingsKeys = {
  all: ['settings'] as const,
  block: (blockId: string) => ['settings', 'block', blockId] as const,
  apartment: (apartmentId: string) => ['settings', 'apartment', apartmentId] as const,
};

/** Row of apartment_settings. */
export type ApartmentSettings = {
  apartment_id: string;
  fixed_maintenance_paise: number;
  tanker_capacity_litres: number;
  tanker_rate_paise: number | null;
  meter_digits: number;
  billing_day: number;
};

export function useApartmentSettings(apartmentId: string | undefined) {
  return useQuery({
    queryKey: settingsKeys.apartment(apartmentId ?? ''),
    enabled: !!apartmentId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('apartment_settings')
          .select(
            'apartment_id, fixed_maintenance_paise, tanker_capacity_litres, tanker_rate_paise, meter_digits, billing_day',
          )
          .eq('apartment_id', apartmentId as string)
          .maybeSingle(),
      ) as ApartmentSettings | null,
  });
}

/** Saves apartment defaults. Amounts are sent as strings and converted by the database. */
export function useSetApartmentSettings(apartmentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: SettingsFormValues) => {
      throwIfError(
        await supabase.rpc('set_apartment_settings', {
          p_apartment_id: apartmentId,
          ...toSettingsParams(values),
        }),
      );
    },
    // Every block's effective values may change.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

/** Replaces the block's overrides; '' fields go back to the apartment value. */
export function useSetBlockSettings(blockId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: SettingsFormValues) => {
      throwIfError(
        await supabase.rpc('set_block_settings', {
          p_block_id: blockId,
          ...toSettingsParams(values),
        }),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKeys.block(blockId) }),
  });
}

export function useEffectiveBlockSettings(blockId: string | undefined) {
  return useQuery({
    queryKey: settingsKeys.block(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('effective_block_settings')
          .select('*')
          .eq('block_id', blockId as string)
          .maybeSingle(),
      ) as EffectiveBlockSettings | null,
  });
}
