import {
  ANY_FILE_ARCHIVE_TARGETS,
  COMMON_CONVERSIONS,
  FORMAT_CATALOG,
  FORMAT_CATEGORIES,
  type FormatCategoryId,
  type FormatEntry,
} from '../data/formats';

export interface ConversionOptions {
  // Website capture options
  captureDevice?: 'desktop' | 'tablet' | 'mobile';
  captureMode?: 'viewport' | 'full-page';
  captureWaitMs?: number;
  // Image options
  quality?: number; // 1-100
  width?: number;
  height?: number;
  grayscale?: boolean;
  rotate?: 0 | 90 | 180 | 270;
  stripMetadata?: boolean;
  // Video options
  videoCodec?: 'libx264' | 'libx265' | 'libvpx-vp9' | 'auto';
  resolution?: 'original' | '1080p' | '720p' | '480p' | '360p';
  fps?: number;
  crf?: number;
  // Audio / Video Trim options
  trimStart?: string;
  trimEnd?: string;
  // Audio options
  audioBitrate?: '96k' | '128k' | '192k' | '256k' | '320k';
  sampleRate?: 22050 | 44100 | 48000;
  channels?: 1 | 2;
  // Document options
  pageSize?: 'A4' | 'Letter' | 'Legal';
  dpi?: 72 | 150 | 300;
}

export type OptionGroup = 'image' | 'video' | 'audio' | 'document' | 'archive' | 'spreadsheet';

const MAX_TRIM_SECONDS = 86400; // 24 hours

/**
 * Parses seconds ("12.5"), MM:SS ("01:30"), or HH:MM:SS ("00:01:30") into bounded seconds.
 */
export function parseTrimTimestampSeconds(raw: unknown): number | undefined {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > MAX_TRIM_SECONDS) return undefined;
    return Math.round(raw * 1000) / 1000;
  }
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > MAX_TRIM_SECONDS) return undefined;
    return Math.round(num * 1000) / 1000;
  }

  const parts = trimmed.split(':');
  if (parts.length < 2 || parts.length > 3) return undefined;
  if (parts.some((p, idx) => (idx < parts.length - 1 ? !/^\d+$/.test(p) : !/^\d+(?:\.\d+)?$/.test(p)))) {
    return undefined;
  }

  let total = 0;
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (secs >= 60) return undefined;
    total = mins * 60 + secs;
  } else {
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (mins >= 60 || secs >= 60) return undefined;
    total = hrs * 3600 + mins * 60 + secs;
  }

  if (!Number.isFinite(total) || total < 0 || total > MAX_TRIM_SECONDS) return undefined;
  return Math.round(total * 1000) / 1000;
}

const COMPOUND_EXTENSIONS = ['TAR.GZ', 'TAR.BZ2', 'TAR.XZ', 'TAR.LZ', 'TAR.7Z'];

export function normalizeExtension(extOrFilename: string): string {
  const cleaned = extOrFilename.trim().toUpperCase();
  if (!cleaned) return '';
  if (!cleaned.includes('.')) return cleaned;
  if (COMPOUND_EXTENSIONS.includes(cleaned)) return cleaned;

  for (const compound of COMPOUND_EXTENSIONS) {
    if (cleaned.endsWith(`.${compound}`)) {
      return compound;
    }
  }
  const parts = cleaned.split('.');
  return parts[parts.length - 1] || '';
}

export function getFormatEntry(ext: string): FormatEntry | undefined {
  const normalized = normalizeExtension(ext);
  const matches = FORMAT_CATALOG.filter((item) => item.ext === normalized);
  if (matches.length === 0) return undefined;
  if (matches.length === 1) return matches[0];
  return {
    ...matches[0],
    targets: Array.from(new Set(matches.flatMap((item) => item.targets))).filter((target) => target !== normalized),
  };
}

