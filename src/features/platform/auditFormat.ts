// Pure helpers for the audit log screen (feature 012 US6); unit-tested.
import { formatDisplayDate } from '@/lib/dates';

const IST_OFFSET_MINUTES = 330;

/** "2026-12-28T05:00:00Z" -> "28 Dec 2026, 10:30" (India time). */
export function formatAuditTime(iso: string): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const ist = new Date(t.getTime() + IST_OFFSET_MINUTES * 60_000);
  const date = ist.toISOString().slice(0, 10);
  const time = ist.toISOString().slice(11, 16);
  return `${formatDisplayDate(date)}, ${time}`;
}

const ACTION_LABELS: Record<string, string> = {
  'view.apartments': 'Viewed the apartment list',
  'view.apartment': 'Opened the apartment',
  'acting.start': 'Started acting as admin',
  'acting.stop': 'Stopped acting as admin',
  'user.invited': 'Invited a user',
  'user.updated': 'Edited a user',
  'user.role_added': 'Added a role',
  'user.role_ended': 'Removed a role',
  'user.moved': 'Moved a user',
  'user.deactivated': 'Ended memberships',
  'user.sign_in_blocked': 'Deactivated sign-in',
  'user.reactivated': 'Reactivated sign-in',
  'user.email_changed': 'Changed email',
  'user.invite_sent': 'Sent an invitation',
  'user.invite_resent': 'Resent an invitation',
  'admin.reassigned': 'Reassigned the admin',
  'support.grant': 'Support access granted (old feature)',
  'support.granted': 'Support access granted (old feature)',
  'support.used': 'Support access used (old feature)',
  'support.revoked': 'Support access revoked (old feature)',
};

const OPS: Record<string, string> = { insert: 'Added', update: 'Changed', delete: 'Deleted' };

/** Plain-language action: known names, "view.<screen>", or "<table>.<insert|update|delete>". */
export function describeAction(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const [head = '', tail] = action.split('.', 2);
  if (head === 'view' && tail) return `Viewed ${tail.replace(/_/g, ' ')}`;
  if (tail && OPS[tail]) return `${OPS[tail]} ${head.replace(/_/g, ' ')}`;
  return action;
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '–';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** One line per changed field: "status: active → suspended". */
export function describeChanges(
  oldValues: Record<string, unknown> | null,
  newValues: Record<string, unknown> | null,
): string[] {
  const keys = [...new Set([...Object.keys(oldValues ?? {}), ...Object.keys(newValues ?? {})])];
  return keys.map((k) => {
    const before = oldValues && k in oldValues ? show(oldValues[k]) : null;
    const after = newValues && k in newValues ? show(newValues[k]) : null;
    if (before === null) return `${k}: ${after}`;
    if (after === null) return `${k}: ${before} → removed`;
    return `${k}: ${before} → ${after}`;
  });
}
