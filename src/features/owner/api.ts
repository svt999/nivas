import { useQuery } from '@tanstack/react-query';

import type { MonthSummary } from '@/features/dashboard/api';
import type { BillPayer, PayerParty } from '@/features/payments/api';
import type { BillStatus, PaymentStatus } from '@/features/payments/status';
import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** One flat's bill as owners see it (data-model.md OwnerBillRow): no names, contacts or status. */
export type OwnerBillRow = {
  flat_number: string;
  is_mine: boolean;
  own_flat_id: string | null;
  litres_used: number;
  water_charge_paise: number;
  fixed_maintenance_paise: number;
  total_paise: number;
};

/** The admin month summary without who hasn't paid (data-model.md OwnerAccounts). */
export type OwnerAccounts = Omit<
  MonthSummary,
  'unpaid_flats' | 'pending_paise' | 'closed_by_email'
>;

export type PaymentHistoryRow = {
  id: string;
  flat_number: string;
  billing_month: string;
  paid_on: string;
  method: 'upi' | 'cash';
  amount_paise: number;
  upi_ref: string | null;
  status: PaymentStatus;
  reason: string | null;
  party: PayerParty;
  /** The payer's name when the payment was made. */
  payer_name: string | null;
};

export type StatementPayment = Omit<PaymentHistoryRow, 'flat_number' | 'billing_month'>;

export type Statement = {
  apartment_name: string;
  block_name: string;
  flat_number: string;
  month: string;
  bill: {
    litres_used: number;
    previous_reading: number | null;
    current_reading: number | null;
    water_charge_paise: number;
    /** Null for a tenant on a split bill. */
    fixed_maintenance_paise: number | null;
    total_paise: number;
  };
  /** Feature 017: the caller's side, who pays, and the caller's own part (null when they don't pay). */
  party: PayerParty;
  payer: BillPayer;
  payer_name: string | null;
  part_paise: number | null;
  part_due_paise: number | null;
  payments: StatementPayment[];
  verified_paise: number;
  due_paise: number;
  status: BillStatus;
  accounts: OwnerAccounts;
  is_closed: boolean;
  generated_at: string;
  can_download: boolean;
};

export const ownerKeys = {
  bills: (blockId: string, month: string) => ['owner', blockId, month, 'bills'] as const,
  accounts: (blockId: string, month: string) => ['owner', blockId, month, 'accounts'] as const,
  history: (blockId: string) => ['owner', blockId, 'history'] as const,
};

export function useOwnerBlockBills(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: ownerKeys.bills(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('owner_block_bills', { p_block_id: blockId, p_month: month }),
      ) as OwnerBillRow[],
  });
}

export function useOwnerBlockAccounts(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: ownerKeys.accounts(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('owner_block_accounts', { p_block_id: blockId, p_month: month }),
      ) as OwnerAccounts,
  });
}

export function useMyPaymentHistory(blockId: string | undefined) {
  return useQuery({
    queryKey: ownerKeys.history(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('my_payment_history', { p_block_id: blockId }),
      ) as PaymentHistoryRow[],
  });
}

/** Fetched on demand when the owner taps Download statement. */
export async function fetchStatement(flatId: string, month: string): Promise<Statement> {
  return throwIfError(
    await supabase.rpc('my_statement', { p_flat_id: flatId, p_month: month }),
  ) as Statement;
}
