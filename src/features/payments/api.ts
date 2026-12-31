import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import {
  randomFileName,
  removePhoto,
  signedPhotoUrl,
  uploadPhoto,
  type PickedPhoto,
} from '@/lib/photos';
import { supabase } from '@/lib/supabase';

import type {
  CashValues,
  PaymentDetailsValues,
  ReasonValues,
  ReportPaymentValues,
} from './schemas';
import type { BillStatus, PaymentStatus } from './status';

export const QR_BUCKET = 'payment-qr';
export const SCREENSHOT_BUCKET = 'payment-screenshots';

export type PaymentDetails = {
  block_id: string;
  apartment_id: string;
  account_name: string;
  bank_name: string;
  account_number: string;
  ifsc: string;
  upi_id: string;
  qr_path: string | null;
  payment_mobile: string | null;
  changed_at: string;
};

/** Feature 017: who pays one bill, and one person's side of it. */
export type BillPayer = 'owner' | 'tenant' | 'split';
export type PayerParty = 'owner' | 'tenant';

export type PaymentEntry = {
  id: string;
  method: 'upi' | 'cash';
  amount_paise: number;
  paid_on: string;
  upi_ref: string | null;
  status: PaymentStatus;
  reason: string | null;
  note?: string | null;
  created_at: string;
  party?: PayerParty;
  /** The payer's name when the payment was made. */
  payer_name?: string | null;
  /** Feature 014: who verified, rejected or recorded it (overview only). */
  reviewed_by?: string | null;
};

/** One bill with its payment state; every amount is calculated by the database. */
export type BillPayment = {
  bill_id: string;
  flat_id: string;
  flat_number: string;
  billing_month: string;
  total_paise: number;
  verified_paise: number;
  due_paise: number;
  upi_amount: string;
  status: BillStatus;
  latest_reason: string | null;
  paid_by_cash: boolean;
  payments: PaymentEntry[];
  /** The whole bill; null for a tenant on a split bill, whose other amounts are their part only. */
  bill_total_paise: number | null;
  payer: BillPayer;
  /** The caller's side: owner or tenant of the flat. */
  party: PayerParty;
  /** False when someone else pays this bill: read only. */
  can_pay: boolean;
  payer_name: string | null;
};

export type BillParty = {
  party: PayerParty;
  name: string | null;
  amount_paise: number;
  due_paise: number;
  upi_amount: string;
  status: BillStatus;
};

export type OverviewRow = Omit<
  BillPayment,
  'billing_month' | 'latest_reason' | 'bill_total_paise' | 'party' | 'can_pay' | 'payer_name'
> & {
  /** One entry per person who pays: two on a split bill. */
  parties: BillParty[];
  tenancy_active: boolean;
};

export type WaitingPayment = {
  payment_id: string;
  bill_id: string;
  flat_id: string;
  flat_number: string;
  billing_month: string;
  bill_total_paise: number;
  amount_paise: number;
  upi_ref: string;
  paid_on: string;
  screenshot_path: string | null;
  submitted_at: string;
  party: PayerParty;
  payer_name: string | null;
  /** What this person was asked to pay: the bill total, or their part of a split bill. */
  party_amount_paise: number;
};

export type DetailsHistoryRow = {
  changed_at: string;
  actor_email: string | null;
  action: 'insert' | 'update' | 'delete';
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
};

/** Raised when the photo could not be uploaded; nothing was saved, so the form can retry. */
export class PhotoUploadError extends Error {
  constructor(readonly reason: unknown) {
    super("The image couldn't be uploaded. Try again, or continue without it.");
    this.name = 'PhotoUploadError';
  }
}

export const paymentKeys = {
  block: (blockId: string) => ['payments', blockId] as const,
  details: (blockId: string) => ['payments', blockId, 'details'] as const,
  notice: (blockId: string) => ['payments', blockId, 'notice'] as const,
  history: (blockId: string) => ['payments', blockId, 'details-history'] as const,
  mine: (blockId: string) => ['payments', blockId, 'mine'] as const,
  waiting: (blockId: string) => ['payments', blockId, 'waiting'] as const,
  overview: (blockId: string, month: string) => ['payments', blockId, 'overview', month] as const,
};

