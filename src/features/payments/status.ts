import type { ChipTone } from '@/components/StatusChip';
import { formatPaise } from '@/lib/format';

/** Bill payment status as calculated by the database (data-model.md § Bill payment status). */
export type BillStatus = 'unpaid' | 'waiting' | 'partly_paid' | 'paid' | 'rejected';
export type PaymentStatus = 'waiting' | 'verified' | 'rejected';

/** Chip text always carries words, never colour alone (screens.md). */
export function billStatusLabel(
  status: BillStatus,
  duePaise: number | string,
  paidByCash = false,
): string {
  switch (status) {
    case 'paid':
      return paidByCash ? 'Paid (cash)' : 'Paid';
    case 'waiting':
      return 'Waiting for verification';
    case 'partly_paid':
      return `Partly paid · ${formatPaise(duePaise)} due`;
    case 'rejected':
      return 'Rejected';
    default:
      return 'Unpaid';
  }
}

export function billStatusTone(status: BillStatus): ChipTone {
  switch (status) {
    case 'paid':
      return 'ok';
    case 'waiting':
      return 'info';
    case 'partly_paid':
      return 'warn';
    default:
      return 'bad';
  }
}

export function paymentStatusLabel(status: PaymentStatus): string {
  return status === 'verified' ? 'Verified' : status === 'waiting' ? 'Waiting' : 'Rejected';
}

export function paymentStatusTone(status: PaymentStatus): ChipTone {
  return status === 'verified' ? 'ok' : status === 'waiting' ? 'info' : 'bad';
}
