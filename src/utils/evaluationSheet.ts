import { TechEvaluationSheetCriterion, TechEvaluationSheetImage } from '../types';

export function createDefaultEvaluationSheetRows(): TechEvaluationSheetCriterion[] {
  return Array.from({ length: 8 }, (_, index) => ({
    id: `criterion-${index + 1}`,
    criterion: '',
    rating: null,
    remarks: '',
  }));
}

export function isEvaluationSheetComplete(criteria: TechEvaluationSheetCriterion[]): {
  complete: boolean;
  filledRows: TechEvaluationSheetCriterion[];
  error?: string;
} {
  const startedRows = criteria.filter(
    (c) => c.criterion.trim() !== '' || c.rating !== null || c.remarks.trim() !== ''
  );
  if (startedRows.length === 0) {
    return {
      complete: false,
      filledRows: [],
      error: 'Fill at least one criterion row (Criterion, Rating 1-5, and Remarks) before submitting or exporting.',
    };
  }
  const hasIncomplete = startedRows.some(
    (c) =>
      !c.criterion.trim() ||
      c.rating === null ||
      Number.isNaN(c.rating) ||
      c.rating < 1 ||
      c.rating > 5 ||
      !c.remarks.trim()
  );
  if (hasIncomplete) {
    return {
      complete: false,
      filledRows: [],
      error: 'Every started row must have Criterion, Rating (1-5), and Remarks filled. Incomplete sheets cannot be shared.',
    };
  }
  return { complete: true, filledRows: startedRows };
}

function escapeXml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORED (method 0)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localChunks.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralChunks.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  out.set(eocd, cursor);
  return out;
}

export function buildWordDocxBytes(title: string, paragraphs: string[]): Uint8Array {
  const enc = new TextEncoder();
  const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const paragraph = (value: string, bold = false) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(value)}</w:t></w:r></w:p>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(title, true)}${paragraphs.map((line) => paragraph(line)).join('')}<w:sectPr/></w:body></w:document>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relationships = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return buildStoredZip([
    { name: '[Content_Types].xml', data: enc.encode(types) },
    { name: '_rels/.rels', data: enc.encode(relationships) },
    { name: 'word/document.xml', data: enc.encode(document) },
  ]);
}

export function downloadWordDocx(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
  const url = URL.createObjectURL(new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename.toLowerCase().endsWith('.docx') ? filename : `${filename}.docx`;
  anchor.click(); URL.revokeObjectURL(url);
}

export interface PreparedExcelImage {
  name: string;
  extension: 'png' | 'jpeg';
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

async function prepareImageForExcel(img: TechEvaluationSheetImage): Promise<PreparedExcelImage | null> {
  try {
    const rawBuf = new Uint8Array(await img.file.arrayBuffer());
    const lowerName = img.name.toLowerCase();
    const isPng = img.type === 'image/png' || lowerName.endsWith('.png');
    const isJpeg = img.type === 'image/jpeg' || img.type === 'image/jpg' || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg');

    // Measure dimensions (and convert webp to png for maximum Excel desktop compatibility)
    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const dims = await new Promise<{ width: number; height: number; pngBytes?: Uint8Array }>((resolve) => {
        const objectUrl = URL.createObjectURL(img.file);
        const el = new Image();
        el.onload = () => {
          const width = el.naturalWidth || 640;
          const height = el.naturalHeight || 360;
          if (!isPng && !isJpeg) {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(el, 0, 0);
            canvas.toBlob((blob) => {
              URL.revokeObjectURL(objectUrl);
              if (blob) {
                blob.arrayBuffer().then((ab) => resolve({ width, height, pngBytes: new Uint8Array(ab) }));
              } else {
                resolve({ width, height });
              }
            }, 'image/png');
          } else {
            URL.revokeObjectURL(objectUrl);
            resolve({ width, height });
          }
        };
        el.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ width: 640, height: 360 });
        };
        el.src = objectUrl;
      });

      if (dims.pngBytes) {
        return { name: img.name, extension: 'png', bytes: dims.pngBytes, widthPx: dims.width, heightPx: dims.height };
      }
      return {
        name: img.name,
        extension: isPng ? 'png' : 'jpeg',
        bytes: rawBuf,
        widthPx: dims.width,
        heightPx: dims.height,
      };
    }

    return {
      name: img.name,
      extension: isPng ? 'png' : 'jpeg',
      bytes: rawBuf,
      widthPx: 640,
      heightPx: 360,
    };
  } catch {
    return null;
  }
}

