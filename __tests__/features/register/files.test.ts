import * as XLSX from 'xlsx';

import {
  registerCsv,
  registerFileName,
  registerHeader,
  registerPdfRows,
  registerSheetRows,
  registerWorkbook,
} from '@/features/register/files';

import { meta, ownerRows, rentedRow, row } from './fixtures';

describe('register files', () => {
  it('header has apartment, block, period and generated date', () => {
    expect(registerHeader(meta)).toEqual([
      'Maintenance Register – Green Park – A Block',
      'Period: November 2026',
      'Generated on 30 Dec 2026',
    ]);
  });

  it('sheet rows: rupee numbers, KL, totals, status only where given', () => {
    const rows = registerSheetRows(ownerRows, meta);
    expect(rows[4]).toContain('Payment status');
    expect(rows[5]).toEqual(['A-1', 'Ravi Kumar', 0, 4000, 4000, 4, 400, 1000, 1400, 'Unpaid']);
    expect(rows[6]).toEqual(['A-2', '—', 0, 6000, 6000, 6, 600, 1000, 1600, '']);
    expect(rows[7]).toEqual(['Total', '', '', '', 10000, 10, 1000, 2000, 3000, '']);
  });

  it('has no status column when no row carries one', () => {
    const rows = registerSheetRows([row({})], meta);
    expect(rows[4]).not.toContain('Payment status');
  });

  it('CSV and Excel carry the same figures and no contact details', () => {
    const csv = registerCsv(ownerRows, meta);
    expect(csv).toContain('A-1,Ravi Kumar,0,4000,4000,4,400,1000,1400,Unpaid');
    expect(csv).toContain('Generated on 30 Dec 2026');
    expect(csv).not.toMatch(/@|\b[6-9]\d{9}\b/);
    const sheet = registerWorkbook(ownerRows, meta).Sheets.Register!;
    expect(XLSX.utils.sheet_to_csv(sheet)).toBe(csv);
  });

  it('PDF rows use Indian format', () => {
    const big = row({ total_paise: 12345600, water_charge_paise: 12245600 });
    const pdf = registerPdfRows([big]);
    expect(pdf[1]).toContain('₹1,23,456');
    expect(pdf[2]?.[0]).toBe('Total');
  });

  it('shows "Name (Rented)" under Resident in every format', () => {
    const sheet = registerSheetRows([rentedRow, row({})], meta);
    expect(sheet[4]?.[1]).toBe('Resident');
    expect(sheet[5]?.[1]).toBe('Meena Rao (Rented)');
    expect(sheet[6]?.[1]).toBe('Ravi Kumar');
    expect(registerCsv([rentedRow], meta)).toContain('A-3,Meena Rao (Rented),');
    expect(registerPdfRows([rentedRow])[1]?.[1]).toBe('Meena Rao (Rented)');
    expect(registerCsv([rentedRow], meta)).not.toMatch(/@|\b[6-9]\d{9}\b/);
  });

  it('file names', () => {
    expect(registerFileName(meta, 'pdf')).toBe('register-A-Block-2026-11.pdf');
    expect(
      registerFileName({ ...meta, period: { from: '2026-04-01', to: '2026-11-01' } }, 'xlsx'),
    ).toBe('register-A-Block-2026-04_2026-11.xlsx');
  });
});
