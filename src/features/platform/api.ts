import { useMutation, useQueryClient } from '@tanstack/react-query';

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

export async function assignApartmentAdmin(apartmentId: string, email: string): Promise<string> {
  const invitationId = throwIfError(
    await supabase.rpc('assign_apartment_admin', { p_apartment_id: apartmentId, p_email: email }),
  ) as string;
  await sendStaffInvite(invitationId);
  return invitationId;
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