// ---------------------------------------------------------------- photos

export function signedQrUrl(path: string) {
  return signedPhotoUrl(QR_BUCKET, path);
}

export function signedScreenshotUrl(path: string) {
  return signedPhotoUrl(SCREENSHOT_BUCKET, path);
}

export function useSignedUrl(bucket: string, path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed-url', bucket, path ?? ''],
    enabled: !!path,
    staleTime: 5 * 60 * 1000,
    queryFn: () => signedPhotoUrl(bucket, path as string),
  });
}

// ---------------------------------------------------------------- payment details (US1, US5)

export function usePaymentDetails(blockId: string | undefined) {
  return useQuery({
    queryKey: paymentKeys.details(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('block_payment_details')
          .select(
            'block_id, apartment_id, account_name, bank_name, account_number, ifsc, upi_id, qr_path, payment_mobile, changed_at',
          )
          .eq('block_id', blockId as string)
          .maybeSingle(),
      ) as PaymentDetails | null,
  });
}

export type SaveDetailsInput = {
  values: PaymentDetailsValues;
  /** A newly picked QR image to upload, if any. */
  qr: PickedPhoto | null;
  /** The QR already stored (kept unless removed or replaced). */
  keptQrPath: string | null;
};

export function useSavePaymentDetails(
  apartmentId: string,
  blockId: string,
  current: PaymentDetails | null | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ values, qr, keptQrPath }: SaveDetailsInput) => {
      let uploaded: string | null = null;
      if (qr) {
        try {
          uploaded = await uploadPhoto(
            QR_BUCKET,
            qr,
            (ext) => `${apartmentId}/${blockId}/qr-${randomFileName()}.${ext}`,
            { maxEdge: 1024, keepPng: true },
          );
        } catch (e) {
          throw new PhotoUploadError(e);
        }
      }
      const path = uploaded ?? keptQrPath;
      try {
        throwIfError(
          await supabase.rpc('save_payment_details', {
            p_block_id: blockId,
            p_account_name: values.accountName.trim(),
            p_bank_name: values.bankName.trim(),
            p_account_number: values.accountNumber.trim(),
            p_ifsc: values.ifsc.trim(),
            p_upi_id: values.upiId.trim(),
            p_qr_path: path,
            // Always sent; the database refuses a change unless the caller is the apartment admin.
            p_payment_mobile: values.paymentMobile?.trim() || null,
          }),
        );
      } catch (e) {
        await removePhoto(QR_BUCKET, uploaded).catch(() => undefined);
        throw e;
      }
      if (current?.qr_path && current.qr_path !== path) {
        await removePhoto(QR_BUCKET, current.qr_path).catch(() => undefined);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: paymentKeys.block(blockId) }),
  });
}

/** The change time when the owner has not seen the latest change of payment details, else null. */
export function usePaymentDetailsNotice(blockId: string | undefined) {
  return useQuery({
    queryKey: paymentKeys.notice(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () => {
      const rows = throwIfError(
        await supabase.rpc('payment_details_notice', { p_block_id: blockId }),
      ) as { changed_at: string }[] | null;
      return rows?.[0]?.changed_at ?? null;
    },
  });
}

export function useAckPaymentDetails(blockId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      throwIfError(await supabase.rpc('ack_payment_details', { p_block_id: blockId }));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: paymentKeys.notice(blockId) }),
  });
}

export function usePaymentDetailsHistory(blockId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: paymentKeys.history(blockId ?? ''),
    enabled: !!blockId && enabled,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('payment_details_history', { p_block_id: blockId, p_limit: 20 }),
      ) as DetailsHistoryRow[],
  });
}

// ---------------------------------------------------------------- owner pays (US2)

