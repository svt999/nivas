import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppError, throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { ApartmentFormValues } from './schemas';

export const platformKeys = { all: ['platform'] as const };

/** Reads `{ error: "CODE" }` from a non-2xx Edge Function response. */
async function functionErrorBody(error: unknown): Promise<unknown> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof (context as Response).json === 'function') {
    try {
      return await (context as Response).clone().json();
    } catch {
      return error;
    }
  }
  return error;
}

/** Emails the apartment-admin invitation (contracts/edge-functions.md). */
export async function sendStaffInvite(invitationId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('send-staff-invite', {
    body: { invitationId },
  });
  if (error) throw new AppError(await functionErrorBody(error));
}

/** The invitation is saved first; the admin can claim it by signing in even if the email fails. */
export async function assignApartmentAdmin(
  apartmentId: string,
  email: string,
): Promise<{ invitationId: string; emailSent: boolean }> {
  const invitationId = throwIfError(
    await supabase.rpc('assign_apartment_admin', { p_apartment_id: apartmentId, p_email: email }),
  ) as string;
  try {
    await sendStaffInvite(invitationId);
    return { invitationId, emailSent: true };
  } catch {
    return { invitationId, emailSent: false };
  }
}

/** Creates the apartment, then (when an email is given) invites its admin. */
export async function createApartment(values: ApartmentFormValues): Promise<string> {
  const apartmentId = throwIfError(
    await supabase.rpc('create_apartment', { p_name: values.name, p_address: values.address }),
  ) as string;
  if (values.adminEmail) await assignApartmentAdmin(apartmentId, values.adminEmail);
  return apartmentId;
}

export function useCreateApartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createApartment,
    onSettled: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

export function useAssignApartmentAdmin(apartmentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => assignApartmentAdmin(apartmentId, email),
    onSettled: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

export type PlatformOverview = {
  apartments: number;
  blocks: number;
  flats: number;
  active_users: number;
};

export type ApartmentRow = {
  id: string;
  name: string;
  address: string | null;
  status: 'active' | 'suspended';
  plan: 'free' | 'paid';
  admin_email: string | null;
  pending_admin_email: string | null;
};

/** True when the signed-in user is in platform_admins (a user can read only their own row). */
export function useIsPlatformAdmin(enabled = true) {
  return useQuery({
    queryKey: [...platformKeys.all, 'is-admin'],
    enabled,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.from('platform_admins').select('user_id').limit(1),
      ) as { user_id: string }[];
      return rows.length > 0;
    },
  });
}

export function usePlatformOverview(enabled = true) {
  return useQuery({
    queryKey: [...platformKeys.all, 'overview'],
    enabled,
    queryFn: async () => {
      const rows = throwIfError(await supabase.rpc('platform_overview')) as PlatformOverview[];
      return rows[0] ?? null;
    },
  });
}

export function useApartmentList(enabled = true) {
  return useQuery({
    queryKey: [...platformKeys.all, 'apartments'],
    enabled,
    queryFn: async () => throwIfError(await supabase.rpc('list_apartments')) as ApartmentRow[],
  });
}

export function useSetApartmentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      apartmentId,
      status,
    }: {
      apartmentId: string;
      status: 'active' | 'suspended';
    }) =>
      throwIfError(
        await supabase.rpc('set_apartment_status', {
          p_apartment_id: apartmentId,
          p_status: status,
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}
