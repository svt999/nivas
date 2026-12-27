import { Platform } from 'react-native';
import * as XLSX from 'xlsx';

import { monthLabel } from '@/features/tankers/month';
import { paiseToRupeeInput } from '@/lib/format';

import type { ReportRow } from './api';

/**
 * Report → Excel (research R6). Rupee values come from the server's whole paise by string
 * conversion ("133043" → "1330.43" → 1330.43), never by dividing floats.
 */

function rupees(paise: number | string | null | undefined): number | '' {
  if (paise === null || paise === undefined) return '';
  return Number(paiseToRupeeInput(paise));
}

export const REPORT_HEADERS = [
  'Month',
  'Billed (₹)',
  'Collected (₹)',
  'Pending (₹)',
  'Spent (₹)',
  'Tankers',
  'Avg rate per tanker (₹)',
  'Cost per KL (₹)',
  'Opening balance (₹)',
  'Closing balance (₹)',
  'Status',
] as const;

export type SheetRow = (string | number)[];

export function reportToRows(rows: ReportRow[], totals: ReportTotals): SheetRow[] {
  const body: SheetRow[] = rows.map((r) => [
    monthLabel(r.month),
    rupees(r.billed_paise),
    rupees(r.collected_paise),
    rupees(r.pending_paise),
    rupees(r.spent_paise),
    Number(r.tanker_count),
    rupees(r.avg_rate_paise),
    rupees(r.cost_per_kl_paise),
    rupees(r.opening_paise),
    rupees(r.closing_paise),
    r.is_closed ? 'Closed' : 'Open',
  ]);
  return [
    [...REPORT_HEADERS],
    ...body,
    [
      'Total',
      rupees(totals.billed_paise),
      rupees(totals.collected_paise),
      '',
      rupees(totals.spent_paise),
      totals.tanker_count,
      '',
      '',
      '',
      '',
      '',
    ],
  ];
}

export type ReportTotals = {
  billed_paise: string;
  collected_paise: string;
  spent_paise: string;
  tanker_count: number;
};

/**
 * Totals of whole-paise values using BigInt (exact). Display-only aggregation of numbers the
 * server already calculated; no rounding is involved.
 */
export function reportTotals(rows: ReportRow[]): ReportTotals {
  const sum = (pick: (r: ReportRow) => number) =>
    rows.reduce((acc, r) => acc + BigInt(pick(r)), 0n).toString();
  return {
    billed_paise: sum((r) => r.billed_paise),
    collected_paise: sum((r) => r.collected_paise),
    spent_paise: sum((r) => r.spent_paise),
    tanker_count: rows.reduce((acc, r) => acc + Number(r.tanker_count), 0),
  };
}

export function reportFileName(blockName: string, from: string, to: string): string {
  const safe = blockName.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'block';
  return `${safe}-report-${from.slice(0, 7)}-to-${to.slice(0, 7)}.xlsx`;
}

export function buildWorkbook(sheetRows: SheetRow[]): XLSX.WorkBook {
  const sheet = XLSX.utils.aoa_to_sheet(sheetRows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Monthly report');
  return book;
}

/** Browser: download. Native (later builds): write to cache and open the share sheet. */
export async function exportReport(sheetRows: SheetRow[], fileName: string): Promise<void> {
  const book = buildWorkbook(sheetRows);
  if (Platform.OS === 'web') {
    XLSX.writeFile(book, fileName);
    return;
  }
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const base64 = XLSX.write(book, { type: 'base64', bookType: 'xlsx' }) as string;
  const uri = `${FileSystem.cacheDirectory ?? ''}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  await Sharing.shareAsync(uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: fileName,
  });
}
