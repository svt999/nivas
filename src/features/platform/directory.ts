import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppError, throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import { platformKeys } from './api';
import type { AddUserValues, PlatformRole } from './schemas';

// ---------------------------------------------------------------------------
// Types (contracts/rpc.md, feature 012)
// ---------------------------------------------------------------------------
export type DirectoryApartment = {
  id: string;
  name: string;
  address: string | null;
  plan: 'free' | 'paid';
  status: 'active' | 'suspended';
  blocks: number;
  flats: number;
  users: number;
  admin_email: string | null;
  pending_admin_email: string | null;
};

export type UserRole = {
  membership_id: string;
  /** Tenants and secretaries are listed, but added in the apartment, not here. */
  role: PlatformRole | 'tenant' | 'secretary';
  block_id: string | null;
  block_name: string | null;
  flat_id: string | null;
  flat_number: string | null;
};

export type DirectoryUser = {
  user_id: string;
  email: string;
  name: string | null;
  mobile: string | null;
  last_sign_in_at: string | null;
  status: 'active' | 'invited' | 'deactivated';
  roles: UserRole[];
};

export type ApartmentDetail = {
  apartment: {
    id: string;
    name: string;
    address: string | null;
    plan: 'free' | 'paid';
    status: 'active' | 'suspended';
  };
  blocks: { id: string; name: string; flats: number }[];
  flats: {
    id: string;
    block_id: string;
    block_name: string;
    flat_number: string;
    owner_name: string;
  }[];
  users: DirectoryUser[];
  invitations: {
    id: string;
    kind: 'owner' | 'staff';
    email: string;
    role: PlatformRole;
    block_id: string | null;
    flat_id: string | null;
    expires_at: string;
  }[];
};

export type AuditEntry = {
  id: number;
  created_at: string;
  actor_email: string | null;
  acting: boolean;
  apartment_id: string | null;
  apartment_name: string | null;
  action: string;
  entity: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
};

export const AUDIT_PAGE = 50;

const keys = {
  apartments: (search: string) => [...platformKeys.all, 'directory', search] as const,
  detail: (id: string) => [...platformKeys.all, 'detail', id] as const,
  audit: (f: AuditFilters) => [...platformKeys.all, 'audit', f] as const,
};

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------
export function usePlatformApartments(search: string) {
  return useQuery({
    queryKey: keys.apartments(search),
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('platform_apartments', { p_search: search.trim() || null }),
      ) as DirectoryApartment[],
  });
}

export function useApartmentDetail(apartmentId: string | undefined) {
  return useQuery({
    queryKey: keys.detail(apartmentId ?? ''),
    enabled: !!apartmentId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('platform_apartment_detail', { p_apartment_id: apartmentId }),
      ) as ApartmentDetail,
  });
}

export type AuditFilters = { apartmentId: string; from: string; to: string };

export function useAuditLog(filters: AuditFilters) {
  return useInfiniteQuery({
    queryKey: keys.audit(filters),
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) =>
      throwIfError(
        await supabase.rpc('platform_audit', {
          p_apartment_id: filters.apartmentId || null,
          p_from: filters.from || null,
          p_to: filters.to || null,
          p_before_id: pageParam,
          p_limit: AUDIT_PAGE,
        }),
      ) as AuditEntry[],
    getNextPageParam: (last: AuditEntry[]) =>
      last.length < AUDIT_PAGE ? undefined : last[last.length - 1]?.id,
  });
}

// ---------------------------------------------------------------------------
// Edge Function (deactivate, reactivate, email change, invites)
// ---------------------------------------------------------------------------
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

export type UserAuthRequest =
  | { action: 'deactivate' | 'reactivate' | 'resend_invite'; userId: string }
  | { action: 'change_email'; userId: string; email: string }
  | { action: 'send_invite'; kind: 'owner' | 'staff'; invitationId: string };

export async function platformUserAuth(body: UserAuthRequest): Promise<void> {
  const { error } = await supabase.functions.invoke('platform-user-auth', { body });
  if (error) throw new AppError(await functionErrorBody(error));
}

// ---------------------------------------------------------------------------
// Mutations; each refreshes the apartment detail afterwards.
// ---------------------------------------------------------------------------
function useDetailMutation<V, R>(fn: (values: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

/** Creates the invitation, then emails it. Returns false when only the email failed. */
export function useAddUser(apartmentId: string) {
  return useDetailMutation(async (v: AddUserValues) => {
    const created = throwIfError(
      await supabase.rpc('platform_add_user', {
        p_apartment_id: apartmentId,
        p_role: v.role,
        p_block_id: v.role === 'block_admin' ? v.blockId : null,
        p_flat_id: v.role === 'owner' ? v.flatId : null,
        p_email: v.email,
      }),
    ) as { kind: 'owner' | 'staff'; invitation_id: string };
    try {
      await platformUserAuth({
        action: 'send_invite',
        kind: created.kind,
        invitationId: created.invitation_id,
      });
      return true;
    } catch {
      return false;
    }
  });
}

export function useUpdateUser(apartmentId: string) {
  return useDetailMutation(
    async (v: { user: DirectoryUser; name: string; mobile: string; email: string }) => {
      if (v.user.roles.some((r) => r.role === 'owner')) {
        throwIfError(
          await supabase.rpc('platform_update_user', {
            p_user_id: v.user.user_id,
            p_apartment_id: apartmentId,
            p_name: v.name,
            p_mobile: v.mobile || null,
          }),
        );
      }
      if (v.email !== v.user.email) {
        await platformUserAuth({ action: 'change_email', userId: v.user.user_id, email: v.email });
      }
    },
  );
}

export function useAddRole(apartmentId: string) {
  return useDetailMutation(
    async (v: {
      userId: string;
      role: PlatformRole;
      blockId: string | null;
      flatId: string | null;
    }) =>
      throwIfError(
        await supabase.rpc('platform_add_role', {
          p_user_id: v.userId,
          p_apartment_id: apartmentId,
          p_role: v.role,
          p_block_id: v.blockId,
          p_flat_id: v.flatId,
        }),
      ),
  );
}

export function useEndRole(apartmentId: string) {
  return useDetailMutation(async (membershipId: string) =>
    throwIfError(await supabase.rpc('platform_end_role', { p_membership_id: membershipId })),
  );
}

export function useMoveUser(apartmentId: string) {
  return useDetailMutation(async (v: { userId: string; fromFlatId: string; toFlatId: string }) =>
    throwIfError(
      await supabase.rpc('platform_move_user', {
        p_user_id: v.userId,
        p_from_flat_id: v.fromFlatId,
        p_to_flat_id: v.toFlatId,
      }),
    ),
  );
}

export function useReassignAdmin(apartmentId: string) {
  return useDetailMutation(
    async (v: { scope: 'block' | 'apartment'; scopeId: string; toUserId: string }) =>
      throwIfError(
        await supabase.rpc('platform_reassign_admin', {
          p_scope: v.scope,
          p_scope_id: v.scopeId,
          p_to_user_id: v.toUserId,
        }),
      ),
  );
}

export function useUserAuthAction(apartmentId: string) {
  return useDetailMutation((body: UserAuthRequest) => platformUserAuth(body));
}