export function getAllConvertibleSourceFormats(): FormatEntry[] {
  const uniqueExtensions = Array.from(new Set(FORMAT_CATALOG.map((entry) => entry.ext)));
  return uniqueExtensions
    .map((ext) => getFormatEntry(ext))
    .filter((entry): entry is FormatEntry => Boolean(entry && entry.targets.length > 0));
}

export function getSupportedTargets(sourceExt: string): string[] {
  const norm = normalizeExtension(sourceExt);
  const matches = FORMAT_CATALOG.filter((f) => f.ext === norm);
  const targetSet = new Set<string>();
  for (const match of matches) {
    for (const t of match.targets) {
      if (t !== norm) targetSet.add(t);
    }
  }
  // Any convertible file (and even raw files) can be packaged into standard archives
  if (norm) {
    for (const arch of ANY_FILE_ARCHIVE_TARGETS) {
      if (arch !== norm) targetSet.add(arch);
    }
  }
  return Array.from(targetSet);
}

export function isConversionSupported(fromExt: string, toExt: string): boolean {
  const from = normalizeExtension(fromExt);
  const to = normalizeExtension(toExt);
  if (!from || !to || from === to) return false;
  return getSupportedTargets(from).includes(to);
}

export function getDefaultTargetForSource(sourceExt: string): string {
  const norm = normalizeExtension(sourceExt);
  const entry = getFormatEntry(norm);
  if (entry && entry.targets.length > 0) {
    return entry.targets[0];
  }
  const targets = getSupportedTargets(norm);
  return targets[0] || 'ZIP';
}

export function getCatalogSummary() {
  const uniqueExts = new Set(FORMAT_CATALOG.map((f) => f.ext));
  const convertibleSources = getAllConvertibleSourceFormats();
  let supportedPairsFromConvertibleSources = 0;
  for (const src of convertibleSources) {
    supportedPairsFromConvertibleSources += getSupportedTargets(src.ext).filter((t) => t !== src.ext).length;
  }
  const directConversionPairs = new Set(
    FORMAT_CATALOG.flatMap((entry) => entry.targets
      .filter((target) => target !== entry.ext)
      .map((target) => `${entry.ext}->${target}`))
  ).size;
  const allSupportedPairs = Array.from(uniqueExts)
    .reduce((count, ext) => count + getSupportedTargets(ext).filter((target) => target !== ext).length, 0);
  return {
    totalCatalogedFormats: FORMAT_CATALOG.length,
    uniqueFormatsCount: uniqueExts.size,
    convertibleSourceFormatsCount: convertibleSources.length,
    archiveOnlyFormatsCount: uniqueExts.size - convertibleSources.length,
    // Keep this historical field for API compatibility. It includes archive packaging
    // choices for directly convertible source formats, so do not label it "direct pairs".
    totalDeclaredPairs: supportedPairsFromConvertibleSources,
    directConversionPairsCount: directConversionPairs,
    supportedPairsFromConvertibleSourcesCount: supportedPairsFromConvertibleSources,
    allSupportedPairsCount: allSupportedPairs,
    archivePackagingPairsCount: allSupportedPairs - directConversionPairs,
  };
}

