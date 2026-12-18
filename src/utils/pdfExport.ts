import { TechEvaluationSheetCriterion, TechEvaluationSheetImage } from '../types';

export interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
}

function escapePdfText(text: string): string {
  const ascii = text.replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current = `${current} ${w}`;
      } else {
        result.push(current);
        current = w;
      }
    }
    if (current) result.push(current);
  }
  return result.length > 0 ? result : [''];
}

/**
 * Generates a valid multi-page %PDF-1.4 document in pure JS (works in browser & Node tests).
 */
export function buildSimplePdfBytes(contentLines: PdfLine[]): Uint8Array {
  const encoder = new TextEncoder();
  const pages: PdfLine[][] = [];
  const linesPerPage = 46;
  for (let i = 0; i < contentLines.length; i += linesPerPage) {
    pages.push(contentLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([{ text: ' ' }]);

  const objects: string[] = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  const pageObjStart = 5;
  const pageRefs: string[] = [];
  for (let p = 0; p < pages.length; p++) {
    pageRefs.push(`${pageObjStart + p * 2} 0 R`);
  }
  objects.push(`2 0 obj << /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pages.length} >> endobj`);
  objects.push('3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj');

  for (let p = 0; p < pages.length; p++) {
    const pageObjId = pageObjStart + p * 2;
    const contentObjId = pageObjId + 1;
    const streamParts: string[] = ['BT'];
    let y = 750;
    for (const line of pages[p]) {
      const fontRef = line.bold ? '/F2' : '/F1';
      const fontSize = line.size || 10;
      streamParts.push(`${fontRef} ${fontSize} Tf 1 0 0 1 48 ${y} Tm (${escapePdfText(line.text)}) Tj`);
      y -= 15;
    }
    streamParts.push('ET');
    const streamStr = streamParts.join('\n');
    const streamLen = encoder.encode(streamStr).length;
    objects.push(
      `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >> endobj`
    );
    objects.push(`${contentObjId} 0 obj << /Length ${streamLen} >> stream\n${streamStr}\nendstream endobj`);
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += `${obj}\n`;
  }
  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildCandidateResumePdfBytes(params: {
  candidateName: string;
  appliedPosition: string;
  clientName: string;
  email?: string | null;
  phone?: string | null;
  requiredSkills: string[];
  resumeText?: string;
}): Uint8Array {
  const lines: PdfLine[] = [
    { text: 'CANDIDATE RESUME', bold: true, size: 14 },
    { text: `Candidate Name: ${params.candidateName}`, bold: true, size: 11 },
    { text: `Applied Position: ${params.appliedPosition}`, size: 10 },
    { text: `Client Name: ${params.clientName}`, size: 10 },
    { text: `Contact: ${params.email || '—'}  |  ${params.phone || '—'}`, size: 9.5 },
    { text: '--------------------------------------------------------------------------------', size: 9 },
    { text: 'KEY TECHNICAL SKILLS', bold: true, size: 11 },
    ...wrapLines(params.requiredSkills.length > 0 ? params.requiredSkills.join(', ') : '—', 86).map((t) => ({
      text: t,
      size: 10,
    })),
    { text: '', size: 8 },
    { text: 'RESUME SUMMARY & EXPERIENCE', bold: true, size: 11 },
    ...wrapLines(params.resumeText || 'No resume details provided.', 86).map((t) => ({
      text: t,
      size: 10,
    })),
  ];

  return buildSimplePdfBytes(lines);
}

export function buildJobDescriptionPdfBytes(params: {
  candidateName: string;
  appliedPosition: string;
  clientName: string;
  requiredSkills: string[];
  jobDescription?: string;
  instructions?: string;
}): Uint8Array {
  const lines: PdfLine[] = [
    { text: 'JOB DESCRIPTION', bold: true, size: 14 },
    { text: `Role / Position: ${params.appliedPosition}`, bold: true, size: 11 },
    { text: `Client Name: ${params.clientName}`, size: 10 },
    { text: `Candidate Name: ${params.candidateName}`, size: 10 },
    { text: '--------------------------------------------------------------------------------', size: 9 },
    { text: 'REQUIRED TECHNICAL SKILLS', bold: true, size: 11 },
    ...wrapLines(params.requiredSkills.length > 0 ? params.requiredSkills.join(', ') : '—', 86).map((t) => ({
      text: t,
      size: 10,
    })),
    { text: '', size: 8 },
    { text: 'ROLE & JOB DESCRIPTION', bold: true, size: 11 },
    ...wrapLines(params.jobDescription || params.instructions || 'No job description provided.', 86).map((t) => ({
      text: t,
      size: 10,
    })),
  ];

  if (params.instructions && params.jobDescription && params.instructions !== params.jobDescription) {
    lines.push({ text: '', size: 8 });
    lines.push({ text: 'INTERVIEW FOCUS & INSTRUCTIONS', bold: true, size: 11 });
    lines.push(
      ...wrapLines(params.instructions, 86).map((t) => ({
        text: t,
        size: 10,
      }))
    );
  }

  return buildSimplePdfBytes(lines);
}

function estimatePdfTextWidth(text: string, fontSize: number, bold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') units += 0.28;
    else if ('ilI.,:;\'!|`'.includes(ch)) units += 0.28;
    else if ('mwMW@%&'.includes(ch)) units += 0.84;
    else if (ch >= 'A' && ch <= 'Z') units += 0.65;
    else if (ch >= '0' && ch <= '9') units += 0.56;
    else units += 0.51;
  }
  return units * fontSize * (bold ? 1.06 : 1.0);
}

function buildVectorPdfBytes(pageStreams: string[], orientation: 'portrait' | 'landscape' = 'portrait'): Uint8Array {
  const encoder = new TextEncoder();
  const safePages = pageStreams.length > 0 ? pageStreams : [''];
  const pageSize = orientation === 'landscape' ? [792, 612] : [612, 792];
  const objects: string[] = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  const pageObjStart = 5;
  const pageRefs: string[] = [];
  for (let p = 0; p < safePages.length; p++) {
    pageRefs.push(`${pageObjStart + p * 2} 0 R`);
  }
  objects.push(`2 0 obj << /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${safePages.length} >> endobj`);
  objects.push('3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj');

  for (let p = 0; p < safePages.length; p++) {
    const pageObjId = pageObjStart + p * 2;
    const contentObjId = pageObjId + 1;
    const streamStr = safePages[p];
    const streamLen = encoder.encode(streamStr).length;
    objects.push(
      `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageSize[0]} ${pageSize[1]}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >> endobj`
    );
    objects.push(`${contentObjId} 0 obj << /Length ${streamLen} >> stream\n${streamStr}\nendstream endobj`);
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += `${obj}\n`;
  }
  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
}

export interface PdfReportTable {
  title?: string;
  columns: string[];
  rows: Array<Array<unknown>>;
}

export interface StructuredPdfOptions {
  orientation?: 'portrait' | 'landscape';
}

function pdfValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value)) return value.map((item) => String(item ?? '')).filter(Boolean).join(', ') || '—';
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value).trim();
  return text || '—';
}

