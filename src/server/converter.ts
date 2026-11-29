import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import AdmZip from 'adm-zip';
import type { Archiver, ArchiverOptions } from 'archiver';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import ffmpegStatic from 'ffmpeg-static';
import * as yaml from 'js-yaml';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { PDFParse } from 'pdf-parse';
import sharp from 'sharp';
import * as tar from 'tar';
import TurndownService from 'turndown';
import * as XLSXNamespace from 'xlsx';
import {
  type ConversionOptions,
  normalizeExtension,
  parseTrimTimestampSeconds,
  replaceFileExtension,
} from '../utils/conversionLogic';
import { flattenRecord, parseXmlForSpreadsheet } from './xmlParser';
import {
  featuresToCsv,
  featuresToGeoJson,
  featuresToGpx,
  featuresToKml,
  featuresToSvg,
  featuresToTextSummary,
  parseGeoFeatures,
} from './geoConverter';
import { sanitizeConversionOptions } from './urlSafety';

const require = createRequire(import.meta.url);
const { ZipArchive, TarArchive } = require('archiver') as unknown as {
  ZipArchive: new (options?: ArchiverOptions) => Archiver;
  TarArchive: new (options?: ArchiverOptions) => Archiver;
};
const seekBzip = require('seek-bzip') as { decode: (buf: Uint8Array) => Uint8Array };
const XLSX = (XLSXNamespace as unknown as { default?: typeof XLSXNamespace }).default || XLSXNamespace;

const execFileAsync = promisify(execFile);
export const FFMPEG_BIN = ffmpegStatic || 'ffmpeg';

export interface ConversionResult {
  outputPath: string;
  outputFilename: string;
  mimeType: string;
  engineUsed: string;
  durationMs: number;
  sizeBytes: number;
}

const MIME_MAP: Record<string, string> = {
  PDF: 'application/pdf',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ODT: 'application/vnd.oasis.opendocument.text',
  HTML: 'text/html',
  HTM: 'text/html',
  MD: 'text/markdown',
  TXT: 'text/plain',
  RTF: 'application/rtf',
  EPUB: 'application/epub+zip',
  FB2: 'application/x-fictionbook+xml',
  PNG: 'image/png',
  JPG: 'image/jpeg',
  JPEG: 'image/jpeg',
  WEBP: 'image/webp',
  GIF: 'image/gif',
  BMP: 'image/bmp',
  TIFF: 'image/tiff',
  TIF: 'image/tiff',
  ICO: 'image/x-icon',
  AVIF: 'image/avif',
  SVG: 'image/svg+xml',
  EPS: 'application/postscript',
  PS: 'application/postscript',
  TGA: 'image/x-tga',
  PPM: 'image/x-portable-pixmap',
  MP3: 'audio/mpeg',
  WAV: 'audio/wav',
  AAC: 'audio/aac',
  FLAC: 'audio/flac',
  OGG: 'audio/ogg',
  OPUS: 'audio/opus',
  M4A: 'audio/mp4',
  WMA: 'audio/x-ms-wma',
  AIFF: 'audio/aiff',
  AC3: 'audio/ac3',
  MP4: 'video/mp4',
  WEBM: 'video/webm',
  MKV: 'video/x-matroska',
  AVI: 'video/x-msvideo',
  MOV: 'video/quicktime',
  FLV: 'video/x-flv',
  WMV: 'video/x-ms-wmv',
  M4V: 'video/x-m4v',
  '3GP': 'video/3gpp',
  OGV: 'video/ogg',
  TS: 'video/mp2t',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ODS: 'application/vnd.oasis.opendocument.spreadsheet',
  CSV: 'text/csv',
  TSV: 'text/tab-separated-values',
  JSON: 'application/json',
  YAML: 'application/yaml',
  XML: 'application/xml',
  ZIP: 'application/zip',
  TAR: 'application/x-tar',
  TGZ: 'application/gzip',
  'TAR.GZ': 'application/gzip',
  GZ: 'application/gzip',
  TTF: 'font/ttf',
  OTF: 'font/otf',
  WOFF: 'font/woff',
  GEOJSON: 'application/geo+json',
  KML: 'application/vnd.google-earth.kml+xml',
  KMZ: 'application/vnd.google-earth.kmz',
  GPX: 'application/gpx+xml',
};

export function getMimeType(ext: string): string {
  return MIME_MAP[normalizeExtension(ext)] || 'application/octet-stream';
}

const IMAGE_EXTS = new Set([
  'PNG', 'JPG', 'JPEG', 'JFIF', 'WEBP', 'GIF', 'BMP', 'TIFF', 'TIF', 'ICO',
  'AVIF', 'TGA', 'PPM', 'EXR', 'SVG',
]);

const VIDEO_EXTS = new Set([
  '3G2', '3GP', 'ASF', 'AVI', 'DV', 'FLV', 'GIF', 'M2TS', 'M4V', 'MKV',
  'MOD', 'MOV', 'MP4', 'MPEG', 'MPG', 'MTS', 'MXF', 'OGV', 'TS', 'VOB',
  'WEBM', 'WMV',
]);
const VIDEO_SOURCE_EXTS = new Set(
  Array.from(VIDEO_EXTS).filter((ext) => !['M2TS', 'MTS', 'TS'].includes(ext))
);

const AUDIO_EXTS = new Set([
  'AAC', 'AC3', 'AIF', 'AIFC', 'AIFF', 'AMR', 'AU', 'CAF', 'FLAC', 'M4A',
  'M4B', 'MP3', 'OGA', 'OGG', 'OPUS', 'VOC', 'WAV', 'WEBA', 'WMA',
]);

