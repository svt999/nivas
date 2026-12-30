import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** The super admin's open acting session (feature 012, research R1/R6), or null. */
export type ActingSession = {
  apartment_id: string;
  apartment_name: string;
  apartment_status: 'active' | 'suspended';
  apartment_plan: 'free' | 'paid';
  expires_at: string;
};

export const actingKey = (userId: string | null) => ['acting', userId] as const;

/** Never throws: a user without platform rights simply has no session. */
export async function fetchActingSession(): Promise<ActingSession | null> {
  try {
    const result = await supabase.rpc('my_acting_session');
    if (!result || result.error) return null;
    const rows = (result.data ?? []) as ActingSession[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export function useActingSession(userId: string | null) {
  return useQuery({
    queryKey: actingKey(userId),
    enabled: !!userId,
    queryFn: fetchActingSession,
  });
}

/** Refreshes memberships and the session so every screen switches scope at once. */
function useRefreshAccess() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['acting'] }),
      queryClient.invalidateQueries({ queryKey: ['memberships'] }),
    ]);
}

export function useStartActing() {
  const refresh = useRefreshAccess();
  return useMutation({
    mutationFn: async (apartmentId: string) =>
      throwIfError(await supabase.rpc('start_acting', { p_apartment_id: apartmentId })),
    onSettled: refresh,
  });
}

export function useStopActing() {
  const refresh = useRefreshAccess();
  return useMutation({
    mutationFn: async () => throwIfError(await supabase.rpc('stop_acting')),
    onSettled: refresh,
  });
}

/** Ends any session left open from an earlier sign-in (ignored for non-platform users). */
export async function stopActingQuietly(): Promise<void> {
  try {
    await supabase.rpc('stop_acting');
  } catch {
    // not a platform admin, or offline: nothing to end
  }
}

/** Logs one screen opened while acting (platform_log_view). Failures never block the screen. */
export async function logActingView(
  apartmentId: string,
  blockId: string | null,
  screen: string,
): Promise<void> {
  try {
    await supabase.rpc('platform_log_view', {
      p_apartment_id: apartmentId,
      p_block_id: blockId,
      p_screen: screen,
    });
  } catch {
    // logging is best effort on the client; writes are always logged by the database
  }
}

/** "/blocks/<id>/tanker/new" -> "tanker_new"; "/" -> "home". Matches the database format rule. */
export function screenName(pathname: string): string {
  const parts = pathname
    .split('/')
    .filter((p) => p && !/^[0-9a-f-]{36}$/i.test(p) && p !== 'blocks')
    .map((p) =>
      p
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, ''),
    )
    .filter(Boolean);
  const name = parts.join('_').replace(/^[^a-z]+/, '');
  return (name || 'home').slice(0, 48);
}
