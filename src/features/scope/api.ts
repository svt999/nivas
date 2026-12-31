import { useQuery } from '@tanstack/react-query';

import { fetchActingSession } from '@/features/platform/acting';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type Role = 'apartment_admin' | 'block_admin' | 'owner' | 'secretary' | 'tenant';

/** Feature 014: the five tasks a block secretary can be given. */
export type SecretaryPermission = 'readings' | 'tankers' | 'expenses' | 'payments' | 'bills';
export type SecretaryPermissions = Record<SecretaryPermission, boolean>;
export type SecretaryAccess = { permissions: SecretaryPermissions; endsOn: string | null };
/** One row of my_secretary(). */
export type MySecretaryRow = {
  block_id: string;
  apartment_id: string;
  permissions: SecretaryPermissions;
  ends_on: string | null;
};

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
  /** Feature 017: flats in this block the user rents. A tenant is never an admin or secretary here. */
  rentedFlatIds: string[];
  /** Flat numbers matching rentedFlatIds. */
  rentedFlatNumbers: string[];
  /** Feature 014: the user's secretary access in this block, or null. Never makes them an admin. */
  secretary: SecretaryAccess | null;
  /** Feature 014: true while the secretary view is shown (set by applyView). */
  secretaryView?: boolean;
};

const ROLE_RANK: Record<Role, number> = {
  apartment_admin: 4,
  block_admin: 3,
  owner: 2,
  tenant: 1,
  secretary: 0,
};

/** The only roles that may use admin screens. Any role not listed here is never an admin. */
const ADMIN_ROLES: readonly Role[] = ['apartment_admin', 'block_admin'];

/** Feature 017: the flats a person sees as their own: those they own, then those they rent. */
export function ownFlatIds(option: ScopeOption): string[] {
  return [...option.ownedFlatIds, ...option.rentedFlatIds];
}

export function ownFlatNumbers(option: ScopeOption): string[] {
  return [...option.ownedFlatNumbers, ...option.rentedFlatNumbers];
}

/**
 * Turns memberships into selectable blocks (pure; unit-tested).
 * Block admins and owners get their memberships' blocks; apartment admins get every block of
 * their apartment (T021). A user with several roles in one block gets the strongest.
 * Feature 014: a secretary membership never counts as admin; the secretary rows (my_secretary)
 * are attached to the block as secretary.
 */
export function buildScopeOptions(
  memberships: MembershipRow[],
  apartmentBlocks: BlockRow[],
  secretaries: MySecretaryRow[] = [],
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
      rentedFlatIds: [],
      rentedFlatNumbers: [],
      secretary: null,
    };
    if (ROLE_RANK[role] > ROLE_RANK[next.role]) next.role = role;
    const ids = role === 'tenant' ? next.rentedFlatIds : next.ownedFlatIds;
    const numbers = role === 'tenant' ? next.rentedFlatNumbers : next.ownedFlatNumbers;
    if (flatId && !ids.includes(flatId)) {
      ids.push(flatId);
      if (flatNumber) numbers.push(flatNumber);
    }
    next.isApartmentAdmin = isApartmentAdmin;
    next.isAdmin = isApartmentAdmin || ADMIN_ROLES.includes(next.role);
    if (isApartmentAdmin) next.role = 'apartment_admin';
    byBlock.set(blockId, next);
  };

  for (const m of memberships) {
    if (m.role !== 'apartment_admin' && m.role !== 'secretary' && m.block_id) {
      const hasFlat = m.role === 'owner' || m.role === 'tenant';
      upsert(
        m.block_id,
        m.blocks?.name ?? '',
        m.apartment_id,
        m.role,
        hasFlat ? m.flat_id : null,
        hasFlat ? (m.flats?.flat_number ?? null) : null,
      );
    }
  }
  for (const b of apartmentBlocks) {
    if (apartmentAdminOf.has(b.apartment_id))
      upsert(b.id, b.name, b.apartment_id, 'apartment_admin', null);
  }

  for (const sec of secretaries) {
    const option = byBlock.get(sec.block_id);
    // A secretary is always an owner in the block, so the option exists; admins need no secretary view.
    if (option && !option.isAdmin) {
      option.secretary = { permissions: sec.permissions, endsOn: sec.ends_on };
    }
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

  // Feature 012: a super admin acting as an apartment's admin gets that apartment's blocks as
  // admin scopes. The database grants the same access (is_block_admin), so this only shapes UI.
  const acting = await fetchActingSession();
  const alreadyAdmin = memberships.some(
    (m) => m.apartment_id === acting?.apartment_id && m.role === 'apartment_admin',
  );
  if (acting && !alreadyAdmin) {
    memberships.push({
      id: `acting-${acting.apartment_id}`,
      role: 'apartment_admin',
      apartment_id: acting.apartment_id,
      block_id: null,
      flat_id: null,
      apartments: { name: acting.apartment_name, plan: acting.apartment_plan },
      blocks: null,
    });
  }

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

  const secretaries = memberships.some((m) => m.role === 'secretary')
    ? (throwIfError(await supabase.rpc('my_secretary')) as MySecretaryRow[])
    : [];

  return buildScopeOptions(memberships, blocks, secretaries);
}