const SHEET_EXTS = new Set(['XLSX', 'XLS', 'ODS', 'CSV', 'TSV', 'JSON', 'YAML', 'XML']);
const ARCHIVE_EXTS = new Set(['ZIP', 'JAR', 'TAR', 'TGZ', 'TAR.GZ', 'GZ', 'BZ2']);
const DOC_EXTS = new Set(['PDF', 'DOCX', 'DOCM', 'DOTX', 'DOC', 'ODT', 'HTML', 'HTM', 'MD', 'TXT', 'RTF', 'RST', 'TEX', 'ABW', 'ZABW', 'HWPX', 'EPUB', 'FB2', 'CBZ', 'PPTX', 'PPSX', 'POTX', 'ODP']);

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripRtf(rtf: string): string {
  // Strip common header destination groups safely without wiping body text
  let cleaned = rtf
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*\\[^}]*)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, '')
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\{\\\*?[^{}]*\}/g, '')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!cleaned) {
    cleaned = rtf
      .replace(/\\[a-zA-Z]+-?\d*\s?/g, ' ')
      .replace(/[{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return cleaned;
}

function buildRtf(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\par\n');
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Helvetica;}}\\fs22\n${escaped}\n}`;
}

function buildOdtBuffer(text: string, title: string): Buffer {
  const zip = new AdmZip();
  zip.addFile('mimetype', Buffer.from('application/vnd.oasis.opendocument.text', 'utf8'));
  zip.addFile(
    'META-INF/manifest.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`,
      'utf8'
    )
  );
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => `<text:p>${escapeHtml(line)}</text:p>`)
    .join('\n      ');
  zip.addFile(
    'content.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body>
    <office:text>
      <text:h text:outline-level="1">${escapeHtml(title)}</text:h>
      ${paragraphs}
    </office:text>
  </office:body>
</office:document-content>`,
      'utf8'
    )
  );
  return zip.toBuffer();
}

function buildEpubBuffer(htmlBody: string, title: string): Buffer {
  const zip = new AdmZip();
  zip.addFile('mimetype', Buffer.from('application/epub+zip', 'utf8'));
  zip.addFile(
    'META-INF/container.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
      'utf8'
    )
  );
  zip.addFile(
    'OEBPS/content.opf',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${escapeHtml(title)}</dc:title>
    <dc:language>en</dc:language>
    <dc:identifier id="bookid">urn:uuid:convertbytes-export</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="chapter1"/>
  </spine>
</package>`,
      'utf8'
    )
  );
  zip.addFile(
    'OEBPS/toc.ncx',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:convertbytes-export"/></head>
  <docTitle><text>${escapeHtml(title)}</text></docTitle>
  <navMap>
    <navPoint id="navPoint-1" playOrder="1">
      <navLabel><text>${escapeHtml(title)}</text></navLabel>
      <content src="chapter1.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`,
      'utf8'
    )
  );
  zip.addFile(
    'OEBPS/chapter1.xhtml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${escapeHtml(title)}</title></head>
<body>
${htmlBody}
</body>
</html>`,
      'utf8'
    )
  );
  return zip.toBuffer();
}

function buildFb2(text: string, title: string): string {
  const paras = text
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((l) => `      <p>${escapeHtml(l)}</p>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">
  <description>
    <title-info>
      <book-title>${escapeHtml(title)}</book-title>
      <lang>en</lang>
    </title-info>
  </description>
  <body>
    <section>
      <title><p>${escapeHtml(title)}</p></title>
${paras}
    </section>
  </body>
</FictionBook>`;
}

async function renderTextToPdfBuffer(
  text: string,
  title: string,
  pageSize: ConversionOptions['pageSize'] = 'A4'
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dims: [number, number] =
    pageSize === 'Letter' ? [612, 792] : pageSize === 'Legal' ? [612, 1008] : [595.28, 841.89];
  const margin = 52;
  const maxWidth = dims[0] - margin * 2;

  let page = pdfDoc.addPage(dims);
  let y = dims[1] - margin;

  // Sanitize characters outside WinAnsi so pdf-lib never throws on exotic glyphs
  const sanitizeWinAnsi = (s: string) =>
    s
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2014/g, '--')
      .replace(/\u2013/g, '-')
      .replace(/\u2022/g, '*')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');

  const cleanTitle = sanitizeWinAnsi(title);
  page.drawText(cleanTitle.slice(0, 75), {
    x: margin,
    y,
    size: 16,
    font: bold,
    color: rgb(0.12, 0.12, 0.12),
  });
  y -= 28;

  const rawLines = text.split(/\r?\n/);
  const fontSize = 10.5;
  const lineHeight = 15.5;

  for (const rawLine of rawLines) {
    const clean = sanitizeWinAnsi(rawLine);
    if (!clean.trim()) {
      y -= lineHeight * 0.7;
      if (y < margin) {
        page = pdfDoc.addPage(dims);
        y = dims[1] - margin;
      }
      continue;
    }

    const words = clean.split(/\s+/);
    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (regular.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          if (y < margin) {
            page = pdfDoc.addPage(dims);
            y = dims[1] - margin;
          }
          page.drawText(currentLine, {
            x: margin,
            y,
            size: fontSize,
            font: regular,
            color: rgb(0.15, 0.15, 0.15),
          });
          y -= lineHeight;
        }
        currentLine = word;
      }
    }
    if (currentLine) {
      if (y < margin) {
        page = pdfDoc.addPage(dims);
        y = dims[1] - margin;
      }
      page.drawText(currentLine, {
        x: margin,
        y,
        size: fontSize,
        font: regular,
        color: rgb(0.15, 0.15, 0.15),
      });
      y -= lineHeight;
    }
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

async function renderTextToDocxBuffer(text: string, title: string): Promise<Buffer> {
  const lines = text.split(/\r?\n/);
  const paragraphs = [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
    ...lines.map(
      (line) =>
        new Paragraph({
          children: [new TextRun(line)],
        })
    ),
  ];
  const doc = new Document({ sections: [{ children: paragraphs }] });
  return Packer.toBuffer(doc);
}

async function extractDocumentContent(
  inputPath: string,
  fromExt: string
): Promise<{ text: string; html: string; title: string }> {
  const title = path.basename(inputPath, path.extname(inputPath));
  const turndown = new TurndownService();

  if (fromExt === 'PDF') {
    const data = fs.readFileSync(inputPath);
    const parser = new PDFParse({ data });
    try {
      const parsed = await parser.getText();
      const text = (parsed.text || '').trim() || '(No extractable text found in PDF)';
      const html = text
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
        .join('\n');
      return { text, html, title };
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (fromExt === 'DOCX' || fromExt === 'DOCM' || fromExt === 'DOTX') {
    const htmlRes = await mammoth.convertToHtml({ path: inputPath });
    const rawRes = await mammoth.extractRawText({ path: inputPath });
    return {
      text: rawRes.value.trim(),
      html: htmlRes.value || `<p>${escapeHtml(rawRes.value)}</p>`,
      title,
    };
  }

  if (fromExt === 'ODT') {
    const zip = new AdmZip(inputPath);
    const contentXml = zip.readAsText('content.xml');
    const text = contentXml
      .replace(/<text:p[^>]*>/g, '\n')
      .replace(/<text:h[^>]*>/g, '\n## ')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim();
    const html = `<div>${text.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>`;
    return { text, html, title };
  }

  if (fromExt === 'PPTX' || fromExt === 'PPSX' || fromExt === 'POTX') {
    const zip = new AdmZip(inputPath);
    const slideEntries = zip
      .getEntries()
      .filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.entryName))
      .sort((a, b) => {
        const na = parseInt(a.entryName.match(/\d+/)?.[0] || '0', 10);
        const nb = parseInt(b.entryName.match(/\d+/)?.[0] || '0', 10);
        return na - nb;
      });
    const slideTexts = slideEntries.map((entry, idx) => {
      const xml = zip.readAsText(entry);
      const runs = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1]);
      return `Slide ${idx + 1}\n${runs.join(' ').trim() || '(No text runs)'}`;
    });
    const text = slideTexts.join('\n\n') || `Presentation (${title || fromExt})`;
    const html =
      slideTexts.length > 0
        ? slideTexts
            .map((s) => `<section><p>${escapeHtml(s).replace(/\n/g, '<br/>')}</p></section>`)
            .join('\n')
        : `<section><p>${escapeHtml(text)}</p></section>`;
    return { text, html, title };
  }

  if (fromExt === 'ODP') {
    const zip = new AdmZip(inputPath);
    const xml = zip.readAsText('content.xml');
    const extracted = stripHtmlTags(xml.replace(/<text:p[^>]*>/g, '\n'));
    const text = extracted || `OpenDocument Presentation (${title || fromExt})`;
    const html = `<p>${escapeHtml(text).replace(/\n/g, '<br/>')}</p>`;
    return { text, html, title };
  }

  if (fromExt === 'EPUB') {
    const zip = new AdmZip(inputPath);
    const htmlEntries = zip
      .getEntries()
      .filter((e) => /\.(xhtml|html|htm)$/i.test(e.entryName) && !e.entryName.includes('toc'))
      .sort((a, b) => a.entryName.localeCompare(b.entryName));
    const chunks = htmlEntries.map((e) => zip.readAsText(e));
    const combinedHtml = chunks.join('\n<hr/>\n');
    const text = stripHtmlTags(combinedHtml);
    return { text, html: combinedHtml || `<p>${escapeHtml(text)}</p>`, title };
  }

  if (fromExt === 'FB2') {
    const xml = fs.readFileSync(inputPath, 'utf8');
    const text = stripHtmlTags(xml.replace(/<p[^>]*>/g, '\n'));
    const html = text.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('\n');
    return { text, html, title };
  }

  if (fromExt === 'HTML' || fromExt === 'HTM') {
    const html = fs.readFileSync(inputPath, 'utf8');
    const md = turndown.turndown(html);
    const text = stripHtmlTags(html) || md;
    return { text, html, title };
  }

  if (fromExt === 'MD') {
    const md = fs.readFileSync(inputPath, 'utf8');
    const html = await marked.parse(md);
    return { text: md, html, title };
  }

  if (fromExt === 'RTF') {
    const rtf = fs.readFileSync(inputPath, 'utf8');
    const extracted = stripRtf(rtf);
    const text = extracted || `Rich Text Document (${title || fromExt})`;
    const html = text.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('\n');
    return { text, html, title };
  }

  if (fromExt === 'ZABW') {
    const gz = fs.readFileSync(inputPath);
    const xml = zlib.gunzipSync(gz).toString('utf8');
    const text = stripHtmlTags(xml.replace(/<p[^>]*>/g, '\n'));
    const html = text.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('\n');
    return { text, html, title };
  }

  if (fromExt === 'HWPX' || fromExt === 'ABW') {
    let raw = '';
    if (fromExt === 'HWPX') {
      const zip = new AdmZip(inputPath);
      const sections = zip.getEntries().filter((e) => e.entryName.includes('section') && e.entryName.endsWith('.xml'));
      raw = sections.map((s) => zip.readAsText(s)).join('\n');
    } else {
      raw = fs.readFileSync(inputPath, 'utf8');
    }
    const text = stripHtmlTags(raw.replace(/<p[^>]*>/g, '\n'));
    const html = text.split('\n').map((l) => `<p>${escapeHtml(l)}</p>`).join('\n');
    return { text, html, title };
  }

  // DOC / TXT / RST / TEX fallback
  const rawBuf = fs.readFileSync(inputPath);
  const rawText =
    fromExt === 'DOC'
      ? rawBuf
          .toString('latin1')
          .replace(/[^\x20-\x7E\r\n\t]/g, ' ')
          .replace(/ {3,}/g, '\n')
          .trim()
      : rawBuf.toString('utf8');
  const html = rawText
    .split(/\r?\n/)
    .map((l) => `<p>${escapeHtml(l)}</p>`)
    .join('\n');
  return { text: rawText, html, title };
}

async function encodeSharpPngToFormat(
  pngBuffer: Buffer,
  toExt: string,
  options: ConversionOptions
): Promise<Buffer> {
  let pipeline = sharp(pngBuffer);
  if (options.rotate) pipeline = pipeline.rotate(options.rotate);
  if (options.grayscale) pipeline = pipeline.grayscale();
  if (options.width || options.height) {
    pipeline = pipeline.resize({
      width: options.width,
      height: options.height,
      fit: 'inside',
      withoutEnlargement: true,
    });
  } else if (toExt === 'ICO') {
    pipeline = pipeline.resize({
      width: 256,
      height: 256,
      fit: 'inside',
      withoutEnlargement: true,
    });
  }
  if (!options.stripMetadata) {
    pipeline = pipeline.withMetadata();
  }

  const quality = options.quality || 90;
  if (toExt === 'JPG' || toExt === 'JPEG' || toExt === 'JFIF') {
    return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
  }
  if (toExt === 'WEBP') {
    return pipeline.webp({ quality }).toBuffer();
  }
  if (toExt === 'GIF') {
    return pipeline.gif().toBuffer();
  }
  if (toExt === 'TIFF' || toExt === 'TIF') {
    return pipeline.tiff().toBuffer();
  }
  if (toExt === 'AVIF') {
    return pipeline.avif({ quality }).toBuffer();
  }
  return pipeline.png().toBuffer();
}

async function encodeRasterToPostScript(pngBuffer: Buffer, isEps: boolean): Promise<string> {
  const { data: rgbData, info } = await sharp(pngBuffer)
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const hex = rgbData.toString('hex');
  const hexLines: string[] = [];
  for (let i = 0; i < hex.length; i += 72) {
    hexLines.push(hex.slice(i, i + 72));
  }

  return [
    isEps ? '%!PS-Adobe-3.0 EPSF-3.0' : '%!PS-Adobe-3.0',
    `%%BoundingBox: 0 0 ${info.width} ${info.height}`,
    '%%Creator: Convert Bytes',
    '%%LanguageLevel: 2',
    '%%EndComments',
    'gsave',
    `${info.width} ${info.height} scale`,
    `${info.width} ${info.height} 8 [${info.width} 0 0 -${info.height} 0 ${info.height}]`,
    `{ currentfile ${info.width * 3} string readhexstring pop } false 3 colorimage`,
    ...hexLines,
    'grestore',
    'showpage',
    '%%EOF',
  ].join('\n');
}

async function convertPdfToImages(
  inputPath: string,
  outputDir: string,
  baseName: string,
  toExt: string,
  options: ConversionOptions
): Promise<{ outputPath: string; outputFilename: string; mimeType: string }> {
  const dpi = options.dpi || 150;
  const pagesDir = path.join(outputDir, `pages-${Date.now()}`);
  fs.mkdirSync(pagesDir, { recursive: true });

  const pdfBytes = fs.readFileSync(inputPath);
  const parser = new PDFParse({ data: pdfBytes });
  let pagePngs: Buffer[] = [];
  try {
    const screenshot = await parser.getScreenshot({ scale: dpi / 72 });
    pagePngs = screenshot.pages.map((p) => Buffer.from(p.data));
  } finally {
    await parser.destroy().catch(() => {});
  }

  if (pagePngs.length === 0) {
    throw new Error('PDF renderer produced no pages.');
  }

  const convertedPages: string[] = [];
  for (let i = 0; i < pagePngs.length; i++) {
    const targetPage = path.join(pagesDir, `out-${String(i + 1).padStart(3, '0')}.${toExt.toLowerCase()}`);
    const encoded = await encodeSharpPngToFormat(pagePngs[i], toExt, options);
    fs.writeFileSync(targetPage, encoded);
    convertedPages.push(targetPage);
  }

  if (convertedPages.length === 1) {
    const outName = replaceFileExtension(baseName, toExt);
    const outPath = path.join(outputDir, outName);
    fs.copyFileSync(convertedPages[0], outPath);
    return { outputPath: outPath, outputFilename: outName, mimeType: getMimeType(toExt) };
  }

  const zipName = `${path.basename(baseName, path.extname(baseName))}-pages.zip`;
  const zipPath = path.join(outputDir, zipName);
  const zip = new AdmZip();
  convertedPages.forEach((p, idx) => {
    zip.addLocalFile(p, '', `page-${String(idx + 1).padStart(3, '0')}.${toExt.toLowerCase()}`);
  });
  zip.writeZip(zipPath);
  return { outputPath: zipPath, outputFilename: zipName, mimeType: 'application/zip' };
}

async function renderHtmlToImageBuffer(
  html: string,
  text: string,
  title: string,
  toExt: string,
  options: ConversionOptions
): Promise<Buffer> {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? stripHtmlTags(titleMatch[1]).trim() : title;
  const headingMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const heroHeading = headingMatch ? stripHtmlTags(headingMatch[1]).trim() : pageTitle;

  const width = Math.min(Math.max(options.width || 1280, 320), 2560);
  const height = Math.min(Math.max(options.height || 800, 240), 2560);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Crisp page background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Clean browser viewport bar
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, width, 44);
  ctx.fillStyle = '#b5302d';
  ctx.beginPath();
  ctx.arc(24, 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(48, 9, Math.max(200, width - 96), 26);
  ctx.fillStyle = '#334155';
  ctx.font = '13px sans-serif';
  ctx.fillText((pageTitle || 'Web Capture').slice(0, 90), 60, 27);

  // Content card
  const padX = Math.round(width * 0.08);
  const maxTextW = width - padX * 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(padX - 24, 72, maxTextW + 48, height - 104);

  let y = 128;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText((heroHeading || 'Captured Document').slice(0, 64), padX, y);
  y += 22;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(padX, y, Math.min(180, maxTextW), 3);
  y += 32;

  ctx.fillStyle = '#334155';
  ctx.font = '16px sans-serif';
  const cleanLines = (text || '(Empty webpage content)')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of cleanLines) {
    if (y > height - 64) break;
    const words = line.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxTextW) {
        current = candidate;
      } else {
        if (current) {
          ctx.fillText(current, padX, y);
          y += 25;
          if (y > height - 64) break;
        }
        current = word;
      }
    }
    if (current && y <= height - 64) {
      ctx.fillText(current, padX, y);
      y += 30;
    }
  }

  const pngBuf = canvas.toBuffer('image/png');
  return encodeSharpPngToFormat(pngBuf, toExt, { ...options, width: undefined, height: undefined });
}

export async function mergePdfFiles(inputPaths: string[], outputPath: string): Promise<number> {
  const merged = await PDFDocument.create();
  for (const p of inputPaths) {
    const bytes = fs.readFileSync(p);
    const doc = await PDFDocument.load(bytes);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    for (const page of pages) {
      merged.addPage(page);
    }
  }
  const outBytes = await merged.save({ useObjectStreams: true });
  fs.writeFileSync(outputPath, Buffer.from(outBytes));
  return merged.getPageCount();
}

async function convertDocument(
  inputPath: string,
  outputDir: string,
  originalName: string,
  fromExt: string,
  toExt: string,
  options: ConversionOptions
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  if (fromExt === 'PDF' && ['PNG', 'JPG', 'JPEG', 'WEBP', 'TIFF', 'TIF'].includes(toExt)) {
    const res = await convertPdfToImages(inputPath, outputDir, originalName, toExt, options);
    return { ...res, engineUsed: 'PDF.js + Canvas + Sharp' };
  }

  if (fromExt === 'PDF' && toExt === 'PDF') {
    const outName = replaceFileExtension(originalName, 'pdf');
    const outPath = path.join(outputDir, outName);
    const doc = await PDFDocument.load(fs.readFileSync(inputPath));
    const compressed = await doc.save({ useObjectStreams: true });
    fs.writeFileSync(outPath, Buffer.from(compressed));
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: 'application/pdf',
      engineUsed: 'PDF-Lib ObjectStream Optimizer',
    };
  }

  if (['HTML', 'HTM', 'MD', 'TXT'].includes(fromExt) && ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(toExt)) {
    const { text, html, title } = await extractDocumentContent(inputPath, fromExt);
    const outName = replaceFileExtension(originalName, toExt);
    const outPath = path.join(outputDir, outName);
    const imgBuf = await renderHtmlToImageBuffer(html, text, title, toExt, options);
    fs.writeFileSync(outPath, imgBuf);
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: getMimeType(toExt),
      engineUsed: 'Canvas Webpage Capture + Sharp',
    };
  }

  if (fromExt === 'CBZ' && toExt === 'PDF') {
    const zip = new AdmZip(inputPath);
    const pdfDoc = await PDFDocument.create();
    const imgs = zip
      .getEntries()
      .filter((e) => !e.isDirectory && /\.(png|jpe?g|webp|gif|bmp)$/i.test(e.entryName))
      .sort((a, b) => a.entryName.localeCompare(b.entryName));
    if (imgs.length === 0) {
      throw new Error('No supported image pages found inside CBZ archive.');
    }
    for (let idx = 0; idx < imgs.length; idx++) {
      const entry = imgs[idx];
      const rawData = entry.getData();
      let pngBuf: Buffer;
      if (/\.bmp$/i.test(entry.entryName)) {
        const tmpBmp = path.join(outputDir, `cbz-${Date.now()}-${idx}.bmp`);
        const tmpPng = `${tmpBmp}.png`;
        fs.writeFileSync(tmpBmp, rawData);
        await execFileAsync(FFMPEG_BIN, ['-y', '-i', tmpBmp, tmpPng]);
        pngBuf = fs.readFileSync(tmpPng);
      } else {
        pngBuf = await sharp(rawData).png().toBuffer();
      }
      const embedded = await pdfDoc.embedPng(pngBuf);
      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    }
    const outName = replaceFileExtension(originalName, 'pdf');
    const outPath = path.join(outputDir, outName);
    fs.writeFileSync(outPath, Buffer.from(await pdfDoc.save()));
    return { outputPath: outPath, outputFilename: outName, mimeType: 'application/pdf', engineUsed: 'AdmZip + Sharp + PDF-Lib' };
  }

  const { text, html, title } = await extractDocumentContent(inputPath, fromExt);
  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);
  const turndown = new TurndownService();

  switch (toExt) {
    case 'TXT': {
      const finalTxt = text && text.trim().length > 0 ? text : stripHtmlTags(html) || `(${fromExt} document)`;
      fs.writeFileSync(outPath, finalTxt, 'utf8');
      break;
    }
    case 'MD': {
      let md = fromExt === 'MD' ? text : turndown.turndown(html);
      if (!md || !md.trim()) {
        md = text && text.trim().length > 0 ? text : `# ${title || fromExt}`;
      }
      fs.writeFileSync(outPath, md, 'utf8');
      break;
    }
    case 'HTML': {
      const fullHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:48px auto;padding:0 20px;line-height:1.65;color:#171717}</style>
</head>
<body>
${html}
</body>
</html>`;
      fs.writeFileSync(outPath, fullHtml, 'utf8');
      break;
    }
    case 'RTF':
      fs.writeFileSync(outPath, buildRtf(text), 'utf8');
      break;
    case 'ODT':
      fs.writeFileSync(outPath, buildOdtBuffer(text, title));
      break;
    case 'EPUB':
      fs.writeFileSync(outPath, buildEpubBuffer(html, title));
      break;
    case 'FB2':
      fs.writeFileSync(outPath, buildFb2(text, title), 'utf8');
      break;
    case 'DOCX': {
      const docxBuf = await renderTextToDocxBuffer(text, title);
      fs.writeFileSync(outPath, docxBuf);
      break;
    }
    case 'PDF': {
      const pdfBuf = await renderTextToPdfBuffer(text, title, options.pageSize || 'A4');
      fs.writeFileSync(outPath, pdfBuf);
      break;
    }
    default:
      throw new Error(`Unsupported document output format: ${toExt}`);
  }

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'Document Engine (PDF-Parse / Mammoth / DOCX / PDF-Lib)',
  };
}

async function convertImage(
  inputPath: string,
  outputDir: string,
  originalName: string,
  fromExt: string,
  toExt: string,
  options: ConversionOptions
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);

  // Decode any supported source format into an in-memory PNG Buffer (using Sharp or bundled FFmpeg)
  let basePngBuffer: Buffer;
  const ffmpegRasterInputs = new Set(['BMP', 'TGA', 'PPM', 'EXR', 'ICO']);
  if (ffmpegRasterInputs.has(fromExt)) {
    const tmpPng = path.join(outputDir, `ff-dec-${Date.now()}.png`);
    await execFileAsync(FFMPEG_BIN, ['-y', '-i', inputPath, tmpPng]);
    basePngBuffer = fs.readFileSync(tmpPng);
  } else {
    basePngBuffer =
      fromExt === 'SVG'
        ? await sharp(inputPath, { density: options.dpi || 150 }).png().toBuffer()
        : await sharp(inputPath).png().toBuffer();
  }

  // Apply transforms cleanly in Sharp once, producing transformed PNG
  const normalizedPngBuffer = await encodeSharpPngToFormat(
    basePngBuffer,
    toExt === 'ICO' ? 'ICO' : 'PNG',
    options
  );

  // 1. Image -> PDF via pdf-lib
  if (toExt === 'PDF') {
    const pdfDoc = await PDFDocument.create();
    const pngImage = await pdfDoc.embedPng(normalizedPngBuffer);
    const page = pdfDoc.addPage([pngImage.width, pngImage.height]);
    page.drawImage(pngImage, { x: 0, y: 0, width: pngImage.width, height: pngImage.height });
    fs.writeFileSync(outPath, Buffer.from(await pdfDoc.save()));
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: 'application/pdf',
      engineUsed: 'Sharp + PDF-Lib',
    };
  }

  // 2. Image -> EPS / PS via pure-Node PostScript Level 2 generator
  if (toExt === 'EPS' || toExt === 'PS') {
    const psContent = await encodeRasterToPostScript(normalizedPngBuffer, toExt === 'EPS');
    fs.writeFileSync(outPath, psContent, 'ascii');
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: getMimeType(toExt),
      engineUsed: 'PostScript Level 2 Engine',
    };
  }

  // 3. Image -> BMP / TGA / PPM / EXR / ICO via bundled FFmpeg
  if (['BMP', 'TGA', 'PPM', 'EXR', 'ICO'].includes(toExt)) {
    const tmpPng = path.join(outputDir, `ff-enc-${Date.now()}.png`);
    if (toExt === 'BMP') {
      const flatPng = await sharp(normalizedPngBuffer).flatten({ background: '#ffffff' }).png().toBuffer();
      fs.writeFileSync(tmpPng, flatPng);
    } else {
      fs.writeFileSync(tmpPng, normalizedPngBuffer);
    }
    await execFileAsync(FFMPEG_BIN, ['-y', '-i', tmpPng, outPath]);
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: getMimeType(toExt),
      engineUsed: 'Sharp + FFmpeg Raster',
    };
  }

  // 4. Image -> PNG / JPG / JPEG / JFIF / WEBP / GIF / TIFF / TIF / AVIF via Sharp
  const encoded = await encodeSharpPngToFormat(basePngBuffer, toExt, options);
  fs.writeFileSync(outPath, encoded);

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'Sharp libvips',
  };
}

export function buildFfmpegTrimInputArgs(options: ConversionOptions): string[] {
  const startSec = parseTrimTimestampSeconds(options.trimStart);
  const endSec = parseTrimTimestampSeconds(options.trimEnd);
  const args: string[] = [];
  if (startSec !== undefined && startSec > 0) {
    args.push('-ss', String(startSec));
  }
  if (endSec !== undefined) {
    const baseStart = startSec ?? 0;
    if (endSec > baseStart) {
      const duration = Math.round((endSec - baseStart) * 1000) / 1000;
      args.push('-t', String(duration));
    }
  }
  return args;
}

async function convertAudio(
  inputPath: string,
  outputDir: string,
  originalName: string,
  toExt: string,
  options: ConversionOptions
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);
  const trimArgs = buildFfmpegTrimInputArgs(options);

  const codecMap: Record<string, string> = {
    MP3: 'libmp3lame',
    WAV: 'pcm_s16le',
    AAC: 'aac',
    M4A: 'aac',
    M4B: 'aac',
    FLAC: 'flac',
    OGG: 'libvorbis',
    OGA: 'libvorbis',
    OPUS: 'libopus',
    WEBA: 'libopus',
    WMA: 'wmav2',
    AIFF: 'pcm_s16be',
    AIF: 'pcm_s16be',
    AIFC: 'pcm_s16be',
    AC3: 'ac3',
    AU: 'pcm_s16be',
    CAF: 'pcm_s16le',
    VOC: 'pcm_u8',
  };

  if (toExt === 'MP4') {
    const bitrate = options.audioBitrate || '192k';
    const mp4Args: string[] = [
      '-y',
      '-f', 'lavfi',
      '-i', 'color=c=#141414:s=1280x720:r=24',
      ...trimArgs,
      '-i', inputPath,
      '-c:v', 'libx264',
      '-tune', 'stillimage',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', bitrate,
      '-shortest',
      '-movflags', '+faststart',
      outPath,
    ];
    await execFileAsync(FFMPEG_BIN, mp4Args);
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: getMimeType('MP4'),
      engineUsed: 'FFmpeg Audio-to-MP4 Engine',
    };
  }

  const args: string[] = ['-y', ...trimArgs, '-i', inputPath, '-vn'];
  const codec = codecMap[toExt];
  if (codec) args.push('-c:a', codec);
  if (options.audioBitrate && !['WAV', 'FLAC', 'AIFF', 'AIF', 'AIFC', 'AU', 'CAF', 'VOC'].includes(toExt)) {
    args.push('-b:a', options.audioBitrate);
  }
  if (options.sampleRate) {
    let sr = options.sampleRate;
    if (toExt === 'OPUS' || toExt === 'WEBA') sr = 48000;
    else if (toExt === 'AC3' && sr < 32000) sr = 44100;
    args.push('-ar', String(sr));
  }
  if (options.channels) args.push('-ac', String(options.channels));
  if (toExt === 'AAC') args.push('-f', 'adts');
  else if (toExt === 'OGA') args.push('-f', 'ogg');
  else if (toExt === 'M4B') args.push('-f', 'ipod');
  else if (toExt === 'WEBA') args.push('-f', 'webm');
  else if (toExt === 'AIF' || toExt === 'AIFC') args.push('-f', 'aiff');
  args.push(outPath);

  try {
    await execFileAsync(FFMPEG_BIN, args);
  } catch (err) {
    const stderr = String((err as { stderr?: string }).stderr || (err as Error).message || '');
    if (/does not contain any stream|matches no streams|Stream specifier .* matches no streams/i.test(stderr)) {
      throw new Error('This media file does not contain an audio track to extract.');
    }
    throw err;
  }

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'FFmpeg Audio Engine',
  };
}

async function convertVideo(
  inputPath: string,
  outputDir: string,
  originalName: string,
  toExt: string,
  options: ConversionOptions
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  if (AUDIO_EXTS.has(toExt)) {
    return convertAudio(inputPath, outputDir, originalName, toExt, options);
  }

  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);
  const trimArgs = buildFfmpegTrimInputArgs(options);

  if (toExt === 'GIF') {
    const fps = options.fps || 12;
    const widthMap: Record<string, number> = {
      '1080p': 960,
      '720p': 720,
      '480p': 480,
      '360p': 360,
      original: 480,
    };
    const w = widthMap[options.resolution || '480p'] || 480;
    try {
      await execFileAsync(FFMPEG_BIN, [
        '-y',
        ...trimArgs,
        '-i',
        inputPath,
        '-vf',
        `fps=${fps},scale=${w}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        outPath,
      ]);
      if (!fs.existsSync(outPath) || fs.statSync(outPath).size === 0) {
        throw new Error('Empty palette GIF output');
      }
    } catch {
      // Fallback for single-frame or ultra-short clips (e.g. short OGV) where fps resampling drops frames
      await execFileAsync(FFMPEG_BIN, [
        '-y',
        ...trimArgs,
        '-i',
        inputPath,
        '-vf',
        `scale=${w}:-1:flags=lanczos`,
        outPath,
      ]);
    }
    return {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: 'image/gif',
      engineUsed: 'FFmpeg Palette GIF',
    };
  }

  const args: string[] = ['-y', ...trimArgs, '-i', inputPath];

  const heightMap: Record<string, number> = {
    '1080p': 1080,
    '720p': 720,
    '480p': 480,
    '360p': 360,
  };
  if (options.resolution && options.resolution !== 'original' && heightMap[options.resolution]) {
    args.push('-vf', `scale=-2:${heightMap[options.resolution]}`);
  } else {
    args.push('-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2');
  }
  if (options.fps) {
    args.push('-r', String(options.fps));
  }

  if (toExt === 'WEBM') {
    args.push('-c:v', options.videoCodec === 'libvpx-vp9' ? 'libvpx-vp9' : 'libvpx', '-pix_fmt', 'yuv420p', '-b:v', '1M');
    if (options.crf) args.push('-crf', String(options.crf));
    args.push('-c:a', 'libopus');
  } else if (toExt === 'OGV') {
    args.push('-c:v', 'libtheora', '-pix_fmt', 'yuv420p', '-q:v', '7', '-c:a', 'libvorbis');
  } else if (toExt === 'WMV') {
    args.push('-c:v', 'wmv2', '-pix_fmt', 'yuv420p', '-c:a', 'wmav2');
  } else if (toExt === 'AVI') {
    args.push('-c:v', 'mpeg4', '-pix_fmt', 'yuv420p', '-q:v', '5', '-c:a', 'libmp3lame');
  } else {
    let vCodec =
      options.videoCodec && options.videoCodec !== 'auto' ? options.videoCodec : 'libx264';
    if (['FLV', '3GP', 'TS'].includes(toExt) && vCodec === 'libx265') {
      vCodec = 'libx264';
    }
    args.push('-c:v', vCodec, '-pix_fmt', 'yuv420p', '-preset', 'veryfast');
    if (options.crf) args.push('-crf', String(options.crf));
    if (['MP4', 'MOV', 'M4V'].includes(toExt)) {
      args.push('-movflags', '+faststart');
    }
    args.push('-c:a', 'aac');
    if (options.audioBitrate) args.push('-b:a', options.audioBitrate);
  }

  args.push(outPath);
  await execFileAsync(FFMPEG_BIN, args);

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'FFmpeg Video Engine',
  };
}

