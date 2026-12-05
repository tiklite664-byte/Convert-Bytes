import {
  type ConversionOptions,
  normalizeExtension,
  replaceFileExtension,
} from './conversionLogic';

export interface LocalConversionResult {
  blob: Blob;
  outputFilename: string;
  outputFormat: string;
  sizeBytes: number;
  mimeType: string;
  engineUsed: string;
  durationMs: number;
}

const LOCAL_RASTER_INPUTS = new Set(['PNG', 'JPG', 'JPEG', 'JFIF', 'WEBP', 'BMP', 'SVG', 'AVIF']);
const LOCAL_RASTER_OUTPUTS = new Set(['PNG', 'JPG', 'JPEG', 'JFIF', 'WEBP']);
const LOCAL_TEXT_DATA_PAIRS = new Set([
  'TXT->HTML',
  'HTML->TXT',
  'MD->HTML',
  'MD->TXT',
  'JSON->CSV',
  'JSON->TSV',
  'CSV->JSON',
  'CSV->TSV',
  'TSV->CSV',
  'TSV->JSON',
]);

const MIME_MAP: Record<string, string> = {
  PNG: 'image/png',
  JPG: 'image/jpeg',
  JPEG: 'image/jpeg',
  JFIF: 'image/jpeg',
  WEBP: 'image/webp',
  HTML: 'text/html;charset=utf-8',
  TXT: 'text/plain;charset=utf-8',
  JSON: 'application/json;charset=utf-8',
  CSV: 'text/csv;charset=utf-8',
  TSV: 'text/tab-separated-values;charset=utf-8',
};

export function canConvertLocally(
  fromFormat: string,
  toFormat: string,
  options?: ConversionOptions
): boolean {
  const from = normalizeExtension(fromFormat);
  const to = normalizeExtension(toFormat);
  if (!from || !to || from === to) return false;

  if (LOCAL_RASTER_INPUTS.has(from) && LOCAL_RASTER_OUTPUTS.has(to)) {
    return true;
  }

  // Only allow client text/data mode when no server-only document options are needed
  if (LOCAL_TEXT_DATA_PAIRS.has(`${from}->${to}`)) {
    return !options?.dpi && !options?.pageSize;
  }

  return false;
}

export function getLocalEngineLabel(fromFormat: string, toFormat: string): string {
  const from = normalizeExtension(fromFormat);
  const to = normalizeExtension(toFormat);
  if (LOCAL_RASTER_INPUTS.has(from) && LOCAL_RASTER_OUTPUTS.has(to)) {
    return 'Browser Canvas (Zero-Upload)';
  }
  return 'Client Data Engine (Zero-Upload)';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function markdownToSimpleHtml(md: string, title: string): string {
  const lines = md.split(/\r?\n/);
  const body = lines
    .map((raw) => {
      const line = raw.trim();
      if (!line) return '';
      if (line.startsWith('### ')) return `<h3>${escapeHtml(line.slice(4))}</h3>`;
      if (line.startsWith('## ')) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith('# ')) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith('- ') || line.startsWith('* ')) return `<li>${escapeHtml(line.slice(2))}</li>`;
      return `<p>${escapeHtml(line)}</p>`;
    })
    .filter(Boolean)
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
</head>
<body>
${body}
</body>
</html>`;
}

function markdownToPlainText(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-z]*\n?/gi, '').replace(/```/g, ''))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .trim();
}

export function parseDelimitedRows(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function serializeDelimitedRows(rows: string[][], delimiter: ',' | '\t'): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const str = cell ?? '';
          if (delimiter === ',' && /[",\r\n]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          if (delimiter === '\t') {
            return str.replace(/[\t\r\n]/g, ' ');
          }
          return str;
        })
        .join(delimiter)
    )
    .join('\n');
}

