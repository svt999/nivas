import type { TileDef } from '@/components/navigation';
import type { SecretaryPermission, SecretaryPermissions } from '@/features/scope/api';

// Feature 014 (contracts/ui.md): one tile per permission, in this order.
export const PERMISSION_LABELS: Record<SecretaryPermission, string> = {
  readings: 'Enter meter readings',
  tankers: 'Add tanker entries',
  expenses: 'Add expenses',
  payments: 'Verify payments',
  bills: 'Generate bills',
};

export const PERMISSION_ORDER: SecretaryPermission[] = [
  'readings',
  'tankers',
  'expenses',
  'payments',
  'bills',
];

const TILES: Record<SecretaryPermission, TileDef> = {
  readings: {
    key: 'readings',
    label: 'Readings',
    icon: 'counter',
    href: (id) => `/blocks/${id}/billing`,
  },
  tankers: {
    key: 'tankers',
    label: 'Tankers',
    icon: 'truck',
    href: (id) => `/blocks/${id}/tankers`,
  },
  expenses: {
    key: 'expenses',
    label: 'Expenses',
    icon: 'cash-minus',
    href: (id) => `/blocks/${id}/expenses`,
  },
  payments: {
    key: 'payments',
    label: 'Verify',
    icon: 'check-decagram',
    href: (id) => `/blocks/${id}/payments`,
  },
  bills: { key: 'bills', label: 'Bills', icon: 'receipt', href: (id) => `/blocks/${id}/billing` },
};

/** Only the tiles the secretary is allowed (pure; unit-tested). */
export function secretaryTiles(permissions: SecretaryPermissions): TileDef[] {
  const tiles = PERMISSION_ORDER.filter((p) => permissions[p]).map((p) => TILES[p]);
  // Readings and bills open the same screen; show one tile when both are allowed.
  return permissions.readings ? tiles.filter((t) => t.key !== 'bills') : tiles;
}

/** "Enter meter readings, Add tanker entries" */
export function permissionSummary(permissions: SecretaryPermissions): string {
  return PERMISSION_ORDER.filter((p) => permissions[p])
    .map((p) => PERMISSION_LABELS[p])
    .join(', ');
}
