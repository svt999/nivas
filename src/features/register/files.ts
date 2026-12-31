import { Platform } from 'react-native';
import * as XLSX from 'xlsx';

import { billStatusLabel, type BillStatus } from '@/features/payments/status';
import { formatDisplayDate, toIsoDate } from '@/lib/dates';
import {
  formatKl,
  formatLitres,
  formatPaise,
  litresToKlInput,
  paiseToRupeeInput,
} from '@/lib/format';

import type { RegisterRow } from './api';
import { periodLabel, periodSlug, type RegisterPeriod } from './period';
import { registerTotals } from './totals';

/**
 * Register files (data-model.md RegisterFile). Built on the device; the same rows and columns as
 * the screen. Phone numbers and emails are never part of RegisterRow, so they cannot appear here.
 */

export type RegisterFormat = 'pdf' | 'csv' | 'xlsx';

export type RegisterMeta = {
  apartmentName: string;
  blockName: string;
  period: RegisterPeriod;
  generatedOn: Date;
};

export type Cell = string | number;

/** Show a status column when at least one row carries a status the caller may see. */
export function hasStatus(rows: RegisterRow[]): boolean {
  return rows.some((r) => r.status !== null);
}

export function statusText(r: RegisterRow): string {
  return r.status ? billStatusLabel(r.status as BillStatus, r.due_paise ?? 0) : '';
}

/** "Ravi (Rented)" for a rented flat, otherwise the owner's name. */
export function residentText(r: Pick<RegisterRow, 'owner_name' | 'tenant_name'>): string {
  return r.tenant_name ? `${r.tenant_name} (Rented)` : (r.owner_name ?? '—');
}

export function registerHeader(meta: RegisterMeta): string[] {
  return [
    `Maintenance Register – ${meta.apartmentName} – ${meta.blockName}`,
    `Period: ${periodLabel(meta.period)}`,
    `Generated on ${formatDisplayDate(toIsoDate(meta.generatedOn))}`,
  ];
}

export const COLUMN_TITLES = [
  'Flat',
  'Resident',
  'Previous reading',
  'Current reading',
  'Litres',
  'KL',
  'Water charge (₹)',
  'Fixed maintenance (₹)',
  'Total (₹)',
] as const;

const rupees = (paise: number | string) => Number(paiseToRupeeInput(paise));
const kl = (litres: number | string) => Number(litresToKlInput(litres));

/** Spreadsheet rows (CSV and Excel): header lines, blank, titles, rows, totals. Numbers stay numbers. */
export function registerSheetRows(rows: RegisterRow[], meta: RegisterMeta): Cell[][] {
  const status = hasStatus(rows);
  const titles: Cell[] = [...COLUMN_TITLES, ...(status ? ['Payment status'] : [])];
  const body: Cell[][] = rows.map((r) => [
    r.flat_number + (r.meter_replaced ? ' (meter replaced)' : ''),
    residentText(r),
    Number(r.previous_reading),
    Number(r.current_reading),
    Number(r.litres),
    kl(r.litres),
    rupees(r.water_charge_paise),
    rupees(r.fixed_maintenance_paise),
    rupees(r.total_paise),
    ...(status ? [statusText(r)] : []),
  ]);
  const t = registerTotals(rows);
  const totals: Cell[] = [
    'Total',
    '',
    '',
    '',
    Number(t.litres),
    kl(t.litres),
    rupees(t.water_charge_paise),
    rupees(t.fixed_maintenance_paise),
    rupees(t.total_paise),
    ...(status ? [''] : []),
  ];
  return [...registerHeader(meta).map((h) => [h]), [], titles, ...body, totals];
}

export function registerCsv(rows: RegisterRow[], meta: RegisterMeta): string {
  return XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(registerSheetRows(rows, meta)));
}

export function registerWorkbook(rows: RegisterRow[], meta: RegisterMeta): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet(registerSheetRows(rows, meta)),
    'Register',
  );
  return book;
}