export function convertTextOrTabularLocally(
  rawText: string,
  filename: string,
  fromExt: string,
  toExt: string
): { content: string; mimeType: string } {
  const title = filename.replace(/\.[^/.]+$/, '') || 'Document';
  const pair = `${fromExt}->${toExt}`;

  if (pair === 'TXT->HTML') {
    const paragraphs = rawText
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<br />'))
      .join('\n');
    return {
      content: `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>\n<body>\n${paragraphs}\n</body>\n</html>`,
      mimeType: MIME_MAP.HTML,
    };
  }
  if (pair === 'HTML->TXT') {
    return { content: stripHtmlToPlainText(rawText), mimeType: MIME_MAP.TXT };
  }
  if (pair === 'MD->HTML') {
    return { content: markdownToSimpleHtml(rawText, title), mimeType: MIME_MAP.HTML };
  }
  if (pair === 'MD->TXT') {
    return { content: markdownToPlainText(rawText), mimeType: MIME_MAP.TXT };
  }

  if (pair === 'CSV->TSV' || pair === 'TSV->CSV') {
    const fromDelim = fromExt === 'TSV' ? '\t' : ',';
    const toDelim = toExt === 'TSV' ? '\t' : ',';
    const rows = parseDelimitedRows(rawText, fromDelim);
    return {
      content: serializeDelimitedRows(rows, toDelim),
      mimeType: MIME_MAP[toExt] || 'text/plain;charset=utf-8',
    };
  }

  if (pair === 'CSV->JSON' || pair === 'TSV->JSON') {
    const delim = fromExt === 'TSV' ? '\t' : ',';
    const rows = parseDelimitedRows(rawText, delim);
    if (rows.length === 0) {
      return { content: '[]', mimeType: MIME_MAP.JSON };
    }
    const headers = rows[0].map((h, i) => h.trim() || `column_${i + 1}`);
    const records = rows.slice(1).map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? '';
      });
      return obj;
    });
    return { content: JSON.stringify(records, null, 2), mimeType: MIME_MAP.JSON };
  }

  if (pair === 'JSON->CSV' || pair === 'JSON->TSV') {
    const parsed = JSON.parse(rawText) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const objectRows = arr.filter(
      (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    );
    const delim = toExt === 'TSV' ? '\t' : ',';
    if (objectRows.length === 0 || objectRows.length !== arr.length) {
      throw new Error('Use a JSON object or a non-empty array of JSON objects.');
    }
    const headers = Array.from(new Set(objectRows.flatMap((r) => Object.keys(r))));
    const matrix: string[][] = [
      headers,
      ...objectRows.map((r) =>
        headers.map((h) => {
          const val = r[h];
          if (val === null || val === undefined) return '';
          return typeof val === 'object' ? JSON.stringify(val) : String(val);
        })
      ),
    ];
    return { content: serializeDelimitedRows(matrix, delim), mimeType: MIME_MAP[toExt] };
  }

  throw new Error(`Unsupported local text conversion: ${pair}`);
}

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth?: number,
  maxHeight?: number
): { width: number; height: number } {
  if (!srcWidth || !srcHeight) return { width: 1, height: 1 };
  let scale = 1;
  if (maxWidth && maxWidth > 0 && srcWidth > maxWidth) {
    scale = Math.min(scale, maxWidth / srcWidth);
  }
  if (maxHeight && maxHeight > 0 && srcHeight > maxHeight) {
    scale = Math.min(scale, maxHeight / srcHeight);
  }
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

async function decodeImageInBrowser(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Browser image decoder could not load this image.'));
      el.src = objectUrl;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Image has invalid dimensions.');
    }
    return {
      width,
      height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function convertImageLocally(
  file: File,
  toExt: string,
  options: ConversionOptions
): Promise<{ blob: Blob; mimeType: string }> {
  const decoded = await decodeImageInBrowser(file);
  try {
    const rotate = options.rotate || 0;
    const rotated = rotate === 90 || rotate === 270;
    const orientedSrcW = rotated ? decoded.height : decoded.width;
    const orientedSrcH = rotated ? decoded.width : decoded.height;
    const target = computeTargetDimensions(orientedSrcW, orientedSrcH, options.width, options.height);

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    const mimeType = MIME_MAP[toExt] || 'image/png';
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const supportsFilter = typeof (ctx as unknown as { filter?: unknown }).filter === 'string';
    ctx.save();
    if (options.grayscale && supportsFilter) {
      ctx.filter = 'grayscale(100%)';
    }
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (rotate) {
      ctx.rotate((rotate * Math.PI) / 180);
    }
    const drawW = rotated ? canvas.height : canvas.width;
    const drawH = rotated ? canvas.width : canvas.height;
    ctx.translate(-drawW / 2, -drawH / 2);
    decoded.draw(ctx, drawW, drawH);
    ctx.restore();

    if (options.grayscale && !supportsFilter) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const quality = typeof options.quality === 'number' ? Math.min(1, Math.max(0.01, options.quality / 100)) : 0.9;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b && b.size > 0) resolve(b);
          else reject(new Error(`Browser encoder failed for ${toExt}.`));
        },
        mimeType,
        mimeType === 'image/png' ? undefined : quality
      );
    });
    return { blob, mimeType };
  } finally {
    decoded.cleanup();
  }
}

export async function convertLocally(
  file: File,
  fromFormat: string,
  toFormat: string,
  options: ConversionOptions = {}
): Promise<LocalConversionResult> {
  const startedAt = performance.now();
  const fromExt = normalizeExtension(fromFormat);
  const toExt = normalizeExtension(toFormat);

  if (!canConvertLocally(fromExt, toExt, options)) {
    throw new Error(`Local mode does not support ${fromExt} → ${toExt}.`);
  }

  const outputFilename = replaceFileExtension(file.name, toExt);

  if (LOCAL_RASTER_INPUTS.has(fromExt) && LOCAL_RASTER_OUTPUTS.has(toExt)) {
    const { blob, mimeType } = await convertImageLocally(file, toExt, options);
    return {
      blob,
      outputFilename,
      outputFormat: toExt,
      sizeBytes: blob.size,
      mimeType,
      engineUsed: getLocalEngineLabel(fromExt, toExt),
      durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
    };
  }

  const rawText = await file.text();
  const { content, mimeType } = convertTextOrTabularLocally(rawText, file.name, fromExt, toExt);
  const blob = new Blob([content], { type: mimeType });
  return {
    blob,
    outputFilename,
    outputFormat: toExt,
    sizeBytes: blob.size,
    mimeType,
    engineUsed: getLocalEngineLabel(fromExt, toExt),
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
  };
}

// Lightweight CRC32 + Store ZIP builder for client-side batch ZIP downloads
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBytes(entries: { filename: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  const usedNames = new Set<string>();
  let offset = 0;

  for (const entry of entries) {
    let cleanName = entry.filename.replace(/^[\\/]+/, '').replace(/[\\]/g, '/') || 'file';
    if (usedNames.has(cleanName)) {
      const dot = cleanName.lastIndexOf('.');
      let idx = 2;
      while (usedNames.has(dot > 0 ? `${cleanName.slice(0, dot)}-${idx}${cleanName.slice(dot)}` : `${cleanName}-${idx}`)) {
        idx++;
      }
      cleanName = dot > 0 ? `${cleanName.slice(0, dot)}-${idx}${cleanName.slice(dot)}` : `${cleanName}-${idx}`;
    }
    usedNames.add(cleanName);

    const nameBytes = encoder.encode(cleanName);
    const data = entry.data;
    const sum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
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

  const totalBytes = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

export function buildZipBlob(entries: { filename: string; data: Uint8Array }[]): Blob {
  const bytes = buildZipBytes(entries);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}
