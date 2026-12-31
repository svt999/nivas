import { formatKl, formatPaise } from '@/lib/format';

export type AuditEntry = {
  id: number;
  table_name: string;
  action: 'insert' | 'update' | 'delete';
  created_at: string;
  actor_email: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
};

const LABELS: Record<string, string> = {
  flat_number: 'Flat number',
  owner_name: 'Owner name',
  email: 'Owner email',
  mobile: 'Owner mobile',
  is_active: 'Active',
  fixed_maintenance_paise: 'Fixed maintenance',
  tanker_capacity_litres: 'Tanker capacity',
  tanker_rate_paise: 'Tanker rate',
  meter_digits: 'Meter digits',
  billing_day: 'Billing day',
  digits: 'Meter digits',
  starting_reading: 'Starting reading',
  tenant_name: 'Tenant name',
  payer_setting: 'Who pays',
  ended_at: 'Tenancy ended',
  admin_transfer_pending: 'Admin role waiting for new owner',
};

/** Labels that differ for one table. */
const TABLE_LABELS: Record<string, Record<string, string>> = {
  tenancies: { email: 'Tenant email', mobile: 'Tenant mobile' },
};

const PAYER_VALUES: Record<string, string> = {
  tenant: 'tenant pays all',
  owner: 'owner pays all',
  split: 'split',
};

const HIDDEN = new Set([
  'id',
  'flat_id',
  'apartment_id',
  'block_id',
  'created_at',
  'updated_at',
  'user_id',
  'ended_by',
]);

const TABLES: Record<string, string> = {
  flats: 'Flat',
  flat_owner_contacts: 'Owner contact',
  meters: 'Meter',
  tenancies: 'Tenancy',
  apartment_settings: 'Apartment settings',
  block_settings: 'Block settings',
};

/** One value as plain text (paise and litres formatted; empty = "not set" / "apartment value"). */
export function formatAuditValue(field: string, value: unknown, table: string): string {
  if (value === null || value === undefined || value === '') {
    return table === 'block_settings' ? 'apartment value' : 'not set';
  }
  if (field.endsWith('_paise')) return formatPaise(String(value));
  if (field.endsWith('_litres')) return formatKl(String(value));
  if (field === 'payer_setting') return PAYER_VALUES[String(value)] ?? String(value);
  if (field === 'ended_at') return formatWhen(String(value));
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
}

/** Lines such as "Owner name: Ravi → Ravi Kumar" for one audit entry. */
export function describeAuditEntry(entry: AuditEntry): { title: string; changes: string[] } {
  const what = TABLES[entry.table_name] ?? entry.table_name;
  if (entry.action === 'insert') return { title: `${what} created`, changes: [] };
  if (entry.action === 'delete') return { title: `${what} deleted`, changes: [] };

  const before = entry.old_values ?? {};
  const after = entry.new_values ?? {};
  const changes = Object.keys(after)
    .filter((field) => !HIDDEN.has(field))
    .map((field) => {
      const label = TABLE_LABELS[entry.table_name]?.[field] ?? LABELS[field] ?? field;
      const from = formatAuditValue(field, before[field], entry.table_name);
      const to = formatAuditValue(field, after[field], entry.table_name);
      return `${label}: ${from} → ${to}`;
    });
  return { title: `${what} changed`, changes };
}

/** "24 Dec 2026, 14:05" in the user's locale and time zone. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString(
    'en-IN',
    { hour: '2-digit', minute: '2-digit', hour12: false },
  )}`;
}