export function getOptionGroupForTarget(fromExt: string, toExt: string): OptionGroup {
  const from = normalizeExtension(fromExt);
  const to = normalizeExtension(toExt);
  const audioSources = [
    'MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A', 'WMA', 'AIFF', 'AC3',
    'OGA', 'M4B', 'WEBA', 'AIF', 'AIFC', 'AMR', 'AU', 'CAF', 'MKA', 'RA', 'VOC',
  ];

  if (['MP4', 'WEBM', 'MKV', 'AVI', 'MOV', 'FLV', 'WMV', 'M4V', '3GP', 'OGV', 'TS', 'GIF'].includes(to) &&
      ['MP4', 'WEBM', 'MKV', 'AVI', 'MOV', 'FLV', 'WMV', 'M4V', '3GP', 'OGV', 'MPEG', 'MPG', 'VOB', 'DV', 'MXF', 'ASF', '3G2'].includes(from)) {
    return 'video';
  }
  if (['MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A', 'WMA', 'AIFF', 'AC3'].includes(to) ||
      (to === 'MP4' && audioSources.includes(from))) {
    return 'audio';
  }
  if (['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'TIFF', 'ICO', 'AVIF', 'TGA', 'PPM', 'EPS', 'PS'].includes(to)) {
    return 'image';
  }
  if (['ZIP', 'TAR', 'TGZ', 'TAR.GZ', 'GZ', 'BZ2'].includes(to)) {
    return 'archive';
  }
  if (['XLSX', 'CSV', 'TSV', 'ODS', 'JSON', 'YAML', 'XML'].includes(to)) {
    return 'spreadsheet';
  }
  return 'document';
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${i === 0 ? Math.round(value) : value.toFixed(decimals)} ${sizes[i]}`;
}

export function formatNumberWithCommas(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('en-US');
}

export function filterCatalogFormats(
  category: FormatCategoryId | 'all',
  query: string
): FormatEntry[] {
  const q = query.trim().toUpperCase();
  const base =
    category === 'all'
      ? FORMAT_CATALOG
      : FORMAT_CATALOG.filter((item) => item.category === category);

  if (!q) return base;
  return base.filter(
    (item) =>
      item.ext.includes(q) ||
      item.name.toUpperCase().includes(q) ||
      item.description.toUpperCase().includes(q)
  );
}

export function getCommonConversionsForCategory(category: FormatCategoryId) {
  const matches = COMMON_CONVERSIONS.filter((c) => c.category === category);
  return matches.length > 0 ? matches : COMMON_CONVERSIONS.slice(0, 3);
}

export function buildApiJobPayload(
  sourceUrl: string,
  outputFormat: string,
  options?: ConversionOptions,
  webhookUrl?: string
) {
  const convertTask: Record<string, unknown> = {
    operation: 'convert',
    input: 'import-1',
    output_format: outputFormat.toLowerCase(),
  };

  if (options && Object.keys(options).length > 0) {
    Object.assign(convertTask, options);
  }

  return {
    tasks: {
      'import-1': {
        operation: 'import/url',
        url: sourceUrl,
      },
      'convert-1': convertTask,
      'export-1': {
        operation: 'export/url',
        input: 'convert-1',
      },
    },
    ...(webhookUrl && webhookUrl.trim() ? { webhook_url: webhookUrl.trim() } : {}),
  };
}

export function getCategoryLabel(id: FormatCategoryId): string {
  return FORMAT_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function replaceFileExtension(filename: string, newExt: string): string {
  const cleanExt = newExt.toLowerCase().replace(/^\./, '');
  const currentExt = normalizeExtension(filename);
  if (!currentExt) return `${filename}.${cleanExt}`;
  const idx = filename.toUpperCase().lastIndexOf(`.${currentExt}`);
  if (idx === -1) return `${filename}.${cleanExt}`;
  return `${filename.slice(0, idx)}.${cleanExt}`;
}

export function parseRouteFormats(
  pathname: string,
  search = ''
): { from: string; to: string } | null {
  try {
    const params = new URLSearchParams(search);
    const qFrom = params.get('from');
    const qTo = params.get('to');
    if (qFrom && qTo) {
      const from = normalizeExtension(qFrom);
      const to = normalizeExtension(qTo);
      if (isConversionSupported(from, to)) {
        return { from, to };
      }
    }
  } catch {
    // ignore malformed query strings
  }

  const cleanPath = pathname.split('?')[0].split('#')[0].trim();
  const match = cleanPath.match(/(?:^|\/)([a-z0-9]+(?:\.[a-z0-9]+)*)-to-([a-z0-9]+(?:\.[a-z0-9]+)*)\/?$/i);
  if (!match) return null;

  const from = normalizeExtension(match[1]);
  const to = normalizeExtension(match[2]);
  if (isConversionSupported(from, to)) {
    return { from, to };
  }
  return null;
}