function escapeStructuredPdfText(text: string): string {
  return escapePdfText(text.normalize('NFKD').replace(/\p{M}/gu, ''));
}

function wrapPdfCell(value: unknown, maxChars: number): string[] {
  const text = pdfValue(value).replace(/\r/g, '');
  const paragraphs = text.split('\n');
  const result: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      result.push('');
      continue;
    }
    let line = '';
    for (const originalWord of words) {
      let word = originalWord;
      while (word.length > maxChars) {
        const piece = word.slice(0, maxChars);
        if (line) result.push(line);
        result.push(piece);
        line = '';
        word = word.slice(maxChars);
      }
      if (!word) continue;
      if (!line) line = word;
      else if (line.length + word.length + 1 <= maxChars) line += ` ${word}`;
      else {
        result.push(line);
        line = word;
      }
    }
    if (line) result.push(line);
  }
  return result.length ? result : ['—'];
}

/** Build a paginated report with real table cells, repeating headers, and page numbering. */
export function buildStructuredReportPdfBytes(
  title: string,
  tables: PdfReportTable[],
  options: StructuredPdfOptions = {}
): Uint8Array {
  const orientation = options.orientation || 'landscape';
  const pageWidth = orientation === 'landscape' ? 792 : 612;
  const pageHeight = orientation === 'landscape' ? 612 : 792;
  const margin = 34;
  const contentWidth = pageWidth - margin * 2;
  const headerBottom = pageHeight - 78;
  const bottomLimit = 40;
  const generatedAt = new Date().toLocaleString();
  const pageOps: string[][] = [];
  let pageIndex = -1;
  let cursorY = 0;
  let rowNumber = 0;
  let activeTable: PdfReportTable | null = null;
  let activeWidths: number[] = [];
  let activeFont = 7.5;

  const startPage = () => {
    pageIndex += 1;
    pageOps.push([]);
    cursorY = headerBottom;
    const ops = pageOps[pageIndex];
    ops.push(`q 0.02 0.38 0.43 rg ${margin} ${pageHeight - 40} ${contentWidth} 3 re f Q`);
    ops.push(`BT 0.03 0.20 0.27 rg /F2 16 Tf 1 0 0 1 ${margin} ${pageHeight - 31} Tm (${escapeStructuredPdfText(title)}) Tj ET`);
    ops.push(`BT 0.25 0.32 0.38 rg /F1 8 Tf 1 0 0 1 ${margin} ${pageHeight - 54} Tm (Generated ${escapeStructuredPdfText(generatedAt)}) Tj ET`);
  };

  const sectionHeading = (label: string) => {
    if (!label) return;
    if (cursorY - 25 < bottomLimit) startPage();
    const ops = pageOps[pageIndex];
    ops.push(`q 0.91 0.96 0.97 rg ${margin} ${(cursorY - 22).toFixed(2)} ${contentWidth} 22 re f Q`);
    ops.push(`BT 0.03 0.20 0.27 rg /F2 9.5 Tf 1 0 0 1 ${(margin + 7).toFixed(2)} ${(cursorY - 15).toFixed(2)} Tm (${escapeStructuredPdfText(label)}) Tj ET`);
    cursorY -= 22;
  };

  const drawTableHeader = (table: PdfReportTable, widths: number[]) => {
    activeTable = table;
    activeWidths = widths;
    const columnCount = Math.max(1, table.columns.length);
    activeFont = columnCount > 12 ? 5.2 : columnCount > 8 ? 5.8 : 7.5;
    const headerCells = table.columns.map((name, index) => {
      const chars = Math.max(5, Math.floor((widths[index] - 9) / (activeFont * 0.55)));
      return wrapPdfCell(name, chars);
    });
    const lineStep = activeFont + 2.1;
    const rowHeight = Math.max(24, ...headerCells.map((lines) => lines.length * lineStep + 8));
    const ops = pageOps[pageIndex];
    let x = margin;
    for (let i = 0; i < table.columns.length; i++) {
      const width = widths[i];
      const y = cursorY - rowHeight;
      ops.push(`q 0.02 0.39 0.46 rg ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${rowHeight.toFixed(2)} re f Q`);
      ops.push(`q 0.50 0.70 0.73 RG 0.55 w ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${rowHeight.toFixed(2)} re S Q`);
      let textY = cursorY - 6 - activeFont;
      for (const line of headerCells[i]) {
        ops.push(`BT 1 1 1 rg /F2 ${activeFont} Tf 1 0 0 1 ${(x + 4).toFixed(2)} ${textY.toFixed(2)} Tm (${escapeStructuredPdfText(line)}) Tj ET`);
        textY -= lineStep;
      }
      x += width;
    }
    cursorY -= rowHeight;
  };

  const continueTableOnNextPage = () => {
    startPage();
    if (activeTable) {
      sectionHeading(activeTable.title || '');
      drawTableHeader(activeTable, activeWidths);
    }
  };

  const drawRowSegment = (cells: string[][], height: number, isContinuation: boolean) => {
    const ops = pageOps[pageIndex];
    const y = cursorY - height;
    let x = margin;
    const lineStep = activeFont + 2.2;
    for (let index = 0; index < activeWidths.length; index++) {
      const width = activeWidths[index];
      const fill = rowNumber % 2 === 0 ? '1 1 1' : '0.95 0.98 0.99';
      ops.push(`q ${fill} rg ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f Q`);
      ops.push(`q 0.78 0.84 0.86 RG 0.45 w ${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S Q`);
      const lines = cells[index] || [];
      let textY = cursorY - 5 - activeFont;
      for (const line of lines) {
        ops.push(`BT 0.08 0.15 0.19 rg ${index === 0 && !isContinuation ? '/F2' : '/F1'} ${activeFont} Tf 1 0 0 1 ${(x + 4).toFixed(2)} ${textY.toFixed(2)} Tm (${escapeStructuredPdfText(line)}) Tj ET`);
        textY -= lineStep;
      }
      x += width;
    }
    cursorY -= height;
  };

  startPage();
  for (const table of tables) {
    if (!table.columns.length) continue;
    sectionHeading(table.title || '');
    const count = table.columns.length;
    const weights = table.columns.map((column, index) => {
      const longestValue = Math.max(
        column.length,
        ...table.rows.slice(0, 30).map((row) => pdfValue(row[index]).length)
      );
      return Math.min(3.5, Math.max(0.75, longestValue / 18));
    });
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const widths = weights.map((weight) => contentWidth * weight / totalWeight);
    activeTable = table;
    activeWidths = widths;
    drawTableHeader(table, widths);
    for (const row of table.rows) {
      const wrapped = table.columns.map((_, index) => {
        const chars = Math.max(5, Math.floor((widths[index] - 9) / (activeFont * 0.55)));
        return wrapPdfCell(row[index], chars);
      });
      let remaining = wrapped.map((cell) => [...cell]);
      let continuation = false;
      while (remaining.some((cell) => cell.length > 0)) {
        const lineStep = activeFont + 2.2;
        const maxLines = Math.max(1, Math.floor((cursorY - bottomLimit - 10) / lineStep));
        const segment = remaining.map((cell) => cell.splice(0, maxLines));
        const height = Math.max(20, ...segment.map((cell) => cell.length * lineStep + 10));
        if (cursorY - height < bottomLimit) continueTableOnNextPage();
        drawRowSegment(segment, height, continuation);
        continuation = true;
      }
      rowNumber += 1;
    }
    cursorY -= 12;
  }

  const pageCount = pageOps.length;
  pageOps.forEach((ops, index) => {
    ops.push(`q 0.78 0.84 0.86 RG 0.6 w ${margin} 28 m ${(pageWidth - margin).toFixed(2)} 28 l S Q`);
    ops.push(`BT 0.28 0.35 0.41 rg /F1 8 Tf 1 0 0 1 ${margin} 16 Tm (Page ${index + 1} of ${pageCount}) Tj ET`);
  });

  return buildVectorPdfBytes(pageOps.map((ops) => ops.join('\n')), orientation);
}

