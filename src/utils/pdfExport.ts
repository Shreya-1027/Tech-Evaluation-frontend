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
  const lines: PdfLine[] = [
    { text: 'TECHNICAL EVALUATION SHEET', bold: true, size: 14 },
    { text: `Name of Candidate: ${params.candidateName}`, bold: true, size: 10.5 },
    { text: `Evaluation ID: ${params.evaluationId}   |   Evaluation Date: ${params.evaluationDate}`, size: 9.5 },
    { text: `Skill: ${params.skills || '—'}`, size: 9.5 },
    {
      text: 'Rating (1-5): 1 Unsatisfactory | 2 Needs Improvement | 3 Meets Expectations | 4 Exceeds Expectations | 5 Outstanding',
      size: 8.5,
    },
    { text: '--------------------------------------------------------------------------------', size: 9 },
    { text: 'EVALUATION CRITERIA & OBSERVATIONS', bold: true, size: 11 },
    { text: '', size: 6 },
  ];

  params.rows.forEach((row, idx) => {
    const headerWrapped = wrapLines(
      `${idx + 1}. ${row.criterion.trim()}  —  Rating: ${row.rating ?? '—'} / 5`,
      86
    );
    headerWrapped.forEach((text, i) => {
      lines.push({ text, bold: i === 0, size: 10 });
    });
    const remarkWrapped = wrapLines(`Remarks / Observation: ${row.remarks.trim() || '—'}`, 82);
    remarkWrapped.forEach((text) => {
      lines.push({ text: `   ${text}`, size: 9.5 });
    });
    lines.push({ text: '', size: 6 });
  });

  lines.push({ text: '--------------------------------------------------------------------------------', size: 9 });
  lines.push({ text: `Calculated Overall Rating: ${params.overallRating} / 5.0`, bold: true, size: 11 });
  if (params.recommendation) lines.push({ text: `Recommendation: ${params.recommendation}`, size: 10 });
  if (params.strengths) lines.push({ text: `Strengths: ${params.strengths}`, size: 9.5 });
  if (params.areasOfImprovement) lines.push({ text: `Weaknesses / Areas of Improvement: ${params.areasOfImprovement}`, size: 9.5 });
  if (params.additionalComments) lines.push({ text: `Additional Comments: ${params.additionalComments}`, size: 9.5 });
  if (params.submittedBy) lines.push({ text: `Submitted By: ${params.submittedBy}`, size: 9 });

  if (params.images && params.images.length > 0) {
    lines.push({ text: '', size: 8 });
    lines.push({ text: `Attached Snapshots (${params.images.length}):`, bold: true, size: 10 });
    params.images.forEach((img, idx) => {
      lines.push({ text: `  ${idx + 1}. ${img.name} (${Math.max(1, Math.round(img.size / 1024))} KB)`, size: 9 });
    });
  }

  return buildSimplePdfBytes(lines);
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