function strCell(ref: string, value: string, style: number): string {
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numCell(ref: string, value: number, style: number): string {
  return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
}

function emptyCell(ref: string, style: number): string {
  return `<c r="${ref}" s="${style}"/>`;
}

export function buildEvaluationSheetXlsxBytes({
  candidateName,
  skills,
  evaluationDate,
  rows,
  preparedImages = [],
  overallRating,
  recommendation,
  strengths,
  areasOfImprovement,
  additionalComments,
  submittedBy,
}: {
  candidateName: string;
  evaluationId: string;
  skills: string;
  evaluationDate: string;
  rows: TechEvaluationSheetCriterion[];
  preparedImages?: PreparedExcelImage[];
  overallRating?: number;
  recommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  submittedBy?: string;
}): Uint8Array {
  const encoder = new TextEncoder();
  const sheetRowsXml: string[] = [];
  const mergeRefs: string[] = [
    'A1:D1',
    'A2:B2',
    'C2:D2',
    'A3:B3',
    'C3:D3',
    'A4:B4',
    'C4:D4',
    'A5:B5',
    'C5:D5',
  ];

  // Row 1: Title
  sheetRowsXml.push(
    `<row r="1" ht="28" customHeight="1">${strCell('A1', 'Technical Evaluation Sheet', 1)}${emptyCell('B1', 1)}${emptyCell('C1', 1)}${emptyCell('D1', 1)}</row>`
  );

  // Rows 2-5: Green Metadata Block matching target template
  const metaRows: Array<[number, string, string]> = [
    [2, 'Name of Candidate :', candidateName],
    [3, 'Skill :', skills || '—'],
    [4, 'Rating (1-5) :', '(1: Unsatisfactory, 2: Needs Improvement, 3: Meets Expectations, 4: Exceeds Expectations, 5: Outstanding)'],
    [5, 'Evaluation Date :', evaluationDate],
  ];
  for (const [rIdx, label, val] of metaRows) {
    sheetRowsXml.push(
      `<row r="${rIdx}" ht="22" customHeight="1">${strCell(`A${rIdx}`, label, 2)}${emptyCell(`B${rIdx}`, 2)}${strCell(`C${rIdx}`, val, 3)}${emptyCell(`D${rIdx}`, 3)}</row>`
    );
  }

  // Row 6: Table Header Row 1 (Gray fill)
  sheetRowsXml.push(
    `<row r="6" ht="30" customHeight="1">${strCell('A6', 'Sr. No', 5)}${strCell('B6', 'Criteria', 4)}${strCell('C6', "Evaluator's Rating", 5)}${strCell('D6', 'Remarks /Notes / Observation', 4)}</row>`
  );

  // Row 7: Table Sub-Header Row 2
  sheetRowsXml.push(
    `<row r="7" ht="28" customHeight="1">${strCell('A7', 'Sr. No.', 6)}${strCell('B7', 'Key Area as per JD', 6)}${strCell('C7', 'Rating /5', 6)}${strCell('D7', 'Remark / Observation', 7)}</row>`
  );

  // Criteria rows (8+)
  let currentRow = 8;
  rows.forEach((row, idx) => {
    const ratingXml =
      row.rating !== null && row.rating !== undefined
        ? numCell(`C${currentRow}`, Number(row.rating), 8)
        : emptyCell(`C${currentRow}`, 8);
    const estLines = Math.max(1, Math.ceil((row.remarks || '').length / 72), Math.ceil((row.criterion || '').length / 28));
    const rowHeight = Math.max(24, estLines * 16 + 8);
    sheetRowsXml.push(
      `<row r="${currentRow}" ht="${rowHeight}" customHeight="1">${numCell(`A${currentRow}`, idx + 1, 8)}${strCell(`B${currentRow}`, row.criterion, 9)}${ratingXml}${strCell(`D${currentRow}`, row.remarks, 9)}</row>`
    );
    currentRow++;
  });

  // Attached Snapshots at the end of the evaluation table
  const imageAnchors: Array<{ relId: string; fromRow0: number; cx: number; cy: number; name: string }> = [];
  if (preparedImages.length > 0) {
    currentRow += 1; // 1 blank spacer row
    sheetRowsXml.push(
      `<row r="${currentRow}" ht="24" customHeight="1">${strCell(`A${currentRow}`, 'Attached Snapshots / Supporting Images', 10)}${emptyCell(`B${currentRow}`, 10)}${emptyCell(`C${currentRow}`, 10)}${emptyCell(`D${currentRow}`, 10)}</row>`
    );
    mergeRefs.push(`A${currentRow}:D${currentRow}`);
    currentRow++;

    preparedImages.forEach((img, idx) => {
      sheetRowsXml.push(
        `<row r="${currentRow}" ht="20" customHeight="1">${strCell(`A${currentRow}`, `Snapshot ${idx + 1}: ${img.name}`, 7)}${emptyCell(`B${currentRow}`, 7)}${emptyCell(`C${currentRow}`, 7)}${emptyCell(`D${currentRow}`, 7)}</row>`
      );
      mergeRefs.push(`A${currentRow}:D${currentRow}`);

      // Scale image width up to 540px while preserving aspect ratio
      const maxWidthPx = 540;
      const scale = img.widthPx > maxWidthPx ? maxWidthPx / img.widthPx : 1;
      const displayW = Math.max(120, Math.round(img.widthPx * scale));
      const displayH = Math.max(80, Math.round(img.heightPx * scale));
      const EMU_PER_PX = 9525;

      const anchorStartRow0 = currentRow; // 0-indexed row immediately below caption row
      imageAnchors.push({
        relId: `rId${idx + 1}`,
        fromRow0: anchorStartRow0,
        cx: displayW * EMU_PER_PX,
        cy: displayH * EMU_PER_PX,
        name: img.name,
      });

      // Advance rows so consecutive snapshots never overlap vertically (~20px per default row)
      const rowsSpanned = Math.ceil(displayH / 20) + 2;
      currentRow += rowsSpanned;
    });
  }

  const reportDetails: Array<[string, string]> = [
    ['Overall Rating', overallRating === undefined ? '' : `${overallRating} / 5`],
    ['Recommendation', recommendation || ''],
    ['Strengths', strengths || ''],
    ['Weaknesses / Areas of Improvement', areasOfImprovement || ''],
    ['Additional Comments', additionalComments || ''],
    ['Submitted By', submittedBy || ''],
  ];
  for (const [label, value] of reportDetails) {
    if (!value) continue;
    currentRow += 1;
    sheetRowsXml.push(`<row r="${currentRow}" ht="24" customHeight="1">${strCell(`A${currentRow}`, `${label}: ${value}`, 7)}${emptyCell(`B${currentRow}`, 7)}${emptyCell(`C${currentRow}`, 7)}${emptyCell(`D${currentRow}`, 7)}</row>`);
    mergeRefs.push(`A${currentRow}:D${currentRow}`);
  }

  const hasDrawings = imageAnchors.length > 0;
  const maxRow = Math.max(7, currentRow - 1);

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetPr><outlinePr summaryBelow="1" summaryRight="1"/><pageSetUpPr/></sheetPr>
  <dimension ref="A1:D${maxRow}"/>
  <sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>
  <sheetFormatPr baseColWidth="8" defaultRowHeight="20"/>
  <cols>
    <col min="1" max="1" width="9" customWidth="1"/>
    <col min="2" max="2" width="32" customWidth="1"/>
    <col min="3" max="3" width="18" customWidth="1"/>
    <col min="4" max="4" width="84" customWidth="1"/>
  </cols>
  <sheetData>
    ${sheetRowsXml.join('\n    ')}
  </sheetData>
  <mergeCells count="${mergeRefs.length}">
    ${mergeRefs.map((ref) => `<mergeCell ref="${ref}"/>`).join('\n    ')}
  </mergeCells>
  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
  ${hasDrawings ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="0"/>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="15"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView activeTab="0"/></bookViews>
  <sheets>
    <sheet name="Tech Sheet" sheetId="1" state="visible" r:id="rId1"/>
  </sheets>
  <calcPr calcId="124519" fullCalcOnLoad="1"/>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasDrawings ? '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' : ''}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${hasDrawings ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}
</Types>`;

  const zipEntries: Array<{ name: string; data: Uint8Array }> = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheet1Xml) },
  ];

  if (hasDrawings) {
    const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

    const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${preparedImages
        .map(
          (img, idx) =>
            `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${idx + 1}.${img.extension}"/>`
        )
        .join('\n  ')}