export interface TeAdminEvaluationSheetPdfParams {
  candidateName: string;
  candidateId?: string;
  position?: string;
  clientName?: string;
  market?: string;
  evaluationId: string;
  evaluationDate: string;
  evaluatorName?: string;
  recruiterName?: string;
  submittedBy?: string;
  submittedAt?: string;
  status?: string;
  skills: string;
  overallRating: number;
  rows: TechEvaluationSheetCriterion[];
  images?: TechEvaluationSheetImage[];
  recommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
}

export function buildTeAdminEvaluationSheetPdfBytes(params: TeAdminEvaluationSheetPdfParams): Uint8Array {
  const details = ([
    ['Candidate', params.candidateName],
    ['Candidate ID', params.candidateId],
    ['Position', params.position],
    ['Client', params.clientName],
    ['Market', params.market],
    ['Evaluation ID', params.evaluationId],
    ['Evaluation Date', params.evaluationDate],
    ['Evaluator', params.evaluatorName],
    ['Recruiter', params.recruiterName],
    ['Submitted By', params.submittedBy],
    ['Submitted At', params.submittedAt],
    ['Status', params.status],
    ['Overall Rating', `${params.overallRating} / 5`],
    ['Skills', params.skills],
  ] as Array<[string, unknown]>).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');

  const summary = ([
    ['Recommendation', params.recommendation],
    ['Strengths', params.strengths],
    ['Areas of Improvement', params.areasOfImprovement],
    ['Additional Comments', params.additionalComments],
  ] as Array<[string, unknown]>).filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');

  const tables: PdfReportTable[] = [
    { title: 'Candidate and Submission Details', columns: ['Field', 'Details'], rows: details },
    {
      title: 'Evaluation Criteria',
      columns: ['#', 'Criteria', 'Score', 'Remarks / Notes / Observation'],
      rows: params.rows.map((row, index) => [index + 1, row.criterion, row.rating, row.remarks]),
    },
    ...(summary.length ? [{ title: 'Assessment Summary', columns: ['Section', 'Details'], rows: summary }] : []),
    ...(params.images?.length ? [{
      title: 'Supporting Images',
      columns: ['#', 'Image'],
      rows: params.images.map((image, index) => [index + 1, image.name]),
    }] : []),
  ];

  return buildStructuredReportPdfBytes('Technical Evaluation Sheet', tables, { orientation: 'portrait' });
}

