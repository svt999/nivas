import { formatPaise } from '@/lib/format';

import type { BillPayment, OverviewRow, PayerParty } from './api';

/** Feature 017: plain-language texts about who pays a bill. Amounts come from the database. */

const PART: Record<PayerParty, string> = { tenant: 'water', owner: 'maintenance' };

/** "Ravi (tenant)". */
export function partyText(party: PayerParty, name: string | null | undefined): string {
  return name ? `${name} (${party})` : party === 'tenant' ? 'Tenant' : 'Owner';
}

/** Caption of a person's own bill card. Only the owner has bill_total_paise on a split bill. */
export function billCaption(
  bill: Pick<BillPayment, 'payer' | 'party' | 'total_paise' | 'bill_total_paise'>,
): string {
  if (bill.payer !== 'split') return `Amount due · bill total ${formatPaise(bill.total_paise)}`;
  const part = `Your part: ${PART[bill.party]} ${formatPaise(bill.total_paise)}`;
  return bill.bill_total_paise === null
    ? part
    : `${part} · Whole bill ${formatPaise(bill.bill_total_paise)}`;
}

/** "Paid by tenant: Ravi" or "Paid by owner", for someone who does not pay this bill. */
export function paidByText(bill: Pick<BillPayment, 'payer' | 'payer_name'>): string {
  return bill.payer === 'tenant'
    ? `Paid by tenant${bill.payer_name ? `: ${bill.payer_name}` : ''}`
    : 'Paid by owner';
}

/** Parts that can take a cash payment now. */
export function cashParties(row: OverviewRow) {
  return row.parties.filter((p) => Number(p.due_paise) > 0 && p.status !== 'waiting');
}

/** The database checks the same rule and also refuses closed months. */
export function canChangePayer(row: OverviewRow): boolean {
  return (
    (row.tenancy_active || row.payer !== 'owner') &&
    !row.payments.some((p) => p.status === 'waiting' || p.status === 'verified')
  );
}
