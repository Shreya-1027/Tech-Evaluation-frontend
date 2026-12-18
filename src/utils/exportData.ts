import * as XLSX from 'xlsx';
import { buildSimplePdfBytes, buildStructuredReportPdfBytes, triggerPdfDownload } from './pdfExport';
import { buildWordDocxBytes, downloadWordDocx } from './evaluationSheet';
import type { ExportFormat } from '../components/ExportMenu';

export type ExportRow = Record<string, unknown>;

function safeFilename(title: string): string {
  return title
    .trim()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'export';
}

function serializeValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export interface ExportRowsOptions {
  structuredPdf?: boolean;
  pdfOrientation?: 'portrait' | 'landscape';
}

export function exportRows(title: string, rows: ExportRow[], format: ExportFormat, options: ExportRowsOptions = {}): void {
  if (rows.length === 0) {
    throw new Error('No filtered records are available to export.');
  }

  const base = safeFilename(title);
  if (format === 'xlsx') {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Export');
    XLSX.writeFile(workbook, `${base}.xlsx`);
    return;
  }

  const lines = rows.flatMap((row, index) => [
    `Record ${index + 1}`,
    ...Object.entries(row).map(([key, value]) => `${key}: ${serializeValue(value)}`),
    '',
  ]);
  if (format === 'pdf') {
    if (options.structuredPdf) {
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const tableRows = rows.map((row) => columns.map((column) => serializeValue(row[column])));
      triggerPdfDownload(
        buildStructuredReportPdfBytes(title, [{ columns, rows: tableRows }], { orientation: options.pdfOrientation || 'landscape' }),
        `${base}.pdf`
      );
      return;
    }
    triggerPdfDownload(
      buildSimplePdfBytes([
        { text: title, bold: true, size: 14 },
        ...lines.map((text) => ({ text, size: 8 })),
      ]),
      `${base}.pdf`
    );
    return;
  }

  downloadWordDocx(buildWordDocxBytes(title, lines), `${base}.docx`);
}
