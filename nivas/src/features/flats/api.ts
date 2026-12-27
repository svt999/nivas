import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import {
  toCreateFlatParams,
  toMeterParams,
  toOwnerParams,
  type FlatFormValues,
  type FlatOwnerValues,
  type MeterValues,
} from './schemas';

/** What every block member may see (no contact details). */
export type FlatRow = {
  id: string;
  block_id: string;
  flat_number: string;
  owner_name: string;
  is_active: boolean;
};

export type InvitationStatus = 'not_invited' | 'invited' | 'joined' | 'invite_expired';

/** Admin-only view row (flat_admin_list). Invitation/admin fields arrive with US2/US6 migrations. */
export type FlatAdminRow = FlatRow & {
  apartment_id: string;
  email: string | null;
  mobile: string | null;
  meter_digits: number | null;
  starting_reading: number | null;
  meter_locked: boolean;
  invitation_status?: InvitationStatus;
  invitation_expires_at?: string | null;
  owner_is_block_admin?: boolean;
  admin_transfer_pending?: boolean;
};

export const flatKeys = {
  all: ['flats'] as const,
  block: (blockId: string) => ['flats', blockId] as const,
  adminList: (blockId: string) => ['flats', blockId, 'admin'] as const,
  flat: (flatId: string) => ['flats', 'one', flatId] as const,
};

/** Natural order: A-2 before A-10. */
export function compareFlatNumbers(a: { flat_number: string }, b: { flat_number: string }): number {
  return a.flat_number.localeCompare(b.flat_number, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function useFlats(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: flatKeys.block(blockId ?? ''),
    enabled: !!blockId && enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase
          .from('flats')
          .select('id, block_id, flat_number, owner_name, is_active')
          .eq('block_id', blockId as string),
      ) as FlatRow[];
      return [...rows].sort(compareFlatNumbers);
    },
  });
}

export function useFlatAdminList(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: flatKeys.adminList(blockId ?? ''),
    enabled: !!blockId && enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase
          .from('flat_admin_list')
          .select('*')
          .eq('block_id', blockId as string),
      ) as FlatAdminRow[];
      return [...rows].sort(compareFlatNumbers);
    },
  });
}

export function useFlatAdmin(flatId: string | undefined) {
  return useQuery({
    queryKey: flatKeys.flat(flatId ?? ''),
    enabled: !!flatId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('flat_admin_list')
          .select('*')
          .eq('id', flatId as string)
          .maybeSingle(),
      ) as FlatAdminRow | null,
  });
}

function useInvalidateFlats() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: flatKeys.all });
}

export function useCreateFlat(blockId: string) {
  const invalidate = useInvalidateFlats();
  return useMutation({
    mutationFn: async (values: FlatFormValues) =>
      throwIfError(
        await supabase.rpc('create_flat', toCreateFlatParams(blockId, values)),
      ) as string,
    onSuccess: invalidate,
  });
}

export function useUpdateFlat(flatId: string) {
  const invalidate = useInvalidateFlats();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: FlatOwnerValues) => {
      throwIfError(
        await supabase.rpc('update_flat', { p_flat_id: flatId, ...toOwnerParams(values) }),
      );
    },
    onSuccess: async () => {
      await invalidate();
      // An owner replacement can end someone's membership.
      await queryClient.invalidateQueries({ queryKey: ['memberships'] });
    },
  });
}

/** Corrects an unlocked meter's digits and starting reading (US5). */
export function useUpdateFlatMeter(flatId: string) {
  const invalidate = useInvalidateFlats();
  return useMutation({
    mutationFn: async (values: MeterValues) => {
      const { p_meter_digits, p_starting_reading } = toMeterParams(values);
      throwIfError(
        await supabase.rpc('update_flat_meter', {
          p_flat_id: flatId,
          p_digits: p_meter_digits,
          p_starting_reading,
        }),
      );
    },
    onSuccess: invalidate,
  });
}

/** Makes the flat's joined owner the block admin (US6). */
export function useTransferBlockAdmin(flatId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      throwIfError(await supabase.rpc('transfer_block_admin', { p_flat_id: flatId }));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: flatKeys.all });
      // The caller may have just handed away their own admin role.
      await queryClient.invalidateQueries({ queryKey: ['memberships'] });
    },
  });
}

export function useSetFlatActive(flatId: string) {
  const invalidate = useInvalidateFlats();
  return useMutation({
    mutationFn: async (active: boolean) => {
      throwIfError(await supabase.rpc('set_flat_active', { p_flat_id: flatId, p_active: active }));
    },
    onSuccess: invalidate,
  });
}

export function useDeleteFlat(flatId: string) {
  const invalidate = useInvalidateFlats();
  return useMutation({
    mutationFn: async () => {
      throwIfError(await supabase.rpc('delete_flat', { p_flat_id: flatId }));
    },
    onSuccess: invalidate,
  });
}
