import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { SecretaryPermissions } from '@/features/scope/api';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Feature 014, specs/014-block-secretary/contracts/rpc.md.
export type SecretaryCandidate = { user_id: string; name: string; flat_numbers: string[] };

export type BlockSecretary = {
  membership_id: string;
  user_id: string;
  name: string;
  flat_numbers: string[];
  permissions: SecretaryPermissions;
  ends_on: string | null;
  appointed_at: string;
};

export type SecretaryChoices = { permissions: SecretaryPermissions; endsOn: string | null };

export const secretaryKeys = {
  all: ['secretary'] as const,
  block: (blockId: string) => ['secretary', 'block', blockId] as const,
  candidates: (blockId: string) => ['secretary', 'candidates', blockId] as const,
};

export function useBlockSecretary(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: secretaryKeys.block(blockId ?? ''),
    enabled: enabled && !!blockId,
    queryFn: async () =>
      (throwIfError(await supabase.rpc('block_secretary', { p_block_id: blockId })) ??
        null) as BlockSecretary | null,
  });
}

export function useSecretaryCandidates(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: secretaryKeys.candidates(blockId ?? ''),
    enabled: enabled && !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('secretary_candidates', { p_block_id: blockId }),
      ) as SecretaryCandidate[],
  });
}

const permissionArgs = (p: SecretaryPermissions) => ({
  p_readings: p.readings,
  p_tankers: p.tankers,
  p_expenses: p.expenses,
  p_payments: p.payments,
  p_bills: p.bills,
});

function useInvalidate(blockId: string) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: secretaryKeys.block(blockId) }),
      client.invalidateQueries({ queryKey: secretaryKeys.candidates(blockId) }),
      client.invalidateQueries({ queryKey: ['notices'] }),
    ]);
}

export function useAppointSecretary(blockId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async ({ userId, ...choices }: SecretaryChoices & { userId: string }) =>
      throwIfError(
        await supabase.rpc('appoint_secretary', {
          p_block_id: blockId,
          p_user_id: userId,
          ...permissionArgs(choices.permissions),
          p_ends_on: choices.endsOn,
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateSecretary(blockId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async (choices: SecretaryChoices) =>
      throwIfError(
        await supabase.rpc('update_secretary', {
          p_block_id: blockId,
          ...permissionArgs(choices.permissions),
          p_ends_on: choices.endsOn,
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useRemoveSecretary(blockId: string) {
  const invalidate = useInvalidate(blockId);
  return useMutation({
    mutationFn: async () =>
      throwIfError(await supabase.rpc('remove_secretary', { p_block_id: blockId })),
    onSuccess: invalidate,
  });
}
