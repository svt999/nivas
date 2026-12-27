import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type Role = 'apartment_admin' | 'block_admin' | 'owner';

export type MembershipRow = {
  id: string;
  role: Role;
  apartment_id: string;
  block_id: string | null;
  flat_id: string | null;
  apartments: { name: string; plan: 'free' | 'paid' } | null;
  blocks: { name: string } | null;
  flats?: { flat_number: string } | null;
};

export type BlockRow = { id: string; name: string; apartment_id: string };

/** One selectable block for the signed-in user, with their strongest role in it. */
export type ScopeOption = {
  blockId: string;
  blockName: string;
  apartmentId: string;
  apartmentName: string;
  apartmentPlan: 'free' | 'paid';
  role: Role;
  /** Apartment admin of this block's apartment (can edit apartment defaults). */
  isApartmentAdmin: boolean;
  /** Block admin or apartment admin: may change data in this block. */
  isAdmin: boolean;
  /** Flats in this block the user owns (owner memberships). */
  ownedFlatIds: string[];
  /** Flat numbers matching ownedFlatIds (for the scope switcher). */
  ownedFlatNumbers: string[];
};

const ROLE_RANK: Record<Role, number> = { apartment_admin: 3, block_admin: 2, owner: 1 };

/**
 * Turns memberships into selectable blocks (pure; unit-tested).
 * Block admins and owners get their memberships' blocks; apartment admins get every block of
 * their apartment (T021). A user with several roles in one block gets the strongest.
 */
export function buildScopeOptions(
  memberships: MembershipRow[],
  apartmentBlocks: BlockRow[],
): ScopeOption[] {
  const byBlock = new Map<string, ScopeOption>();
  const apartmentAdminOf = new Set(
    memberships.filter((m) => m.role === 'apartment_admin').map((m) => m.apartment_id),
  );
  const apartmentInfo = new Map(
    memberships.map((m) => [
      m.apartment_id,
      { name: m.apartments?.name ?? '', plan: m.apartments?.plan ?? 'free' },
    ]),
  );

  const upsert = (
    blockId: string,
    blockName: string,
    apartmentId: string,
    role: Role,
    flatId: string | null,
    flatNumber: string | null = null,
  ) => {
    const info = apartmentInfo.get(apartmentId) ?? { name: '', plan: 'free' as const };
    const existing = byBlock.get(blockId);
    const isApartmentAdmin = apartmentAdminOf.has(apartmentId);
    const next: ScopeOption = existing ?? {
      blockId,
      blockName,
      apartmentId,
      apartmentName: info.name,
      apartmentPlan: info.plan,
      role,
      isApartmentAdmin,
      isAdmin: false,
      ownedFlatIds: [],
      ownedFlatNumbers: [],
    };
    if (ROLE_RANK[role] > ROLE_RANK[next.role]) next.role = role;
    if (flatId && !next.ownedFlatIds.includes(flatId)) {
      next.ownedFlatIds.push(flatId);
      if (flatNumber) next.ownedFlatNumbers.push(flatNumber);
    }
    next.isApartmentAdmin = isApartmentAdmin;
    next.isAdmin = isApartmentAdmin || next.role !== 'owner';
    if (isApartmentAdmin) next.role = 'apartment_admin';
    byBlock.set(blockId, next);
  };

  for (const m of memberships) {
    if (m.role !== 'apartment_admin' && m.block_id) {
      const isOwner = m.role === 'owner';
      upsert(
        m.block_id,
        m.blocks?.name ?? '',
        m.apartment_id,
        m.role,
        isOwner ? m.flat_id : null,
        isOwner ? (m.flats?.flat_number ?? null) : null,
      );
    }
  }
  for (const b of apartmentBlocks) {
    if (apartmentAdminOf.has(b.apartment_id))
      upsert(b.id, b.name, b.apartment_id, 'apartment_admin', null);
  }

  return [...byBlock.values()].sort(
    (a, b) =>
      a.apartmentName.localeCompare(b.apartmentName) || a.blockName.localeCompare(b.blockName),
  );
}

/**
 * Explains a lost role after memberships are refreshed (pure; unit-tested), or null when the user
 * lost nothing. Used to tell the user why the screen changed (T076).
 */
export function describeLostAccess(previous: ScopeOption[], next: ScopeOption[]): string | null {
  for (const before of previous) {
    const after = next.find((o) => o.blockId === before.blockId);
    if (!after) return `You no longer have access to block ${before.blockName}.`;
    if (before.isAdmin && !after.isAdmin) {
      return `You are no longer the admin of block ${before.blockName}. You can still see it as an owner.`;
    }
  }
  return null;
}

export async function fetchScopeOptions(userId: string): Promise<ScopeOption[]> {
  const memberships = throwIfError(
    await supabase
      .from('memberships')
      .select(
        'id, role, apartment_id, block_id, flat_id, apartments(name, plan), blocks(name), flats(flat_number)',
      )
      .eq('user_id', userId)
      .is('ended_at', null),
  ) as unknown as MembershipRow[];

  const adminApartments = [
    ...new Set(memberships.filter((m) => m.role === 'apartment_admin').map((m) => m.apartment_id)),
  ];
  const blocks =
    adminApartments.length === 0
      ? []
      : (throwIfError(
          await supabase
            .from('blocks')
            .select('id, name, apartment_id')
            .in('apartment_id', adminApartments),
        ) as BlockRow[]);

  return buildScopeOptions(memberships, blocks);
}

export const membershipsKey = (userId: string | null) => ['memberships', userId] as const;

export function useMyScopeOptions(userId: string | null) {
  return useQuery({
    queryKey: membershipsKey(userId),
    queryFn: () => fetchScopeOptions(userId as string),
    enabled: !!userId,
  });
}