async function convertSpreadsheet(
  inputPath: string,
  outputDir: string,
  originalName: string,
  fromExt: string,
  toExt: string,
  options: ConversionOptions
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);

  const normalizeRows = (raw: unknown): Record<string, unknown>[] => {
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr
      .filter((item) => item !== undefined && item !== null)
      .map((item) =>
        typeof item === 'object' && item !== null ? flattenRecord(item) : { value: item }
      );
  };

  let rows: Record<string, unknown>[] = [];
  let structuredData: unknown = null;

  if (fromExt === 'JSON') {
    const parsedJson = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    structuredData = parsedJson;
    rows = normalizeRows(parsedJson);
  } else if (fromExt === 'YAML') {
    const parsedYaml = yaml.load(fs.readFileSync(inputPath, 'utf8'));
    structuredData = parsedYaml;
    rows = normalizeRows(parsedYaml);
  } else if (fromExt === 'XML') {
    const xmlStr = fs.readFileSync(inputPath, 'utf8');
    const parsedXml = parseXmlForSpreadsheet(xmlStr);
    structuredData = parsedXml.structured;
    rows = parsedXml.rows;
  } else {
    const workbook = XLSX.readFile(inputPath);
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
    structuredData = rows;
  }

  if (toExt === 'JSON') {
    fs.writeFileSync(outPath, JSON.stringify(structuredData ?? rows, null, 2), 'utf8');
  } else if (toExt === 'YAML') {
    fs.writeFileSync(outPath, yaml.dump(structuredData ?? rows), 'utf8');
  } else if (toExt === 'XML') {
    const xmlRows = rows
      .map((r) => {
        const fields = Object.entries(r)
          .map(([k, v]) => `    <${k.replace(/[^a-zA-Z0-9_-]/g, '_')}>${escapeHtml(String(v ?? ''))}</${k.replace(/[^a-zA-Z0-9_-]/g, '_')}>`)
          .join('\n');
        return `  <row>\n${fields}\n  </row>`;
      })
      .join('\n');
    fs.writeFileSync(outPath, `<?xml version="1.0" encoding="UTF-8"?>\n<dataset>\n${xmlRows}\n</dataset>`, 'utf8');
  } else if (toExt === 'PDF' || toExt === 'TXT') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const csvText = XLSX.utils.sheet_to_csv(ws);
    if (toExt === 'TXT') {
      fs.writeFileSync(outPath, csvText.replace(/,/g, '  |  '), 'utf8');
    } else {
      const pdfBuf = await renderTextToPdfBuffer(csvText.replace(/,/g, '  |  '), path.basename(originalName, path.extname(originalName)), options.pageSize || 'A4');
      fs.writeFileSync(outPath, pdfBuf);
    }
  } else {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const bookTypeMap: Record<string, XLSXNamespace.BookType> = {
      XLSX: 'xlsx',
      XLS: 'xls',
      ODS: 'ods',
      CSV: 'csv',
      TSV: 'txt',
      HTML: 'html',
    };
    const bookType = bookTypeMap[toExt] || 'xlsx';
    if (toExt === 'TSV') {
      const tsv = XLSX.utils.sheet_to_csv(ws, { FS: '\t' });
      fs.writeFileSync(outPath, tsv, 'utf8');
    } else {
      XLSX.writeFile(wb, outPath, { bookType });
    }
  }

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'SheetJS + YAML Engine',
  };
}

