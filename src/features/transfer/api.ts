import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppError, throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Feature 013, contracts/rpc.md.
export type TransferScope = 'block' | 'apartment';

export type MyTransfer = {
  id: string;
  scope: TransferScope;
  apartment_id: string;
  block_id: string | null;
  scope_name: string;
  /** 'from': I sent it; 'to': I was asked; 'resend': my last request expired or was declined. */
  direction: 'from' | 'to' | 'resend';
  other_user_id: string;
  other_name: string;
  status: string;
  created_at: string;
  expires_at: string;
};

export type Candidate = { user_id: string; name: string; email: string; flats: string | null };

export type HistoryRow = {
  id: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired' | 'superseded';
  from_name: string;
  to_name: string;
  created_at: string;
  expires_at: string;
  ended_at: string | null;
  resent_from: string | null;
};

export const transferKeys = {
  all: ['transfer'] as const,
  mine: (userId: string | null) => ['transfer', 'mine', userId] as const,
  candidates: (scope: TransferScope, id: string) => ['transfer', 'candidates', scope, id] as const,
  history: (scope: TransferScope, id: string) => ['transfer', 'history', scope, id] as const,
};

/** Pending requests for the banner. Also settles expiry and creates due notices on the server. */
export function useMyTransfers(userId: string | null) {
  return useQuery({
    queryKey: transferKeys.mine(userId),
    enabled: !!userId,
    refetchOnWindowFocus: true,
    queryFn: async () => throwIfError(await supabase.rpc('my_admin_transfers')) as MyTransfer[],
  });
}

export function useCandidates(scope: TransferScope, scopeId: string, enabled = true) {
  return useQuery({
    queryKey: transferKeys.candidates(scope, scopeId),
    enabled: enabled && !!scopeId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('transfer_candidates', { p_scope: scope, p_scope_id: scopeId }),
      ) as Candidate[],
  });
}

export function useTransferHistory(scope: TransferScope, scopeId: string) {
  return useQuery({
    queryKey: transferKeys.history(scope, scopeId),
    enabled: !!scopeId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('admin_transfer_history', { p_scope: scope, p_scope_id: scopeId }),
      ) as HistoryRow[],
  });
}

/** Everything that depends on who the admin is. */
function useRefreshAll() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: transferKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['memberships'] }),
      queryClient.invalidateQueries({ queryKey: ['notices'] }),
    ]);
}

export function useRequestTransfer() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async (v: {
      scope: TransferScope;
      scopeId: string;
      toUserId: string;
      resentFrom?: string | null;
    }) =>
      throwIfError(
        await supabase.rpc('request_admin_transfer', {
          p_scope: v.scope,
          p_scope_id: v.scopeId,
          p_to_user: v.toUserId,
          p_resent_from: v.resentFrom ?? null,
        }),
      ),
    onSettled: refresh,
  });
}

/** Accept returns 'accepted' or a code when the request had to end instead. */
export function useAcceptTransfer() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async (id: string) => {
      const result = throwIfError(
        await supabase.rpc('accept_admin_transfer', { p_id: id }),
      ) as string;
      if (result !== 'accepted') throw new AppError({ message: result, code: 'P0001' });
    },
    onSettled: refresh,
  });
}

export function useDeclineTransfer() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async (id: string) =>
      throwIfError(await supabase.rpc('decline_admin_transfer', { p_id: id })),
    onSettled: refresh,
  });
}

export function useCancelTransfer() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: async (id: string) =>
      throwIfError(await supabase.rpc('cancel_admin_transfer', { p_id: id })),
    onSettled: refresh,
  });
}