interface PdfTableCellSpec {
  width: number;
  lines: string[];
  bold?: boolean;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
  fillRgb?: string;
  border?: 'all' | 'bottom' | 'none';
}

export function buildEvaluationSheetPdfBytes(params: {
  candidateName: string;
  evaluationId: string;
  skills: string;
  evaluationDate: string;
  overallRating: number;
  rows: TechEvaluationSheetCriterion[];
  images?: TechEvaluationSheetImage[];
  recommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  submittedBy?: string;
}): Uint8Array {
  const marginX = 36;
  const pageTopY = 756;
  const bottomLimitY = 44;
  const colWidths = [42, 128, 76, 294]; // 540pt total, matching Excel proportions (9:32:18:84)
  const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
  const leftMetaWidth = colWidths[0] + colWidths[1]; // A:B merged = 170pt
  const rightMetaWidth = colWidths[2] + colWidths[3]; // C:D merged = 370pt

  const pages: string[][] = [[]];
  let cursorY = pageTopY;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < bottomLimitY) {
      pages.push([]);
      cursorY = pageTopY;
    }
  };

  const emitRow = (cells: PdfTableCellSpec[], minHeight = 20) => {
    const lineHeights = cells.map((cell) => {
      const size = cell.fontSize ?? 9.5;
      const step = size + 3.5;
      return Math.max(1, cell.lines.length) * step + 10;
    });
    const rowHeight = Math.max(minHeight, ...lineHeights);
    ensureSpace(rowHeight);

    const ops = pages[pages.length - 1];
    const rowBottomY = cursorY - rowHeight;
    let x = marginX;

    for (const cell of cells) {
      const fontSize = cell.fontSize ?? 9.5;
      const lineStep = fontSize + 3.5;
      const border = cell.border ?? 'all';
      if (cell.fillRgb) {
        ops.push(`q ${cell.fillRgb} rg ${x.toFixed(2)} ${rowBottomY.toFixed(2)} ${cell.width.toFixed(2)} ${rowHeight.toFixed(2)} re f Q`);
      }
      if (border === 'all') {
        ops.push(`q 0 0 0 RG 0.6 w ${x.toFixed(2)} ${rowBottomY.toFixed(2)} ${cell.width.toFixed(2)} ${rowHeight.toFixed(2)} re S Q`);
      } else if (border === 'bottom') {
        ops.push(`q 0 0 0 RG 0.8 w ${x.toFixed(2)} ${rowBottomY.toFixed(2)} m ${(x + cell.width).toFixed(2)} ${rowBottomY.toFixed(2)} l S Q`);
      }

      const contentHeight = cell.lines.length * lineStep;
      let textY = cursorY - (rowHeight - contentHeight) / 2 - fontSize + 1;
      const fontRef = cell.bold ? '/F2' : '/F1';
      for (const rawLine of cell.lines) {
        const line = rawLine;
        const textWidth = estimatePdfTextWidth(line, fontSize, cell.bold);
        let textX = x + 6;
        if (cell.align === 'center') {
          textX = Math.max(x + 3, x + (cell.width - textWidth) / 2);
        } else if (cell.align === 'right') {
          textX = Math.max(x + 3, x + cell.width - textWidth - 6);
        }
        ops.push(
          `BT 0 0 0 rg ${fontRef} ${fontSize} Tf 1 0 0 1 ${textX.toFixed(2)} ${textY.toFixed(2)} Tm (${escapePdfText(line)}) Tj ET`
        );
        textY -= lineStep;
      }
      x += cell.width;
    }

    cursorY = rowBottomY;
  };

  // Row 1: Title (matches Excel Row 1)
  emitRow(
    [
      {
        width: totalWidth,
        lines: ['Technical Evaluation Sheet'],
        bold: true,
        fontSize: 15,
        align: 'center',
        border: 'bottom',
      },
    ],
    28
  );

  // Rows 2-5: Green Metadata Block (#E2EFDA, matching Excel Rows 2-5)
  const greenFill = '0.886 0.937 0.855';
  const metaRows: Array<[string, string]> = [
    ['Name of Candidate :', params.candidateName || '—'],
    ['Skill :', params.skills || '—'],
    ['Rating (1-5) :', '(1: Unsatisfactory, 2: Needs Improvement, 3: Meets Expectations, 4: Exceeds Expectations, 5: Outstanding)'],
    ['Evaluation Date :', params.evaluationDate || '—'],
  ];
  for (const [label, value] of metaRows) {
    emitRow(
      [
        {
          width: leftMetaWidth,
          lines: [label],
          bold: true,
          fontSize: 9.5,
          align: 'right',
          fillRgb: greenFill,
        },
        {
          width: rightMetaWidth,
          lines: wrapLines(value, 64),
          bold: false,
          fontSize: 9.5,
          align: 'left',
          fillRgb: greenFill,
        },
      ],
      22
    );
  }

  // Row 6: Table Header Row 1 (#F2F2F2 gray fill, matching Excel Row 6)
  const grayFill = '0.949 0.949 0.949';
  emitRow(
    [
      { width: colWidths[0], lines: ['Sr. No'], bold: true, fontSize: 9.5, align: 'center', fillRgb: grayFill },
      { width: colWidths[1], lines: ['Criteria'], bold: true, fontSize: 9.5, align: 'left', fillRgb: grayFill },
      {
        width: colWidths[2],
        lines: wrapLines("Evaluator's Rating", 12),
        bold: true,
        fontSize: 9.5,
        align: 'center',
        fillRgb: grayFill,
      },
      {
        width: colWidths[3],
        lines: ['Remarks /Notes / Observation'],
        bold: true,
        fontSize: 9.5,
        align: 'left',
        fillRgb: grayFill,
      },
    ],
    26
  );

  // Row 7: Table Sub-Header Row 2 (matching Excel Row 7)
  emitRow(
    [
      { width: colWidths[0], lines: ['Sr. No.'], bold: true, fontSize: 9.5, align: 'center' },
      { width: colWidths[1], lines: ['Key Area as per JD'], bold: true, fontSize: 9.5, align: 'center' },
      { width: colWidths[2], lines: ['Rating /5'], bold: true, fontSize: 9.5, align: 'center' },
      { width: colWidths[3], lines: ['Remark / Observation'], bold: true, fontSize: 9.5, align: 'left' },
    ],
    24
  );

  // Criteria Rows (matching Excel Rows 8+)
  params.rows.forEach((row, idx) => {
    emitRow(
      [
        { width: colWidths[0], lines: [String(idx + 1)], fontSize: 9.5, align: 'center' },
        { width: colWidths[1], lines: wrapLines(row.criterion.trim() || '—', 22), fontSize: 9.5, align: 'left' },
        {
          width: colWidths[2],
          lines: [row.rating !== null && row.rating !== undefined ? String(row.rating) : ''],
          fontSize: 9.5,
          align: 'center',
        },
        { width: colWidths[3], lines: wrapLines(row.remarks.trim() || '—', 54), fontSize: 9.5, align: 'left' },
      ],
      22
    );
  });

  // Attached Snapshots section (matching Excel)
  if (params.images && params.images.length > 0) {
    cursorY -= 12;
    emitRow(
      [
        {
          width: totalWidth,
          lines: ['Attached Snapshots / Supporting Images'],
          bold: true,
          fontSize: 9.5,
          align: 'left',
          fillRgb: grayFill,
        },
      ],
      22
    );
    params.images.forEach((img, idx) => {
      emitRow(
        [
          {
            width: totalWidth,
            lines: wrapLines(`Snapshot ${idx + 1}: ${img.name}`, 96),
            bold: true,
            fontSize: 9,
            align: 'left',
          },
        ],
        20
      );
    });
  }

  // Footer Summary Rows (matching Excel reportDetails rows)
  const reportDetails: Array<[string, string]> = [
    ['Overall Rating', params.overallRating === undefined ? '' : `${params.overallRating} / 5`],
    ['Recommendation', params.recommendation || ''],
    ['Strengths', params.strengths || ''],
    ['Weaknesses / Areas of Improvement', params.areasOfImprovement || ''],
    ['Additional Comments', params.additionalComments || ''],
    ['Submitted By', params.submittedBy || ''],
  ];
  for (const [label, value] of reportDetails) {
    if (!value) continue;
    cursorY -= 10;
    emitRow(
      [
        {
          width: totalWidth,
          lines: wrapLines(`${label}: ${value}`, 96),
          bold: true,
          fontSize: 9.5,
          align: 'left',
        },
      ],
      22
    );
  }

  return buildVectorPdfBytes(pages.map((ops) => ops.join('\n')));
}

