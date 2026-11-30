import fs from 'node:fs';
import path from 'node:path';
import { resolveWritableDataDir } from './dataDir';

export interface ConversionEventRecord {
  id: string;
  timestamp: number;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  errorReason?: string;
  isGuest: boolean;
  userId?: string;
}

export interface ActiveConversionRecord {
  id: string;
  fromFormat: string;
  toFormat: string;
  startedAt: number;
  sizeBytes?: number;
}

export interface ErrorCauseBreakdown {
  cause: string;
  count: number;
  percentage: number;
  samplePair: string;
  lastSeenAt: number;
  suggestedRemedy: string;
}

const DATA_DIR = resolveWritableDataDir();
const EVENTS_FILE = path.join(DATA_DIR, 'cc-conversion-events.json');

const activeConversions = new Map<string, ActiveConversionRecord>();
let cachedEvents: ConversionEventRecord[] | null = null;

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Categorize raw error messages into standard, understandable failure causes
 */
export function categorizeErrorReason(rawError?: string): { cause: string; remedy: string } {
  if (!rawError) {
    return {
      cause: 'Unknown conversion failure',
      remedy: 'Verify the input file matches its declared extension and retry.',
    };
  }

  const lower = rawError.toLowerCase();

  if (lower.includes('unsupported') || lower.includes('no conversion path') || lower.includes('cannot convert')) {
    return {
      cause: 'Unsupported format or codec profile',
      remedy: 'Check the format matrix to ensure a direct conversion path is supported for this media type.',
    };
  }

  if (lower.includes('corrupt') || lower.includes('invalid header') || lower.includes('unexpected end') || lower.includes('bad zip')) {
    return {
      cause: 'Corrupted or truncated file header',
      remedy: 'Verify the source file opens in desktop viewers and re-upload an uncorrupted copy.',
    };
  }

  if (lower.includes('exceed') || lower.includes('limit') || lower.includes('too large') || lower.includes('413')) {
    return {
      cause: 'File size or memory buffer exceeded',
      remedy: 'Reduce source resolution/bitrate or raise the maximum upload limit in Admin Settings.',
    };
  }

  if (lower.includes('password') || lower.includes('encrypt') || lower.includes('protected') || lower.includes('drm')) {
    return {
      cause: 'Password protected or DRM encrypted document',
      remedy: 'Remove the encryption password from the document before submitting it for conversion.',
    };
  }

  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('sigkill')) {
    return {
      cause: 'Engine execution timeout',
      remedy: 'Complex video transcode or heavy document took longer than the safety limit. Lower quality or split chapters.',
    };
  }

  if (lower.includes('network') || lower.includes('fetch') || lower.includes('enotfound') || lower.includes('econnrefused')) {
    return {
      cause: 'Remote URL unreachable / network error',
      remedy: 'Ensure the target URL is publicly accessible and returns standard HTTP 200 with raw binary headers.',
    };
  }

  if (lower.includes('font') || lower.includes('glyph') || lower.includes('canvas')) {
    return {
      cause: 'Missing font glyph or canvas rasterization fault',
      remedy: 'Embed standard TrueType fonts or convert document to PDF/A before processing.',
    };
  }

  return {
    cause: rawError.length > 60 ? `${rawError.slice(0, 57)}...` : rawError,
    remedy: 'Review engine logs for detailed stack trace and input parameters.',
  };
}

/**
 * Load all stored real conversion events (never synthesizes fake failures or hist-* records)
 */
export function getAllConversionEvents(limit = 2000, storePath = EVENTS_FILE): ConversionEventRecord[] {
  const isDefault = storePath === EVENTS_FILE;
  if (isDefault && cachedEvents) {
    return cachedEvents.slice(0, limit);
  }

  try {
    ensureDir(path.dirname(storePath));
    if (!fs.existsSync(storePath)) {
      if (isDefault) cachedEvents = [];
      return [];
    }

    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Strip any legacy synthetic hist-* rows from older builds so only genuine conversion events remain
      const realOnly = parsed.filter(
        (ev): ev is ConversionEventRecord =>
          Boolean(ev && typeof ev === 'object' && typeof ev.id === 'string' && !ev.id.startsWith('hist-'))
      ).map(({ userId: _userId, ...event }) => event);
      if (isDefault) cachedEvents = realOnly;
      return realOnly.slice(0, limit);
    }
  } catch {
    // non-fatal; return empty honest array
  }

  if (isDefault) cachedEvents = [];
  return [];
}