export const membershipsKey = (userId: string | null) => ['memberships', userId] as const;

export function useMyScopeOptions(userId: string | null) {
  return useQuery({
    queryKey: membershipsKey(userId),
    queryFn: () => fetchScopeOptions(userId as string),
    enabled: !!userId,
  });
}

// ---------------------------------------------------------------------------
// Feature 013 US1: owner/admin view switch (app only; the database is unaffected).
// ---------------------------------------------------------------------------
/** 'admin', or the id of one of the user's own flats in the block. */
export type ScopeView = string;

/** True when the user can switch: admin rights or secretary access, and an owned flat in the block. */
export function canSwitchView(option: ScopeOption | null): boolean {
  return !!option && (option.isAdmin || !!option.secretary) && ownFlatIds(option).length > 0;
}

/**
 * "Admin" (or "Secretary", feature 014) plus "My flat" (one flat) or one entry per flat number.
 * The first choice keeps the value 'admin' so the stored default works for both.
 */
export function viewChoices(option: ScopeOption): { value: string; label: string }[] {
  const ids = ownFlatIds(option);
  const numbers = ownFlatNumbers(option);
  const flats = ids.map((id, i) => ({
    value: id,
    label: ids.length === 1 ? 'My flat' : (numbers[i] ?? 'My flat'),
  }));
  const first = option.isAdmin ? 'Admin' : 'Secretary';
  return [{ value: 'admin', label: first }, ...flats];
}

/** The option as the chosen view sees it: in a flat view the user is the owner or tenant of that flat. */
export function applyView(option: ScopeOption, view: ScopeView | undefined): ScopeOption {
  if (!canSwitchView(option)) return option;
  if (!view || view === 'admin') {
    return option.isAdmin ? option : { ...option, secretaryView: true };
  }
  const index = option.ownedFlatIds.indexOf(view);
  const rentedIndex = option.rentedFlatIds.indexOf(view);
  if (index < 0 && rentedIndex < 0)
    return option.isAdmin ? option : { ...option, secretaryView: true };
  return {
    ...option,
    role: index >= 0 ? 'owner' : 'tenant',
    isAdmin: false,
    isApartmentAdmin: false,
    secretary: null,
    secretaryView: false,
    ownedFlatIds: index >= 0 ? [view] : [],
    ownedFlatNumbers: index >= 0 ? [option.ownedFlatNumbers[index] ?? ''] : [],
    rentedFlatIds: index >= 0 ? [] : [view],
    rentedFlatNumbers: index >= 0 ? [] : [option.rentedFlatNumbers[rentedIndex] ?? ''],
  };
}

/**
 * Feature 014: may this user do the task in this block? Admins always; a secretary only with the
 * permission. The database checks the same rule (can_block_task); this only shapes the screens.
 */
export function canDo(option: ScopeOption | null, permission: SecretaryPermission): boolean {
  if (!option) return false;
  return option.isAdmin || !!option.secretary?.permissions[permission];
}