/** PDF text rows: Indian-format amounts, as on screen. */
export function registerPdfRows(rows: RegisterRow[]): string[][] {
  const status = hasStatus(rows);
  const t = registerTotals(rows);
  const body = rows.map((r) => [
    r.flat_number + (r.meter_replaced ? ' *' : ''),
    residentText(r),
    String(r.previous_reading),
    String(r.current_reading),
    formatLitres(r.litres),
    formatKl(r.litres),
    formatPaise(r.water_charge_paise),
    formatPaise(r.fixed_maintenance_paise),
    formatPaise(r.total_paise),
    ...(status ? [statusText(r)] : []),
  ]);
  const totals = [
    'Total',
    '',
    '',
    '',
    formatLitres(t.litres),
    formatKl(t.litres),
    formatPaise(t.water_charge_paise),
    formatPaise(t.fixed_maintenance_paise),
    formatPaise(t.total_paise),
    ...(status ? [''] : []),
  ];
  return [[...COLUMN_TITLES, ...(status ? ['Status'] : [])], ...body, totals];
}

export function registerFileName(meta: RegisterMeta, format: RegisterFormat): string {
  const safe = meta.blockName.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'block';
  return `register-${safe}-${periodSlug(meta.period)}.${format}`;
}

/** jsPDF cannot draw the rupee sign with its built-in fonts, so the PDF uses "Rs.". */
const pdfText = (s: string) => s.replace(/₹/g, 'Rs. ').replace(/–/g, '-').replace(/—/g, '-');

async function buildPdf(rows: RegisterRow[], meta: RegisterMeta) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const margin = 10;
  const line = 6;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  let y = margin + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  for (const h of registerHeader(meta)) {
    doc.text(pdfText(h), margin, y);
    y += line;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
  }
  y += 2;
  const table = registerPdfRows(rows);
  const cols = table[0]?.length ?? 1;
  const colW = width / cols;
  table.forEach((cells, i) => {
    // The name wraps, so "(Rented)" is never cut off after a long name.
    const lines = cells.map((c, j) => {
      const all = doc.splitTextToSize(pdfText(c), colW - 1) as string[];
      return j === 1 ? all : all.slice(0, 1);
    });
    const height = line * Math.max(...lines.map((l) => l.length));
    if (y + height - line > bottom) {
      doc.addPage();
      y = margin + 4;
    }
    doc.setFont('helvetica', i === 0 || i === table.length - 1 ? 'bold' : 'normal');
    lines.forEach((cell, j) => {
      cell.forEach((text, k) => doc.text(text, margin + j * colW, y + k * line));
    });
    y += height;
  });
  return doc;
}

async function saveNative(name: string, data: string, mimeType: string, base64: boolean) {
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const uri = `${FileSystem.cacheDirectory ?? ''}${name}`;
  await FileSystem.writeAsStringAsync(uri, data, {
    encoding: base64 ? FileSystem.EncodingType.Base64 : FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: name });
}

function downloadWeb(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Download (web) or share (native) the register. Available on every plan. */
export async function downloadRegister(
  rows: RegisterRow[],
  meta: RegisterMeta,
  format: RegisterFormat,
): Promise<void> {
  const name = registerFileName(meta, format);
  if (format === 'xlsx') {
    const book = registerWorkbook(rows, meta);
    if (Platform.OS === 'web') return void XLSX.writeFile(book, name);
    const b64 = XLSX.write(book, { type: 'base64', bookType: 'xlsx' }) as string;
    return saveNative(
      name,
      b64,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      true,
    );
  }
  if (format === 'csv') {
    const csv = registerCsv(rows, meta);
    if (Platform.OS === 'web')
      return downloadWeb(new Blob(['\uFEFF' + csv], { type: 'text/csv' }), name);
    return saveNative(name, csv, 'text/csv', false);
  }
  const doc = await buildPdf(rows, meta);
  if (Platform.OS === 'web') return void doc.save(name);
  const b64 = doc.output('datauristring').split(',')[1] ?? '';
  return saveNative(name, b64, 'application/pdf', true);
}
