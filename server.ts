import { verifySupabaseIdentity } from './src/server/supabaseIdentity';
import express from 'express';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { ZipArchive } from 'archiver';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import { FFMPEG_BIN, runRealConversion, getMimeType, mergePdfFiles } from './src/server/converter';
import { formatContentDisposition, isPrivateHost, sanitizeConversionOptions } from './src/server/urlSafety';
import { renderBlogCoverPng } from './src/server/blogCoverGenerator';
import { getOrCreateSampleFile, SAMPLE_CATALOG } from './src/server/samples';
import { readStats, recordConversionStat } from './src/server/stats';
import { getPlatformSettings, updatePlatformSettings } from './src/server/settings';
import {
  recordConversionEvent,
  recordActiveConversionStart,
  recordActiveConversionEnd,
  getActiveConversions,
  getAllConversionEvents,
} from './src/server/conversionEvents';
import {
  FeedbackValidationError,
  getFeedbackSummary,
  submitConversionFeedback,
} from './src/server/feedback';
import { checkEngineHealth } from './src/server/engineHealth';
import { recordAdEvent, getAdMetricsSummary } from './src/server/adsTracker';
import {
  detectSearchCrawler,
  getVisitorTelemetryPayload,
  recordCrawlerHit,
  recordOnSiteSearchKeyword,
  recordVisitorHit,
} from './src/server/visitorAnalytics';
import {
  getIndexNowKey,
  getLastCrawlerPushReport,
  pushCrawlersNow,
} from './src/server/crawlerPush';
import {
  AdminAuthError,
  type AdminSessionRecord,
  checkAdminLoginRateLimit,
  claimAdminCredentials,
  createAdminSessionForEmail,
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
  isAdminEmail,
  verifyFirebaseIdToken,
  registerPendingEmailUser,
  refreshVerificationChallenge,
  verifyEmailByToken,
  verifyEmailByCode,
  loginUser,
  loginWithVerifiedFirebaseToken,
  loginWithVerifiedGoogleToken,
  getUserByToken,
  getUserByApiKey,
  getUserById,
  revokeSession,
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
import {
  EmailDeliveryNotConfiguredError,
  isEmailDeliveryConfigured,
  sendVerificationEmail,
} from './src/server/mailer';
import { FORMAT_CATALOG, FORMAT_CATEGORIES } from './src/data/formats';
import {
  type ConversionOptions,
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
  buildSitemapXml,
  buildWebManifest,
  injectSeoIntoHtml,
  resolveAppRoute,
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

function getRetentionMs(): number {
  return getPlatformSettings().retentionMinutes * 60 * 1000;
}

function getMaxUploadBytes(): number {
  return getPlatformSettings().maxUploadMb * 1024 * 1024;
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

async function fetchUrlToFile(rawUrl: string, destDir: string): Promise<{ filePath: string; filename: string }> {
  // Check if referencing our own local sample endpoint
  const sampleMatch = rawUrl.match(/\/api\/samples\/([a-z0-9]+)/i);
  if (sampleMatch) {
    const sample = await getOrCreateSampleFile(sampleMatch[1]);
    if (sample) {
      const target = path.join(destDir, sample.spec.filename);
      fs.copyFileSync(sample.path, target);
      return { filePath: target, filename: sample.spec.filename };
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
  if (isPrivateHost(currentUrl.hostname)) {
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
        if (isPrivateHost(nextUrl.hostname)) {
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

    const maxBytes = getMaxUploadBytes();
    const contentLen = Number(resp.headers.get('content-length') || '0');
    if (Number.isFinite(contentLen) && contentLen > maxBytes) {
      throw new Error(`Remote file exceeds ${getPlatformSettings().maxUploadMb} MB limit.`);
    }

    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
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
    fs.writeFileSync(filePath, Buffer.from(arrayBuf));
    return { filePath, filename: safeName };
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

export async function createApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    const rawHost = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host') || '';
    const hostOnly = rawHost.split(':')[0]?.toLowerCase() || '';
    if (hostOnly === 'convertb.com' && (req.method === 'GET' || req.method === 'HEAD')) {
      return res.redirect(301, `https://www.convertb.com${req.originalUrl}`);
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return next();
  });
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', async (_req, res) => {
    const ffmpeg = await checkBinaryVersion(FFMPEG_BIN, ['-version']);
    res.json({
      status: 'operational',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      activeJobsInRetention: jobs.size,
      engines: {
        ffmpeg,
        sharpImageEngine: {
          available: Boolean(sharp.versions?.vips),
          version: `Sharp ${sharp.versions?.sharp || 'bundled'} (libvips ${sharp.versions?.vips || 'bundled'})`,
        },
        pdfRenderer: { available: true, version: 'PDF-Parse + PDF.js + @napi-rs/canvas' },
        postscriptEngine: { available: true, version: 'PostScript Level 2 / EPS 3.0' },
        documentEngine: { available: true, version: 'PDF-Lib + Mammoth + DOCX' },
        spreadsheetEngine: { available: true, version: 'SheetJS + js-yaml' },
        archiveEngine: { available: true, version: 'Archiver + AdmZip + Tar + seek-bzip' },
      },
    });
  });

  app.get('/api/stats', (_req, res) => {
    res.json(readStats());
  });

  app.get('/api/config', (_req, res) => {
    const s = getPlatformSettings();
    res.json({
      maxUploadMb: s.maxUploadMb,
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

    const summary = getCatalogSummary();

    const enriched = FORMAT_CATALOG.map((entry) => {
      const supportedTargets = getSupportedTargets(entry.ext);
      return {
        ext: entry.ext,
        name: entry.name,
        category: entry.category,
        description: entry.description,
        engine: entry.engine,
        directlyConvertible: entry.targets.length > 0,
        targets: entry.targets,
        supportedTargets,
      };
    });

    const filtered = enriched.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (fromFilter && item.ext !== fromFilter) return false;
      if (toFilter && !item.supportedTargets.includes(toFilter)) return false;
      if (convertibleOnly && !item.directlyConvertible) return false;
      return true;
    });

    res.json({
      totalCatalogedFormats: summary.totalCatalogedFormats,
      uniqueFormatsCount: summary.uniqueFormatsCount,
      convertibleSourceFormatsCount: summary.convertibleSourceFormatsCount,
      archiveOnlyFormatsCount: summary.archiveOnlyFormatsCount,
      totalDeclaredPairs: summary.totalDeclaredPairs,
      categories: FORMAT_CATEGORIES,
      count: filtered.length,
      formats: filtered,
    });
  });

  app.get('/api/samples', (_req, res) => {
    res.json({ samples: SAMPLE_CATALOG });
  });

  app.get('/api/samples/:id', async (req, res) => {
    try {
      const sample = await getOrCreateSampleFile(req.params.id);
      if (!sample) {
        return res.status(404).json({ error: 'Sample not found' });
      }
      res.setHeader('Content-Type', sample.spec.mimeType);
      res.setHeader('Content-Disposition', formatContentDisposition('inline', sample.spec.filename));
      return res.sendFile(sample.path);
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message });
    }
  });

  // Main interactive upload + conversion endpoint
  app.post('/api/convert', upload.single('file'), async (req, res) => {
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
          error: `File exceeds the configured ${settings.maxUploadMb} MB upload limit.`,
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
      recordConversionEvent({
        fromFormat: fromExt,
        toFormat: toExt,
        sizeBytes: file.size,
        success: true,
        durationMs,
        engineUsed: result.engineUsed,
        isGuest: !authUser,
        userId: authUser?.id,
      });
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
      saveJobRecord(job);

      if (authUser) {
        dispatchUserWebhooks(authUser.id, 'job.finished', {
          id: job.id,
          status: job.status,
          input_filename: job.inputFilename,
          output_filename: job.outputFilename,
          size: job.sizeBytes,
        });
      }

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
      recordConversionEvent({
        fromFormat: fromExt || 'UNKNOWN',
        toFormat: toExt || 'UNKNOWN',
        sizeBytes: req.file?.size || 0,
        success: false,
        durationMs: 150,
        engineUsed: 'converter',
        errorReason: (err as Error).message,
        isGuest: !authUser,
        userId: authUser?.id,
      });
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
  app.post('/api/merge-pdf', upload.array('files', 20), async (req, res) => {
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
          throw new Error(`File "${f.originalname}" exceeds the ${settings.maxUploadMb} MB limit.`);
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
      recordConversionEvent({
        fromFormat: 'PDF',
        toFormat: 'PDF',
        sizeBytes: stat.size,
        success: true,
        durationMs: Date.now() - start,
        engineUsed: 'pdf-lib',
        isGuest: !getAuthUser(req),
        userId: getAuthUser(req)?.id,
      });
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
      saveJobRecord(job);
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
      recordConversionEvent({
        fromFormat: 'PDF',
        toFormat: 'PDF',
        sizeBytes: 0,
        success: false,
        durationMs: 100,
        engineUsed: 'pdf-lib',
        errorReason: (err as Error).message,
        isGuest: !getAuthUser(req),
        userId: getAuthUser(req)?.id,
      });
      for (const f of uploadedFiles) {
        if (f.path) fs.rmSync(f.path, { force: true });
      }
      fs.rmSync(workDir, { recursive: true, force: true });
      return res.status(422).json({ error: (err as Error).message || 'PDF merge failed.' });
    }
  });

  // Convert directly from URL
  app.post(['/api/convert/url', '/api/convert-url'], async (req, res) => {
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
      const { filePath, filename } = await fetchUrlToFile(url, workDir);
      const inputSize = fs.statSync(filePath).size;
      const fromExt = normalizeExtension(filename);
      const toExt = normalizeExtension(toFormat);

      const outputDir = path.join(workDir, 'out');
      recordActiveConversionStart(jobId, fromExt, toExt, inputSize);
      const result = await runRealConversion(filePath, outputDir, filename, fromExt, toExt, sanitizeConversionOptions(options));
      recordActiveConversionEnd(jobId);
      fs.rmSync(filePath, { force: true });

      const authUser = getAuthUser(req);
      const stats = recordConversionStat(inputSize);
      recordConversionEvent({
        fromFormat: fromExt,
        toFormat: toExt,
        sizeBytes: inputSize,
        success: true,
        durationMs: result.durationMs,
        engineUsed: result.engineUsed,
        isGuest: !authUser,
        userId: authUser?.id,
      });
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
      saveJobRecord(job);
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
      recordConversionEvent({
        fromFormat: 'URL',
        toFormat: normalizeExtension(String(req.body?.toFormat || 'UNKNOWN')) || 'UNKNOWN',
        sizeBytes: 0,
        success: false,
        durationMs: 200,
        engineUsed: 'converter',
        errorReason: (err as Error).message,
        isGuest: !getAuthUser(req),
        userId: getAuthUser(req)?.id,
      });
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
      recordConversionEvent({
        fromFormat: fromExt,
        toFormat: outputFormat,
        sizeBytes: inputSize,
        success: true,
        durationMs: result.durationMs,
        engineUsed: result.engineUsed,
        isGuest: !authUser,
        userId: authUser?.id,
      });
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
          if (['http:', 'https:'].includes(parsedWh.protocol) && !isPrivateHost(parsedWh.hostname)) {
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
      recordConversionEvent({
        fromFormat: 'URL',
        toFormat: 'JOB',
        sizeBytes: 0,
        success: false,
        durationMs: 200,
        engineUsed: 'v2-pipeline',
        errorReason: (err as Error).message,
        isGuest: !authUser,
        userId: authUser?.id,
      });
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

  app.post('/api/contact', (req, res) => {
    const { name, email, message } = req.body as { name?: string; email?: string; message?: string };
    if (!name?.trim() || !email?.includes('@') || !message?.trim()) {
      return res.status(400).json({ error: 'Please provide a valid name, email, and message.' });
    }
    return res.json({
      received: true,
      referenceId: `MSG-${Date.now().toString(36).toUpperCase()}`,
      message: 'Inquiry logged cleanly.',
    });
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

  function getRequestOrigin(req: express.Request): string {
    const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'https';
    const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
    const envOrigin = process.env.SITE_URL || process.env.APP_URL;
    if (host) {
      const hostOnly = host.split(':')[0]?.toLowerCase() || '';
      const isInternalHost =
        hostOnly === '0.0.0.0' || hostOnly === '127.0.0.1' || hostOnly === 'localhost';
      if (isInternalHost && envOrigin && envOrigin !== 'MY_APP_URL' && !envOrigin.includes('localhost')) {
        return envOrigin.replace(/\/+$/, '');
      }
      return `${proto}://${host}`;
    }
    if (envOrigin && envOrigin !== 'MY_APP_URL') {
      return envOrigin.replace(/\/+$/, '');
    }
    return 'https://www.convertb.com';
  }

  function getAuthUser(req: express.Request) {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const xApiKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const token = bearer || queryToken;
    if (token) {
      if (token.startsWith('cc_live_')) {
        const apiUser = getUserByApiKey(token);
        if (apiUser) return apiUser;
      }
      const sessionUser = getUserByToken(token);
      if (sessionUser) return sessionUser;
    }
    if (xApiKey) {
      const apiUser = getUserByApiKey(xApiKey);
      if (apiUser) return apiUser;
    }
    return null;
  }

  function dispatchUserWebhooks(
    userId: string,
    event: 'job.finished' | 'job.failed',
    data: Record<string, unknown>
  ) {
    const user = getUserById(userId);
    if (!user?.webhooks?.length) return;
    for (const hook of user.webhooks) {
      try {
        const parsed = new URL(hook.url);
        if (!['http:', 'https:'].includes(parsed.protocol) || isPrivateHost(parsed.hostname)) continue;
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

  const readFirebaseWebApiKey = (): string => {
    try {
      const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return '';
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    } catch {
      return '';
    }
  };

  // Read-only Supabase identity probe; does not create or migrate legacy accounts.
  app.get('/api/auth/supabase/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const header = req.get('authorization') || '';
    const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
    if (!match) return res.status(401).json({ error: 'Authentication required.' });
    const identity = await verifySupabaseIdentity(match[1]);
    if (!identity) return res.status(401).json({ error: 'Invalid or expired session.' });
    return res.json({ user: { id: identity.id, email: identity.email } });
  });

  app.get('/api/auth/providers', (_req, res) => {
    const firebaseApiKey = readFirebaseWebApiKey();
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const hasGoogle = Boolean(firebaseApiKey || googleClientId);
    return res.json({
      emailPassword: true,
      emailVerificationRequired: true,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      firebaseEmailSupported: Boolean(firebaseApiKey),
      google: hasGoogle,
      googleMode: firebaseApiKey ? 'firebase' : googleClientId ? 'gsi' : null,
      googleClientId: googleClientId || null,
      facebook: false,
      twitter: false,
      sso: false,
    });
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      if (!getPlatformSettings().allowRegistration) {
        return res.status(403).json({
          code: 'REGISTRATION_DISABLED',
          error: 'New account registrations are currently paused by an administrator.',
        });
      }
      if (!isEmailDeliveryConfigured()) {
        return res.status(503).json({
          code: 'EMAIL_DELIVERY_NOT_CONFIGURED',
          error:
            'Server email verification delivery is not configured (SMTP or RESEND_API_KEY missing). Configure SMTP/Resend or sign up via verified Google/Firebase Email.',
        });
      }
      const { email, password, username } = req.body || {};
      const { user, verificationToken, verificationCode } = registerPendingEmailUser(
        email,
        password,
        username
      );
      const verifyUrl = `${getRequestOrigin(req)}/verify-email?token=${encodeURIComponent(verificationToken)}`;
      await sendVerificationEmail({
        to: user.email,
        username: user.username,
        code: verificationCode,
        verifyUrl,
      });
      return res.status(201).json({
        requiresEmailVerification: true,
        email: user.email,
        message: `Verification code generated for ${user.email}. Check your email or server console logs.`,
      });
    } catch (err) {
      if (err instanceof EmailDeliveryNotConfiguredError) {
        return res.status(503).json({ code: 'EMAIL_DELIVERY_NOT_CONFIGURED', error: err.message });
      }
      if (err instanceof AuthValidationError) {
        return res.status(err.statusCode).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
      }
      return res.status(500).json({ error: (err as Error).message || 'Failed to register account.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body || {};
      const result = loginUser(email, password);
      return res.json(result);
    } catch (err) {
      if (err instanceof AuthValidationError) {
        return res.status(err.statusCode).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
      }
      return res.status(401).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/google', async (req, res) => {
    const firebaseApiKey = readFirebaseWebApiKey();
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const firebaseIdToken =
      typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '';

    if (firebaseIdToken) {
      if (!firebaseApiKey) {
        return res.status(503).json({
          error: 'Firebase Sign-In is not configured on this server.',
        });
      }
      try {
        const result = await loginWithVerifiedFirebaseToken(firebaseIdToken, firebaseApiKey);
        return res.json(result);
      } catch (err) {
        if (err instanceof AuthValidationError) {
          return res.status(err.statusCode).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
        }
        return res.status(401).json({ error: (err as Error).message });
      }
    }

    if (!googleClientId) {
      return res.status(firebaseApiKey ? 400 : 503).json({
        error: firebaseApiKey
          ? 'A verified Firebase ID token or Google credential token is required.'
          : 'Google OAuth is not configured on this server. Please sign in with verified email and password.',
      });
    }
    try {
      const credential =
        typeof req.body?.credential === 'string'
          ? req.body.credential.trim()
          : typeof req.body?.idToken === 'string'
            ? req.body.idToken.trim()
            : '';
      if (!credential) {
        return res.status(400).json({
          error: 'A verified Google ID token (credential) is required. Raw email payloads are rejected.',
        });
      }
      const result = await loginWithVerifiedGoogleToken(credential, googleClientId);
      return res.json(result);
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 401;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      revokeSession(token);
    }
    return res.json({ success: true, message: 'Logged out successfully.' });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    return res.json({ user });
  });

  app.post('/api/auth/resend-verification', async (req, res) => {
    try {
      if (!isEmailDeliveryConfigured()) {
        return res.status(503).json({
          code: 'EMAIL_DELIVERY_NOT_CONFIGURED',
          error: 'Server email verification delivery is not configured (SMTP or RESEND_API_KEY missing).',
        });
      }
      const targetEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      if (!targetEmail) {
        return res.status(400).json({ error: 'Email address is required.' });
      }
      const { user, verificationToken, verificationCode } = refreshVerificationChallenge(targetEmail);
      const verifyUrl = `${getRequestOrigin(req)}/verify-email?token=${encodeURIComponent(verificationToken)}`;
      await sendVerificationEmail({
        to: user.email,
        username: user.username,
        code: verificationCode,
        verifyUrl,
      });
      return res.json({
        success: true,
        email: user.email,
        message: `A new verification code has been generated for ${user.email}. Check your email or server console logs.`,
      });
    } catch (err) {
      if (err instanceof AuthValidationError) {
        return res.status(err.statusCode).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
      }
      return res.status(500).json({ error: (err as Error).message || 'Failed to resend verification email.' });
    }
  });

  app.post('/api/auth/verify-email', (req, res) => {
    try {
      const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

      if (token) {
        const result = verifyEmailByToken(token);
        return res.json({ success: true, ...result });
      }
      if (email && code) {
        const result = verifyEmailByCode(email, code);
        return res.json({ success: true, ...result });
      }
      return res.status(400).json({
        error: 'A valid verification token or email + 6-digit verification code is required.',
      });
    } catch (err) {
      const status = err instanceof AuthValidationError ? err.statusCode : 400;
      return res.status(status).json({ error: (err as Error).message });
    }
  });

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

  app.patch('/api/user/account', (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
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

  app.post('/api/user/webhooks', (req, res) => {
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
    if (isPrivateHost(parsed.hostname)) {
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
    if (!['http:', 'https:'].includes(parsed.protocol) || isPrivateHost(parsed.hostname)) {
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

  function getAdminSessionFromReq(req: express.Request): AdminSessionRecord | null {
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
    (req as express.Request & { adminSession?: AdminSessionRecord }).adminSession = session;
    return next();
  }

  app.get('/api/admin/auth/status', (req, res) => {
    const session = getAdminSessionFromReq(req);
    const mode = getAdminAuthMode();
    const googleEnabled = mode !== 'env' && Boolean(readFirebaseWebApiKey());
    return res.json({
      mode: googleEnabled ? 'env' : mode,
      authenticated: Boolean(session),
      username: session?.username || null,
      defaultUsername: mode === 'unclaimed' ? getAdminDefaultUsernameHint() : 'admin',
      googleEnabled,
    });
  });

  app.post('/api/admin/auth/google', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkAdminLoginRateLimit(clientIp);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many failed administrator sign-in attempts. Retry in ${rate.retryAfterSeconds || 60}s.`,
      });
    }

    try {
      const firebaseApiKey = readFirebaseWebApiKey();
      const supabaseToken = typeof req.body?.supabaseAccessToken === 'string' ? req.body.supabaseAccessToken : '';
      if (!supabaseToken && !firebaseApiKey) {
        return res.status(503).json({ error: 'Administrator sign-in is not configured.' });
      }
      const identity = supabaseToken
        ? await verifySupabaseIdentity(supabaseToken)
        : await verifyFirebaseIdToken(req.body?.firebaseIdToken, firebaseApiKey);
      if (!identity) {
        recordAdminLoginFailure(clientIp);
        return res.status(401).json({ error: 'Invalid administrator identity.' });
      }
      if (!isAdminEmail(identity.email)) {
        recordAdminLoginFailure(clientIp);
        return res.status(403).json({ error: 'This Google account is not authorized for administrator access.' });
      }
      const session = createAdminSessionForEmail(identity.email);
      clearAdminLoginFailures(clientIp);
      return res.json({
        success: true,
        token: session.token,
        username: session.username,
        mode: session.mode,
        expiresAt: session.expiresAt,
      });
    } catch (err) {
      recordAdminLoginFailure(clientIp);
      const status = err instanceof AuthValidationError || err instanceof AdminAuthError ? err.statusCode : 401;
      return res.status(status).json({ error: (err as Error).message || 'Administrator Google sign-in failed.' });
    }
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    if (readFirebaseWebApiKey()) {
      return res.status(403).json({ error: 'First-run administrator claiming is disabled. Sign in with the authorized Google account.' });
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

  // Public 1st-party ad impression & click tracking endpoint
  app.post('/api/ads/event', (req, res) => {
    const { slot, type } = req.body as { slot?: 'header' | 'footer' | 'sidebar'; type?: 'impression' | 'click' };
    if (slot && (slot === 'header' || slot === 'footer' || slot === 'sidebar') && (type === 'impression' || type === 'click')) {
      const record = recordAdEvent(slot, type);
      return res.json({ success: true, eventId: record.id });
    }
    return res.status(400).json({ error: 'Valid slot and type required.' });
  });

  // Public Google-compliant privacy-first 1st-party visitor analytics endpoint (no raw IP saved, honors DNT/GPC)
  app.post('/api/analytics/visit', (req, res) => {
    const body = (req.body || {}) as {
      path?: string;
      entryPath?: string;
      referrer?: string;
      acceptLanguage?: string;
      timezoneRegion?: string;
      viewportClass?: 'desktop' | 'tablet' | 'mobile';
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      utmTerm?: string;
      urlQuery?: string;
      optedOut?: boolean;
    };
    const pathVal = typeof body.path === 'string' ? body.path : '/';
    if (pathVal.startsWith('/admin')) {
      return res.json({ recorded: false, ignored: 'admin-route' });
    }
    const viewport =
      body.viewportClass === 'desktop' || body.viewportClass === 'tablet' || body.viewportClass === 'mobile'
        ? body.viewportClass
        : undefined;
    const outcome = recordVisitorHit({
      path: pathVal,
      entryPath: typeof body.entryPath === 'string' ? body.entryPath : undefined,
      referrer: typeof body.referrer === 'string' ? body.referrer : undefined,
      selfHost: req.get('host') || undefined,
      headers: req.headers,
      userAgent: req.get('user-agent') || undefined,
      clientIp: req.ip || req.socket.remoteAddress || undefined,
      acceptLanguage: typeof body.acceptLanguage === 'string' ? body.acceptLanguage : undefined,
      timezoneRegion: typeof body.timezoneRegion === 'string' ? body.timezoneRegion : undefined,
      viewportClass: viewport,
      utmSource: typeof body.utmSource === 'string' ? body.utmSource : undefined,
      utmMedium: typeof body.utmMedium === 'string' ? body.utmMedium : undefined,
      utmCampaign: typeof body.utmCampaign === 'string' ? body.utmCampaign : undefined,
      utmTerm: typeof body.utmTerm === 'string' ? body.utmTerm : undefined,
      urlQuery: typeof body.urlQuery === 'string' ? body.urlQuery : undefined,
      optedOut: Boolean(body.optedOut),
    });
    return res.json({ success: true, ...outcome });
  });

  app.post('/api/analytics/search', (req, res) => {
    const body = (req.body || {}) as { query?: string; optedOut?: boolean };
    if (typeof body.query !== 'string') {
      return res.status(400).json({ error: 'Search query string required.' });
    }
    const recorded = recordOnSiteSearchKeyword(body.query, req.headers, Boolean(body.optedOut));
    return res.json({ success: true, recorded });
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

    const fullHistory = getAllConversionEvents(1000);
    const activeJobsList = getActiveConversions();
    const engineHealth = await checkEngineHealth();
    const adMetrics = getAdMetricsSummary(settings.adsenseClient);

    // Compute top pairs from real conversion events
    const pairMap = new Map<string, { from: string; to: string; count: number; totalBytes: number; successCount: number }>();
    for (const h of fullHistory) {
      const key = `${h.fromFormat}→${h.toFormat}`;
      const existing = pairMap.get(key) || { from: h.fromFormat, to: h.toFormat, count: 0, totalBytes: 0, successCount: 0 };
      existing.count += 1;
      existing.totalBytes += h.sizeBytes || 0;
      if (h.success) existing.successCount += 1;
      pairMap.set(key, existing);
    }
    const topPairs = Array.from(pairMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    // Compute dynamic system alerts
    const alerts: Array<{
      id: string;
      level: 'critical' | 'warning' | 'info';
      title: string;
      message: string;
      metric?: string;
      actionTab?: string;
    }> = [];

    // 1. Failure rate alert
    const recent = fullHistory.slice(0, 100);
    const failedRecent = recent.filter((e) => !e.success);
    const failureRate = recent.length > 0 ? (failedRecent.length / recent.length) * 100 : 0;
    if (failureRate >= 10 && failedRecent.length >= 2) {
      alerts.push({
        id: 'high-failure-rate',
        level: 'warning',
        title: 'High Conversion Failure Spike',
        message: `${failureRate.toFixed(1)}% of recent conversions failed (${failedRecent.length} failures). Review Top Failure Causes in Analytics.`,
        metric: `${failureRate.toFixed(1)}% failed`,
        actionTab: 'analytics',
      });
    }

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

    const visitorTelemetry = getVisitorTelemetryPayload();
    const origin = getRequestOrigin(req);
    const sitemapXml = buildSitemapXml(origin);
    const indexedUrlCount = (sitemapXml.match(/<loc>/g) || []).length;
    const indexHtmlRaw = fs.existsSync(path.resolve(process.cwd(), 'index.html'))
      ? fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8')
      : '';
    const hasGoogleVerification = indexHtmlRaw.includes('google-site-verification');
    const hasOgImage = fs.existsSync(path.resolve(process.cwd(), 'public', 'og-image.png'));

    return res.json({
      stats,
      settings,
      catalog,
      topPairs,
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
      recentConversions: fullHistory.slice(0, 25),
      conversionHistory: fullHistory,
      activeConversions: activeJobsList,
      engineHealth,
      adMetrics,
      alerts,
      visitorTelemetry,
      feedbackSummary: getFeedbackSummary(),
      seoAudit: {
        origin,
        indexedUrlCount,
        hasGoogleVerification,
        hasOgImage,
        hasRobotsTxt: true,
        hasSitemapXml: true,
        hasLlmsTxt: true,
        legalPagesCount: 6,
        legalPages: ['/privacy', '/terms', '/cookies', '/dmca', '/about', '/contact'],
        googlePolicyCompliant: true,
        indexNowKeyUrl: `${origin}/${getIndexNowKey()}.txt`,
        lastCrawlerPush: getLastCrawlerPushReport(),
      },
    });
  });

  app.post('/api/admin/seo/push-crawlers', requireAdmin, async (req, res) => {
    try {
      const origin = getRequestOrigin(req);
      const report = await pushCrawlersNow(origin);
      return res.json({ success: true, report });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message || 'Failed to push crawler index notification.' });
    }
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    return res.json({ users: listAllUsersForAdmin() });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const session = (req as express.Request & { adminSession?: AdminSessionRecord }).adminSession!;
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
    const session = (req as express.Request & { adminSession?: AdminSessionRecord }).adminSession!;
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
    const session = (req as express.Request & { adminSession?: AdminSessionRecord }).adminSession!;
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
    const bot = detectSearchCrawler(req.get('user-agent'));
    if (bot) recordCrawlerHit(bot, '/robots.txt', 200);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildRobotsTxt(getRequestOrigin(req)));
  });

  app.get(['/llms.txt', '/llms.txt/', '/.well-known/llms.txt'], (req, res) => {
    const bot = detectSearchCrawler(req.get('user-agent'));
    if (bot) recordCrawlerHit(bot, req.path, 200);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildLlmsTxt(getRequestOrigin(req)));
  });

  app.get(['/llms-full.txt', '/llms-full.txt/'], (req, res) => {
    const bot = detectSearchCrawler(req.get('user-agent'));
    if (bot) recordCrawlerHit(bot, '/llms-full.txt', 200);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildLlmsFullTxt(getRequestOrigin(req)));
  });

  app.get(['/feed.xml', '/rss.xml', '/feed.xml/'], (req, res) => {
    const bot = detectSearchCrawler(req.get('user-agent'));
    if (bot) recordCrawlerHit(bot, req.path, 200);
    res
      .status(200)
      .set({
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'X-Robots-Tag': 'all',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildRssFeedXml(getRequestOrigin(req)));
  });

  app.get('/:key.txt', (req, res, next) => {
    const expectedKey = getIndexNowKey();
    if (req.params.key === expectedKey) {
      const bot = detectSearchCrawler(req.get('user-agent'));
      if (bot) recordCrawlerHit(bot, req.path, 200);
      return res
        .status(200)
        .set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' })
        .send(expectedKey);
    }
    return next();
  });

  app.get(['/manifest.webmanifest', '/site.webmanifest'], (req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildWebManifest(getRequestOrigin(req)));
  });

  app.get(['/sitemap', '/sitemap/'], (_req, res) => {
    res.redirect(301, '/sitemap.xml');
  });

  app.get(['/sitemap.xml', '/sitemap.xml/', '/sitemap_index.xml'], (req, res) => {
    const bot = detectSearchCrawler(req.get('user-agent'));
    if (bot) recordCrawlerHit(bot, '/sitemap.xml', 200);
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(buildSitemapXml(getRequestOrigin(req)));
  });

  app.get(/^\/blog-cover\/([a-z0-9._-]+)\.png$/i, (req, res) => {
    const slug = String(req.params[0] || '').toLowerCase();
    const pngBuffer = renderBlogCoverPng(slug);
    if (pngBuffer) {
      return res
        .status(200)
        .set({
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
        })
        .send(pngBuffer);
    }
    const fallbackOg = path.resolve(process.cwd(), 'public', 'og-image.png');
    if (fs.existsSync(fallbackOg)) {
      return res
        .status(200)
        .set({
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=3600',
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
        const origin = getRequestOrigin(req);
        const route = resolveAppRoute(req.path, search);
        const seo = buildSeoMetadata(route, origin);
        const html = injectSeoIntoHtml(transformed, route, origin);
        const headers: Record<string, string> = { 'Content-Type': 'text/html; charset=utf-8' };
        if (seo.robots && seo.robots.startsWith('noindex')) {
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
        const bot = detectSearchCrawler(req.get('user-agent'));
        if (bot) recordCrawlerHit(bot, req.path, statusCode);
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
        const rawHtml = readProdHtmlTemplate();
        const searchIndex = req.originalUrl.indexOf('?');
        const search = searchIndex !== -1 ? req.originalUrl.slice(searchIndex) : '';
        const origin = getRequestOrigin(req);
        const route = resolveAppRoute(req.path, search);
        const seo = buildSeoMetadata(route, origin);
        const html = injectSeoIntoHtml(rawHtml, route, origin);
        const headers: Record<string, string> = {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
        };
        if (seo.robots && seo.robots.startsWith('noindex')) {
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
        const bot = detectSearchCrawler(req.get('user-agent'));
        if (bot) recordCrawlerHit(bot, req.path, statusCode);
        return res.status(statusCode).set(headers).end(html);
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
  const port = 3000;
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
