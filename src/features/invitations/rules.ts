import type { ChipTone } from '@/components/StatusChip';
import type { InvitationStatus } from '@/features/flats/api';
import { normalizeMobile } from '@/features/flats/schemas';

/** Chip text and colour for each invitation status (screens.md). */
export const INVITATION_CHIP: Record<InvitationStatus, { label: string; tone: ChipTone }> = {
  not_invited: { label: 'Not invited', tone: 'neutral' },
  invited: { label: 'Invited', tone: 'warning' },
  joined: { label: 'Joined', tone: 'success' },
  invite_expired: { label: 'Invite expired', tone: 'warning' },
};

type Contact = { email: string | null | undefined; mobile: string | null | undefined };

function normEmail(value: string | null | undefined): string | null {
  const v = (value ?? '').trim().toLowerCase();
  return v === '' ? null : v;
}

function normMobile(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  if (v === '') return null;
  return normalizeMobile(v) ?? v;
}

/**
 * Mirrors the database rule (research R11): changing or clearing an existing email or mobile is an
 * owner replacement. Adding one where none existed, or editing only the name, is not.
 */
export function isOwnerReplacement(before: Contact, after: Contact): boolean {
  const oldEmail = normEmail(before.email);
  const oldMobile = normMobile(before.mobile);
  return (
    (oldEmail !== null && oldEmail !== normEmail(after.email)) ||
    (oldMobile !== null && oldMobile !== normMobile(after.mobile))
  );
}

/** The warning dialog is only needed when a joined owner would lose access. */
export function needsReplacementWarning(
  status: InvitationStatus | undefined,
  before: Contact,
  after: Contact,
): boolean {
  return status === 'joined' && isOwnerReplacement(before, after);
}