function dxfToSvg(dxfContent: string): string {
  const lines = dxfContent.split(/\r?\n/).map((l) => l.trim());
  const entities: Array<{ type: string; data: Record<string, number> }> = [];
  let inEntities = false;
  let current: { type: string; data: Record<string, number> } | null = null;

  for (let i = 0; i < lines.length - 1; i += 2) {
    const code = lines[i];
    const val = lines[i + 1];
    if (code === '2' && val === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (inEntities && code === '0' && val === 'ENDSEC') {
      if (current) entities.push(current);
      break;
    }
    if (!inEntities) continue;
    if (code === '0') {
      if (current) entities.push(current);
      current = { type: val, data: {} };
    } else if (current && ['10', '20', '11', '21', '40'].includes(code)) {
      const num = parseFloat(val);
      if (!Number.isNaN(num)) current.data[code] = num;
    }
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expand = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  const svgShapes: string[] = [];
  for (const e of entities) {
    if (e.type === 'LINE') {
      const x1 = e.data['10'] ?? 0;
      const y1 = e.data['20'] ?? 0;
      const x2 = e.data['11'] ?? 0;
      const y2 = e.data['21'] ?? 0;
      expand(x1, y1);
      expand(x2, y2);
      svgShapes.push(`<line x1="${x1}" y1="${-y1}" x2="${x2}" y2="${-y2}" stroke="#1e293b" stroke-width="2" />`);
    } else if (e.type === 'CIRCLE') {
      const cx = e.data['10'] ?? 0;
      const cy = e.data['20'] ?? 0;
      const r = e.data['40'] ?? 10;
      expand(cx - r, cy - r);
      expand(cx + r, cy + r);
      svgShapes.push(`<circle cx="${cx}" cy="${-cy}" r="${r}" fill="none" stroke="#b5302d" stroke-width="2" />`);
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0; minY = 0; maxX = 200; maxY = 200;
  }
  const pad = Math.max((maxX - minX) * 0.1, 20);
  const vx = minX - pad;
  const vy = -maxY - pad;
  const vw = Math.max(maxX - minX + pad * 2, 40);
  const vh = Math.max(maxY - minY + pad * 2, 40);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="${vx} ${vy} ${vw} ${vh}">
  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#ffffff"/>
  ${svgShapes.join('\n  ')}
</svg>`;
}

function sfntToWoff(sfnt: Buffer): Buffer {
  if (sfnt.length < 12) {
    throw new Error('Invalid SFNT font file: header too short.');
  }
  const sfntVersion = sfnt.readUInt32BE(0);
  const numTables = sfnt.readUInt16BE(4);
  const tableDirOffset = 12;
  if (numTables === 0 || tableDirOffset + numTables * 16 > sfnt.length) {
    throw new Error('Invalid SFNT font table directory.');
  }
  const woffHeaderSize = 44;
  const woffTableDirSize = numTables * 20;

  let offset = woffHeaderSize + woffTableDirSize;
  const woffEntries: Buffer[] = [];
  const compressedBlocks: Buffer[] = [];

  for (let i = 0; i < numTables; i++) {
    const entryOffset = tableDirOffset + i * 16;
    const tag = sfnt.subarray(entryOffset, entryOffset + 4);
    const checksum = sfnt.readUInt32BE(entryOffset + 4);
    const origOffset = sfnt.readUInt32BE(entryOffset + 8);
    const origLength = sfnt.readUInt32BE(entryOffset + 12);
    if (origOffset + origLength > sfnt.length) {
      throw new Error('Invalid SFNT font table bounds.');
    }

    const rawTable = sfnt.subarray(origOffset, origOffset + origLength);
    const deflated = zlib.deflateSync(rawTable);
    const useCompressed = deflated.length < rawTable.length;
    const block = useCompressed ? deflated : rawTable;
    const paddedLen = (block.length + 3) & ~3;
    const padded = Buffer.alloc(paddedLen);
    block.copy(padded);

    const entry = Buffer.alloc(20);
    tag.copy(entry, 0);
    entry.writeUInt32BE(offset, 4);
    entry.writeUInt32BE(block.length, 8);
    entry.writeUInt32BE(origLength, 12);
    entry.writeUInt32BE(checksum, 16);

    woffEntries.push(entry);
    compressedBlocks.push(padded);
    offset += paddedLen;
  }

  const header = Buffer.alloc(woffHeaderSize);
  header.write('wOFF', 0);
  header.writeUInt32BE(sfntVersion, 4);
  header.writeUInt32BE(offset, 8);
  header.writeUInt16BE(numTables, 12);
  header.writeUInt16BE(0, 14);
  header.writeUInt32BE(sfnt.length, 16);
  header.writeUInt16BE(1, 20);
  header.writeUInt16BE(0, 22);

  return Buffer.concat([header, ...woffEntries, ...compressedBlocks]);
}

function woffToSfnt(woff: Buffer): Buffer {
  if (woff.toString('ascii', 0, 4) !== 'wOFF') {
    throw new Error('Invalid WOFF signature');
  }
  const flavor = woff.readUInt32BE(4);
  const numTables = woff.readUInt16BE(12);
  const woffDirOffset = 44;

  const tables: Array<{ tag: Buffer; checksum: number; data: Buffer }> = [];
  for (let i = 0; i < numTables; i++) {
    const pos = woffDirOffset + i * 20;
    const tag = woff.subarray(pos, pos + 4);
    const offset = woff.readUInt32BE(pos + 4);
    const compLength = woff.readUInt32BE(pos + 8);
    const origLength = woff.readUInt32BE(pos + 12);
    const checksum = woff.readUInt32BE(pos + 16);
    const slice = woff.subarray(offset, offset + compLength);
    const data = compLength < origLength ? zlib.inflateSync(slice) : slice;
    tables.push({ tag, checksum, data });
  }

  const sfntHeader = Buffer.alloc(12);
  sfntHeader.writeUInt32BE(flavor, 0);
  sfntHeader.writeUInt16BE(numTables, 4);
  const maxPow2 = Math.pow(2, Math.floor(Math.log2(numTables || 1)));
  sfntHeader.writeUInt16BE(maxPow2 * 16, 6);
  sfntHeader.writeUInt16BE(Math.floor(Math.log2(maxPow2 || 1)), 8);
  sfntHeader.writeUInt16BE(numTables * 16 - maxPow2 * 16, 10);

  let dataOffset = 12 + numTables * 16;
  const dirEntries: Buffer[] = [];
  const paddedData: Buffer[] = [];

  for (const t of tables) {
    const entry = Buffer.alloc(16);
    t.tag.copy(entry, 0);
    entry.writeUInt32BE(t.checksum, 4);
    entry.writeUInt32BE(dataOffset, 8);
    entry.writeUInt32BE(t.data.length, 12);
    dirEntries.push(entry);

    const paddedLen = (t.data.length + 3) & ~3;
    const padBuf = Buffer.alloc(paddedLen);
    t.data.copy(padBuf);
    paddedData.push(padBuf);
    dataOffset += paddedLen;
  }

  return Buffer.concat([sfntHeader, ...dirEntries, ...paddedData]);
}

async function convertArchive(
  inputPath: string,
  outputDir: string,
  originalName: string,
  fromExt: string,
  toExt: string
): Promise<Omit<ConversionResult, 'durationMs' | 'sizeBytes'>> {
  const outName = replaceFileExtension(originalName, toExt);
  const outPath = path.join(outputDir, outName);

  if (toExt === 'GZ' && !ARCHIVE_EXTS.has(fromExt)) {
    const data = fs.readFileSync(inputPath);
    fs.writeFileSync(outPath, zlib.gzipSync(data));
    return { outputPath: outPath, outputFilename: outName, mimeType: 'application/gzip', engineUsed: 'Node Zlib' };
  }

  const stageDir = path.join(outputDir, `stage-${Date.now()}`);
  fs.mkdirSync(stageDir, { recursive: true });

  if (fromExt === 'ZIP' || fromExt === 'JAR' || fromExt === 'CBZ') {
    const zip = new AdmZip(inputPath);
    const stageRoot = path.resolve(stageDir);
    for (const entry of zip.getEntries()) {
      const resolved = path.resolve(stageDir, entry.entryName);
      if (resolved !== stageRoot && !resolved.startsWith(stageRoot + path.sep)) continue;
      if (entry.isDirectory) {
        fs.mkdirSync(resolved, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        fs.writeFileSync(resolved, entry.getData());
      }
    }
  } else if (['TAR', 'TGZ', 'TAR.GZ'].includes(fromExt)) {
    await tar.x({ file: inputPath, cwd: stageDir });
  } else if (fromExt === 'GZ') {
    const innerName = path.basename(originalName).replace(/\.gz$/i, '') || 'extracted-file';
    fs.writeFileSync(path.join(stageDir, innerName), zlib.gunzipSync(fs.readFileSync(inputPath)));
  } else if (fromExt === 'BZ2') {
    const innerName = path.basename(originalName).replace(/\.bz2$/i, '') || 'extracted-file';
    const destFile = path.join(stageDir, innerName);
    const decoded = seekBzip.decode(fs.readFileSync(inputPath));
    fs.writeFileSync(destFile, Buffer.from(decoded));
  } else {
    fs.copyFileSync(inputPath, path.join(stageDir, originalName));
  }

  if (toExt === 'GZ') {
    const findFirstFile = (dir: string): string | null => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isFile()) return full;
        if (entry.isDirectory()) {
          const nested = findFirstFile(full);
          if (nested) return nested;
        }
      }
      return null;
    };
    const firstFile = findFirstFile(stageDir) || inputPath;
    fs.writeFileSync(outPath, zlib.gzipSync(fs.readFileSync(firstFile)));
    return { outputPath: outPath, outputFilename: outName, mimeType: 'application/gzip', engineUsed: 'Node Zlib' };
  }

  await new Promise<void>((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive =
      toExt === 'ZIP'
        ? new ZipArchive({ zlib: { level: 6 } })
        : new TarArchive({
            gzip: toExt === 'TGZ' || toExt === 'TAR.GZ',
            gzipOptions: { level: 6 },
          });
    output.on('close', () => resolve());
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(stageDir, false);
    archive.finalize();
  });

  return {
    outputPath: outPath,
    outputFilename: outName,
    mimeType: getMimeType(toExt),
    engineUsed: 'Archiver + AdmZip + Tar',
  };
}

export async function runRealConversion(
  inputPath: string,
  outputDir: string,
  originalName: string,
  fromExtInput: string,
  toExtInput: string,
  rawOptions: ConversionOptions = {}
): Promise<ConversionResult> {
  const start = Date.now();
  const options = sanitizeConversionOptions(rawOptions);
  const fromExt = normalizeExtension(fromExtInput || originalName);
  const toExt = normalizeExtension(toExtInput);

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  let partial: Omit<ConversionResult, 'durationMs' | 'sizeBytes'>;

  // 1. Archive target from any input
  if (['ZIP', 'TAR', 'TGZ', 'TAR.GZ', 'GZ'].includes(toExt)) {
    partial = await convertArchive(inputPath, outputDir, originalName, fromExt, toExt);
  }
  // 2. CAD DXF
  else if (fromExt === 'DXF') {
    const svg = dxfToSvg(fs.readFileSync(inputPath, 'utf8'));
    if (toExt === 'SVG') {
      const outName = replaceFileExtension(originalName, 'svg');
      const outPath = path.join(outputDir, outName);
      fs.writeFileSync(outPath, svg, 'utf8');
      partial = { outputPath: outPath, outputFilename: outName, mimeType: 'image/svg+xml', engineUsed: 'DXF Geometry Renderer' };
    } else {
      const tmpSvg = path.join(outputDir, `dxf-${Date.now()}.svg`);
      fs.writeFileSync(tmpSvg, svg, 'utf8');
      partial = await convertImage(tmpSvg, outputDir, originalName, 'SVG', toExt, options);
    }
  }
  // 2b. Geospatial Vector (GEOJSON, KML, KMZ, GPX)
  else if (['GEOJSON', 'KML', 'KMZ', 'GPX'].includes(fromExt)) {
    const features = parseGeoFeatures(inputPath, fromExt);
    const outName = replaceFileExtension(originalName, toExt);
    const outPath = path.join(outputDir, outName);
    if (toExt === 'GEOJSON' || toExt === 'JSON') {
      fs.writeFileSync(outPath, featuresToGeoJson(features), 'utf8');
    } else if (toExt === 'KML') {
      fs.writeFileSync(outPath, featuresToKml(features), 'utf8');
    } else if (toExt === 'KMZ') {
      const kmzZip = new AdmZip();
      kmzZip.addFile('doc.kml', Buffer.from(featuresToKml(features), 'utf8'));
      kmzZip.writeZip(outPath);
    } else if (toExt === 'GPX') {
      fs.writeFileSync(outPath, featuresToGpx(features), 'utf8');
    } else if (toExt === 'CSV') {
      fs.writeFileSync(outPath, featuresToCsv(features), 'utf8');
    } else if (toExt === 'SVG') {
      fs.writeFileSync(outPath, featuresToSvg(features), 'utf8');
    } else if (toExt === 'TXT') {
      fs.writeFileSync(outPath, featuresToTextSummary(features), 'utf8');
    } else if (toExt === 'PDF') {
      const pdfBuf = await renderTextToPdfBuffer(
        featuresToTextSummary(features),
        path.basename(originalName, path.extname(originalName)),
        options.pageSize || 'A4'
      );
      fs.writeFileSync(outPath, pdfBuf);
    } else {
      throw new Error(`Unsupported geo output format: ${toExt}`);
    }
    partial = {
      outputPath: outPath,
      outputFilename: outName,
      mimeType: getMimeType(toExt),
      engineUsed: 'GeoJSON / KML / GPX Vector Engine',
    };
  }
  // 3. Fonts
  else if (['TTF', 'OTF', 'WOFF'].includes(fromExt)) {
    const outName = replaceFileExtension(originalName, toExt);
    const outPath = path.join(outputDir, outName);
    if ((fromExt === 'TTF' || fromExt === 'OTF') && toExt === 'WOFF') {
      fs.writeFileSync(outPath, sfntToWoff(fs.readFileSync(inputPath)));
      partial = { outputPath: outPath, outputFilename: outName, mimeType: 'font/woff', engineUsed: 'SFNT-to-WOFF Zlib' };
    } else if (fromExt === 'WOFF' && toExt === 'TTF') {
      fs.writeFileSync(outPath, woffToSfnt(fs.readFileSync(inputPath)));
      partial = { outputPath: outPath, outputFilename: outName, mimeType: 'font/ttf', engineUsed: 'WOFF-to-SFNT Zlib' };
    } else {
      const tmpFont =
        fromExt === 'WOFF'
          ? (() => {
              const p = path.join(outputDir, `font-${Date.now()}.ttf`);
              fs.writeFileSync(p, woffToSfnt(fs.readFileSync(inputPath)));
              return p;
            })()
          : inputPath;
      const familyName = `SpecimenFont_${crypto.randomUUID().slice(0, 8)}`;
      const registered = GlobalFonts.registerFromPath(tmpFont, familyName);
      if (!registered) {
        throw new Error(`Could not register ${fromExt} font specimen.`);
      }
      const canvas = createCanvas(920, 260);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#171717';
      ctx.font = `34px "${familyName}", sans-serif`;
      ctx.fillText('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 32, 72);
      ctx.fillText('abcdefghijklmnopqrstuvwxyz', 32, 136);
      ctx.fillText('0123456789 !@#$%&*', 32, 200);
      const tmpPng = path.join(outputDir, `specimen-${Date.now()}.png`);
      fs.writeFileSync(tmpPng, canvas.toBuffer('image/png'));
      partial = await convertImage(tmpPng, outputDir, originalName, 'PNG', toExt, options);
    }
  }
  // 4. Spreadsheets & Data
  else if (SHEET_EXTS.has(fromExt)) {
    partial = await convertSpreadsheet(inputPath, outputDir, originalName, fromExt, toExt, options);
  }
  // 5. Video (including Video -> Audio & Video -> GIF)
  else if (VIDEO_SOURCE_EXTS.has(fromExt) && (VIDEO_EXTS.has(toExt) || AUDIO_EXTS.has(toExt))) {
    partial = await convertVideo(inputPath, outputDir, originalName, toExt, options);
  }
  // 6. Audio (including Audio -> MP4 container)
  else if (AUDIO_EXTS.has(fromExt) && (AUDIO_EXTS.has(toExt) || toExt === 'MP4')) {
    partial = await convertAudio(inputPath, outputDir, originalName, toExt, options);
  }
  // 6b. Adobe Illustrator (.ai) PDF-compatible vector streams
  else if (fromExt === 'AI') {
    const rawBuf = fs.readFileSync(inputPath);
    const pdfMarkerIdx = rawBuf.indexOf('%PDF-');
    if (pdfMarkerIdx === -1) {
      throw new Error(
        'Legacy PostScript-only .ai file has no embedded PDF stream; re-save with "Create PDF Compatible File" enabled or convert to ZIP/TAR archive.'
      );
    }
    const cleanPdfBuf = pdfMarkerIdx === 0 ? rawBuf : rawBuf.subarray(pdfMarkerIdx);
    const tmpPdf = path.join(outputDir, `ai-stream-${Date.now()}.pdf`);
    fs.writeFileSync(tmpPdf, cleanPdfBuf);

    if (toExt === 'PDF') {
      const outName = replaceFileExtension(originalName, 'pdf');
      const outPath = path.join(outputDir, outName);
      const doc = await PDFDocument.load(cleanPdfBuf, { ignoreEncryption: true });
      const saved = await doc.save({ useObjectStreams: true });
      fs.writeFileSync(outPath, Buffer.from(saved));
      partial = {
        outputPath: outPath,
        outputFilename: outName,
        mimeType: 'application/pdf',
        engineUsed: 'PDF-Lib (PDF-Compatible AI)',
      };
    } else if (['PNG', 'JPG', 'JPEG', 'WEBP', 'TIFF', 'TIF'].includes(toExt)) {
      const res = await convertPdfToImages(tmpPdf, outputDir, originalName, toExt, options);
      partial = { ...res, engineUsed: 'PDF.js + Sharp (PDF-Compatible AI)' };
    } else {
      partial = await convertDocument(tmpPdf, outputDir, originalName, 'PDF', toExt, options);
    }
  }
  // 7. Documents (before Image check so PDF/HTML/MD/DOCX route cleanly)
  else if (DOC_EXTS.has(fromExt)) {
    partial = await convertDocument(inputPath, outputDir, originalName, fromExt, toExt, options);
  }
  // 8. Images & Vector
  else if (IMAGE_EXTS.has(fromExt)) {
    partial = await convertImage(inputPath, outputDir, originalName, fromExt, toExt, options);
  } else {
    throw new Error(`Conversion from ${fromExt} to ${toExt} is not supported.`);
  }

  const stat = fs.statSync(partial.outputPath);
  return {
    ...partial,
    durationMs: Date.now() - start,
    sizeBytes: stat.size,
  };
}
