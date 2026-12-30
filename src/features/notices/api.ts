import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** In-app notices for the signed-in user (feature 013, user_notices). */
export type Notice = {
  id: string;
  apartment_id: string;
  block_id: string | null;
  kind: string;
  title: string;
  body: string;
  created_at: string;
};

export const noticeKeys = { mine: (userId: string | null) => ['notices', userId] as const };

export function useMyNotices(userId: string | null) {
  return useQuery({
    queryKey: noticeKeys.mine(userId),
    enabled: !!userId,
    queryFn: async () => throwIfError(await supabase.rpc('my_notices')) as Notice[],
  });
}

export function useDismissNotice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      throwIfError(await supabase.rpc('dismiss_notice', { p_id: id })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notices'] }),
  });
}

/** Feature 014: dismiss every open notice at once (busy admins get one per secretary change). */
export function useDismissAllNotices() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => throwIfError(await supabase.rpc('dismiss_notices')) as number,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notices'] }),
  });
}
