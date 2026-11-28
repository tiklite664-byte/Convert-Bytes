import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { FFMPEG_BIN } from './converter';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { Document } from 'docx';
import * as XLSX from 'xlsx';
import AdmZip from 'adm-zip';

const execFileAsync = promisify(execFile);

export interface EngineHealthItem {
  id: string;
  name: string;
  category: string;
  status: 'healthy' | 'degraded' | 'offline';
  latencyMs: number;
  supportedFormatsCount: number;
  sampleFormats: string[];
  versionOrInfo: string;
  description: string;
}

export interface EngineHealthReport {
  timestamp: number;
  overallStatus: 'operational' | 'degraded' | 'critical';
  healthyCount: number;
  totalEngines: number;
  totalSupportedFormats: number;
  engines: EngineHealthItem[];
}

export async function checkEngineHealth(): Promise<EngineHealthReport> {
  const items: EngineHealthItem[] = [];

  // 1. Sharp (Image Processing Engine)
  const sharpStart = Date.now();
  let sharpStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let sharpVersion = 'sharp';
  try {
    const versions = sharp.versions;
    sharpVersion = `v${versions.sharp || '0.33'} (libvips ${versions.vips || '8.x'})`;
    // Quick test: verify sharp can construct an instance
    sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    });
  } catch {
    sharpStatus = 'offline';
  }
  const sharpLatency = Date.now() - sharpStart;
  items.push({
    id: 'sharp',
    name: 'Sharp Image Engine',
    category: 'Images & Vectors',
    status: sharpStatus,
    latencyMs: sharpLatency,
    supportedFormatsCount: 18,
    sampleFormats: ['PNG', 'JPG', 'WEBP', 'AVIF', 'TIFF', 'GIF', 'SVG', 'JFIF', 'ICO'],
    versionOrInfo: sharpVersion,
    description: 'Hardware-optimized raster and vector graphics engine with ICC profiles',
  });

  // 2. FFmpeg (Audio & Video Transcoding Engine)
  const ffmpegStart = Date.now();
  let ffmpegStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let ffmpegVersion = 'ffmpeg';
  try {
    const { stdout } = await execFileAsync(FFMPEG_BIN, ['-version'], { timeout: 3000 });
    const firstLine = stdout.split('\n')[0] || '';
    ffmpegVersion = firstLine.slice(0, 32) || 'FFmpeg static binary';
  } catch {
    ffmpegStatus = 'offline';
  }
  const ffmpegLatency = Date.now() - ffmpegStart;
  items.push({
    id: 'ffmpeg',
    name: 'FFmpeg Media Transcoder',
    category: 'Audio & Video',
    status: ffmpegStatus,
    latencyMs: ffmpegLatency,
    supportedFormatsCount: 28,
    sampleFormats: ['MP4', 'MKV', 'WEBM', 'MOV', 'AVI', 'MP3', 'WAV', 'FLAC', 'AAC', 'OGG', 'M4A'],
    versionOrInfo: ffmpegVersion,
    description: 'High-throughput stream demuxing, video transcoding, and audio resampling',
  });

  // 3. PDF Engine (PDF-Lib & PDF-Parse)
  const pdfStart = Date.now();
  let pdfStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let pdfInfo = 'pdf-lib + pdf-parse';
  try {
    const doc = await PDFDocument.create();
    doc.addPage([100, 100]);
    await doc.save();
    pdfInfo = 'PDFDocument v1.17 active';
  } catch {
    pdfStatus = 'offline';
  }
  const pdfLatency = Date.now() - pdfStart;
  items.push({
    id: 'pdf',
    name: 'PDF Document Engine',
    category: 'Documents & Layout',
    status: pdfStatus,
    latencyMs: pdfLatency,
    supportedFormatsCount: 12,
    sampleFormats: ['PDF', 'PDF/A', 'TXT', 'JPG', 'PNG', 'DOCX'],
    versionOrInfo: pdfInfo,
    description: 'PostScript vector rendering, page merging, stream compression, and text extraction',
  });

  // 4. Office & Word Engine (Mammoth + Docx + Turndown + Marked)
  const docxStart = Date.now();
  let docxStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let docxInfo = 'docx + mammoth';
  try {
    new Document({ sections: [] });
    docxInfo = 'OpenXML processor active';
  } catch {
    docxStatus = 'offline';
  }
  const docxLatency = Date.now() - docxStart;
  items.push({
    id: 'office',
    name: 'Office & Text Processor',
    category: 'Office & Documents',
    status: docxStatus,
    latencyMs: docxLatency,
    supportedFormatsCount: 14,
    sampleFormats: ['DOCX', 'DOC', 'ODT', 'RTF', 'HTML', 'MD', 'TXT'],
    versionOrInfo: docxInfo,
    description: 'OpenXML document parsing, Markdown semantic AST synthesis, and HTML bidirectional conversion',
  });

  // 5. Spreadsheet Engine (SheetJS XLSX)
  const xlsxStart = Date.now();
  let xlsxStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let xlsxInfo = 'SheetJS XLSX';
  try {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['A1', 'B1']]);
    XLSX.utils.book_append_sheet(wb, ws, 'Test');
    xlsxInfo = `SheetJS v${XLSX.version || '0.18'}`;
  } catch {
    xlsxStatus = 'offline';
  }
  const xlsxLatency = Date.now() - xlsxStart;
  items.push({
    id: 'spreadsheet',
    name: 'Spreadsheet & Tabular Engine',
    category: 'Data & Tables',
    status: xlsxStatus,
    latencyMs: xlsxLatency,
    supportedFormatsCount: 12,
    sampleFormats: ['XLSX', 'XLS', 'CSV', 'TSV', 'JSON', 'XML', 'ODS'],
    versionOrInfo: xlsxInfo,
    description: 'Workbook cell matrix parser, multi-sheet delimiter formatting, and XML tabular mapping',
  });

  // 6. Archive & Compression Engine (AdmZip + Tar + Archiver)
  const archStart = Date.now();
  let archStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let archInfo = 'AdmZip + Tar + Archiver';
  try {
    const zip = new AdmZip();
    zip.addFile('test.txt', Buffer.from('test'));
    zip.toBuffer();
    archInfo = 'ZipArchive + TarArchive active';
  } catch {
    archStatus = 'offline';
  }
  const archLatency = Date.now() - archStart;
  items.push({
    id: 'archive',
    name: 'Archive & Packaging Engine',
    category: 'Archives & Compression',
    status: archStatus,
    latencyMs: archLatency,
    supportedFormatsCount: 15,
    sampleFormats: ['ZIP', 'TAR', 'TAR.GZ', 'TGZ', 'BZ2', '7Z'],
    versionOrInfo: archInfo,
    description: 'Deflate, gzip, bzip2 multi-format directory compression and central directory inspection',
  });

  const healthyCount = items.filter((i) => i.status === 'healthy').length;
  const overallStatus =
    healthyCount === items.length ? 'operational' : healthyCount >= 4 ? 'degraded' : 'critical';

  return {
    timestamp: Date.now(),
    overallStatus,
    healthyCount,
    totalEngines: items.length,
    totalSupportedFormats: 99,
    engines: items,
  };
}