</Relationships>`;

    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  ${imageAnchors
        .map(
          (anchor, idx) => `<xdr:oneCellAnchor>
    <xdr:from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${anchor.fromRow0}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:ext cx="${anchor.cx}" cy="${anchor.cy}"/>
    <xdr:pic>
      <xdr:nvPicPr><xdr:cNvPr id="${idx + 1}" name="${escapeXml(anchor.name)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>
      <xdr:blipFill><a:blip r:embed="${anchor.relId}" cstate="print"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
      <xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${anchor.cx}" cy="${anchor.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>`
        )
        .join('\n  ')}
</xdr:wsDr>`;

    zipEntries.push({ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: encoder.encode(sheetRelsXml) });
    zipEntries.push({ name: 'xl/drawings/drawing1.xml', data: encoder.encode(drawingXml) });
    zipEntries.push({ name: 'xl/drawings/_rels/drawing1.xml.rels', data: encoder.encode(drawingRelsXml) });

    preparedImages.forEach((img, idx) => {
      zipEntries.push({ name: `xl/media/image${idx + 1}.${img.extension}`, data: img.bytes });
    });
  }

  return buildStoredZip(zipEntries);
}

export async function exportEvaluationSheetToExcel({
  candidateName,
  evaluationId,
  skills,
  evaluationDate,
  rows,
  images = [],
  overallRating,
  recommendation,
  strengths,
  areasOfImprovement,
  additionalComments,
  submittedBy,
}: {
  candidateName: string;
  evaluationId: string;
  skills: string;
  evaluationDate: string;
  rows: TechEvaluationSheetCriterion[];
  images?: TechEvaluationSheetImage[];
  overallRating?: number;
  recommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  submittedBy?: string;
}): Promise<void> {
  const prepared = (await Promise.all(images.map((img) => prepareImageForExcel(img)))).filter(
    (item): item is PreparedExcelImage => Boolean(item)
  );

  const xlsxBytes = buildEvaluationSheetXlsxBytes({
    candidateName,
    evaluationId,
    skills,
    evaluationDate,
    rows,
    preparedImages: prepared,
    overallRating,
    recommendation,
    strengths,
    areasOfImprovement,
    additionalComments,
    submittedBy,
  });

  const safeName = candidateName.trim().replace(/[^a-z0-9_-]+/gi, '_') || 'candidate';
  const blob = new Blob([new Uint8Array(xlsxBytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}_${evaluationId}_evaluation_sheet.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildEvaluationSheetDocxBytes(params: {
  candidateName: string; evaluationId: string; skills: string; evaluationDate: string;
  overallRating: number; rows: TechEvaluationSheetCriterion[]; recommendation?: string;
  strengths?: string; areasOfImprovement?: string; additionalComments?: string; submittedBy?: string;
}): Uint8Array {
  const enc = new TextEncoder();
  const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const paragraph = (value: string, bold = false) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(value)}</w:t></w:r></w:p>`;
  const body = [
    paragraph('TECHNICAL EVALUATION SHEET', true),
    paragraph(`Candidate: ${params.candidateName}`),
    paragraph(`Evaluation ID: ${params.evaluationId} | Date: ${params.evaluationDate}`),
    paragraph(`Technical criteria: ${params.skills || '—'}`),
    paragraph(`Submitted by: ${params.submittedBy || 'Evaluator'}`),
    paragraph('Evaluation Criteria and Observations', true),
    ...params.rows.flatMap((row, index) => [paragraph(`${index + 1}. ${row.criterion} | Rating: ${row.rating ?? '—'} / 5`, true), paragraph(`Observation: ${row.remarks || '—'}`)]),
    paragraph(`Overall score: ${params.overallRating} / 5`, true),
    paragraph(`Recommendation: ${params.recommendation || '—'}`),
    paragraph(`Strengths: ${params.strengths || '—'}`),
    paragraph(`Weaknesses / areas to improve: ${params.areasOfImprovement || '—'}`),
    paragraph(`Additional comments: ${params.additionalComments || '—'}`),
  ].join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr/></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return buildStoredZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rels) },
    { name: 'word/document.xml', data: enc.encode(documentXml) },
  ]);
}

export function downloadEvaluationSheetDocx(bytes: Uint8Array, filename: string): void {
  const data = new Uint8Array(bytes.byteLength); data.set(bytes);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const link = document.createElement('a'); link.href = url; link.download = filename.toLowerCase().endsWith('.docx') ? filename : `${filename}.docx`;
  link.click(); URL.revokeObjectURL(url);
}