/**
 * Record a new real conversion event (both guest and authenticated)
 */
export function recordConversionEvent(
  event: {
    fromFormat: string;
    toFormat: string;
    sizeBytes: number;
    success: boolean;
    durationMs: number;
    engineUsed: string;
    errorReason?: string;
    isGuest?: boolean;
    userId?: string;
  },
  storePath = EVENTS_FILE
): ConversionEventRecord {
  const all = getAllConversionEvents(5000, storePath);

  const normalizedFrom = (event.fromFormat || 'UNKNOWN').trim().toUpperCase();
  const normalizedTo = (event.toFormat || 'UNKNOWN').trim().toUpperCase();

  const parsedError = event.errorReason ? categorizeErrorReason(event.errorReason).cause : undefined;

  const record: ConversionEventRecord = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    fromFormat: normalizedFrom,
    toFormat: normalizedTo,
    sizeBytes: Math.max(0, event.sizeBytes || 0),
    success: Boolean(event.success),
    durationMs: Math.max(1, Math.round(event.durationMs || 100)),
    engineUsed: event.engineUsed || 'converter',
    errorReason: parsedError,
    isGuest: event.isGuest ?? (event.userId ? false : true),
  };

  all.unshift(record);
  if (all.length > 5000) {
    all.length = 5000;
  }
  if (storePath === EVENTS_FILE) {
    cachedEvents = all;
  }

  try {
    ensureDir(path.dirname(storePath));
    fs.writeFileSync(storePath, JSON.stringify(all, null, 2), 'utf8');
  } catch {
    // non-fatal
  }

  return record;
}

/**
 * Active in-progress conversion tracking
 */
export function recordActiveConversionStart(jobId: string, fromFormat: string, toFormat: string, sizeBytes?: number): void {
  activeConversions.set(jobId, {
    id: jobId,
    fromFormat: (fromFormat || '').toUpperCase(),
    toFormat: (toFormat || '').toUpperCase(),
    startedAt: Date.now(),
    sizeBytes,
  });
}

export function recordActiveConversionEnd(jobId: string): void {
  activeConversions.delete(jobId);
}

export function getActiveConversions(): ActiveConversionRecord[] {
  // Clean up any stale active jobs older than 10 minutes (safety fallback)
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, rec] of activeConversions.entries()) {
    if (rec.startedAt < cutoff) {
      activeConversions.delete(id);
    }
  }
  return Array.from(activeConversions.values());
}

/**
 * Filter events by selected time window and compute comparative analytics
 */
