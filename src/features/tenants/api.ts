import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { InvitationStatus } from '@/features/flats/api';
import { invokeInvite } from '@/features/invitations/api';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import { toTenantParams, type PayerSetting, type TenantFormValues } from './schemas';

/** The active tenancy of a flat, for its owner and admins (flat_tenancy). */
export type FlatTenancy = {
  tenancy_id: string;
  tenant_name: string;
  email: string | null;
  mobile: string | null;
  payer_setting: PayerSetting;
  started_at: string;
  invitation_status: InvitationStatus;
  invitation_expires_at: string | null;
  unpaid_paise: number;
};

export const tenantKeys = {
  all: ['tenancy'] as const,
  flat: (flatId: string) => ['tenancy', flatId] as const,
};

export function useFlatTenancy(flatId: string, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.flat(flatId),
    enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('flat_tenancy', { p_flat_id: flatId }),
      ) as FlatTenancy[];
      return rows[0] ?? null;
    },
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['audit'] }),
    ]);
}

/** Saves the tenant: starts a tenancy, or updates the active one. */
export function useSaveTenant(flatId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (input: { tenancyId: string | null; values: TenantFormValues }) => {
      const params = toTenantParams(input.values);
      throwIfError(
        input.tenancyId
          ? await supabase.rpc('update_tenancy', { p_tenancy_id: input.tenancyId, ...params })
          : await supabase.rpc('start_tenancy', { p_flat_id: flatId, ...params }),
      );
    },
    onSuccess: refresh,
  });
}

/** Emails the active tenant an invitation. The tenant stays saved when the email fails. */
export function useInviteTenant(flatId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => invokeInvite('send-tenant-invite', flatId),
    onSettled: refresh,
  });
}

export function useEndTenancy() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (tenancyId: string) => {
      throwIfError(await supabase.rpc('end_tenancy', { p_tenancy_id: tenancyId }));
    },
    onSuccess: refresh,
  });
}