export function useMyBillPayments(blockId: string | undefined) {
  return useQuery({
    queryKey: paymentKeys.mine(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('my_bill_payments', { p_block_id: blockId, p_month: null }),
      ) as BillPayment[],
  });
}

export type SubmitPaymentInput = {
  billId: string;
  flatId: string;
  values: ReportPaymentValues;
  screenshot: PickedPhoto | null;
};

export function useSubmitPayment(apartmentId: string, blockId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ billId, flatId, values, screenshot }: SubmitPaymentInput) => {
      let uploaded: string | null = null;
      if (screenshot) {
        try {
          uploaded = await uploadPhoto(
            SCREENSHOT_BUCKET,
            screenshot,
            () => `${apartmentId}/${blockId}/${flatId}/${randomFileName()}.jpg`,
          );
        } catch (e) {
          throw new PhotoUploadError(e);
        }
      }
      try {
        throwIfError(
          await supabase.rpc('submit_payment', {
            p_bill_id: billId,
            p_amount: values.amount.trim(),
            p_paid_on: values.paidOn.trim(),
            p_upi_ref: values.upiRef.trim(),
            p_screenshot_path: uploaded,
          }),
        );
      } catch (e) {
        await removePhoto(SCREENSHOT_BUCKET, uploaded).catch(() => undefined);
        throw e;
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: paymentKeys.block(blockId) }),
  });
}

// ---------------------------------------------------------------- admin review (US3, US4)

export function useWaitingPayments(blockId: string | undefined) {
  return useQuery({
    queryKey: paymentKeys.waiting(blockId ?? ''),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('waiting_payments', { p_block_id: blockId }),
      ) as WaitingPayment[],
  });
}

export function usePaymentOverview(blockId: string | undefined, month: string) {
  return useQuery({
    queryKey: paymentKeys.overview(blockId ?? '', month),
    enabled: !!blockId,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('block_payment_overview', { p_block_id: blockId, p_month: month }),
      ) as OverviewRow[],
  });
}

function useReviewMutation<T>(blockId: string, run: (input: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => queryClient.invalidateQueries({ queryKey: paymentKeys.block(blockId) }),
  });
}

export function useVerifyPayment(blockId: string) {
  return useReviewMutation(blockId, async (paymentId: string) => {
    throwIfError(await supabase.rpc('verify_payment', { p_payment_id: paymentId }));
  });
}

export function useRejectPayment(blockId: string) {
  return useReviewMutation(
    blockId,
    async ({ paymentId, values }: { paymentId: string; values: ReasonValues }) => {
      throwIfError(
        await supabase.rpc('reject_payment', {
          p_payment_id: paymentId,
          p_reason: values.reason.trim(),
        }),
      );
    },
  );
}

export function useUndoVerification(blockId: string) {
  return useReviewMutation(
    blockId,
    async ({ paymentId, values }: { paymentId: string; values: ReasonValues }) => {
      throwIfError(
        await supabase.rpc('undo_payment_verification', {
          p_payment_id: paymentId,
          p_reason: values.reason.trim(),
        }),
      );
    },
  );
}

export function useRecordCash(blockId: string) {
  return useReviewMutation(
    blockId,
    async ({
      billId,
      values,
      party,
    }: {
      billId: string;
      values: CashValues;
      /** Needed on a split bill only. */
      party?: PayerParty;
    }) => {
      throwIfError(
        await supabase.rpc('record_cash_payment', {
          p_bill_id: billId,
          p_amount: values.amount.trim(),
          p_paid_on: values.paidOn.trim(),
          p_note: values.note.trim() === '' ? null : values.note.trim(),
          p_party: party ?? null,
        }),
      );
    },
  );
}

/** Feature 017: changes who pays one bill, before any payment is made. */
export function useChangeBillPayer(blockId: string) {
  return useReviewMutation(
    blockId,
    async ({ billId, payer }: { billId: string; payer: BillPayer }) => {
      throwIfError(await supabase.rpc('change_bill_payer', { p_bill_id: billId, p_payer: payer }));
    },
  );
}
