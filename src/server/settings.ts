import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface PlatformSettings {
  maxUploadMb: number;
  retentionMinutes: number;
  allowRegistration: boolean;
  maintenanceMode: boolean;
  announcementBanner: string;
  adsEnabled: boolean;
  adsenseClient: string;
  headerAdHtml: string;
  footerAdHtml: string;
  sidebarAdHtml: string;
  updatedAt: string;
  updatedBy: string;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  maxUploadMb: 150,
  retentionMinutes: 15,
  allowRegistration: true,
  maintenanceMode: false,
  announcementBanner: '',
  adsEnabled: true,
  adsenseClient: 'ca-pub-4480464845251405',
  headerAdHtml: '',
  footerAdHtml: '',
  sidebarAdHtml: '',
  updatedAt: new Date(0).toISOString(),
  updatedBy: 'system',
};

function resolveSettingsDir(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return os.tmpdir();
  }
  const preferred = path.resolve(process.cwd(), '.data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    return os.tmpdir();
  }
}

const SETTINGS_FILE = path.join(resolveSettingsDir(), 'cc-settings.json');

let cachedSettings: PlatformSettings | null = null;

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeSettings(raw: Partial<PlatformSettings> | null | undefined): PlatformSettings {
  return {
    maxUploadMb: clampInt(raw?.maxUploadMb, 1, 500, DEFAULT_SETTINGS.maxUploadMb),
    retentionMinutes: clampInt(raw?.retentionMinutes, 1, 120, DEFAULT_SETTINGS.retentionMinutes),
    allowRegistration:
      typeof raw?.allowRegistration === 'boolean'
        ? raw.allowRegistration
        : DEFAULT_SETTINGS.allowRegistration,
    maintenanceMode:
      typeof raw?.maintenanceMode === 'boolean'
        ? raw.maintenanceMode
        : DEFAULT_SETTINGS.maintenanceMode,
    announcementBanner:
      typeof raw?.announcementBanner === 'string'
        ? raw.announcementBanner.trim().slice(0, 160)
        : DEFAULT_SETTINGS.announcementBanner,
    adsEnabled:
      typeof raw?.adsEnabled === 'boolean' ? raw.adsEnabled : DEFAULT_SETTINGS.adsEnabled,
    adsenseClient:
      typeof raw?.adsenseClient === 'string' ? raw.adsenseClient.trim().slice(0, 100) : DEFAULT_SETTINGS.adsenseClient,
    headerAdHtml:
      typeof raw?.headerAdHtml === 'string' ? raw.headerAdHtml.trim().slice(0, 5000) : DEFAULT_SETTINGS.headerAdHtml,
    footerAdHtml:
      typeof raw?.footerAdHtml === 'string' ? raw.footerAdHtml.trim().slice(0, 5000) : DEFAULT_SETTINGS.footerAdHtml,
    sidebarAdHtml:
      typeof raw?.sidebarAdHtml === 'string' ? raw.sidebarAdHtml.trim().slice(0, 5000) : DEFAULT_SETTINGS.sidebarAdHtml,
    updatedAt: typeof raw?.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : DEFAULT_SETTINGS.updatedAt,
    updatedBy: typeof raw?.updatedBy === 'string' && raw.updatedBy ? raw.updatedBy : DEFAULT_SETTINGS.updatedBy,
  };
}

export function getPlatformSettings(settingsFile: string = SETTINGS_FILE): PlatformSettings {
  if (settingsFile === SETTINGS_FILE && cachedSettings) {
    return { ...cachedSettings };
  }
  try {
    if (fs.existsSync(settingsFile)) {
      const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as Partial<PlatformSettings>;
      const normalized = normalizeSettings(raw);
      if (settingsFile === SETTINGS_FILE) cachedSettings = normalized;
      return { ...normalized };
    }
  } catch {
    // Non-fatal fallback
  }
  if (settingsFile === SETTINGS_FILE) {
    cachedSettings = { ...DEFAULT_SETTINGS };
  }
  return { ...DEFAULT_SETTINGS };
}

export function updatePlatformSettings(
  patch: Partial<
    Pick<
      PlatformSettings,
      | 'maxUploadMb'
      | 'retentionMinutes'
      | 'allowRegistration'
      | 'maintenanceMode'
      | 'announcementBanner'
      | 'adsEnabled'
      | 'adsenseClient'
      | 'headerAdHtml'
      | 'footerAdHtml'
      | 'sidebarAdHtml'
    >
  >,
  actorEmail: string,
  settingsFile: string = SETTINGS_FILE
): PlatformSettings {
  const current = getPlatformSettings(settingsFile);
  const next = normalizeSettings({
    ...current,
    ...(patch.maxUploadMb !== undefined ? { maxUploadMb: patch.maxUploadMb } : {}),
    ...(patch.retentionMinutes !== undefined ? { retentionMinutes: patch.retentionMinutes } : {}),
    ...(patch.allowRegistration !== undefined ? { allowRegistration: Boolean(patch.allowRegistration) } : {}),
    ...(patch.maintenanceMode !== undefined ? { maintenanceMode: Boolean(patch.maintenanceMode) } : {}),
    ...(patch.announcementBanner !== undefined ? { announcementBanner: String(patch.announcementBanner) } : {}),
    ...(patch.adsEnabled !== undefined ? { adsEnabled: Boolean(patch.adsEnabled) } : {}),
    ...(patch.adsenseClient !== undefined ? { adsenseClient: String(patch.adsenseClient) } : {}),
    ...(patch.headerAdHtml !== undefined ? { headerAdHtml: String(patch.headerAdHtml) } : {}),
    ...(patch.footerAdHtml !== undefined ? { footerAdHtml: String(patch.footerAdHtml) } : {}),
    ...(patch.sidebarAdHtml !== undefined ? { sidebarAdHtml: String(patch.sidebarAdHtml) } : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail || 'admin',
  });
  try {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
  if (settingsFile === SETTINGS_FILE) {
    cachedSettings = next;
  }
  return { ...next };
}
