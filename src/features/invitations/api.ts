import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useMessages } from '@/components/MessageProvider';
import { flatKeys } from '@/features/flats/api';
import { AppError, throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type SendInviteResult = { status: 'invited'; expiresAt: string };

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

/** Calls an invitation Edge Function; owner and tenant invitations share the same replies. */
export async function invokeInvite(
  name: 'send-owner-invite' | 'send-tenant-invite',
  flatId: string,
): Promise<SendInviteResult> {
  const { data, error } = await supabase.functions.invoke<SendInviteResult>(name, {
    body: { flatId },
  });
  if (error) throw new AppError(await functionErrorBody(error));
  return data as SendInviteResult;
}

export const sendInvite = (flatId: string) => invokeInvite('send-owner-invite', flatId);

export function useSendInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendInvite,
    // Refresh status chips even when the email failed: the invitation row is kept.
    onSettled: () => queryClient.invalidateQueries({ queryKey: flatKeys.all }),
  });
}

type BlockedFlat = { flat_number: string; block_name: string };

/**
 * Joins the signed-in user to every flat with a pending invitation for their email. Tenant
 * invitations that cannot be accepted because of an admin or secretary role are returned.
 */
export async function claimInvitations(): Promise<{ joined: number; blocked: BlockedFlat[] }> {
  const owner = throwIfError(await supabase.rpc('claim_owner_invitations')) as number;
  const staff = throwIfError(await supabase.rpc('claim_staff_invitations')) as number;
  const tenant = throwIfError(await supabase.rpc('claim_tenant_invitations')) as {
    joined: number;
    blocked: BlockedFlat[];
  }[];
  return {
    joined: owner + staff + (tenant[0]?.joined ?? 0),
    blocked: tenant[0]?.blocked ?? [],
  };
}

/**
 * Runs claimInvitations() once per signed-in user (after sign-in and on session restore),
 * then refreshes memberships so newly joined flats appear.
 */
export function useClaimInvitations(userId: string | null) {
  const queryClient = useQueryClient();
  const { show } = useMessages();
  const claimedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || claimedFor.current === userId) return;
    claimedFor.current = userId;
    claimInvitations()
      .then(({ joined, blocked }) => {
        for (const flat of blocked) {
          show({
            type: 'warning',
            text: `You can't join flat ${flat.flat_number} as a tenant because you are an admin or secretary in block ${flat.block_name}. Hand over that role, then sign in again.`,
          });
        }
        if (joined > 0) return queryClient.invalidateQueries({ queryKey: ['memberships'] });
      })
      .catch(() => {
        // Not fatal: the user keeps any access they already have; the next sign-in retries.
        claimedFor.current = null;
      });
  }, [userId, queryClient, show]);
}