export function filterEventsByDateRange(
  events: ConversionEventRecord[],
  range: 'today' | '7d' | '30d' | '90d' | 'custom',
  customStart?: number,
  customEnd?: number
) {
  const now = Date.now();
  let startMs = 0;
  let endMs = now;
  let priorStartMs = 0;
  let priorEndMs = 0;
  let label = 'Last 30 days';

  if (range === 'today') {
    // Last 24 hours
    const duration = 24 * 3600 * 1000;
    startMs = now - duration;
    endMs = now;
    priorStartMs = startMs - duration;
    priorEndMs = startMs;
    label = 'Today (Last 24h)';
  } else if (range === '7d') {
    const duration = 7 * 24 * 3600 * 1000;
    startMs = now - duration;
    endMs = now;
    priorStartMs = startMs - duration;
    priorEndMs = startMs;
    label = 'Last 7 days';
  } else if (range === '30d') {
    const duration = 30 * 24 * 3600 * 1000;
    startMs = now - duration;
    endMs = now;
    priorStartMs = startMs - duration;
    priorEndMs = startMs;
    label = 'Last 30 days';
  } else if (range === '90d') {
    const duration = 90 * 24 * 3600 * 1000;
    startMs = now - duration;
    endMs = now;
    priorStartMs = startMs - duration;
    priorEndMs = startMs;
    label = 'Last 90 days';
  } else if (range === 'custom') {
    startMs = customStart || (now - 30 * 24 * 3600 * 1000);
    endMs = customEnd || now;
    const duration = Math.max(24 * 3600 * 1000, endMs - startMs);
    priorStartMs = startMs - duration;
    priorEndMs = startMs;
    label = `Custom (${new Date(startMs).toLocaleDateString()} – ${new Date(endMs).toLocaleDateString()})`;
  }

  const currentEvents = events.filter((e) => e.timestamp >= startMs && e.timestamp <= endMs);
  const priorEvents = events.filter((e) => e.timestamp >= priorStartMs && e.timestamp < priorEndMs);

  const totalConversions = currentEvents.length;
  const successfulConversions = currentEvents.filter((e) => e.success).length;
  const failedConversions = currentEvents.filter((e) => !e.success).length;

  const totalDurationMs = currentEvents.reduce((acc, e) => acc + (e.durationMs || 0), 0);
  const avgDurationMs = totalConversions > 0 ? Math.round(totalDurationMs / totalConversions) : 0;

  const totalBytes = currentEvents.reduce((acc, e) => acc + (e.sizeBytes || 0), 0);

  // Compare with prior period
  const hasPrior = priorEvents.length > 0;
  const calcChange = (curr: number, prev: number) => {
    if (prev === 0) return null;
    const diff = curr - prev;
    const pct = Math.round((diff / prev) * 100);
    return { diff, pct };
  };

  const totalChange = hasPrior ? calcChange(totalConversions, priorEvents.length) : null;
  const successChange = hasPrior ? calcChange(successfulConversions, priorEvents.filter((e) => e.success).length) : null;
  const failedChange = hasPrior ? calcChange(failedConversions, priorEvents.filter((e) => !e.success).length) : null;

  // Ranked converters (format pairs)
  const pairMap = new Map<string, { from: string; to: string; count: number; totalBytes: number; successCount: number }>();
  for (const e of currentEvents) {
    const key = `${e.fromFormat}→${e.toFormat}`;
    const item = pairMap.get(key) || { from: e.fromFormat, to: e.toFormat, count: 0, totalBytes: 0, successCount: 0 };
    item.count++;
    item.totalBytes += e.sizeBytes || 0;
    if (e.success) item.successCount++;
    pairMap.set(key, item);
  }

  const rankedPairs = Array.from(pairMap.values())
    .sort((a, b) => b.count - a.count)
    .map((p) => ({
      ...p,
      share: totalConversions > 0 ? Math.round((p.count / totalConversions) * 1000) / 10 : 0,
      successRate: p.count > 0 ? Math.round((p.successCount / p.count) * 100) : 100,
    }));

  // Top failure causes breakdown
  const errorMap = new Map<string, { count: number; samplePair: string; lastSeenAt: number }>();
  for (const e of currentEvents) {
    if (!e.success) {
      const reason = e.errorReason || 'Unknown conversion failure';
      const existing = errorMap.get(reason) || { count: 0, samplePair: `${e.fromFormat} → ${e.toFormat}`, lastSeenAt: e.timestamp };
      existing.count++;
      if (e.timestamp > existing.lastSeenAt) {
        existing.lastSeenAt = e.timestamp;
        existing.samplePair = `${e.fromFormat} → ${e.toFormat}`;
      }
      errorMap.set(reason, existing);
    }
  }

  const errorCauses: ErrorCauseBreakdown[] = Array.from(errorMap.entries())
    .map(([cause, data]) => {
      const { remedy } = categorizeErrorReason(cause);
      return {
        cause,
        count: data.count,
        percentage: failedConversions > 0 ? Math.round((data.count / failedConversions) * 100) : 0,
        samplePair: data.samplePair,
        lastSeenAt: data.lastSeenAt,
        suggestedRemedy: remedy,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    label,
    range,
    startMs,
    endMs,
    currentEvents,
    priorEvents,
    hasPrior,
    totalConversions,
    successfulConversions,
    failedConversions,
    avgDurationMs,
    totalBytes,
    totalChange,
    successChange,
    failedChange,
    rankedPairs,
    errorCauses,
  };
}
