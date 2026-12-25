import express from 'express';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { ZipArchive } from 'archiver';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import { FFMPEG_BIN, runRealConversion, getMimeType, mergePdfFiles } from './src/server/converter';
import { formatContentDisposition, isPrivateHost, resolvesToPublicAddress, sanitizeConversionOptions } from './src/server/urlSafety';
import { renderBlogCoverPng } from './src/server/blogCoverGenerator';
import { getOrCreateSampleFile, SAMPLE_CATALOG } from './src/server/samples';
import { readStats, recordConversionStat } from './src/server/stats';
import { getPlatformSettings, updatePlatformSettings } from './src/server/settings';
import {
  recordActiveConversionStart,
  recordActiveConversionEnd,
  getActiveConversions,
} from './src/server/conversionEvents';
import {
  FeedbackValidationError,
  getFeedbackSummary,
  submitConversionFeedback,
} from './src/server/feedback';
import { checkEngineHealth } from './src/server/engineHealth';
import { getSearchConsoleReport, GoogleSearchConsoleError } from './src/server/googleSearchConsole';
import { EmailDeliveryNotConfiguredError, sendContactEmail } from './src/server/mailer';
import { captureWebsiteToFile } from './src/server/websiteScreenshot';
import {
  getIndexNowKey,
  getLastCrawlerPushReport,
  IndexNowInputError,
  pushCrawlersNow,
} from './src/server/crawlerPush';
import {
  AdminAuthError,
  type AdminSessionRecord,
  checkAdminLoginRateLimit,
  claimAdminCredentials,
  clearAdminLoginFailures,
  getAdminAuthMode,
  getAdminDefaultUsernameHint,
  getAdminSession,
  loginAdminWithCredentials,
  recordAdminLoginFailure,
  revokeAdminSession,
  updateClaimedAdminCredentials,
} from './src/server/adminAuth';
import {
  AuthValidationError,
  SUPABASE_URL,
  supabaseAuthRequest,
  getVerifiedSupabaseUser,
  finishSupabaseSession,
  getUserByApiKey,
  getUserById,
  regenerateUserApiKey,
  updateUserAccount,
  addUserPreset,
  deleteUserPreset,
  addUserWebhook,
  deleteUserWebhook,
  markWebhookTriggered,
  recordUserConversion,
  buildUserActivityBuckets,
  listAllUsersForAdmin,
  setUserRoleByAdmin,
  setUserDisabledByAdmin,
  verifyUserByAdmin,
  deleteUserByAdmin,
  listGlobalConversionHistory,
  getActiveSessionsCount,
} from './src/server/auth';
import { FORMAT_CATALOG, FORMAT_CATEGORIES } from './src/data/formats';
import {
  type ConversionOptions,
  getFormatEntry,
  getCatalogSummary,
  getSupportedTargets,
  normalizeExtension,
} from './src/utils/conversionLogic';
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildRssFeedXml,
  buildSeoMetadata,
  buildSitemapIndexXml,
  buildSitemapXml,
  buildWebManifest,
  getCanonicalPairRedirectPath,
  injectSeoIntoHtml,
  resolveAppRoute,
  resolveSiteOrigin,
} from './src/utils/seo';


const execFileAsync = promisify(execFile);

interface JobRecord {
  id: string;
  status: 'finished' | 'error';
  inputFilename: string;
  inputFormat: string;
  outputFilename: string;
  outputFormat: string;
  outputPath: string;
  workDir: string;
  mimeType: string;
  sizeBytes: number;
  engineUsed: string;
  durationMs: number;
  createdAt: number;
  expiresAt: number;
  error?: string;
  tasks?: Record<string, unknown>;
}

const JOB_ROOT = path.join(os.tmpdir(), 'cc-jobs');
if (!fs.existsSync(JOB_ROOT)) {
  fs.mkdirSync(JOB_ROOT, { recursive: true });
}

const jobs = new Map<string, JobRecord>();
const SAFE_JOB_ID_RE = /^[a-z0-9-]+$/i;
const INLINE_DATA_LIMIT_BYTES = 1_500_000;

function saveJobRecord(job: JobRecord): void {
  jobs.set(job.id, job);
  try {
    fs.writeFileSync(path.join(job.workDir, 'job.json'), JSON.stringify(job), 'utf8');
  } catch {
    // non-fatal on read-only paths
  }
}

function getJobRecord(id: string): JobRecord | undefined {
  if (!id || !SAFE_JOB_ID_RE.test(id)) return undefined;
  const now = Date.now();
  const cached = jobs.get(id);
  if (cached) {
    if (now > cached.expiresAt) {
      try {
        fs.rmSync(cached.workDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      jobs.delete(id);
      return undefined;
    }
    return cached;
  }

  const rootResolved = path.resolve(JOB_ROOT);
  const workDir = path.resolve(rootResolved, id);
  if (!workDir.startsWith(rootResolved + path.sep)) return undefined;
  const metaPath = path.join(workDir, 'job.json');
  if (!fs.existsSync(metaPath)) return undefined;

  try {
    const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as JobRecord;
    if (!parsed || parsed.id !== id || now > parsed.expiresAt) {
      fs.rmSync(workDir, { recursive: true, force: true });
      return undefined;
    }
    const outputResolved = path.resolve(parsed.outputPath || '');
    if (!outputResolved.startsWith(workDir + path.sep)) {
      return undefined;
    }
    jobs.set(id, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

function buildInlineDataBase64(filePath: string, sizeBytes: number): string | undefined {
  if (sizeBytes <= 0 || sizeBytes > INLINE_DATA_LIMIT_BYTES) return undefined;
  try {
    if (!fs.existsSync(filePath)) return undefined;
    return fs.readFileSync(filePath).toString('base64');
  } catch {
    return undefined;
  }
}

function sendBrowserConversionResult(
  res: express.Response,
  next: express.NextFunction,
  job: JobRecord,
  inputSizeBytes: number
) {
  const isServerless = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME;
  if (isServerless && job.sizeBytes > 4_500_000) {
    fs.rmSync(job.workDir, { recursive: true, force: true });
    return res.status(413).json({
      error: 'The converted file exceeds the server response limit. Try smaller inputs or a browser-supported format.',
    });
  }

  const metadata = {
    inputFilename: job.inputFilename,
    inputFormat: job.inputFormat,
    inputSizeBytes,
    outputFilename: job.outputFilename,
    outputFormat: job.outputFormat,
    mimeType: job.mimeType,
    sizeBytes: job.sizeBytes,
    engineUsed: job.engineUsed,
    durationMs: job.durationMs,
  };
  res.set({
    'Cache-Control': 'private, no-store',
    'Content-Type': job.mimeType,
    'Content-Disposition': formatContentDisposition('attachment', job.outputFilename),
    'X-Conversion-Result': encodeURIComponent(JSON.stringify(metadata)),
  });
  const cleanup = () => fs.rmSync(job.workDir, { recursive: true, force: true });
  res.sendFile(job.outputPath, { acceptRanges: false, lastModified: false, cacheControl: false }, (error) => {
    cleanup();
    if (!error || res.destroyed) return;
    if (!res.headersSent) {
      res.removeHeader('X-Conversion-Result');
      res.removeHeader('Content-Disposition');
      next(error);
      return;
    }
    res.destroy(error);
  });
}

function getRetentionMs(): number {
  return getPlatformSettings().retentionMinutes * 60 * 1000;
}

function getConfiguredUploadBytes(): number {
  return getPlatformSettings().maxUploadMb * 1024 * 1024;
}

function getMaxUploadBytes(): number {
  return getServerUploadMaxMb() * 1024 * 1024;
}

function getServerUploadMaxMb(): number {
  const configured = getPlatformSettings().maxUploadMb;
  // Vercel rejects request bodies above 4.5 MB before Express sees them.
  // Keep headroom for multipart boundaries and request metadata.
  return process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? Math.min(configured, 4)
    : configured;
}

function cleanupExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now > job.expiresAt) {
      try {
        fs.rmSync(job.workDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      jobs.delete(id);
    }
  }
}

setInterval(cleanupExpiredJobs, 60 * 1000).unref();

const upload = multer({
  dest: path.join(JOB_ROOT, '_uploads'),
  limits: { fileSize: 500 * 1024 * 1024 },
});

async function fetchUrlToFile(rawUrl: string, destDir: string): Promise<{
  filePath: string;
  filename: string;
  contentType?: string;
  finalUrl?: string;
}> {
  // Check if referencing our own local sample endpoint
  const sampleMatch = rawUrl.match(/\/api\/samples\/([a-z0-9]+)/i);
  if (sampleMatch) {
    const sample = await getOrCreateSampleFile(sampleMatch[1]);
    if (sample) {
      const target = path.join(destDir, sample.spec.filename);
      fs.copyFileSync(sample.path, target);
      return { filePath: target, filename: sample.spec.filename, contentType: sample.spec.mimeType };
    }
  }

  let currentUrl: URL;
  try {
    currentUrl = new URL(rawUrl);
  } catch {
    throw new Error('Invalid import URL.');
  }
  if (!['http:', 'https:'].includes(currentUrl.protocol)) {
    throw new Error('Only HTTP/HTTPS import URLs are supported.');
  }
  if (!await resolvesToPublicAddress(currentUrl.hostname)) {
    throw new Error('Private or loopback network URLs are blocked for security.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    let resp: Response | null = null;
    for (let hop = 0; hop < 6; hop++) {
      resp = await fetch(currentUrl.toString(), {
        signal: controller.signal,
        redirect: 'manual',
      });
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          throw new Error(`Remote server returned redirect HTTP ${resp.status} without a Location header.`);
        }
        if (hop === 5) {
          throw new Error('Too many HTTP redirects while fetching remote file.');
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          throw new Error('Remote server returned an invalid redirect URL.');
        }
        if (!['http:', 'https:'].includes(nextUrl.protocol)) {
          throw new Error('Redirect to non-HTTP/HTTPS URL is blocked.');
        }
        if (!await resolvesToPublicAddress(nextUrl.hostname)) {
          throw new Error('Redirect to private or loopback network URL is blocked for security.');
        }
        currentUrl = nextUrl;
        continue;
      }
      break;
    }

    if (!resp || !resp.ok) {
      throw new Error(`Remote server returned HTTP ${resp?.status ?? 'error'} for ${currentUrl.hostname}.`);
    }

    const maxBytes = getConfiguredUploadBytes();
    const contentLen = Number(resp.headers.get('content-length') || '0');
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      throw new Error(`Remote file exceeds ${getPlatformSettings().maxUploadMb} MB limit.`);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawBase = path.basename(currentUrl.pathname);
    let safeName = (rawBase || currentUrl.hostname || 'imported-file').replace(/[^a-zA-Z0-9._-]/g, '_');
    const hasKnownExt = /\.(html?|txt|md|pdf|docx?|rtf|odt|epub|png|jpe?g|webp|gif|svg|ai|mp4|webm|mp3|wav|csv|xlsx|json|yaml|xml|zip|tar|tgz|gz|dxf|ttf|otf|woff)$/i.test(safeName);
    if (!hasKnownExt) {
      let inferredExt = '.html';
      if (contentType.includes('application/pdf')) inferredExt = '.pdf';
      else if (contentType.includes('image/png')) inferredExt = '.png';
      else if (contentType.includes('image/jpeg')) inferredExt = '.jpg';
      else if (contentType.includes('image/webp')) inferredExt = '.webp';
      else if (contentType.includes('image/svg+xml')) inferredExt = '.svg';
      else if (contentType.includes('application/json')) inferredExt = '.json';
      else if (contentType.includes('text/csv')) inferredExt = '.csv';
      else if (contentType.includes('text/plain')) inferredExt = '.txt';
      else if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) inferredExt = '.html';
      safeName = `${safeName}${inferredExt}`;
    }
    const filePath = path.join(destDir, safeName);
    if (!resp.body) throw new Error('Remote server returned an empty response body.');
    const output = fs.createWriteStream(filePath, { flags: 'wx' });
    const reader = resp.body.getReader();
    let downloadedBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        downloadedBytes += value.byteLength;
        if (downloadedBytes > maxBytes) {
          throw new Error(`Remote file exceeds ${getPlatformSettings().maxUploadMb} MB limit.`);
        }
        if (!output.write(Buffer.from(value))) await once(output, 'drain');
      }
      output.end();
      await once(output, 'finish');
    } catch (err) {
      await reader.cancel().catch(() => {});
      output.destroy();
      fs.rmSync(filePath, { force: true });
      throw err;
    }
    return { filePath, filename: safeName, contentType, finalUrl: currentUrl.toString() };
  } finally {
    clearTimeout(timer);
  }
}

