import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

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

/** Calls the send-owner-invite Edge Function (contracts/edge-function-send-owner-invite.md). */
export async function sendInvite(flatId: string): Promise<SendInviteResult> {
  const { data, error } = await supabase.functions.invoke<SendInviteResult>('send-owner-invite', {
    body: { flatId },
  });
  if (error) throw new AppError(await functionErrorBody(error));
  return data as SendInviteResult;
}

export function useSendInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendInvite,
    // Refresh status chips even when the email failed: the invitation row is kept.
    onSettled: () => queryClient.invalidateQueries({ queryKey: flatKeys.all }),
  });
}

/** Joins the signed-in user to every flat with a pending invitation for their email. */
export async function claimInvitations(): Promise<number> {
  const owner = throwIfError(await supabase.rpc('claim_owner_invitations')) as number;
  const staff = throwIfError(await supabase.rpc('claim_staff_invitations')) as number;
  return owner + staff;
}

/**
 * Runs claimInvitations() once per signed-in user (after sign-in and on session restore),
 * then refreshes memberships so newly joined flats appear.
 */
export function useClaimInvitations(userId: string | null) {
  const queryClient = useQueryClient();
  const claimedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || claimedFor.current === userId) return;
    claimedFor.current = userId;
    claimInvitations()
      .then((count) => {
        if (count > 0) return queryClient.invalidateQueries({ queryKey: ['memberships'] });
      })
      .catch(() => {
        // Not fatal: the user keeps any access they already have; the next sign-in retries.
        claimedFor.current = null;
      });
  }, [userId, queryClient]);
}
