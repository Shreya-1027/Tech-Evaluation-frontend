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

function buildVectorPdfBytes(pageStreams: string[]): Uint8Array {
  const encoder = new TextEncoder();
  const safePages = pageStreams.length > 0 ? pageStreams : [''];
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
