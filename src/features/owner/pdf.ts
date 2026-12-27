import { Platform } from 'react-native';

import type { Statement } from './api';
import {
  statementFileName,
  statementSections,
  statementTitle,
  type StatementSection,
} from './statement';

/**
 * Statement PDF made on the device (research R4). Web: jsPDF, then the share sheet when the
 * browser can share files, otherwise a download. Native (later): HTML → expo-print → expo-sharing.
 */

const MARGIN = 16;
const LINE = 7;
const PAGE_BOTTOM = 280;

/** Builds the jsPDF document. Kept separate so tests can check the text without saving. */
export async function buildStatementPdf(st: Statement) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  let y = MARGIN + 4;

  const ensureRoom = (needed: number) => {
    if (y + needed > PAGE_BOTTOM) {
      doc.addPage();
      y = MARGIN + 4;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(statementTitle(st).replace(/·/g, '-'), MARGIN, y);
  y += LINE * 1.5;

  for (const section of statementSections(st)) {
    ensureRoom(LINE * 2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(section.title, MARGIN, y);
    y += LINE;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    for (const line of section.lines) {
      ensureRoom(LINE);
      doc.text(pdfSafe(line.label), MARGIN, y);
      if (line.value) doc.text(pdfSafe(line.value), width - MARGIN, y, { align: 'right' });
      y += LINE;
    }
    y += LINE / 2;
  }

  doc.setFontSize(8);
  doc.text(`Generated ${st.generated_at.slice(0, 16).replace('T', ' ')}`, MARGIN, PAGE_BOTTOM + 8);
  return doc;
}

/** The built-in PDF fonts are Latin-1 only; swap the few symbols the sections use. */
export function pdfSafe(text: string): string {
  return text.replace(/·/g, '-').replace(/→/g, '->').replace(/–/g, '-').replace(/₹/g, 'Rs ');
}

export function statementHtml(st: Statement): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const section = (sec: StatementSection) =>
    `<h2>${esc(sec.title)}</h2><table>${sec.lines
      .map((l) => `<tr><td>${esc(l.label)}</td><td class="v">${esc(l.value)}</td></tr>`)
      .join('')}</table>`;
  return `<html><head><meta charset="utf-8"><style>
body{font-family:Helvetica,Arial,sans-serif;padding:24px;color:#111}
h1{font-size:20px}h2{font-size:15px;margin-top:18px}
table{width:100%;border-collapse:collapse}td{padding:4px 0;font-size:13px}.v{text-align:right}
</style></head><body><h1>${esc(statementTitle(st))}</h1>${statementSections(st)
    .map(section)
    .join('')}</body></html>`;
}

/** Download or share the statement. Resolves when the file has been handed to the browser/OS. */
export async function shareStatement(st: Statement): Promise<void> {
  const fileName = statementFileName(st.flat_number, st.month);
  if (Platform.OS === 'web') {
    const doc = await buildStatementPdf(st);
    const nav = globalThis.navigator as Navigator | undefined;
    if (nav?.canShare && typeof File !== 'undefined') {
      const file = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      if (nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: fileName });
          return;
        } catch (e) {
          // User closed the share sheet: nothing more to do. Other errors fall back to download.
          if ((e as { name?: string })?.name === 'AbortError') return;
        }
      }
    }
    doc.save(fileName);
    return;
  }
  const Print = await import('expo-print');
  const Sharing = await import('expo-sharing');
  const { uri } = await Print.printToFileAsync({ html: statementHtml(st) });
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: fileName,
    UTI: 'com.adobe.pdf',
  });
}