export interface HistoryPdfRecord {
  candidateName: string;
  appliedPosition: string;
  clientName: string;
  dateLabel: string;
  outcomeLabel: string;
  ratingLabel: string;
}

export interface HistoryPdfPeriodSummary {
  periodLabel: string;
  total: number;
  completed: number;
  selected: number;
  rejected: number;
  incomplete: number;
  avgRating: string;
}

export function buildEvaluatorHistoryPdfBytes(params: {
  evaluatorName: string;
  employeeId?: string;
  department?: string;
  periodTitle: string;
  filterSubtitle?: string;
  generatedAt: string;
  totals: {
    total: number;
    completed: number;
    selected: number;
    rejected: number;
    incomplete: number;
    avgRating: string;
  };
  periodSummaries: HistoryPdfPeriodSummary[];
  records: HistoryPdfRecord[];
}): Uint8Array {
  const lines: PdfLine[] = [
    { text: 'TECHNICAL EVALUATOR EVALUATION HISTORY & APPRAISAL REPORT', bold: true, size: 13 },
    {
      text: `Evaluator: ${params.evaluatorName}${params.employeeId ? ` (${params.employeeId})` : ''}${
        params.department ? `  |  ${params.department}` : ''
      }`,
      bold: true,
      size: 10,
    },
    { text: `Report Scope: ${params.periodTitle}  |  Generated: ${params.generatedAt}`, size: 9.5 },
    ...(params.filterSubtitle ? [{ text: `Filters: ${params.filterSubtitle}`, size: 9.5 }] : []),
    { text: '--------------------------------------------------------------------------------', size: 9 },
    { text: 'APPRAISAL SUMMARY', bold: true, size: 11 },
    {
      text: `Total Evaluations: ${params.totals.total}  |  Completed: ${params.totals.completed}  |  Incomplete: ${params.totals.incomplete}`,
      size: 10,
    },
    {
      text: `Selected: ${params.totals.selected}  |  Rejected: ${params.totals.rejected}  |  Average Rating: ${params.totals.avgRating}`,
      size: 10,
    },
    { text: '', size: 8 },
  ];

  if (params.periodSummaries.length > 0) {
    lines.push({ text: 'MONTHLY / YEARLY BREAKDOWN', bold: true, size: 11 });
    for (const ps of params.periodSummaries) {
      lines.push({
        text: `${ps.periodLabel}: Total ${ps.total} | Completed ${ps.completed} (Selected ${ps.selected}, Rejected ${ps.rejected}) | Incomplete ${ps.incomplete} | Avg ${ps.avgRating}`,
        size: 9.5,
      });
    }
    lines.push({ text: '', size: 8 });
  }

  lines.push({ text: 'COMPLETE CANDIDATE EVALUATION RECORDS', bold: true, size: 11 });
  if (params.records.length === 0) {
    lines.push({ text: 'No evaluation records match the selected period.', size: 10 });
  } else {
    params.records.forEach((rec, idx) => {
      const head = wrapLines(
        `${idx + 1}. ${rec.candidateName} — ${rec.appliedPosition} (${rec.clientName})`,
        86
      );
      head.forEach((t, i) => lines.push({ text: t, bold: i === 0, size: 9.5 }));
      lines.push({
        text: `   Date: ${rec.dateLabel}  |  Outcome: ${rec.outcomeLabel}  |  Rating: ${rec.ratingLabel}`,
        size: 9,
      });
    });
  }

  return buildSimplePdfBytes(lines);
}