async function checkBinaryVersion(cmd: string, args: string[]): Promise<{ available: boolean; version: string }> {
  try {
    const { stdout } = await execFileAsync(cmd, args);
    const firstLine = stdout.split('\n')[0]?.trim() || 'installed';
    return { available: true, version: firstLine };
  } catch {
    return { available: false, version: 'unavailable' };
  }
}

const PUBLIC_TEXT_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';
const PUBLIC_API_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';
// Public HTML: browsers revalidate (max-age=0) but Vercel's CDN caches for a day
// and serves stale while revalidating, so visits/crawls rarely invoke the function.
const PUBLIC_HTML_CACHE_CONTROL = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';
const PUBLIC_HTML_CDN_CACHE_CONTROL = 'public, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';
const NOINDEX_HTML_CACHE_CONTROL = 'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400, stale-if-error=86400';

export async function createApp(): Promise<express.Express> {
  const app = express();
  const publicTextCache = new Map<string, string>();
  const cachedPublicText = (key: string, builder: () => string): string => {
    const cached = publicTextCache.get(key);
    if (cached) return cached;
    const value = builder();
    publicTextCache.set(key, value);
    return value;
  };
  let ffmpegHealthCache: { expiresAt: number; value: { available: boolean; version: string } } | null = null;
  let statsCache: { expiresAt: number; value: ReturnType<typeof readStats> } | null = null;
  const formatsSummary = getCatalogSummary();
  const enrichedFormats = FORMAT_CATALOG.map((entry) => {
    const supportedTargets = getSupportedTargets(entry.ext);
    return {
      ext: entry.ext,
      name: entry.name,
      category: entry.category,
      description: entry.description,
      engine: entry.engine,
      directlyConvertible: entry.targets.length > 0,
      targets: getFormatEntry(entry.ext)?.targets || entry.targets,
      supportedTargets,
    };
  });
  const formatsResponseCache = new Map<string, string>();
  const ssrHtmlCache = new Map<string, { html: string; etag: string; robots?: string; canonicalUrl: string; statusCode: number; cacheControl: string }>();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    const rawHost = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || '';
    const hostOnly = rawHost.split(':')[0]?.toLowerCase() || '';
    if (hostOnly === 'convertb.com' && (req.method === 'GET' || req.method === 'HEAD')) {
      return res.redirect(301, `https://www.convertb.com${req.originalUrl}`);
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const searchIndex = req.originalUrl.indexOf('?');
      const search = searchIndex !== -1 ? req.originalUrl.slice(searchIndex) : '';
      const canonicalPairPath = getCanonicalPairRedirectPath(req.path, search);
      if (canonicalPairPath) {
        return res.redirect(301, canonicalPairPath);
      }
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return next();
  });
  app.use(express.json({ limit: '5mb' }));
  // Request-local identity, verified against Supabase on every authenticated API request.
  const verifiedUsers = new WeakMap<express.Request, Awaited<ReturnType<typeof getVerifiedSupabaseUser>>>();
  app.use(async (req, _res, next) => {
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
    if (req.path.startsWith('/api/') &&
        token && token.split('.').length === 3 && req.path !== '/api/auth/logout') {
      try { verifiedUsers.set(req, await getVerifiedSupabaseUser(token)); } catch { /* Fail closed. */ }
    }
    next();
  });


  app.get('/api/health', async (_req, res) => {
    if (!ffmpegHealthCache || ffmpegHealthCache.expiresAt <= Date.now()) {
      const value = await checkBinaryVersion(FFMPEG_BIN, ['-version']);
      ffmpegHealthCache = { value, expiresAt: Date.now() + (value.available ? 300_000 : 30_000) };
    }
    const ffmpeg = ffmpegHealthCache.value;
    const sharpAvailable = Boolean(sharp.versions?.vips);
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60, stale-if-error=300');
    res.json({
      status: ffmpeg.available && sharpAvailable ? 'operational' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      activeJobsInRetention: jobs.size,
      engines: {
        ffmpeg: { ...ffmpeg, checkMode: 'runtime' },
        sharpImageEngine: {
          available: sharpAvailable,
          version: `Sharp ${sharp.versions?.sharp || 'bundled'} (libvips ${sharp.versions?.vips || 'bundled'})`,
          checkMode: 'runtime',
        },
        pdfRenderer: { available: true, version: 'PDF-Parse + PDF.js + @napi-rs/canvas', checkMode: 'configured' },
        postscriptEngine: { available: true, version: 'PostScript Level 2 / EPS 3.0', checkMode: 'configured' },
        documentEngine: { available: true, version: 'PDF-Lib + Mammoth + DOCX', checkMode: 'configured' },
        spreadsheetEngine: { available: true, version: 'SheetJS + js-yaml', checkMode: 'configured' },
        archiveEngine: { available: true, version: 'Archiver + AdmZip + Tar + seek-bzip', checkMode: 'configured' },
      },
    });
  });

  app.get('/api/stats', (_req, res) => {
    if (!statsCache || statsCache.expiresAt <= Date.now()) {
      statsCache = { value: readStats(), expiresAt: Date.now() + 30_000 };
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600, stale-if-error=3600');
    res.json(statsCache.value);
  });

  app.get('/api/config', (_req, res) => {
    const s = getPlatformSettings();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=600, stale-if-error=600');
    res.json({
      maxUploadMb: s.maxUploadMb,
      serverUploadMaxMb: getServerUploadMaxMb(),
      retentionMinutes: s.retentionMinutes,
      allowRegistration: s.allowRegistration,
      maintenanceMode: s.maintenanceMode,
      announcementBanner: s.announcementBanner,
      adsEnabled: s.adsEnabled,
      adsenseClient: s.adsenseClient,
      headerAdHtml: s.headerAdHtml,
      footerAdHtml: s.footerAdHtml,
      sidebarAdHtml: s.sidebarAdHtml,
    });
  });

  app.get('/api/formats', (req, res) => {
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const fromFilter = typeof req.query.from === 'string' ? normalizeExtension(req.query.from) : '';
    const toFilter = typeof req.query.to === 'string' ? normalizeExtension(req.query.to) : '';
    const convertibleOnly = req.query.convertibleOnly === 'true';
    const cacheKey = `${categoryFilter}|${fromFilter}|${toFilter}|${convertibleOnly ? '1' : '0'}`;
    let payload = formatsResponseCache.get(cacheKey);
    if (!payload) {
      const filtered = enrichedFormats.filter((item) => {
        if (categoryFilter && item.category !== categoryFilter) return false;
        if (fromFilter && item.ext !== fromFilter) return false;
        if (toFilter && !item.supportedTargets.includes(toFilter)) return false;
        if (convertibleOnly && !item.directlyConvertible) return false;
        return true;
      });
      payload = JSON.stringify({
        totalCatalogedFormats: formatsSummary.totalCatalogedFormats,
        uniqueFormatsCount: formatsSummary.uniqueFormatsCount,
        convertibleSourceFormatsCount: formatsSummary.convertibleSourceFormatsCount,
        archiveOnlyFormatsCount: formatsSummary.archiveOnlyFormatsCount,
        totalDeclaredPairs: formatsSummary.totalDeclaredPairs,
        directConversionPairsCount: formatsSummary.directConversionPairsCount,
        supportedPairsFromConvertibleSourcesCount: formatsSummary.supportedPairsFromConvertibleSourcesCount,
        allSupportedPairsCount: formatsSummary.allSupportedPairsCount,
        archivePackagingPairsCount: formatsSummary.archivePackagingPairsCount,
        categories: FORMAT_CATEGORIES,
        count: filtered.length,
        uniqueFormatCount: new Set(filtered.map((item) => item.ext)).size,
        formats: filtered,
      });
      if (formatsResponseCache.size >= 32) {
        const oldestKey = formatsResponseCache.keys().next().value;
        if (oldestKey) formatsResponseCache.delete(oldestKey);
      }
      formatsResponseCache.set(cacheKey, payload);
    }
    res.setHeader('Cache-Control', PUBLIC_API_CACHE_CONTROL);
    res.type('application/json').send(payload);
  });

  app.get('/api/samples', (_req, res) => {
    res.setHeader('Cache-Control', PUBLIC_API_CACHE_CONTROL);
    res.json({ samples: SAMPLE_CATALOG });
  });

  app.get('/api/samples/:id', async (req, res) => {
    try {
      const sample = await getOrCreateSampleFile(req.params.id);
      if (!sample) {
        return res.status(404).json({ error: 'Sample not found' });
      }
      res.setHeader('Content-Type', sample.spec.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000, stale-if-error=2592000');
      res.setHeader('Content-Disposition', formatContentDisposition('inline', sample.spec.filename));
      return res.sendFile(sample.path);
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  // Main interactive upload + conversion endpoint
  app.post('/api/convert', upload.single('file'), async (req, res, next) => {
    const jobId = uuidv4();
    const workDir = path.join(JOB_ROOT, jobId);
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const settings = getPlatformSettings();
      if (settings.maintenanceMode && !getAdminSessionFromReq(req)) {
        if (req.file?.path) fs.rmSync(req.file.path, { force: true });
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(503).json({
          error: 'Conversions are temporarily paused for scheduled maintenance. Please check back shortly.',
        });
      }
      const file = req.file;
      if (!file) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'No file uploaded.' });
      }
      if (file.size > getMaxUploadBytes()) {
        fs.rmSync(file.path, { force: true });
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(413).json({
          error: `File exceeds the ${getServerUploadMaxMb()} MB upload limit for direct uploads on this deployment.`,
        });
      }
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const fromExt = normalizeExtension(String(req.body.fromFormat || req.body.from || originalName));
      const toExt = normalizeExtension(String(req.body.toFormat || req.body.to || req.body.output_format || ''));
      if (!toExt) {
        fs.rmSync(file.path, { force: true });
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'Target format (toFormat) is required.' });
      }

      let options: ConversionOptions = {};
      if (req.body.options) {
        try {
          options = sanitizeConversionOptions(JSON.parse(String(req.body.options)));
        } catch {
          options = {};
        }
      }

      const inputPath = path.join(workDir, originalName.replace(/[/\\]/g, '_'));
      fs.renameSync(file.path, inputPath);
      const outputDir = path.join(workDir, 'out');

      recordActiveConversionStart(jobId, fromExt, toExt, file.size);
      const startTime = Date.now();
      const result = await runRealConversion(inputPath, outputDir, originalName, fromExt, toExt, options);
      // Remove raw uploaded input immediately to honor automatic deletion
      fs.rmSync(inputPath, { force: true });

      recordActiveConversionEnd(jobId);
      const durationMs = result.durationMs || (Date.now() - startTime);
      const stats = recordConversionStat(file.size);
      const authUser = getAuthUser(req);
      if (authUser) {
        try {
          recordUserConversion(authUser.id, {
            filename: originalName,
            fromFormat: fromExt,
            toFormat: toExt,
            sizeBytes: file.size,
            success: true,
            durationMs: result.durationMs,
            engineUsed: result.engineUsed,
          });
        } catch {
          // non-fatal
        }
      }
      const now = Date.now();
      const job: JobRecord = {
        id: jobId,
        status: 'finished',
        inputFilename: originalName,
        inputFormat: fromExt,
        outputFilename: result.outputFilename,
        outputFormat: normalizeExtension(result.outputFilename) || toExt,
        outputPath: result.outputPath,
        workDir,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
        engineUsed: result.engineUsed,
        durationMs: result.durationMs || Date.now() - startTime,
        createdAt: now,
        expiresAt: now + getRetentionMs(),
      };
      const returnFile = req.get('X-Conversion-Response') === 'file';
      if (!returnFile) saveJobRecord(job);

      if (authUser) {
        dispatchUserWebhooks(authUser.id, 'job.finished', {
          id: job.id,
          status: job.status,
          input_filename: job.inputFilename,
          output_filename: job.outputFilename,
          size: job.sizeBytes,
        });
      }

      if (returnFile) return sendBrowserConversionResult(res, next, job, file.size);
      const inlineDataBase64 = buildInlineDataBase64(job.outputPath, job.sizeBytes);
      return res.json({
        jobId: job.id,
        status: job.status,
        outputFilename: job.outputFilename,
        outputFormat: job.outputFormat,
        mimeType: job.mimeType,
        sizeBytes: job.sizeBytes,
        engineUsed: job.engineUsed,
        durationMs: job.durationMs,
        downloadUrl: `/api/jobs/${job.id}/download`,
        previewUrl: `/api/jobs/${job.id}/preview`,
        ...(inlineDataBase64 ? { inlineDataBase64 } : {}),
        expiresAt: new Date(job.expiresAt).toISOString(),
        stats,
      });
    } catch (err) {
      recordActiveConversionEnd(jobId);
      const authUser = getAuthUser(req);
      const rawOriginal = req.file
        ? Buffer.from(req.file.originalname, 'latin1').toString('utf8')
        : 'upload';
      const fromExt = normalizeExtension(
        String(req.body?.fromFormat || req.body?.from || rawOriginal || '')
      );
      const toExt = normalizeExtension(
        String(req.body?.toFormat || req.body?.to || req.body?.output_format || '')
      );
      if (authUser) {
        try {
          const originalName = req.file
            ? Buffer.from(req.file.originalname, 'latin1').toString('utf8')
            : 'upload';
          const fromExt = normalizeExtension(
            String(req.body?.fromFormat || req.body?.from || originalName || '')
          );
          const toExt = normalizeExtension(
            String(req.body?.toFormat || req.body?.to || req.body?.output_format || '')
          );
          recordUserConversion(authUser.id, {
            filename: originalName,
            fromFormat: fromExt,
            toFormat: toExt,
            sizeBytes: req.file?.size || 0,
            success: false,
            error: (err as Error).message,
          });
          dispatchUserWebhooks(authUser.id, 'job.failed', {
            id: jobId,
            status: 'error',
            error: (err as Error).message,
          });
        } catch {
          // non-fatal
        }
      }
      if (req.file?.path) {
        fs.rmSync(req.file.path, { force: true });
      }
      fs.rmSync(workDir, { recursive: true, force: true });
      return res.status(422).json({ error: (err as Error).message || 'Conversion failed.' });
    }
  });

  // Merge 2+ PDF files into a single PDF document
  app.post('/api/merge-pdf', upload.array('files', 20), async (req, res, next) => {
    const jobId = uuidv4();
    const workDir = path.join(JOB_ROOT, jobId);
    fs.mkdirSync(workDir, { recursive: true });
    const uploadedFiles = (req.files as Express.Multer.File[] | undefined) || [];

    try {
      const settings = getPlatformSettings();
      if (settings.maintenanceMode && !getAdminSessionFromReq(req)) {
        for (const f of uploadedFiles) {
          if (f.path) fs.rmSync(f.path, { force: true });
        }
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(503).json({
          error: 'PDF merging is temporarily paused for scheduled maintenance.',
        });
      }
      if (uploadedFiles.length < 2) {
        for (const f of uploadedFiles) {
          if (f.path) fs.rmSync(f.path, { force: true });
        }
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'Please upload at least two PDF files to merge.' });
      }
      const start = Date.now();
      const inputPaths: string[] = [];
      let totalInputBytes = 0;

      for (let i = 0; i < uploadedFiles.length; i++) {
        const f = uploadedFiles[i];
        if (f.size > getMaxUploadBytes()) {
          throw new Error(`File "${f.originalname}" exceeds the ${getServerUploadMaxMb()} MB direct-upload limit on this deployment.`);
        }
        totalInputBytes += f.size;
        const p = path.join(workDir, `part-${i}.pdf`);
        fs.renameSync(f.path, p);
        inputPaths.push(p);
      }

      const outputDir = path.join(workDir, 'out');
      fs.mkdirSync(outputDir, { recursive: true });
      const outputFilename = 'merged-document.pdf';
      const outputPath = path.join(outputDir, outputFilename);
      const pageCount = await mergePdfFiles(inputPaths, outputPath);

      for (const p of inputPaths) {
        fs.rmSync(p, { force: true });
      }

      const stat = fs.statSync(outputPath);
      const stats = recordConversionStat(totalInputBytes);
      const now = Date.now();
      const job: JobRecord = {
        id: jobId,
        status: 'finished',
        inputFilename: `${uploadedFiles.length} PDF files`,
        inputFormat: 'PDF',
        outputFilename,
        outputFormat: 'PDF',
        outputPath,
        workDir,
        mimeType: 'application/pdf',
        sizeBytes: stat.size,
        engineUsed: `PDF-Lib Merger (${pageCount} pages)`,
        durationMs: Date.now() - start,
        createdAt: now,
        expiresAt: now + getRetentionMs(),
      };
      const returnFile = req.get('X-Conversion-Response') === 'file';
      if (!returnFile) saveJobRecord(job);
      if (returnFile) return sendBrowserConversionResult(res, next, job, totalInputBytes);
      const inlineDataBase64 = buildInlineDataBase64(job.outputPath, job.sizeBytes);

      return res.json({
        jobId: job.id,
        status: job.status,
        inputFilename: job.inputFilename,
        inputFormat: 'PDF',
        inputSizeBytes: totalInputBytes,
        outputFilename: job.outputFilename,
        outputFormat: 'PDF',
        mimeType: job.mimeType,
        sizeBytes: job.sizeBytes,
        engineUsed: job.engineUsed,
        durationMs: job.durationMs,
        downloadUrl: `/api/jobs/${job.id}/download`,
        previewUrl: `/api/jobs/${job.id}/preview`,
        ...(inlineDataBase64 ? { inlineDataBase64 } : {}),
        stats,
      });
    } catch (err) {
      for (const f of uploadedFiles) {
        if (f.path) fs.rmSync(f.path, { force: true });
      }
      fs.rmSync(workDir, { recursive: true, force: true });
      return res.status(422).json({ error: (err as Error).message || 'PDF merge failed.' });
    }
  });

  // Convert directly from URL
  app.post(['/api/convert/url', '/api/convert-url'], async (req, res, next) => {
    const jobId = uuidv4();
    const workDir = path.join(JOB_ROOT, jobId);
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const settings = getPlatformSettings();
      if (settings.maintenanceMode && !getAdminSessionFromReq(req)) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(503).json({
          error: 'Conversions are temporarily paused for scheduled maintenance.',
        });
      }
      const { url, toFormat, options } = req.body as {
        url?: string;
        toFormat?: string;
        options?: ConversionOptions;
      };
      if (!url || !toFormat) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'Both url and toFormat are required.' });
      }
      const { filePath, filename, contentType, finalUrl } = await fetchUrlToFile(url, workDir);
      const inputSize = fs.statSync(filePath).size;
      const fromExt = normalizeExtension(filename);
      const toExt = normalizeExtension(toFormat);

      const outputDir = path.join(workDir, 'out');
      recordActiveConversionStart(jobId, fromExt, toExt, inputSize);
      const isWebpage = Boolean(finalUrl) && Boolean(contentType?.includes('text/html') || contentType?.includes('application/xhtml+xml'));
      const result = isWebpage && ['PDF', 'PNG', 'JPG', 'JPEG', 'WEBP'].includes(toExt)
        ? await captureWebsiteToFile(finalUrl!, outputDir, filename, toExt, sanitizeConversionOptions(options))
        : await runRealConversion(filePath, outputDir, filename, fromExt, toExt, sanitizeConversionOptions(options));
      recordActiveConversionEnd(jobId);
      fs.rmSync(filePath, { force: true });

      const authUser = getAuthUser(req);
      const stats = recordConversionStat(inputSize);
      if (authUser) {
        try {
          recordUserConversion(authUser.id, {
            filename,
            fromFormat: fromExt,
            toFormat: toExt,
            sizeBytes: inputSize,
            success: true,
            durationMs: result.durationMs,
            engineUsed: result.engineUsed,
          });
          dispatchUserWebhooks(authUser.id, 'job.finished', {
            id: jobId,
            status: 'finished',
            input_filename: filename,
            output_filename: result.outputFilename,
            size: result.sizeBytes,
          });
        } catch {
          // non-fatal
        }
      }
      const now = Date.now();
      const job: JobRecord = {
        id: jobId,
        status: 'finished',
        inputFilename: filename,
        inputFormat: fromExt,
        outputFilename: result.outputFilename,
        outputFormat: normalizeExtension(result.outputFilename) || toExt,
        outputPath: result.outputPath,
        workDir,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
        engineUsed: result.engineUsed,
        durationMs: result.durationMs,
        createdAt: now,
        expiresAt: now + getRetentionMs(),
      };
      const returnFile = req.get('X-Conversion-Response') === 'file';
      if (!returnFile) saveJobRecord(job);
      if (returnFile) return sendBrowserConversionResult(res, next, job, inputSize);
      const inlineDataBase64 = buildInlineDataBase64(job.outputPath, job.sizeBytes);

      return res.json({
        jobId: job.id,
        status: job.status,
        inputFilename: filename,
        inputFormat: fromExt,
        inputSizeBytes: inputSize,
        outputFilename: job.outputFilename,
        outputFormat: job.outputFormat,
        mimeType: job.mimeType,
        sizeBytes: job.sizeBytes,
        engineUsed: job.engineUsed,
        durationMs: job.durationMs,
        downloadUrl: `/api/jobs/${job.id}/download`,
        previewUrl: `/api/jobs/${job.id}/preview`,
        ...(inlineDataBase64 ? { inlineDataBase64 } : {}),
        stats,
      });
    } catch (err) {
      recordActiveConversionEnd(jobId);
      fs.rmSync(workDir, { recursive: true, force: true });
      return res.status(422).json({ error: (err as Error).message || 'URL import/conversion failed.' });
    }
  });

  // Real REST v2-compatible POST /api/v2/jobs endpoint
  app.post('/api/v2/jobs', async (req, res) => {
    const jobId = uuidv4();
    const workDir = path.join(JOB_ROOT, jobId);
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const settings = getPlatformSettings();
      if (settings.maintenanceMode && !getAdminSessionFromReq(req)) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(503).json({
          error: 'API jobs are temporarily paused for scheduled maintenance.',
        });
      }
      const tasks = req.body?.tasks as Record<string, Record<string, unknown>> | undefined;
      if (!tasks || typeof tasks !== 'object') {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'Request body must include a tasks object.' });
      }

      const entries = Object.entries(tasks);
      const importEntry = entries.find(([, t]) => t.operation === 'import/url');
      const convertEntry = entries.find(([, t]) => t.operation === 'convert');
      const exportEntry = entries.find(([, t]) => t.operation === 'export/url');

      if (!importEntry || !convertEntry) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'Tasks must include at least an import/url task and a convert task.' });
      }

      const sourceUrl = String(importEntry[1].url || '');
      const outputFormat = normalizeExtension(String(convertEntry[1].output_format || ''));
      if (!sourceUrl || !outputFormat) {
        fs.rmSync(workDir, { recursive: true, force: true });
        return res.status(400).json({ error: 'import/url requires url and convert requires output_format.' });
      }

      const { filePath, filename } = await fetchUrlToFile(sourceUrl, workDir);
      const inputSize = fs.statSync(filePath).size;
      const fromExt = normalizeExtension(String(convertEntry[1].input_format || filename));
      const outputDir = path.join(workDir, 'out');

      const convertOptions: ConversionOptions = {};
      if (typeof convertEntry[1].quality === 'number') convertOptions.quality = convertEntry[1].quality;
      if (typeof convertEntry[1].width === 'number') convertOptions.width = convertEntry[1].width;
      if (typeof convertEntry[1].height === 'number') convertOptions.height = convertEntry[1].height;
      if (typeof convertEntry[1].grayscale === 'boolean') convertOptions.grayscale = convertEntry[1].grayscale;
      if (typeof convertEntry[1].rotate === 'number') convertOptions.rotate = convertEntry[1].rotate as 0 | 90 | 180 | 270;
      if (typeof convertEntry[1].stripMetadata === 'boolean') convertOptions.stripMetadata = convertEntry[1].stripMetadata;
      if (typeof convertEntry[1].videoCodec === 'string') convertOptions.videoCodec = convertEntry[1].videoCodec as ConversionOptions['videoCodec'];
      if (typeof convertEntry[1].resolution === 'string') convertOptions.resolution = convertEntry[1].resolution as ConversionOptions['resolution'];
      if (typeof convertEntry[1].fps === 'number') convertOptions.fps = convertEntry[1].fps;
      if (typeof convertEntry[1].crf === 'number') convertOptions.crf = convertEntry[1].crf;
      if (typeof convertEntry[1].audioBitrate === 'string') convertOptions.audioBitrate = convertEntry[1].audioBitrate as ConversionOptions['audioBitrate'];
      if (typeof convertEntry[1].sampleRate === 'number') convertOptions.sampleRate = convertEntry[1].sampleRate as ConversionOptions['sampleRate'];
      if (typeof convertEntry[1].channels === 'number') convertOptions.channels = convertEntry[1].channels as 1 | 2;
      if (typeof convertEntry[1].pageSize === 'string') convertOptions.pageSize = convertEntry[1].pageSize as ConversionOptions['pageSize'];
      if (typeof convertEntry[1].dpi === 'number') convertOptions.dpi = convertEntry[1].dpi as 72 | 150 | 300;

      recordActiveConversionStart(jobId, fromExt, outputFormat, inputSize);
      const result = await runRealConversion(
        filePath,
        outputDir,
        filename,
        fromExt,
        outputFormat,
        sanitizeConversionOptions(convertOptions)
      );
      recordActiveConversionEnd(jobId);
      fs.rmSync(filePath, { force: true });

      const authUser = getAuthUser(req);
      recordConversionStat(inputSize);
      if (authUser) {
        try {
          recordUserConversion(authUser.id, {
            filename,
            fromFormat: fromExt,
            toFormat: outputFormat,
            sizeBytes: inputSize,
            success: true,
            durationMs: result.durationMs,
            engineUsed: result.engineUsed,
          });
        } catch {
          // non-fatal
        }
      }
      const now = Date.now();
      const job: JobRecord = {
        id: jobId,
        status: 'finished',
        inputFilename: filename,
        inputFormat: fromExt,
        outputFilename: result.outputFilename,
        outputFormat: normalizeExtension(result.outputFilename) || outputFormat,
        outputPath: result.outputPath,
        workDir,
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
        engineUsed: result.engineUsed,
        durationMs: result.durationMs,
        createdAt: now,
        expiresAt: now + getRetentionMs(),
      };
      saveJobRecord(job);

      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const responsePayload = {
        data: {
          id: jobId,
          status: 'finished',
          created_at: new Date(now).toISOString(),
          ended_at: new Date().toISOString(),
          tasks: [
            {
              id: `${jobId}-import`,
              name: importEntry[0],
              operation: 'import/url',
              status: 'finished',
              result: { files: [{ filename, size: inputSize }] },
            },
            {
              id: `${jobId}-convert`,
              name: convertEntry[0],
              operation: 'convert',
              status: 'finished',
              engine: result.engineUsed,
              duration_ms: result.durationMs,
            },
            ...(exportEntry
              ? [
                  {
                    id: `${jobId}-export`,
                    name: exportEntry[0],
                    operation: 'export/url',
                    status: 'finished',
                    result: {
                      files: [
                        {
                          filename: result.outputFilename,
                          size: result.sizeBytes,
                          mime_type: result.mimeType,
                          url: `${baseUrl}/api/jobs/${jobId}/download`,
                        },
                      ],
                    },
                  },
                ]
              : []),
          ],
        },
      };

      // Optional SSRF-checked webhook notification on job completion
      const webhookUrl = typeof req.body?.webhook_url === 'string' ? req.body.webhook_url.trim() : '';
      let webhookDispatched = false;
      if (webhookUrl) {
        try {
          const parsedWh = new URL(webhookUrl);
          if (['http:', 'https:'].includes(parsedWh.protocol) && !isPrivateHost(parsedWh.hostname) &&
              await resolvesToPublicAddress(parsedWh.hostname)) {
            webhookDispatched = true;
            const whController = new AbortController();
            const whTimer = setTimeout(() => whController.abort(), 5000);
            fetch(parsedWh.toString(), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event: 'job.finished', data: responsePayload.data }),
              redirect: 'manual',
              signal: whController.signal,
            })
              .catch(() => {})
              .finally(() => clearTimeout(whTimer));
          }
        } catch {
          // ignore malformed webhook URL
        }
      }

      if (authUser) {
        dispatchUserWebhooks(authUser.id, 'job.finished', responsePayload.data);
      }

      return res.status(201).json({
        ...responsePayload,
        ...(webhookUrl ? { webhook_dispatched: webhookDispatched } : {}),
      });
    } catch (err) {
      recordActiveConversionEnd(jobId);
      const authUser = getAuthUser(req);
      if (authUser) {
        try {
          recordUserConversion(authUser.id, {
            filename: 'v2-job',
            fromFormat: 'URL',
            toFormat: 'JOB',
            sizeBytes: 0,
            success: false,
            error: (err as Error).message,
          });
          dispatchUserWebhooks(authUser.id, 'job.failed', {
            id: jobId,
            status: 'error',
            error: (err as Error).message,
          });
        } catch {
          // non-fatal
        }
      }
      fs.rmSync(workDir, { recursive: true, force: true });
      return res.status(422).json({ error: (err as Error).message || 'Job execution failed.' });
    }
  });

  app.get('/api/v2/jobs/:id', (req, res) => {
    const job = getJobRecord(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found or already purged.' });
    }
    return res.json({
      data: {
        id: job.id,
        status: job.status,
        output_filename: job.outputFilename,
        size: job.sizeBytes,
        mime_type: job.mimeType,
        download_url: `/api/jobs/${job.id}/download`,
        expires_at: new Date(job.expiresAt).toISOString(),
      },
    });
  });

  app.get('/api/jobs/:id/download', (req, res) => {
    const job = getJobRecord(req.params.id);
    if (!job || !fs.existsSync(job.outputPath)) {
      return res.status(404).json({ error: 'Converted file expired or deleted.' });
    }
    res.setHeader('Content-Type', job.mimeType);
    res.setHeader('Content-Disposition', formatContentDisposition('attachment', job.outputFilename));
    return res.sendFile(job.outputPath);
  });

  app.get('/api/jobs/:id/preview', (req, res) => {
    const job = getJobRecord(req.params.id);
    if (!job || !fs.existsSync(job.outputPath)) {
      return res.status(404).json({ error: 'Converted file expired or deleted.' });
    }
    res.setHeader('Content-Type', getMimeType(job.outputFormat));
    res.setHeader('Content-Disposition', formatContentDisposition('inline', job.outputFilename));
    return res.sendFile(job.outputPath);
  });

  app.delete('/api/jobs/:id', (req, res) => {
    const job = getJobRecord(req.params.id);
    if (job) {
      try {
        fs.rmSync(job.workDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      jobs.delete(req.params.id);
    }
    res.json({ deleted: true });
  });

  app.post('/api/jobs/batch-zip', (req, res) => {
    const jobIds = Array.isArray(req.body?.jobIds) ? (req.body.jobIds as string[]) : [];
    const validJobs = jobIds.map((id) => getJobRecord(id)).filter((j): j is JobRecord => Boolean(j && fs.existsSync(j.outputPath)));
    if (validJobs.length === 0) {
      return res.status(404).json({ error: 'No available files to archive.' });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="convertbytes-batch.zip"');
    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', () => res.end());
    archive.pipe(res);
    const usedNames = new Set<string>();
    for (const job of validJobs) {
      let name = job.outputFilename;
      if (usedNames.has(name)) {
        name = `${job.id.slice(0, 6)}-${name}`;
      }
      usedNames.add(name);
      archive.file(job.outputPath, { name });
    }
    archive.finalize();
  });

  app.post('/api/contact', async (req, res) => {
    const { name, email, message } = (req.body || {}) as { name?: unknown; email?: unknown; message?: unknown };
    if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string' ||
        name.trim().length < 1 || name.trim().length > 120 ||
        email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        message.trim().length < 1 || message.trim().length > 5000) {
      return res.status(400).json({ error: 'Provide a name (up to 120 characters), valid email, and message (up to 5,000 characters).' });
    }
    try {
      await sendContactEmail({ name: name.trim(), email: email.trim(), message: message.trim() });
      return res.json({ received: true, message: 'Your message was sent to support.' });
    } catch (err) {
      if (err instanceof EmailDeliveryNotConfiguredError) {
        return res.status(err.statusCode).json({ error: 'Contact email is not configured yet. Please email support@convertb.com directly.' });
      }
      return res.status(502).json({ error: 'The support email could not be delivered. Please try again or email support@convertb.com directly.' });
    }
  });

  app.post('/api/feedback', (req, res) => {
    try {
      const authUser = getAuthUser(req);
      const { jobId, rating, comment, fromFormat, toFormat, engineUsed } = (req.body || {}) as {
        jobId?: string;
        rating?: unknown;
        comment?: unknown;
        fromFormat?: string;
        toFormat?: string;
        engineUsed?: string;
      };
      const record = submitConversionFeedback({
        jobId,
        rating,
        comment,
        fromFormat,
        toFormat,
        engineUsed,
        isGuest: !authUser,
        userId: authUser?.id,
      });
      return res.status(201).json({
        success: true,
        feedback: record,
      });
    } catch (err) {
      if (err instanceof FeedbackValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      return res.status(400).json({ error: (err as Error).message || 'Could not save feedback.' });
    }
  });

  const siteOrigin = resolveSiteOrigin(process.env.SITE_URL || process.env.APP_URL);

  function getAuthUser(req: express.Request) {
    const user = verifiedUsers.get(req);
    if (user) return user;
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
    const apiKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
    return getUserByApiKey(apiKey || bearer);
  }

  async function dispatchUserWebhooks(
    userId: string,
    event: 'job.finished' | 'job.failed',
    data: Record<string, unknown>
  ) {
    const user = getUserById(userId);
    if (!user?.webhooks?.length) return;
    for (const hook of user.webhooks) {
      try {
        const parsed = new URL(hook.url);
        if (!['http:', 'https:'].includes(parsed.protocol) || isPrivateHost(parsed.hostname) ||
            !await resolvesToPublicAddress(parsed.hostname)) continue;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        fetch(parsed.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event, data, timestamp: new Date().toISOString() }),
          redirect: 'manual',
          signal: controller.signal,
        })
          .then((r) => {
            markWebhookTriggered(userId, hook.id, r.status);
          })
          .catch(() => {
            markWebhookTriggered(userId, hook.id, 0);
          })
          .finally(() => clearTimeout(timer));
      } catch {
        // non-fatal
      }
    }
  }


  // Supabase is the only interactive authentication provider.
  const authCallback = 'https://www.convertb.com/verify-email';
  const sendAuthError = (res: express.Response, err: unknown) => {
    const status = err instanceof AuthValidationError ? err.statusCode : 503;
    return res.status(status).json({
      error: err instanceof AuthValidationError ? err.message : 'Authentication service is temporarily unavailable.',
      ...(err instanceof AuthValidationError && err.code ? { code: err.code } : {}),
    });
  };
  app.use('/api/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/auth/providers', (_req, res) => res.json({
    emailPassword: true, emailVerificationRequired: true, emailDeliveryConfigured: true,
    google: true, googleMode: 'supabase', googleClientId: null,
    facebook: false, twitter: false, sso: false,
  }));
  app.post('/api/auth/register', async (req, res) => {
    try {
      if (!getPlatformSettings().allowRegistration) {
        return res.status(403).json({ code: 'REGISTRATION_DISABLED', error: 'Registration is paused.' });
      }
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Enter an email address and a password of at least 8 characters.' });
      }
      const data = await supabaseAuthRequest('signup?redirect_to=' + encodeURIComponent(authCallback), { email: email.trim().toLowerCase(), password });
      if (data.access_token) return res.status(201).json(await finishSupabaseSession(data));
      return res.status(201).json({ requiresEmailVerification: true, email: email.trim().toLowerCase() });
    } catch (err) { return sendAuthError(res, err); }
  });
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Email and password are required.' });
      const data = await supabaseAuthRequest('token?grant_type=password', { email: email.trim().toLowerCase(), password });
      return res.json(await finishSupabaseSession(data));
    } catch (err) { return sendAuthError(res, err); }
  });
  app.post('/api/auth/google/start', (req, res) => {
    const challenge = req.body?.challenge;
    if (typeof challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
      return res.status(400).json({ error: 'Invalid PKCE challenge.' });
    }
    const url = new URL(SUPABASE_URL + '/auth/v1/authorize');
    url.searchParams.set('provider', 'google');
    url.searchParams.set('redirect_to', authCallback);
    url.searchParams.set('code_challenge', challenge);
    url.searchParams.set('code_challenge_method', 's256');
    return res.json({ url: url.toString() });
  });
  app.post('/api/auth/google', async (req, res) => {
    try {
      const { code, verifier } = req.body || {};
      if (typeof code !== 'string' || !code || typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
        return res.status(400).json({ error: 'A Supabase authorization code and PKCE verifier are required.' });
      }
      const data = await supabaseAuthRequest('token?grant_type=pkce', { auth_code: code, code_verifier: verifier });
      return res.json(await finishSupabaseSession(data));
    } catch (err) { return sendAuthError(res, err); }
  });
  app.post('/api/auth/refresh', async (req, res) => {
    try {
      const refreshToken = req.body?.refreshToken;
      if (typeof refreshToken !== 'string' || !refreshToken || refreshToken.length > 4096) return res.status(400).json({ error: 'Refresh token required.' });
      const data = await supabaseAuthRequest('token?grant_type=refresh_token', { refresh_token: refreshToken });
      return res.json(await finishSupabaseSession(data));
    } catch (err) { return sendAuthError(res, err); }
  });
  app.post('/api/auth/logout', async (req, res) => {
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
    try {
      if (token) await supabaseAuthRequest('logout?scope=local', {}, token);
      return res.json({ success: true });
    } catch (err) { return sendAuthError(res, err); }
  });
  app.get('/api/auth/me', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated.' });
    return res.json({ user });
  });
  app.post('/api/auth/resend-verification', async (req, res) => {
    try {
      const email = req.body?.email;
      if (typeof email !== 'string' || !email.trim()) return res.status(400).json({ error: 'Email address required.' });
      await supabaseAuthRequest('resend?redirect_to=' + encodeURIComponent(authCallback), { type: 'signup', email: email.trim().toLowerCase() });
      return res.json({ success: true });
    } catch (err) { return sendAuthError(res, err); }
  });
  app.post('/api/auth/verify-email', (_req, res) => res.status(410).json({
    error: 'Please use the Supabase email confirmation link and then sign in.',
  }));

  app.get('/api/user/dashboard-stats', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '24h';
    const range: '24h' | 'month' | 'year' | 'all' =
      rawRange === 'month' || rawRange === 'year' || rawRange === 'all' ? rawRange : '24h';
    const total = user.successfulConversions + user.failedConversions;
    const successRate = total > 0 ? Math.round((user.successfulConversions / total) * 100) : 100;

    return res.json({
      plan: 'free-unlimited',
      provider: user.provider,
      username: user.username,
      email: user.email,
      emailVerified: user.emailVerified,
      apiKey: user.apiKey,
      stats: {
        successful: user.successfulConversions,
        failed: user.failedConversions,
        bytesConverted: user.bytesConverted,
        successRate,
      },
      activity: buildUserActivityBuckets(user, range),
      recentConversions: user.conversionHistory.slice(0, 25),
      presets: user.presets,
      webhooks: user.webhooks,
    });
  });

  app.patch('/api/user/account', async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword && user.id.startsWith('supa_')) {
        if (user.provider !== 'local') {
          return res.status(400).json({ error: 'This account manages its password through Google.' });
        }
        if (newPassword.length < 6 || newPassword.length > 256) {
          return res.status(400).json({ error: 'Password must be between 6 and 256 characters.' });
        }
        const token = req.headers.authorization?.startsWith('Bearer ')
          ? req.headers.authorization.slice(7).trim()
          : '';
        await supabaseAuthRequest('user', { password: newPassword }, token, 'PUT');
        return res.json({ success: true });
      }
      const updated = updateUserAccount(user.id, {
        username: req.body?.username,
        currentPassword: req.body?.currentPassword,
        newPassword: req.body?.newPassword,
      });
      return res.json({ success: true, user: updated });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/user/api-key/regenerate', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const apiKey = regenerateUserApiKey(user.id);
      return res.json({ success: true, apiKey });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/user/presets', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const preset = addUserPreset(user.id, {
        name: String(req.body?.name || ''),
        fromFormat: String(req.body?.fromFormat || ''),
        toFormat: String(req.body?.toFormat || ''),
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      return res.status(201).json({ success: true, preset });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/user/presets/:id', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const presets = deleteUserPreset(user.id, req.params.id);
      return res.json({ success: true, presets });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/user/webhooks', async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Please provide a valid webhook URL.' });
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return res.status(400).json({ error: 'Webhook URL must use HTTP or HTTPS.' });
    }
    if (isPrivateHost(parsed.hostname) || !await resolvesToPublicAddress(parsed.hostname)) {
      return res.status(400).json({ error: 'Private, localhost, or loopback webhook URLs are blocked.' });
    }
    try {
      const webhook = addUserWebhook(
        user.id,
        parsed.toString(),
        typeof req.body?.events === 'string' && req.body.events.trim()
          ? req.body.events.trim().slice(0, 80)
          : 'job.finished, job.failed'
      );
      return res.status(201).json({ success: true, webhook });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/user/webhooks/:id/test', async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const hook = user.webhooks.find((w) => w.id === req.params.id);
    if (!hook) {
      return res.status(404).json({ error: 'Webhook not found.' });
    }

    let parsed: URL;
    try {
      parsed = new URL(hook.url);
    } catch {
      return res.status(400).json({ error: 'Invalid webhook URL.' });
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || isPrivateHost(parsed.hostname) ||
        !await resolvesToPublicAddress(parsed.hostname)) {
      return res.status(400).json({ error: 'Private, localhost, or loopback webhook URLs are blocked.' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let statusCode = 0;
    let ok = false;
    let deliveryError: string | undefined;

    try {
      const resp = await fetch(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ConvertBytes-Webhook-Tester/2.0',
        },
        body: JSON.stringify({
          event: 'webhook.test',
          webhookId: hook.id,
          timestamp: new Date().toISOString(),
        }),
        redirect: 'manual',
        signal: controller.signal,
      });
      statusCode = resp.status;
      ok = resp.status >= 200 && resp.status < 400;
      if (!ok) {
        deliveryError = `Remote server responded with HTTP ${resp.status}.`;
      }
    } catch (err) {
      statusCode = 0;
      ok = false;
      deliveryError = (err as Error).name === 'AbortError' ? 'Webhook test request timed out after 5s.' : (err as Error).message || 'Unable to reach webhook endpoint.';
    } finally {
      clearTimeout(timer);
    }

    markWebhookTriggered(user.id, hook.id, statusCode);
    const updatedUser = getUserById(user.id);
    return res.json({
      success: ok,
      ok,
      statusCode,
      ...(deliveryError ? { error: deliveryError } : {}),
      webhooks: updatedUser?.webhooks || user.webhooks,
    });
  });

  app.delete('/api/user/webhooks/:id', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const webhooks = deleteUserWebhook(user.id, req.params.id);
      return res.json({ success: true, webhooks });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  function extractAdminTokenFromReq(req: express.Request): string {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return '';
  }

  const adminSupabaseIds = new Set(
    (process.env.ADMIN_SUPABASE_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean)
  );
  type AdminIdentity = AdminSessionRecord | { username: string; mode: 'supabase' };

  function getAdminSessionFromReq(req: express.Request): AdminIdentity | null {
    const verifiedUser = verifiedUsers.get(req);
    if (verifiedUser && verifiedUser.id.startsWith('supa_') &&
        adminSupabaseIds.has(verifiedUser.id.slice('supa_'.length))) {
      return { username: verifiedUser.username, mode: 'supabase' };
    }
    const token = extractAdminTokenFromReq(req);
    return getAdminSession(token);
  }

  function requireAdmin(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const session = getAdminSessionFromReq(req);
    if (!session) {
      return res.status(401).json({ error: 'Administrator sign-in required.' });
    }
    (req as express.Request & { adminSession?: AdminIdentity }).adminSession = session;
    return next();
  }

  const allowLocalAdminSetup = process.env.NODE_ENV === 'development' &&
    !process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME;
  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin/auth/status', (req, res) => {
    const session = getAdminSessionFromReq(req);
    const mode = session?.mode ?? getAdminAuthMode();
    return res.json({
      mode,
      setupAllowed: allowLocalAdminSetup && mode === 'unclaimed',
      authenticated: Boolean(session),
      username: session?.username || null,
      defaultUsername: mode === 'unclaimed' ? getAdminDefaultUsernameHint() : 'admin',
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    if (!allowLocalAdminSetup) {
      return res.status(403).json({ error: 'Administrator setup is disabled on this deployment.' });
    }
    try {
      const { username, password } = req.body as { username?: string; password?: string };
      const result = claimAdminCredentials(username, password);
      return res.json({
        success: true,
        token: result.token,
        username: result.username,
        mode: result.mode,
      });
    } catch (err) {
      const status = err instanceof AdminAuthError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkAdminLoginRateLimit(clientIp);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many failed administrator sign-in attempts. Retry in ${rate.retryAfterSeconds || 60}s.`,
      });
    }
    try {
      const { username, password } = req.body as { username?: string; password?: string };
      const result = loginAdminWithCredentials(username, password);
      clearAdminLoginFailures(clientIp);
      return res.json({
        success: true,
        token: result.token,
        username: result.username,
        mode: result.mode,
      });
    } catch (err) {
      recordAdminLoginFailure(clientIp);
      const status = err instanceof AdminAuthError ? err.statusCode : 401;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const token = extractAdminTokenFromReq(req);
    if (token) {
      revokeAdminSession(token);
    }
    return res.json({ success: true });
  });

  app.post('/api/admin/auth/password', requireAdmin, (req, res) => {
    if (getAdminSessionFromReq(req)?.mode === 'supabase') {
      return res.status(403).json({ error: 'Manage your password through your account provider.' });
    }
    try {
      const { currentPassword, newPassword, newUsername } = req.body as {
        currentPassword?: string;
        newPassword?: string;
        newUsername?: string;
      };
      const updated = updateClaimedAdminCredentials(currentPassword, newPassword, newUsername);
      return res.json({ success: true, username: updated.username });
    } catch (err) {
      const status = err instanceof AdminAuthError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  // Accept stale client requests without retaining telemetry.
  app.post(['/api/ads/event', '/api/analytics/visit', '/api/analytics/search'], (_req, res) => {
    return res.json({ success: true, recorded: false });
  });

  app.get('/api/admin/engines/health', requireAdmin, async (_req, res) => {
    try {
      const report = await checkEngineHealth();
      return res.json(report);
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    const allUsers = listAllUsersForAdmin();
    const stats = readStats();
    const settings = getPlatformSettings();
    const catalog = getCatalogSummary();

    const activeJobsList = getActiveConversions();
    const engineHealth = await checkEngineHealth();

    // Compute dynamic system alerts
    const alerts: Array<{
      id: string;
      level: 'critical' | 'warning' | 'info';
      title: string;
      message: string;
      metric?: string;
      actionTab?: string;
    }> = [];

    // 2. Storage / Retention sandboxes alert
    let totalJobBytes = 0;
    for (const j of jobs.values()) {
      totalJobBytes += j.sizeBytes || 0;
    }
    if (jobs.size >= 25 || totalJobBytes >= 300 * 1024 * 1024) {
      alerts.push({
        id: 'storage-high',
        level: 'warning',
        title: 'Retention Sandboxes Elevated',
        message: `${jobs.size} active sandbox directories consuming ${(totalJobBytes / (1024 * 1024)).toFixed(1)} MB storage. Automatic TTL cleanup active.`,
        metric: `${jobs.size} jobs`,
        actionTab: 'jobs',
      });
    }

    // 3. Engine status alert
    if (engineHealth.overallStatus !== 'operational') {
      const degraded = engineHealth.engines.filter((e) => e.status !== 'healthy');
      alerts.push({
        id: 'engine-offline',
        level: 'critical',
        title: 'Conversion Engine Degraded / Offline',
        message: `${degraded.map((d) => d.name).join(', ')} reported degraded or offline state.`,
        metric: `${degraded.length} degraded`,
        actionTab: 'analytics',
      });
    }

    // 4. Maintenance mode alert
    if (settings.maintenanceMode) {
      alerts.push({
        id: 'maintenance-active',
        level: 'info',
        title: 'Maintenance Mode Enabled',
        message: 'Public conversions are currently paused for maintenance.',
        metric: 'Paused',
        actionTab: 'settings',
      });
    }

    const origin = siteOrigin;
    const sitemapXml = buildSitemapXml(origin);
    const sitemapUrlCount = (sitemapXml.match(/<loc>/g) || []).length;
    const indexHtmlRaw = fs.existsSync(path.resolve(process.cwd(), 'index.html'))
      ? fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8')
      : '';
    const googleVerificationTag = indexHtmlRaw.match(/<meta\s+name=["']google-site-verification["']\s+content=["']([^"']+)["']/i);
    const hasGoogleVerification = Boolean(googleVerificationTag?.[1]?.trim());
    const hasOgImage = fs.existsSync(path.resolve(process.cwd(), 'public', 'og-image.png'));

    return res.json({
      stats,
      settings,
      uploadLimits: {
        configuredMaxMb: settings.maxUploadMb,
        websiteDirectUploadMaxMb: getServerUploadMaxMb(),
      },
      catalog,
      topPairs: [],
      uptimeSeconds: Math.round(process.uptime()),
      counts: {
        totalUsers: allUsers.length,
        verifiedUsers: allUsers.filter((u) => u.emailVerified).length,
        adminUsers: allUsers.filter((u) => u.role === 'admin').length,
        suspendedUsers: allUsers.filter((u) => u.disabled).length,
        activeSessions: getActiveSessionsCount(),
        activeJobsInRetention: jobs.size,
        inProgressConversions: activeJobsList.length,
      },
      recentConversions: [],
      conversionHistory: [],
      activeConversions: activeJobsList,
      engineHealth,
      alerts,
      analyticsAvailability: {
        traffic: 'disabled',
        conversionEventHistory: 'not-collected',
        adEventTracking: 'disabled',
        revenueReporting: 'unavailable',
        conversionStatsScope: process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
          ? 'ephemeral-function-instance'
          : 'local-data-directory',
      },
      feedbackSummary: getFeedbackSummary(),
      seoAudit: {
        origin,
        sitemapUrlCount,
        hasGoogleVerification,
        hasOgImage,
        hasRobotsTxt: true,
        hasSitemapXml: sitemapUrlCount > 0,
        hasLlmsTxt: true,
        searchConsoleConfigured: Boolean(process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON),
        indexNowKeyUrl: `${origin}/${getIndexNowKey()}.txt`,
        lastCrawlerPush: getLastCrawlerPushReport(),
      },
    });
  });

  app.post('/api/admin/seo/push-crawlers', requireAdmin, async (req, res) => {
    try {
      const origin = siteOrigin;
      const urls = req.body?.urls;
      if (!Array.isArray(urls)) {
        return res.status(400).json({ error: 'Provide changed canonical URLs as a JSON array.' });
      }
      const report = await pushCrawlersNow(origin, { urls });
      return res.json({ success: true, report });
    } catch (err) {
      const status = err instanceof IndexNowInputError ? 400 : 500;
      return res.status(status).json({ error: (err as Error).message || 'Failed to push crawler index notification.' });
    }
  });

  app.get('/api/admin/seo/search-console', requireAdmin, async (req, res) => {
    try {
      const range = typeof req.query.range === 'string' ? req.query.range : '28d';
      const report = await getSearchConsoleReport(range);
      res.set('Cache-Control', 'private, no-store');
      return res.json({ success: true, report });
    } catch (err) {
      const status = err instanceof GoogleSearchConsoleError ? err.statusCode : 502;
      const message = err instanceof Error ? err.message : 'Google Search Console request failed.';
      res.set('Cache-Control', 'private, no-store');
      return res.status(status).json({ error: message });
    }
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    return res.json({ users: listAllUsersForAdmin() });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const session = (req as express.Request & { adminSession?: AdminIdentity }).adminSession!;
    const actorId = `admin:${session.username}`;
    const targetId = req.params.id;
    try {
      let updated = null;
      if (typeof req.body?.emailVerified === 'boolean' && req.body.emailVerified === true) {
        updated = verifyUserByAdmin(targetId);
      }
      if (typeof req.body?.disabled === 'boolean') {
        updated = setUserDisabledByAdmin(actorId, targetId, req.body.disabled);
      }
      if (req.body?.role === 'admin' || req.body?.role === 'user') {
        updated = setUserRoleByAdmin(actorId, targetId, req.body.role);
      }
      if (!updated) {
        return res.status(400).json({ error: 'Provide role, disabled, or emailVerified update fields.' });
      }
      return res.json({ success: true, user: updated });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
    const session = (req as express.Request & { adminSession?: AdminIdentity }).adminSession!;
    try {
      deleteUserByAdmin(`admin:${session.username}`, req.params.id);
      return res.json({ success: true });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/admin/jobs', requireAdmin, (_req, res) => {
    const now = Date.now();
    const activeJobs = Array.from(jobs.values())
      .map((j) => ({
        id: j.id,
        status: j.status,
        inputFilename: j.inputFilename,
        inputFormat: j.inputFormat,
        outputFilename: j.outputFilename,
        outputFormat: j.outputFormat,
        sizeBytes: j.sizeBytes,
        engineUsed: j.engineUsed,
        durationMs: j.durationMs,
        createdAt: j.createdAt,
        expiresAt: j.expiresAt,
        expired: now > j.expiresAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    return res.json({
      activeJobs,
      history: listGlobalConversionHistory(100),
    });
  });

  app.delete('/api/admin/jobs/:id', requireAdmin, (req, res) => {
    const job = getJobRecord(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Active retention job not found.' });
    }
    try {
      fs.rmSync(job.workDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    jobs.delete(req.params.id);
    return res.json({ success: true, deletedId: req.params.id });
  });

  app.post('/api/admin/jobs/purge', requireAdmin, (req, res) => {
    const mode = req.body?.mode === 'expired' ? 'expired' : 'all';
    const now = Date.now();
    let purged = 0;
    for (const [id, job] of jobs.entries()) {
      if (mode === 'expired' && now <= job.expiresAt) continue;
      try {
        fs.rmSync(job.workDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      jobs.delete(id);
      purged++;
    }
    return res.json({ success: true, purged, remaining: jobs.size });
  });

  app.get('/api/settings', (_req, res) => {
    return res.json({ settings: getPlatformSettings() });
  });

  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    return res.json({ settings: getPlatformSettings() });
  });

  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    const session = (req as express.Request & { adminSession?: AdminIdentity }).adminSession!;
    const settings = updatePlatformSettings(
      {
        ...(req.body?.maxUploadMb !== undefined ? { maxUploadMb: req.body.maxUploadMb } : {}),
        ...(req.body?.retentionMinutes !== undefined ? { retentionMinutes: req.body.retentionMinutes } : {}),
        ...(req.body?.allowRegistration !== undefined
          ? { allowRegistration: req.body.allowRegistration }
          : {}),
        ...(req.body?.maintenanceMode !== undefined ? { maintenanceMode: req.body.maintenanceMode } : {}),
        ...(req.body?.announcementBanner !== undefined
          ? { announcementBanner: req.body.announcementBanner }
          : {}),
        ...(req.body?.adsEnabled !== undefined ? { adsEnabled: req.body.adsEnabled } : {}),
        ...(req.body?.adsenseClient !== undefined ? { adsenseClient: req.body.adsenseClient } : {}),
        ...(req.body?.headerAdHtml !== undefined ? { headerAdHtml: req.body.headerAdHtml } : {}),
        ...(req.body?.footerAdHtml !== undefined ? { footerAdHtml: req.body.footerAdHtml } : {}),
        ...(req.body?.sidebarAdHtml !== undefined ? { sidebarAdHtml: req.body.sidebarAdHtml } : {}),
      },
      session.username
    );
    return res.json({ success: true, settings });
  });

  app.get(['/robots.txt', '/robots.txt/'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`robots:${siteOrigin}`, () => buildRobotsTxt(siteOrigin)));
  });

  app.get(['/llms.txt', '/llms.txt/', '/.well-known/llms.txt'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`llms:${siteOrigin}`, () => buildLlmsTxt(siteOrigin)));
  });

  app.get(['/llms-full.txt', '/llms-full.txt/'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`llms-full:${siteOrigin}`, () => buildLlmsFullTxt(siteOrigin)));
  });

  app.get(['/feed.xml', '/rss.xml', '/feed.xml/'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`feed:${siteOrigin}`, () => buildRssFeedXml(siteOrigin)));
  });

  app.get('/:key.txt', (req, res, next) => {
    const expectedKey = getIndexNowKey();
    if (req.params.key === expectedKey) {
      return res
        .status(200)
        .set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL })
        .send(expectedKey);
    }
    return next();
  });

  app.get(['/manifest.webmanifest', '/site.webmanifest'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`manifest:${siteOrigin}`, () => buildWebManifest(siteOrigin)));
  });

  app.get(['/sitemap', '/sitemap/'], (_req, res) => {
    res.redirect(301, '/sitemap.xml');
  });

  app.get(['/sitemap.xml', '/sitemap.xml/', '/sitemap_index.xml'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      .send(cachedPublicText(`sitemap-index:${siteOrigin}`, () => buildSitemapIndexXml(siteOrigin)));
  });

  app.get(['/sitemap-core.xml', '/sitemap-pairs.xml', '/sitemap-blog.xml'], (req, res) => {
    const segment = req.path.includes('pairs') ? 'pairs' : req.path.includes('blog') ? 'blog' : 'core';
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': PUBLIC_TEXT_CACHE_CONTROL,
      })
      // Do not emit a fresh lastmod for every URL on every request; content-level edit dates are not tracked.
      .send(cachedPublicText(`sitemap-${segment}:${siteOrigin}`, () => buildSitemapXml(siteOrigin, { includeLastmod: false, segment })));
  });

  app.get(/^\/blog-cover\/([a-z0-9._-]+)\.png$/i, (req, res) => {
    const slug = String(req.params[0] || '').toLowerCase();
    const pngBuffer = renderBlogCoverPng(slug);
    if (pngBuffer) {
      return res
        .status(200)
        .set({
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000, stale-if-error=2592000',
          'X-Content-Type-Options': 'nosniff',
        })
        .send(pngBuffer);
    }
    const fallbackOg = [
      path.resolve(process.cwd(), 'dist', 'og-image.png'),
      path.resolve(process.cwd(), 'public', 'og-image.png'),
    ].find((candidate) => fs.existsSync(candidate));
    if (fallbackOg) {
      return res
        .status(200)
        .set({
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000, stale-if-error=2592000',
        })
        .sendFile(fallbackOg);
    }
    return res.status(404).end();
  });

  const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|ts|tsx|jsx|css|scss|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|eot|json|xml|txt)\/?$/i;

  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

  if (!isServerless && process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/') || STATIC_ASSET_EXT_RE.test(req.path)) {
        return next();
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const searchIndex = req.originalUrl.indexOf('?');
        const search = searchIndex !== -1 ? req.originalUrl.slice(searchIndex) : '';
        const origin = siteOrigin;
        const route = resolveAppRoute(req.path, search);
        const seo = buildSeoMetadata(route, origin);
        const previewDeployment = process.env.VERCEL_ENV === 'preview';
        const settings = getPlatformSettings();
        const html = injectSeoIntoHtml(transformed, route, origin, previewDeployment, { adsEnabled: settings.adsEnabled, adsenseClient: settings.adsenseClient });
        const headers: Record<string, string> = { 'Content-Type': 'text/html; charset=utf-8' };
        if (previewDeployment) {
          headers['X-Robots-Tag'] = 'noindex, nofollow';
        } else if (seo.robots && seo.robots.startsWith('noindex')) {
          headers['X-Robots-Tag'] = seo.robots;
        } else {
          headers['X-Robots-Tag'] = 'index, follow, max-image-preview:large, max-snippet:-1';
          headers['Link'] = [
            `<${seo.canonicalUrl}>; rel="canonical"`,
            `<${origin}/sitemap.xml>; rel="sitemap"; type="application/xml"`,
            `<${origin}/llms.txt>; rel="alternate"; type="text/markdown"`,
          ].join(', ');
        }
        const statusCode = route.kind === 'home' && route.isFallback ? 404 : 200;
        return res.status(statusCode).set(headers).end(html);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const candidateTemplates = [
      path.join(distPath, '_ssr_template.html'),
      path.join(distPath, 'index.html'),
      path.resolve(process.cwd(), 'index.html'),
    ];
    let cachedProdHtml: string | null = null;
    const readProdHtmlTemplate = (): string => {
      if (cachedProdHtml) return cachedProdHtml;
      for (const candidate of candidateTemplates) {
        try {
          if (fs.existsSync(candidate)) {
            cachedProdHtml = fs.readFileSync(candidate, 'utf8');
            return cachedProdHtml;
          }
        } catch {
          // continue
        }
      }
      return `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Convert Bytes: File Converter — 200+ Formats Free</title><meta name="description" content="Convert 200+ file formats free in your browser." /></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`;
    };
    if (!isServerless && fs.existsSync(distPath)) {
      app.use(express.static(distPath, { index: false }));
    }
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || STATIC_ASSET_EXT_RE.test(req.path)) {
        return next();
      }
      try {
        const searchIndex = req.originalUrl.indexOf('?');
        const search = searchIndex !== -1 ? req.originalUrl.slice(searchIndex) : '';
        const origin = siteOrigin;
        const previewDeployment = process.env.VERCEL_ENV === 'preview';
        const settings = getPlatformSettings();
        const cacheKey = !search && !previewDeployment
          ? `${req.path}|${origin}|${settings.updatedAt}|${settings.adsEnabled}|${settings.adsenseClient}`
          : '';
        let cached = cacheKey ? ssrHtmlCache.get(cacheKey) : undefined;
        if (cached && cacheKey) {
          ssrHtmlCache.delete(cacheKey);
          ssrHtmlCache.set(cacheKey, cached);
        }
        if (!cached) {
          const rawHtml = readProdHtmlTemplate();
          const route = resolveAppRoute(req.path, search);
          const seo = buildSeoMetadata(route, origin);
          const html = injectSeoIntoHtml(rawHtml, route, origin, previewDeployment, { adsEnabled: settings.adsEnabled, adsenseClient: settings.adsenseClient });
          const statusCode = route.kind === 'home' && route.isFallback ? 404 : 200;
          const isPrivateRoute =
            previewDeployment ||
            (route.kind === 'info' && ['dashboard', 'admin', 'login', 'register', 'verifyEmail'].includes(route.page));
          const cacheControl = isPrivateRoute
            ? 'private, no-store'
            : statusCode === 404
              ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600, stale-if-error=3600'
              : seo.robots?.startsWith('noindex')
                ? NOINDEX_HTML_CACHE_CONTROL
                : PUBLIC_HTML_CACHE_CONTROL;
          cached = {
            html,
            etag: `W/"${createHash('sha1').update(html).digest('hex')}"`,
            robots: previewDeployment ? 'noindex, nofollow' : seo.robots,
            canonicalUrl: seo.canonicalUrl,
            statusCode,
            cacheControl,
          };
          if (cacheKey && statusCode === 200) {
            if (ssrHtmlCache.size >= 192) {
              const oldestKey = ssrHtmlCache.keys().next().value;
              if (oldestKey) ssrHtmlCache.delete(oldestKey);
            }
            ssrHtmlCache.set(cacheKey, cached);
          }
        }
        const headers: Record<string, string> = {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': cached.cacheControl,
          ETag: cached.etag,
        };
        if (cached.cacheControl === PUBLIC_HTML_CACHE_CONTROL) {
          headers['CDN-Cache-Control'] = PUBLIC_HTML_CDN_CACHE_CONTROL;
        }
        if (cached.robots?.startsWith('noindex')) {
          headers['X-Robots-Tag'] = cached.robots;
        } else {
          headers['X-Robots-Tag'] = 'index, follow, max-image-preview:large, max-snippet:-1';
          headers['Link'] = [
            `<${cached.canonicalUrl}>; rel="canonical"`,
            `<${origin}/sitemap.xml>; rel="sitemap"; type="application/xml"`,
            `<${origin}/llms.txt>; rel="alternate"; type="text/markdown"`,
          ].join(', ');
        }
        if (req.headers['if-none-match'] === cached.etag) {
          return res.status(304).set(headers).end();
        }
        return res.status(cached.statusCode).set(headers).end(cached.html);
      } catch (err) {
        return next(err);
      }
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    if (req.file?.path) {
      fs.rmSync(req.file.path, { force: true });
    }
    if (Array.isArray(req.files)) {
      for (const f of req.files) {
        if (f?.path) fs.rmSync(f.path, { force: true });
      }
    }
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message || 'File upload failed.' });
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    const statusCode =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'Internal server error.';
    if (req.path.startsWith('/api/')) {
      return res.status(statusCode).json({ error: message });
    }
    return res.status(statusCode).type('text/plain').send(message);
  });

  return app;
}

async function startServer() {
  const app = await createApp();
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Convert Bytes server listening on http://0.0.0.0:${port}`);
  });
  // Keep alive longer than Cloud Run / reverse-proxy idle limits (60s) to avoid RemoteDisconnected resets
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
