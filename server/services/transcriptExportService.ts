import zlib from 'zlib';
import type { getTranscriptBundle } from './transcriptionService.ts';

type TranscriptBundle = NonNullable<ReturnType<typeof getTranscriptBundle>>;

function escapePdfText(text: string): string {
  // Strip unsupported non-ASCII control characters cleanly while keeping standard Latin printable text
  const ascii = text.replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function generateTranscriptPdf(bundle: TranscriptBundle): Buffer {
  const contentLines: Array<{ text: string; bold?: boolean; size?: number }> = [
    { text: 'TECHNICAL INTERVIEW QUESTION & ANSWER TRANSCRIPT', bold: true, size: 13 },
    { text: `Interview ID: ${bundle.interview_id}   |   Status: ${bundle.status}`, size: 9 },
    { text: `Candidate: ${bundle.candidate_name}   |   Position: ${bundle.applied_position}`, size: 10 },
    { text: `Evaluator: ${bundle.evaluator_name || 'Unassigned'}   |   Client: ${bundle.client_name}`, size: 10 },
    {
      text: `Date: ${bundle.scheduled_start || bundle.created_at}   |   Duration: ${bundle.duration_mins || 60} mins`,
      size: 9,
    },
    { text: '--------------------------------------------------------------------------------', size: 9 },
  ];

  if (bundle.questions.length === 0) {
    contentLines.push({ text: 'No structured questions recorded yet.', size: 10 });
  } else {
    for (const q of bundle.questions) {
      const prefix = q.parentQuestionId ? `Follow-up ${q.questionNumber}` : `Question ${q.questionNumber}`;
      const qWrapped = wrapLines(`${prefix} [${q.questionTimestamp}] (${q.status}): ${q.questionText}`, 86);
      for (let i = 0; i < qWrapped.length; i++) {
        contentLines.push({ text: qWrapped[i], bold: i === 0, size: 10 });
      }
      if (q.answer) {
        const aWrapped = wrapLines(
          `Candidate Answer [${q.answer.answerStartTimestamp} - ${q.answer.answerEndTimestamp}, ${q.answer.answerDurationSecs}s]: ${q.answer.answerText}`,
          84
        );
        for (const l of aWrapped) {
          contentLines.push({ text: `  ${l}`, size: 9.5 });
        }
      } else {
        contentLines.push({ text: '  [No candidate answer recorded]', size: 9.5 });
      }
      contentLines.push({ text: '', size: 8 });
    }
  }

  // Paginate (approx 48 lines per page)
  const pages: Array<typeof contentLines> = [];
  const linesPerPage = 46;
  for (let i = 0; i < contentLines.length; i += linesPerPage) {
    pages.push(contentLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([]);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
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
    objects.push(
      `${pageObjId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >> endobj`
    );
    objects.push(
      `${contentObjId} 0 obj << /Length ${Buffer.byteLength(streamStr, 'utf8')} >> stream\n${streamStr}\nendstream endobj`
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

// ---------- Pure-Node OOXML (.docx) ZIP Builder ----------

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries: Array<{ name: string; content: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const compressed = zlib.deflateRawSync(entry.content);
    const crc = crc32(entry.content);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.content.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.content.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function docxParagraph(text: string, bold = false): string {
  const rPr = bold ? '<w:rPr><w:b/></w:rPr>' : '';
  return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export function generateTranscriptDocx(bundle: TranscriptBundle): Buffer {
  const paragraphs: string[] = [
    docxParagraph('TECHNICAL INTERVIEW QUESTION & ANSWER TRANSCRIPT', true),
    docxParagraph(`Interview ID: ${bundle.interview_id} | Status: ${bundle.status}`),
    docxParagraph(`Candidate: ${bundle.candidate_name} | Technical Position: ${bundle.applied_position}`),
    docxParagraph(`Evaluator: ${bundle.evaluator_name || 'Unassigned'} | Client: ${bundle.client_name}`),
    docxParagraph(`Interview Date: ${bundle.scheduled_start || bundle.created_at} | Duration: ${bundle.duration_mins || 60} mins`),
    docxParagraph(''),
  ];

  if (bundle.questions.length === 0) {
    paragraphs.push(docxParagraph('No structured questions recorded yet.'));
  } else {
    for (const q of bundle.questions) {
      const label = q.parentQuestionId ? `Follow-up Question ${q.questionNumber}` : `Question ${q.questionNumber}`;
      paragraphs.push(docxParagraph(`${label} [${q.questionTimestamp}] (${q.status}): ${q.questionText}`, true));
      if (q.answer) {
        paragraphs.push(
          docxParagraph(
            `Candidate Answer [${q.answer.answerStartTimestamp} - ${q.answer.answerEndTimestamp}, ${q.answer.answerDurationSecs}s]: ${q.answer.answerText}`
          )
        );
      } else {
        paragraphs.push(docxParagraph('Candidate Answer: [Unanswered]'));
      }
      paragraphs.push(docxParagraph(''));
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n    ')}
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return createZipBuffer([
    { name: '[Content_Types].xml', content: Buffer.from(contentTypesXml, 'utf8') },
    { name: '_rels/.rels', content: Buffer.from(relsXml, 'utf8') },
    { name: 'word/document.xml', content: Buffer.from(documentXml, 'utf8') },
  ]);
}
