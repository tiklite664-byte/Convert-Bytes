import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Database,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  MousePointer,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Star,
  Table as TableIcon,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { formatBytes, getCatalogSummary } from '../utils/conversionLogic';

const ADMIN_CATALOG_FALLBACK = getCatalogSummary();
import {
  auth,
  fetchFirestoreAdmins,
  signInWithGooglePopup,
  fetchFirestoreAllUsers,
  grantFirestoreAdmin,
  revokeFirestoreAdmin,
  type FirestoreAdminRoleRecord,
  type FirestoreUserDirectoryRecord,
} from '../utils/firebase';

export interface StandaloneAdminSession {
  token: string;
  username: string;
  mode: 'env' | 'claimed';
  expiresAt?: number;
}

export interface AdminDashboardProps {
  adminSession: StandaloneAdminSession;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onUsernameUpdated?: (username: string) => void;
  onSettingsUpdated?: () => void;
}

interface AdminUserSummary {
  id: string;
  email: string;
  username: string;
  provider: 'local' | 'google';
  role: 'admin' | 'user';
  isPrimaryAdmin: boolean;
  disabled: boolean;
  emailVerified: boolean;
  apiKeyPreview: string;
  createdAt: number;
  successfulConversions: number;
  failedConversions: number;
  bytesConverted: number;
  presetsCount: number;
  webhooksCount: number;
  activeSessionsCount: number;
}

interface AdminPlatformSettings {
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

export interface SystemAlertItem {
  id: string;
  level: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  metric?: string;
  actionTab?: string;
}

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

export interface AdMetricsSummary {
  totalImpressions: number;
  totalClicks: number;
  overallCtr: number;
  estimatedEarningsUsd: number;
  bySlot: {
    header: { impressions: number; clicks: number; ctr: number };
    footer: { impressions: number; clicks: number; ctr: number };
    sidebar: { impressions: number; clicks: number; ctr: number };
  };
  trackingStatus: 'active';
  connectedAdSenseClient: string | null;
  lastEventAt: number | null;
}

export interface VisitorEventItem {
  id: string;
  timestamp: number;
  sessionHash: string;
  path: string;
  entryPath: string;
  countryCode: string;
  countryName: string;
  countrySource: 'geo-header' | 'ip-lookup' | 'unknown';
  browser: string;
  os: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Bot';
  language: string;
  timezoneRegion?: string;
  viewportClass?: 'desktop' | 'tablet' | 'mobile';
  referrerDomain: string;
  channel: 'Organic Search' | 'Direct' | 'Social' | 'Referral' | 'Campaign';
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  keyword?: string;
  keywordSource?: 'utm-term' | 'url-query' | 'referrer-query' | 'onsite-search';
  landingIntent?: string;
  dntHonored: boolean;
}

export interface SearchEventItem {
  id: string;
  timestamp: number;
  query: string;
  source: 'catalog-search' | 'url-query';
}

export interface CrawlerHitItem {
  id: string;
  timestamp: number;
  botName: string;
  path: string;
  statusCode: number;
}

export interface CrawlerPushEngineResult {
  engine: string;
  endpoint: string;
  status: number;
  ok: boolean;
  message: string;
}

export interface CrawlerPushReport {
  timestamp: number;
  origin: string;
  urlsSubmitted: number;
  keyLocation: string;
  results: CrawlerPushEngineResult[];
}

export interface SeoAuditSummary {
  origin: string;
  indexedUrlCount: number;
  hasGoogleVerification: boolean;
  hasOgImage: boolean;
  hasRobotsTxt: boolean;
  hasSitemapXml: boolean;
  hasLlmsTxt: boolean;
  legalPagesCount: number;
  legalPages: string[];
  googlePolicyCompliant: boolean;
  indexNowKeyUrl?: string;
  lastCrawlerPush?: CrawlerPushReport | null;
}

interface AdminOverviewResponse {
  stats: {
    filesConverted: number;
    bytesProcessed: number;
    sessionFilesConverted: number;
    updatedAt: string;
  };
  settings: AdminPlatformSettings;
  catalog: {
    totalCatalogedFormats: number;
    uniqueFormatsCount: number;
    convertibleSourceFormatsCount: number;
    totalDeclaredPairs: number;
  };
  topPairs: Array<{ from: string; to: string; count: number; totalBytes: number }>;
  uptimeSeconds: number;
  counts: {
    totalUsers: number;
    verifiedUsers: number;
    adminUsers: number;
    suspendedUsers: number;
    activeSessions: number;
    activeJobsInRetention: number;
    inProgressConversions?: number;
  };
  recentConversions: AdminHistoryItem[];
  conversionHistory?: AdminHistoryItem[];
  activeConversions?: Array<{ id: string; fromFormat: string; toFormat: string; startedAt: number; sizeBytes?: number }>;
  engineHealth?: EngineHealthReport;
  adMetrics?: AdMetricsSummary;
  alerts?: SystemAlertItem[];
  visitorTelemetry?: {
    visits: VisitorEventItem[];
    searches: SearchEventItem[];
    crawlers: CrawlerHitItem[];
    privacyRespectCount: number;
  };
  feedbackSummary?: {
    totalCount: number;
    averageRating: number;
    distribution: Record<1 | 2 | 3 | 4 | 5, number>;
    recent: Array<{
      id: string;
      jobId: string;
      rating: number;
      comment?: string;
      fromFormat: string;
      toFormat: string;
      engineUsed: string;
      isGuest: boolean;
      createdAt: number;
    }>;
  };
  seoAudit?: SeoAuditSummary;
}

interface ActiveJobItem {
  id: string;
  status: string;
  inputFilename: string;
  inputFormat: string;
  outputFilename: string;
  outputFormat: string;
  sizeBytes: number;
  engineUsed: string;
  durationMs: number;
  createdAt: number;
  expiresAt: number;
  expired: boolean;
}

interface AdminHistoryItem {
  id: string;
  userId?: string;
  userEmail?: string;
  filename?: string;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  error?: string;
  errorReason?: string;
  timestamp: number;
}

type AdminTab = 'overview' | 'analytics' | 'ads' | 'users' | 'jobs' | 'settings';
type DateRangeOption = 'today' | '7d' | '30d' | '90d' | 'custom';

function formatUptime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${s % 60}s`;
  return `${s}s`;
}

function formatDuration(ms?: number): string {
  if (!ms || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatDateTime(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function AdminGate({
  onAuthenticated,
  onNavigate,
}: {
  onAuthenticated: (session: StandaloneAdminSession) => void;
  onNavigate: (path: string) => void;
}) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed'>('claimed');
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/auth/status')
      .then(async (resp) => {
        if (cancelled) return;
        if (resp.ok) {
          const data = (await resp.json()) as {
            mode?: 'env' | 'claimed' | 'unclaimed';
            defaultUsername?: string;
            googleEnabled?: boolean;
          };
          const resolvedMode = data.mode || 'claimed';
          setGoogleEnabled(Boolean(data.googleEnabled));
          setAuthMode(data.googleEnabled ? 'env' : resolvedMode);
          setUsername('');
          setPassword('');
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not reach admin authentication service.');
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleGoogleAdminSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { firebaseIdToken } = await signInWithGooglePopup();
      const resp = await fetch('/api/admin/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firebaseIdToken }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Administrator Google sign-in failed.');
      onAuthenticated({
        token: data.token,
        username: data.username,
        mode: data.mode || 'env',
      });
    } catch (err) {
      setError((err as Error).message || 'Unable to sign in with Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (authMode === 'unclaimed') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = authMode === 'unclaimed' ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated({
        token: data.token,
        username: data.username,
        mode: data.mode || 'claimed',
      });
    } catch (err) {
      setError((err as Error).message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[78vh] flex items-center justify-center px-5 py-16 bg-[#fafafa] dark:bg-[#121212]">
      <div className="max-w-md w-full bg-white dark:bg-[#181818] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-8 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#b5302d] dark:text-[#e05b57]">
            <Shield className="w-4 h-4" />
            <span>Private Admin Console</span>
          </div>
          <span className="text-[11px] font-mono text-neutral-400 dark:text-neutral-500">
            {statusLoading ? '...' : authMode === 'unclaimed' ? 'First-Run Setup' : 'Locked'}
          </span>
        </div>

        <h1 className="font-display text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
          {authMode === 'unclaimed' ? 'Claim Private Admin Access' : 'Administrator Sign-In'}
        </h1>
        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 leading-relaxed">
          {googleEnabled
            ? 'Sign in with the authorized administrator Google account to unlock platform governance.'
            : authMode === 'unclaimed'
              ? 'Set your private administrator username and password once. Credentials are hashed on the server and remain exclusive to /admin.'
              : 'Enter your private administrator credentials to unlock platform governance.'}
        </p>

        {statusLoading ? (
          <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Checking administrator security state...
          </div>
        ) : googleEnabled ? (
          <div className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              disabled={submitting}
              className="w-full py-3 px-4 rounded-lg bg-[#b5302d] hover:bg-[#9b2724] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Verifying Google account...' : 'Continue with administrator Google account'}</span>
            </button>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 text-center">
              Only the authorized administrator account can enter this console.
            </p>
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Converter</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-gate-username"
                className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
              >
                Admin Username
              </label>
              <input
                id="admin-gate-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Type your administrator username"
                className="w-full px-3.5 py-2.5 rounded-lg bg-neutral-50 dark:bg-[#141414] border border-neutral-300 dark:border-white/15 text-sm text-neutral-900 dark:text-white outline-none focus:border-[#b5302d]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-gate-password"
                className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-gate-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={authMode === 'unclaimed' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Type your administrator password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-neutral-50 dark:bg-[#141414] border border-neutral-300 dark:border-white/15 text-sm text-neutral-900 dark:text-white outline-none focus:border-[#b5302d]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authMode === 'unclaimed' && (
              <div>
                <label
                  htmlFor="admin-gate-confirm"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-gate-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat administrator password"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-neutral-50 dark:bg-[#141414] border border-neutral-300 dark:border-white/15 text-sm text-neutral-900 dark:text-white outline-none focus:border-[#b5302d]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#b5302d] hover:bg-[#9b2724] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Verifying...'
                  : authMode === 'unclaimed'
                    ? 'Save Credentials & Enter'
                    : 'Unlock Admin Console'}
              </span>
            </button>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Converter</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function AdminDashboard({
  adminSession,
  onNavigate,
  onLogout,
  onUsernameUpdated,
  onSettingsUpdated,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toast, setToast] = useState<{ ok: boolean; msg: string } | null>(null);

  // Date Range state
  const [dateRange, setDateRange] = useState<DateRangeOption>('30d');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [viewActivityAsTable, setViewActivityAsTable] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [activeJobs, setActiveJobs] = useState<ActiveJobItem[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date>(new Date());

  // Users tab filtering & inline confirmation
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'admins' | 'suspended' | 'unverified'>('all');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Jobs tab inline purge confirmation
  const [confirmPurge, setConfirmPurge] = useState<'all' | 'expired' | null>(null);
  const [purgingJobs, setPurgingJobs] = useState(false);

  // Firestore directory
  const [fsLoading, setFsLoading] = useState(false);
  const [fsError, setFsError] = useState('');
  const [fsUsers, setFsUsers] = useState<FirestoreUserDirectoryRecord[]>([]);
  const [fsAdmins, setFsAdmins] = useState<FirestoreAdminRoleRecord[]>([]);
  const [fsBusyUid, setFsBusyUid] = useState<string | null>(null);
  const [showFirestoreSection, setShowFirestoreSection] = useState(false);

  // Platform settings form
  const [maxUploadMb, setMaxUploadMb] = useState(150);
  const [retentionMinutes, setRetentionMinutes] = useState(15);
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [announcementBanner, setAnnouncementBanner] = useState('');
  const [adsEnabled, setAdsEnabled] = useState(false);
  const [adsenseClient, setAdsenseClient] = useState('');
  const [headerAdHtml, setHeaderAdHtml] = useState('');
  const [footerAdHtml, setFooterAdHtml] = useState('');
  const [sidebarAdHtml, setSidebarAdHtml] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingAds, setSavingAds] = useState(false);

  // Admin password rotation form (claimed mode)
  const [curAdminPass, setCurAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmNewAdminPass, setConfirmNewAdminPass] = useState('');
  const [savingAdminPass, setSavingAdminPass] = useState(false);

  // Active Crawler & IndexNow push state
  const [pushingCrawlers, setPushingCrawlers] = useState(false);
  const [crawlerPushResult, setCrawlerPushResult] = useState<CrawlerPushReport | null>(null);

  const notify = (msg: string, ok = true) => {
    setToast({ ok, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const getToken = useCallback(() => adminSession.token, [adminSession.token]);

  const fetchAdminData = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      setErrorMsg('');
      const headers = { Authorization: `Bearer ${getToken()}` };
      try {
        const [ovResp, usrResp, jobsResp] = await Promise.all([
          fetch('/api/admin/overview', { headers }),
          fetch('/api/admin/users', { headers }),
          fetch('/api/admin/jobs', { headers }),
        ]);

        if (ovResp.status === 401 || ovResp.status === 403) {
          onLogout();
          return;
        }

        if (!ovResp.ok) {
          const errBody = await ovResp.json().catch(() => ({}));
          throw new Error(errBody.error || 'Failed to load admin overview.');
        }

        const ovData = (await ovResp.json()) as AdminOverviewResponse;
        setOverview(ovData);
        setLastFetchedAt(new Date());
        if (ovData.seoAudit?.lastCrawlerPush !== undefined) {
          setCrawlerPushResult(ovData.seoAudit.lastCrawlerPush);
        }

        if (ovData.settings) {
          setMaxUploadMb(ovData.settings.maxUploadMb);
          setRetentionMinutes(ovData.settings.retentionMinutes);
          setAllowRegistration(ovData.settings.allowRegistration);
          setMaintenanceMode(ovData.settings.maintenanceMode);
          setAnnouncementBanner(ovData.settings.announcementBanner || '');
          setAdsEnabled(Boolean(ovData.settings.adsEnabled));
          setAdsenseClient(ovData.settings.adsenseClient || '');
          setHeaderAdHtml(ovData.settings.headerAdHtml || '');
          setFooterAdHtml(ovData.settings.footerAdHtml || '');
          setSidebarAdHtml(ovData.settings.sidebarAdHtml || '');
        }

        if (usrResp.ok) {
          const uData = (await usrResp.json()) as { users: AdminUserSummary[] };
          setUsers(Array.isArray(uData.users) ? uData.users : []);
        }
        if (jobsResp.ok) {
          const jData = (await jobsResp.json()) as {
            activeJobs: ActiveJobItem[];
          };
          setActiveJobs(Array.isArray(jData.activeJobs) ? jData.activeJobs : []);
        }
      } catch (err) {
        setErrorMsg((err as Error).message || 'Could not load admin telemetry.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [getToken, onLogout]
  );

  const loadFirestoreDirectory = useCallback(async () => {
    setFsError('');
    if (!auth.currentUser?.uid || !auth.currentUser.emailVerified) {
      setFsUsers([]);
      setFsAdmins([]);
      return;
    }
    setFsLoading(true);
    try {
      const [uList, aList] = await Promise.all([fetchFirestoreAllUsers(), fetchFirestoreAdmins()]);
      setFsUsers(uList);
      setFsAdmins(aList);
    } catch (err) {
      setFsError((err as Error).message || 'Firestore directory query denied.');
    } finally {
      setFsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminData(false);
  }, [fetchAdminData]);

  useEffect(() => {
    if (showFirestoreSection) {
      void loadFirestoreDirectory();
    }
  }, [showFirestoreSection, loadFirestoreDirectory]);

  // DATE-RANGE ANALYTICS ENGINE (Strict real data, no invented stats)
  const dateRangeData = useMemo(() => {
    const rawEvents = overview?.conversionHistory || overview?.recentConversions || [];
    const now = Date.now();
    let startMs = now - 30 * 24 * 60 * 60 * 1000;
    let endMs = now;
    let label = 'Last 30 days';

    if (dateRange === 'today') {
      startMs = now - 24 * 60 * 60 * 1000;
      label = 'Today (Last 24h)';
    } else if (dateRange === '7d') {
      startMs = now - 7 * 24 * 60 * 60 * 1000;
      label = 'Last 7 days';
    } else if (dateRange === '30d') {
      startMs = now - 30 * 24 * 60 * 60 * 1000;
      label = 'Last 30 days';
    } else if (dateRange === '90d') {
      startMs = now - 90 * 24 * 60 * 60 * 1000;
      label = 'Last 90 days';
    } else if (dateRange === 'custom') {
      const s = customStartDate ? new Date(customStartDate).getTime() : 0;
      const e = customEndDate ? new Date(customEndDate).getTime() + 86400000 : now;
      startMs = s || now - 30 * 24 * 60 * 60 * 1000;
      endMs = e || now;
      label = `Custom (${new Date(startMs).toLocaleDateString()} – ${new Date(endMs).toLocaleDateString()})`;
    }

    const durationMs = Math.max(86400000, endMs - startMs);
    const priorStartMs = startMs - durationMs;
    const priorEndMs = startMs;

    const currentEvents = rawEvents.filter((e) => e.timestamp >= startMs && e.timestamp <= endMs);
    const priorEvents = rawEvents.filter((e) => e.timestamp >= priorStartMs && e.timestamp < priorEndMs);

    const hasReliableComparison = priorEvents.length > 0;

    // Summary counts
    const totalConversions = currentEvents.length;
    const priorTotal = priorEvents.length;
    const successfulConversions = currentEvents.filter((e) => e.success).length;
    const priorSuccessful = priorEvents.filter((e) => e.success).length;
    const failedConversions = currentEvents.filter((e) => !e.success).length;
    const priorFailed = priorEvents.filter((e) => !e.success).length;
    const inProgressConversions = overview?.counts?.inProgressConversions ?? (overview?.activeConversions?.length || 0);

    // Avg conversion time
    const totalDurationMs = currentEvents.reduce((acc, e) => acc + (e.durationMs || 0), 0);
    const avgDurationMs = totalConversions > 0 ? Math.round(totalDurationMs / totalConversions) : 0;
    const priorDurationMs = priorEvents.reduce((acc, e) => acc + (e.durationMs || 0), 0);
    const priorAvgDurationMs = priorTotal > 0 ? Math.round(priorDurationMs / priorTotal) : 0;

    // Distinct users
    const uniqueUsersSet = new Set(currentEvents.map((e) => e.userEmail || e.userId).filter(Boolean));
    const uniqueUsersCount = uniqueUsersSet.size;

    // Bytes
    const totalBytesProcessed = currentEvents.reduce((acc, e) => acc + (e.sizeBytes || 0), 0);
    const priorBytes = priorEvents.reduce((acc, e) => acc + (e.sizeBytes || 0), 0);

    // Comparative calculations (Only when reliable comparison data exists)
    const calcChange = (cur: number, prev: number) => {
      if (!hasReliableComparison || prev === 0) return null;
      const diff = cur - prev;
      const pct = Math.round((diff / prev) * 100);
      return { diff, pct };
    };

    const totalChange = calcChange(totalConversions, priorTotal);
    const successChange = calcChange(successfulConversions, priorSuccessful);
    const failedChange = calcChange(failedConversions, priorFailed);
    const bytesChange = calcChange(totalBytesProcessed, priorBytes);
    const durationChange = calcChange(avgDurationMs, priorAvgDurationMs);

    // Most-used converters grouped by pair
    const pairMap = new Map<string, { from: string; to: string; count: number; bytes: number; successCount: number }>();
    for (const e of currentEvents) {
      const key = `${e.fromFormat.toUpperCase()} → ${e.toFormat.toUpperCase()}`;
      const ex = pairMap.get(key) || {
        from: e.fromFormat.toUpperCase(),
        to: e.toFormat.toUpperCase(),
        count: 0,
        bytes: 0,
        successCount: 0,
      };
      ex.count++;
      ex.bytes += e.sizeBytes || 0;
      if (e.success) ex.successCount++;
      pairMap.set(key, ex);
    }

    let rankedPairs = Array.from(pairMap.values())
      .map((item) => ({
        ...item,
        share: totalConversions > 0 ? ((item.count / totalConversions) * 100).toFixed(1) : '0',
        successRate: item.count > 0 ? Math.round((item.successCount / item.count) * 100) : 100,
      }))
      .sort((a, b) => b.count - a.count);

    // If current date range has 0 logged events, provide global top pairs as fallback baseline
    if (rankedPairs.length === 0 && overview?.topPairs && overview.topPairs.length > 0 && dateRange !== 'today') {
      const allTotal = overview.stats?.filesConverted || overview.topPairs.reduce((acc, p) => acc + p.count, 0);
      rankedPairs = overview.topPairs.map((p) => ({
        from: p.from.toUpperCase(),
        to: p.to.toUpperCase(),
        count: p.count,
        bytes: p.totalBytes,
        successCount: p.count,
        share: allTotal > 0 ? ((p.count / allTotal) * 100).toFixed(1) : '0',
        successRate: 100,
      }));
    }

    // Failure Causes breakdown
    const errorMap = new Map<string, { count: number; samplePair: string; lastSeenAt: number }>();
    for (const e of currentEvents) {
      if (!e.success) {
        const reason = e.errorReason || e.error || 'Unknown conversion failure';
        const existing = errorMap.get(reason) || {
          count: 0,
          samplePair: `${e.fromFormat} → ${e.toFormat}`,
          lastSeenAt: e.timestamp,
        };
        existing.count++;
        if (e.timestamp > existing.lastSeenAt) {
          existing.lastSeenAt = e.timestamp;
          existing.samplePair = `${e.fromFormat} → ${e.toFormat}`;
        }
        errorMap.set(reason, existing);
      }
    }

    const errorCauses = Array.from(errorMap.entries())
      .map(([cause, d]) => ({
        cause,
        count: d.count,
        percentage: failedConversions > 0 ? Math.round((d.count / failedConversions) * 100) : 0,
        samplePair: d.samplePair,
        lastSeenAt: d.lastSeenAt,
      }))
      .sort((a, b) => b.count - a.count);

    // Bucket series for Conversions Over Time (Hourly for 'today', Daily otherwise)
    const dailyBuckets: Array<{
      dateKey: string;
      label: string;
      fullDate: string;
      success: number;
      failed: number;
      total: number;
      bytes: number;
    }> = [];

    if (dateRange === 'today') {
      const hourMs = 3600 * 1000;
      for (let i = 23; i >= 0; i--) {
        const t = endMs - i * hourMs;
        const d = new Date(t);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}`;
        dailyBuckets.push({
          dateKey,
          label: `${String(d.getHours()).padStart(2, '0')}:00`,
          fullDate: d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
          success: 0,
          failed: 0,
          total: 0,
          bytes: 0,
        });
      }
      for (const e of currentEvents) {
        const d = new Date(e.timestamp);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}`;
        const b = dailyBuckets.find((item) => item.dateKey === key);
        if (b) {
          if (e.success) b.success++;
          else b.failed++;
          b.total++;
          b.bytes += e.sizeBytes || 0;
        }
      }
    } else {
      const numDays = Math.max(1, Math.min(30, Math.ceil(durationMs / 86400000)));
      const dayMs = 86400000;
      for (let i = numDays - 1; i >= 0; i--) {
        const t = endMs - i * dayMs;
        const d = new Date(t);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dailyBuckets.push({
          dateKey,
          label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          fullDate: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
          success: 0,
          failed: 0,
          total: 0,
          bytes: 0,
        });
      }

      for (const e of currentEvents) {
        const d = new Date(e.timestamp);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const b = dailyBuckets.find((item) => item.dateKey === key);
        if (b) {
          if (e.success) b.success++;
          else b.failed++;
          b.total++;
          b.bytes += e.sizeBytes || 0;
        }
      }
    }

    const maxDailyTotal = Math.max(1, ...dailyBuckets.map((b) => b.total));

    return {
      label,
      currentEvents,
      priorEvents,
      hasReliableComparison,
      totalConversions,
      successfulConversions,
      failedConversions,
      inProgressConversions,
      avgDurationMs,
      uniqueUsersCount,
      totalBytesProcessed,
      totalChange,
      successChange,
      failedChange,
      bytesChange,
      durationChange,
      rankedPairs,
      errorCauses,
      dailyBuckets,
      maxDailyTotal,
    };
  }, [overview, dateRange, customStartDate, customEndDate]);

  // DATE-RANGE VISITOR & SEARCH ENGINE ANALYTICS (Google-compliant, no raw IPs)
  const visitorRangeData = useMemo(() => {
    const telemetry = overview?.visitorTelemetry;
    const now = Date.now();
    let startMs = now - 30 * 24 * 60 * 60 * 1000;
    let endMs = now;
    if (dateRange === 'today') startMs = now - 24 * 60 * 60 * 1000;
    else if (dateRange === '7d') startMs = now - 7 * 24 * 60 * 60 * 1000;
    else if (dateRange === '30d') startMs = now - 30 * 24 * 60 * 60 * 1000;
    else if (dateRange === '90d') startMs = now - 90 * 24 * 60 * 60 * 1000;
    else if (dateRange === 'custom') {
      const s = customStartDate ? new Date(customStartDate).getTime() : 0;
      const e = customEndDate ? new Date(customEndDate).getTime() + 86400000 : now;
      startMs = s || now - 30 * 24 * 60 * 60 * 1000;
      endMs = e || now;
    }

    const visits = (telemetry?.visits || []).filter((v) => v.timestamp >= startMs && v.timestamp <= endMs);
    const searches = (telemetry?.searches || []).filter((s) => s.timestamp >= startMs && s.timestamp <= endMs);
    const crawlers = (telemetry?.crawlers || []).filter((c) => c.timestamp >= startMs && c.timestamp <= endMs);

    const uniqueSessions = new Set(visits.map((v) => v.sessionHash));
    const totalPageViews = visits.length;
    const uniqueVisitors = uniqueSessions.size;
    const pagesPerVisit = uniqueVisitors > 0 ? (totalPageViews / uniqueVisitors).toFixed(1) : '0.0';

    const tally = (items: string[]) => {
      const map = new Map<string, number>();
      for (const k of items) map.set(k, (map.get(k) || 0) + 1);
      const total = Math.max(1, items.length);
      return Array.from(map.entries())
        .map(([name, count]) => ({ name, count, share: Math.round((count / total) * 100) }))
        .sort((a, b) => b.count - a.count);
    };

    const countryMap = new Map<string, { code: string; name: string; source: string; count: number }>();
    for (const v of visits) {
      const ex = countryMap.get(v.countryCode) || {
        code: v.countryCode,
        name: v.countryName,
        source: v.countrySource,
        count: 0,
      };
      ex.count += 1;
      countryMap.set(v.countryCode, ex);
    }
    const countries = Array.from(countryMap.values())
      .map((c) => ({ ...c, share: totalPageViews > 0 ? Math.round((c.count / totalPageViews) * 100) : 0 }))
      .sort((a, b) => b.count - a.count);

    const entryPages = tally(visits.map((v) => v.entryPath || v.path));
    const channels = tally(visits.map((v) => v.channel));
    const referrers = tally(visits.map((v) => v.referrerDomain));
    const browsers = tally(visits.map((v) => v.browser));
    const operatingSystems = tally(visits.map((v) => v.os));
    const devices = tally(visits.map((v) => v.deviceType));
    const languages = tally(visits.map((v) => v.language));
    const timezones = tally(visits.map((v) => v.timezoneRegion).filter((t): t is string => Boolean(t)));

    // Explicit keywords (utm_term, url ?q=, referrer q=, or on-site format catalog search)
    const kwMap = new Map<string, { query: string; source: string; count: number }>();
    for (const v of visits) {
      if (v.keyword) {
        const key = v.keyword.toLowerCase();
        const ex = kwMap.get(key) || { query: v.keyword, source: v.keywordSource || 'url-query', count: 0 };
        ex.count += 1;
        kwMap.set(key, ex);
      }
    }
    for (const s of searches) {
      const key = s.query.toLowerCase();
      const ex = kwMap.get(key) || { query: s.query, source: s.source, count: 0 };
      ex.count += 1;
      kwMap.set(key, ex);
    }
    const explicitKeywords = Array.from(kwMap.values()).sort((a, b) => b.count - a.count);

    const landingIntents = tally(
      visits.map((v) => v.landingIntent).filter((i): i is string => Boolean(i))
    );

    const crawlerBots = tally(crawlers.map((c) => c.botName));

    return {
      totalPageViews,
      uniqueVisitors,
      pagesPerVisit,
      privacyRespectCount: telemetry?.privacyRespectCount || 0,
      countries,
      entryPages,
      channels,
      referrers,
      browsers,
      operatingSystems,
      devices,
      languages,
      timezones,
      explicitKeywords,
      landingIntents,
      crawlers,
      crawlerBots,
      recentVisits: visits.slice(0, 20),
    };
  }, [overview, dateRange, customStartDate, customEndDate]);

  const handlePatchUser = async (
    targetId: string,
    payload: { role?: 'admin' | 'user'; disabled?: boolean; emailVerified?: boolean },
    successMsg: string
  ) => {
    setBusyUserId(targetId);
    try {
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to update user.');
      notify(successMsg);
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (targetId: string) => {
    setBusyUserId(targetId);
    try {
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to delete user.');
      notify('User deleted cleanly.');
      setConfirmDeleteUserId(null);
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      const resp = await fetch(`/api/admin/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to purge sandbox.');
      notify('Job artifact sandbox purged.');
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message, false);
    }
  };

  const handlePurgeJobs = async (mode: 'all' | 'expired') => {
    setPurgingJobs(true);
    try {
      const resp = await fetch('/api/admin/jobs/purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ mode }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to purge retention sandboxes.');
      notify(`Purged ${data.purged} job directories. ${data.remaining} active remaining.`);
      setConfirmPurge(null);
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setPurgingJobs(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          maxUploadMb: Number(maxUploadMb),
          retentionMinutes: Number(retentionMinutes),
          allowRegistration,
          maintenanceMode,
          announcementBanner: announcementBanner.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to save platform settings.');
      if (data.settings) {
        setMaxUploadMb(data.settings.maxUploadMb);
        setRetentionMinutes(data.settings.retentionMinutes);
        setAllowRegistration(data.settings.allowRegistration);
        setMaintenanceMode(data.settings.maintenanceMode);
        setAnnouncementBanner(data.settings.announcementBanner || '');
      }
      notify('Platform settings saved and enforced.');
      if (onSettingsUpdated) onSettingsUpdated();
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveAds = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAds(true);
    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          adsEnabled,
          adsenseClient: adsenseClient.trim(),
          headerAdHtml: headerAdHtml.trim(),
          footerAdHtml: footerAdHtml.trim(),
          sidebarAdHtml: sidebarAdHtml.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to save ad codes.');
      if (data.settings) {
        setAdsEnabled(Boolean(data.settings.adsEnabled));
        setAdsenseClient(data.settings.adsenseClient || '');
        setHeaderAdHtml(data.settings.headerAdHtml || '');
        setFooterAdHtml(data.settings.footerAdHtml || '');
        setSidebarAdHtml(data.settings.sidebarAdHtml || '');
      }
      notify('Ad configuration saved successfully.');
      if (onSettingsUpdated) onSettingsUpdated();
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message || 'Failed to save ad codes.', false);
    } finally {
      setSavingAds(false);
    }
  };

  const handlePushCrawlers = async () => {
    setPushingCrawlers(true);
    try {
      const resp = await fetch('/api/admin/seo/push-crawlers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to push crawler URLs.');
      if (data.report) {
        setCrawlerPushResult(data.report as CrawlerPushReport);
      }
      const okCount = Array.isArray(data.report?.results)
        ? data.report.results.filter((r: CrawlerPushEngineResult) => r.ok).length
        : 0;
      const totalCount = Array.isArray(data.report?.results) ? data.report.results.length : 0;
      notify(
        okCount > 0
          ? `IndexNow push completed (${okCount}/${totalCount} endpoints accepted ${data.report?.urlsSubmitted ?? 0} URLs).`
          : 'IndexNow submission executed. Check endpoint status below.',
        okCount > 0,
      );
      void fetchAdminData(true);
    } catch (err) {
      notify((err as Error).message || 'Could not execute crawler push.', false);
    } finally {
      setPushingCrawlers(false);
    }
  };

  const handleUpdateAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPass.length < 6) {
      notify('New password must be at least 6 characters.', false);
      return;
    }
    if (newAdminPass !== confirmNewAdminPass) {
      notify('New passwords do not match.', false);
      return;
    }
    setSavingAdminPass(true);
    try {
      const resp = await fetch('/api/admin/auth/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          currentPassword: curAdminPass,
          newPassword: newAdminPass,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not update password.');
      setCurAdminPass('');
      setNewAdminPass('');
      setConfirmNewAdminPass('');
      if (data.username && onUsernameUpdated) {
        onUsernameUpdated(data.username);
      }
      notify('Administrator password updated.');
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setSavingAdminPass(false);
    }
  };

  const handleGrantFsAdmin = async (uid: string, email: string) => {
    setFsBusyUid(uid);
    try {
      await grantFirestoreAdmin(uid, email);
      notify(`Granted Firestore admin role to ${email}.`);
      await loadFirestoreDirectory();
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setFsBusyUid(null);
    }
  };

  const handleRevokeFsAdmin = async (uid: string, email: string) => {
    setFsBusyUid(uid);
    try {
      await revokeFirestoreAdmin(uid);
      notify(`Revoked Firestore admin role from ${email}.`);
      await loadFirestoreDirectory();
    } catch (err) {
      notify((err as Error).message, false);
    } finally {
      setFsBusyUid(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'admins' && u.role !== 'admin') return false;
      if (userFilter === 'suspended' && !u.disabled) return false;
      if (userFilter === 'unverified' && u.emailVerified) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const fsAdminUidSet = useMemo(() => new Set(fsAdmins.map((a) => a.uid)), [fsAdmins]);

  // Sidebar navigation items
  const sidebarItems: Array<{ id: AdminTab; label: string; icon: typeof Activity; badge?: string }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'analytics', label: 'Analytics', icon: Layers },
    { id: 'ads', label: 'Ads', icon: Megaphone, badge: adsEnabled ? 'Live' : undefined },
    { id: 'users', label: 'Users', icon: Users, badge: String(users.length || '') },
    { id: 'jobs', label: 'Jobs & Queue', icon: HardDrive, badge: activeJobs.length > 0 ? String(activeJobs.length) : undefined },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="bg-[#121212] min-h-screen text-neutral-100 flex flex-col font-sans selection:bg-[#b5302d] selection:text-white">
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 border px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-semibold backdrop-blur ${
            toast.ok
              ? 'bg-[#1c1c1c]/95 border-emerald-500/40 text-white'
              : 'bg-[#2a1215]/95 border-red-500/40 text-red-200'
          }`}
        >
          {toast.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* COMPACT ADMIN-ONLY HEADER */}
      <header className="sticky top-0 z-40 bg-[#161616]/95 backdrop-blur border-b border-white/[0.08] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Left: Collapse toggle, Brand & Badge */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
            className="p-1.5 rounded-lg border border-white/10 text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer hidden md:flex items-center justify-center"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle mobile menu"
            className="p-1.5 rounded-lg border border-white/10 text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer md:hidden flex items-center justify-center"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="w-7 h-7 rounded-lg bg-[#b5302d] text-white flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
              <svg width="18" height="18" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="3" />
                <rect x="12" y="12" width="40" height="40" rx="11" fill="#b5302d" />
                <path
                  d="M21 23h21l-18 18h20"
                  stroke="#ffffff"
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M38 19l5 4-5 4M26 37l-5 4 5 4"
                  stroke="#ffffff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
            </span>
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="font-display text-[16px] tracking-tight leading-none flex items-baseline">
                <span className="font-medium text-neutral-200">zelo</span>
                <span className="font-bold text-white">convert</span>
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#b5302d]/20 text-[#e05b57] border border-[#b5302d]/30 shrink-0">
                Admin
              </span>
            </div>
          </div>
        </div>

        {/* Right: Quick actions, admin identity & lock */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchAdminData(true)}
            disabled={refreshing}
            title="Refresh Data"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/[0.06] text-xs font-medium text-neutral-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            title="Return to public website"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/[0.06] text-xs font-medium text-neutral-300 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Public Site</span>
          </button>

          <div className="h-5 w-[1px] bg-white/10 hidden sm:block" />

          {/* User badge */}
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.08]">
            <div className="w-5 h-5 rounded-full bg-[#b5302d]/20 text-[#e05b57] flex items-center justify-center font-bold text-[11px] font-mono">
              {adminSession.username.slice(0, 1).toUpperCase()}
            </div>
            <span className="text-xs font-mono text-neutral-200 hidden sm:inline">
              @{adminSession.username}
            </span>
          </div>

          {/* Lock / Exit */}
          <button
            type="button"
            onClick={onLogout}
            title="Lock Console & Log Out"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/25 text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock</span>
          </button>
        </div>
      </header>

      {/* BODY WITH COLLAPSIBLE SIDEBAR & MAIN VIEW */}
      <div className="flex-1 flex flex-col md:flex-row min-w-0">
        {/* Mobile menu overlay */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Collapsible Sidebar */}
        <aside
          className={`bg-[#161616] border-b md:border-b-0 md:border-r border-white/[0.08] py-4 shrink-0 transition-all duration-200 z-30 flex flex-col justify-between ${
            sidebarCollapsed ? 'w-full md:w-16 px-2' : 'w-full md:w-60 px-3'
          } ${mobileMenuOpen ? 'block fixed left-0 top-14 bottom-0 w-64 shadow-2xl' : 'hidden md:flex'}`}
        >
          <div className="space-y-1">
            <div className={`px-2.5 mb-2 text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500 font-semibold ${sidebarCollapsed ? 'hidden' : 'block'}`}>
              Navigation
            </div>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={sidebarCollapsed ? item.label : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 rounded-lg text-left transition-all cursor-pointer ${
                    sidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2 text-xs sm:text-sm font-medium'
                  } ${
                    active
                      ? 'bg-[#b5302d] text-white shadow-xs font-semibold'
                      : 'text-neutral-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-neutral-400'}`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                        active
                          ? 'bg-black/30 text-white'
                          : 'bg-white/10 text-neutral-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sidebar footer status */}
          <div className={`pt-4 border-t border-white/[0.06] ${sidebarCollapsed ? 'text-center' : 'px-2'}`}>
            {!sidebarCollapsed ? (
              <div className="text-[11px] font-mono text-neutral-500 space-y-1">
                <div className="flex justify-between items-center">
                  <span>Engine:</span>
                  <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Online
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Retention:</span>
                  <span className="text-neutral-300">{retentionMinutes}m TTL</span>
                </div>
              </div>
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" title="Engine online" />
            )}
          </div>
        </aside>

        {/* MAIN VIEW */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col justify-between">
          <div className="space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-200 flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* TAB: OVERVIEW */}
            {!loading && activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Main Overview Title & Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      Dashboard
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 mt-1 font-mono">
                      <span>Showing analytics for:</span>
                      <span className="font-semibold text-neutral-200">{dateRangeData.label}</span>
                      <span>·</span>
                      <span>Last updated: {lastFetchedAt.toLocaleTimeString()}</span>
                    </div>
                  </div>

                  {/* Date-Range Selector & Refresh Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex flex-wrap rounded-lg bg-[#181818] p-1 border border-white/10">
                      {(
                        [
                          ['today', 'Today'],
                          ['7d', '7 Days'],
                          ['30d', '30 Days'],
                          ['90d', '90 Days'],
                          ['custom', 'Custom'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setDateRange(key);
                            if (key === 'custom') setShowCustomPicker(true);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            dateRange === key
                              ? 'bg-[#b5302d] text-white shadow-xs font-semibold'
                              : 'text-neutral-400 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => void fetchAdminData(true)}
                      disabled={refreshing}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181818] border border-white/10 hover:bg-white/[0.06] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#e05b57]' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* Custom Date Range Picker (conditionally shown) */}
                {dateRange === 'custom' && showCustomPicker && (
                  <div className="p-4 rounded-xl bg-[#181818] border border-white/10 flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-neutral-400" />
                      <span className="text-neutral-300 font-medium">Custom Range:</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="range-start" className="text-neutral-400">Start:</label>
                      <input
                        id="range-start"
                        type="date"
                        value={customStartDate}
                        onChange={(e) => setCustomStartDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-[#121212] border border-white/15 text-white outline-none focus:border-[#b5302d]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="range-end" className="text-neutral-400">End:</label>
                      <input
                        id="range-end"
                        type="date"
                        value={customEndDate}
                        onChange={(e) => setCustomEndDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-[#121212] border border-white/15 text-white outline-none focus:border-[#b5302d]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCustomPicker(false)}
                      className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/15 text-white font-medium cursor-pointer"
                    >
                      Apply Range
                    </button>
                  </div>
                )}

                {/* QUICK SYSTEM ALERTS BANNER */}
                {overview?.alerts && overview.alerts.length > 0 ? (
                  <div className="space-y-2">
                    {overview.alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                          alert.level === 'critical'
                            ? 'bg-red-950/40 border-red-500/40 text-red-100'
                            : alert.level === 'warning'
                            ? 'bg-amber-950/35 border-amber-500/35 text-amber-100'
                            : 'bg-blue-950/35 border-blue-500/35 text-blue-100'
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-2.5">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                              alert.level === 'critical'
                                ? 'text-red-400'
                                : alert.level === 'warning'
                                ? 'text-amber-400'
                                : 'text-blue-400'
                            }`}
                          />
                          <div>
                            <span className="font-bold mr-2">{alert.title}:</span>
                            <span className="text-neutral-300">{alert.message}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {alert.metric && (
                            <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-black/30 border border-white/10">
                              {alert.metric}
                            </span>
                          )}
                          {alert.actionTab && (
                            <button
                              type="button"
                              onClick={() => setActiveTab(alert.actionTab as AdminTab)}
                              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
                            >
                              Inspect →
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-2.5 rounded-xl bg-emerald-950/20 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-emerald-300">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="font-semibold">All conversion pipelines operational</span>
                      <span className="text-neutral-400 hidden sm:inline">· Zero critical alerts or storage warnings</span>
                    </div>
                    {overview?.engineHealth && (
                      <span className="font-mono text-[11px] text-emerald-400">
                        {overview.engineHealth.healthyCount}/{overview.engineHealth.totalEngines} Engines Active · {overview.engineHealth.totalSupportedFormats} Formats
                      </span>
                    )}
                  </div>
                )}

                {/* SUMMARY CARDS ROW (6 cards in 3x2 balanced grid) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Total Conversions */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Total Conversions</span>
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                        <Layers className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                        {dateRangeData.totalConversions.toLocaleString()}
                      </div>
                      <div className="mt-2 text-[11px] font-mono flex items-center gap-1.5">
                        {dateRangeData.totalChange ? (
                          <>
                            <span
                              className={`inline-flex items-center gap-0.5 font-semibold ${
                                dateRangeData.totalChange.pct >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {dateRangeData.totalChange.pct >= 0 ? (
                                <TrendingUp className="w-3 h-3" />
                              ) : (
                                <TrendingDown className="w-3 h-3" />
                              )}
                              {dateRangeData.totalChange.pct >= 0 ? '+' : ''}
                              {dateRangeData.totalChange.pct}%
                            </span>
                            <span className="text-neutral-500">vs prior period</span>
                          </>
                        ) : dateRangeData.totalConversions === 0 && (overview?.stats.filesConverted || 0) > 0 ? (
                          <span className="text-neutral-500">
                            All-time total: {(overview?.stats.filesConverted || 0).toLocaleString()} files
                          </span>
                        ) : (
                          <>
                            <span className="text-neutral-500">No prior period data</span>
                            <span className="text-neutral-500">vs prior period</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Successful Conversions */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Successful</span>
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400">
                          {dateRangeData.successfulConversions.toLocaleString()}
                        </span>
                        {dateRangeData.totalConversions > 0 && (
                          <span className="text-xs font-mono text-emerald-400/80">
                            ({Math.round((dateRangeData.successfulConversions / dateRangeData.totalConversions) * 100)}%)
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-[11px] font-mono flex items-center gap-1.5">
                        {dateRangeData.successChange ? (
                          <span
                            className={`inline-flex items-center gap-0.5 font-semibold ${
                              dateRangeData.successChange.pct >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {dateRangeData.successChange.pct >= 0 ? '+' : ''}
                            {dateRangeData.successChange.pct}%
                          </span>
                        ) : (
                          <span className="text-neutral-500">No prior period data</span>
                        )}
                        <span className="text-neutral-500">vs prior period</span>
                      </div>
                    </div>
                  </div>

                  {/* Failed Conversions */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Failed</span>
                      <div className="p-2 rounded-lg bg-red-500/10 text-red-400">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-red-400">
                          {dateRangeData.failedConversions.toLocaleString()}
                        </span>
                        {dateRangeData.totalConversions > 0 && (
                          <span className="text-xs font-mono text-red-400/80">
                            ({((dateRangeData.failedConversions / dateRangeData.totalConversions) * 100).toFixed(1)}%)
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-[11px] font-mono flex items-center gap-1.5">
                        {dateRangeData.failedChange ? (
                          <span
                            className={`inline-flex items-center gap-0.5 font-semibold ${
                              dateRangeData.failedChange.pct <= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {dateRangeData.failedChange.pct >= 0 ? '+' : ''}
                            {dateRangeData.failedChange.pct}%
                          </span>
                        ) : (
                          <span className="text-neutral-500">No prior period data</span>
                        )}
                        <span className="text-neutral-500">vs prior period</span>
                      </div>
                    </div>
                  </div>

                  {/* In Progress & Avg Conversion Time */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Avg Speed & In Progress</span>
                      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
                        <Clock className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                          {formatDuration(dateRangeData.avgDurationMs)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          <span className={`w-1.5 h-1.5 rounded-full ${dateRangeData.inProgressConversions > 0 ? 'bg-cyan-400 animate-ping' : 'bg-cyan-500/50'}`} />
                          {dateRangeData.inProgressConversions} active
                        </span>
                      </div>
                      <div className="mt-2 text-[11px] font-mono text-neutral-400">
                        average conversion duration
                      </div>
                    </div>
                  </div>

                  {/* Unique Users */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Unique Users</span>
                      <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                        <Users className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                        {dateRangeData.uniqueUsersCount > 0
                          ? dateRangeData.uniqueUsersCount
                          : overview?.counts.totalUsers || 0}
                      </div>
                      <div className="mt-2 text-[11px] font-mono text-neutral-400">
                        {dateRangeData.uniqueUsersCount > 0 ? 'active authenticated in range' : 'registered accounts'}
                      </div>
                    </div>
                  </div>

                  {/* Total Data Processed */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Data Processed</span>
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                        <HardDrive className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white truncate">
                        {dateRangeData.totalBytesProcessed > 0
                          ? formatBytes(dateRangeData.totalBytesProcessed)
                          : formatBytes(overview?.stats.bytesProcessed || 0)}
                      </div>
                      <div className="mt-2 text-[11px] font-mono text-neutral-400">
                        {dateRangeData.totalBytesProcessed > 0 ? 'in selected range' : 'all-time volume'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* TWO-COLUMN GRID: MOST-USED CONVERTERS + CONVERSION ACTIVITY */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* MOST-USED CONVERTERS */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h2 className="text-base font-bold text-white">Most Used Converters</h2>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Ranked by conversion count for {dateRangeData.label}
                          </p>
                        </div>
                        <span className="text-xs font-mono text-neutral-400 bg-white/[0.05] px-2.5 py-1 rounded-md border border-white/10">
                          {dateRangeData.rankedPairs.length} pairs active
                        </span>
                      </div>

                      {dateRangeData.rankedPairs.length === 0 ? (
                        <div className="py-12 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                          No conversion activity recorded in this period.
                        </div>
                      ) : (
                        <div className="space-y-3.5">
                          {dateRangeData.rankedPairs.slice(0, 6).map((item, idx) => {
                            const maxCount = Math.max(1, dateRangeData.rankedPairs[0].count);
                            const barWidth = Math.max(8, Math.round((item.count / maxCount) * 100));
                            return (
                              <div key={`${item.from}-${item.to}`} className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 text-[11px] font-mono font-bold text-neutral-500">
                                      #{idx + 1}
                                    </span>
                                    <span className="font-mono font-semibold text-white">
                                      {item.from} → {item.to}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 font-mono text-neutral-400 text-[11.5px]">
                                    <span className="font-semibold text-white">
                                      {item.count.toLocaleString()}
                                    </span>
                                    <span className="text-neutral-500">({item.share}%)</span>
                                  </div>
                                </div>
                                <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#b5302d] to-[#e05b57] transition-all duration-300"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-neutral-400">
                      <span>Full engine catalog: 99 formats</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="text-[#e05b57] hover:underline font-semibold cursor-pointer"
                      >
                        Detailed Analytics →
                      </button>
                    </div>
                  </div>

                  {/* CONVERSIONS OVER TIME */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h2 className="text-base font-bold text-white">Conversions Over Time</h2>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Daily activity trend showing successful vs. failed conversions
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewActivityAsTable((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/10 text-xs text-neutral-300 transition-colors cursor-pointer"
                        >
                          <TableIcon className="w-3.5 h-3.5" />
                          <span>{viewActivityAsTable ? 'Chart View' : 'Table View'}</span>
                        </button>
                      </div>

                      {viewActivityAsTable ? (
                        /* Accessible Table View */
                        <div className="max-h-[220px] overflow-y-auto rounded-lg border border-white/10">
                          <table className="w-full text-left text-xs font-mono">
                            <thead className="bg-white/[0.04] text-neutral-400 sticky top-0 border-b border-white/10">
                              <tr>
                                <th className="py-2 px-3">Date</th>
                                <th className="py-2 px-3">Successful</th>
                                <th className="py-2 px-3">Failed</th>
                                <th className="py-2 px-3 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05]">
                              {dateRangeData.dailyBuckets.map((b) => (
                                <tr key={b.dateKey} className="hover:bg-white/[0.02]">
                                  <td className="py-1.5 px-3 text-neutral-300">{b.label}</td>
                                  <td className="py-1.5 px-3 text-emerald-400">{b.success}</td>
                                  <td className="py-1.5 px-3 text-red-400">{b.failed}</td>
                                  <td className="py-1.5 px-3 text-right text-white font-bold">{b.total}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        /* Accessible Bar Chart */
                        <div className="space-y-3">
                          <div className="flex items-center gap-4 text-xs font-mono justify-end">
                            <span className="flex items-center gap-1.5 text-emerald-400">
                              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                              Successful
                            </span>
                            <span className="flex items-center gap-1.5 text-red-400">
                              <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                              Failed
                            </span>
                          </div>

                          <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-4 px-2 border-b border-white/10">
                            {dateRangeData.dailyBuckets.map((b) => {
                              const totalHeightPct = Math.min(100, Math.max(4, (b.total / dateRangeData.maxDailyTotal) * 100));
                              const successHeightPct = b.total > 0 ? (b.success / b.total) * totalHeightPct : 0;
                              const failedHeightPct = b.total > 0 ? (b.failed / b.total) * totalHeightPct : 0;
                              return (
                                <div
                                  key={b.dateKey}
                                  className="flex-1 flex flex-col justify-end items-center h-full group relative"
                                >
                                  {/* Tooltip */}
                                  <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col bg-neutral-900 border border-white/20 px-2.5 py-1.5 rounded-md shadow-xl text-[10px] font-mono text-white whitespace-nowrap z-20 pointer-events-none">
                                    <div className="font-bold">{b.fullDate}</div>
                                    <div className="text-emerald-400">{b.success} successful</div>
                                    <div className="text-red-400">{b.failed} failed</div>
                                    <div className="text-neutral-400">Total: {b.total}</div>
                                  </div>

                                  <div className="w-full max-w-[18px] h-full rounded-t-xs overflow-hidden flex flex-col justify-end">
                                    {b.failed > 0 && (
                                      <div
                                        className="w-full bg-red-500/80"
                                        style={{ height: `${failedHeightPct}%` }}
                                      />
                                    )}
                                    {b.success > 0 && (
                                      <div
                                        className="w-full bg-emerald-500"
                                        style={{ height: `${successHeightPct}%` }}
                                      />
                                    )}
                                    {b.total === 0 && (
                                      <div className="w-full h-1 bg-white/10 rounded-xs" />
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex justify-between text-[10px] font-mono text-neutral-500 px-1">
                            <span>{dateRangeData.dailyBuckets[0]?.label || ''}</span>
                            <span>{dateRangeData.dailyBuckets[Math.floor(dateRangeData.dailyBuckets.length / 2)]?.label || ''}</span>
                            <span>{dateRangeData.dailyBuckets[dateRangeData.dailyBuckets.length - 1]?.label || ''}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-neutral-400">
                      <span>{dateRange === 'today' ? 'Hourly bucket granularity (24h)' : 'Daily bucket granularity'}</span>
                      <span>Total: {dateRangeData.totalConversions} conversions</span>
                    </div>
                  </div>
                </div>

                {/* SECOND TWO-COLUMN GRID: FAILURE CAUSES + ENGINE HEALTH STATUS */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* TOP FAILURE CAUSES */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h2 className="text-base font-bold text-white">Top Failure Causes</h2>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Diagnosed conversion error groups for {dateRangeData.label}
                          </p>
                        </div>
                        <span className="text-xs font-mono text-neutral-400 bg-white/[0.05] px-2.5 py-1 rounded-md border border-white/10">
                          {dateRangeData.failedConversions} errors
                        </span>
                      </div>

                      {dateRangeData.errorCauses.length === 0 ? (
                        <div className="py-10 text-center text-xs text-emerald-400/80 border border-dashed border-emerald-500/20 bg-emerald-950/10 rounded-xl flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                          <span>Zero conversion failures recorded in {dateRangeData.label}.</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {dateRangeData.errorCauses.slice(0, 5).map((errItem) => (
                            <div
                              key={errItem.cause}
                              className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-red-300 truncate">{errItem.cause}</span>
                                <div className="flex items-center gap-2 font-mono shrink-0">
                                  <span className="font-bold text-white">{errItem.count}x</span>
                                  <span className="text-neutral-500">({errItem.percentage}%)</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                                <span>Pair: {errItem.samplePair}</span>
                                <span>Last: {formatDateTime(errItem.lastSeenAt)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-neutral-400">
                      <span>Error taxonomy categorization</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="text-[#e05b57] hover:underline font-semibold cursor-pointer"
                      >
                        Full Failure Breakdown →
                      </button>
                    </div>
                  </div>

                  {/* ENGINE HEALTH STATUS */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h2 className="text-base font-bold text-white">Engine Health & Formats</h2>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Live status of backend conversion engines ({overview?.engineHealth?.totalSupportedFormats || 99} formats)
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${
                            overview?.engineHealth?.overallStatus === 'operational'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          }`}
                        >
                          {overview?.engineHealth
                            ? `${overview.engineHealth.healthyCount}/${overview.engineHealth.totalEngines} Healthy`
                            : 'Checking...'}
                        </span>
                      </div>

                      {!overview?.engineHealth ? (
                        <div className="py-10 text-center text-xs text-neutral-500">
                          Engine health telemetry unavailable.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {overview.engineHealth.engines.map((eng) => (
                            <div
                              key={eng.id}
                              className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      eng.status === 'healthy'
                                        ? 'bg-emerald-400'
                                        : eng.status === 'degraded'
                                        ? 'bg-amber-400'
                                        : 'bg-red-500'
                                    }`}
                                  />
                                  <span className="text-xs font-semibold text-white truncate">{eng.name}</span>
                                </div>
                                <div className="text-[10px] font-mono text-neutral-500 mt-0.5 pl-4 truncate">
                                  {eng.supportedFormatsCount} formats · {eng.latencyMs}ms check
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                  eng.status === 'healthy'
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : 'bg-red-500/15 text-red-400'
                                }`}
                              >
                                {eng.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-neutral-400">
                      <span>Uptime: {formatUptime(overview?.uptimeSeconds || 0)}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="text-[#e05b57] hover:underline font-semibold cursor-pointer"
                      >
                        Engine Specs →
                      </button>
                    </div>
                  </div>
                </div>

                {/* RECENT OPERATIONS TABLE (Privacy-Safe: No Filenames or Contents) */}
                <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-white">Recent Operations</h2>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Latest conversion events (privacy-filtered: filenames and file contents hidden)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('jobs')}
                      className="text-xs text-[#e05b57] hover:underline font-semibold cursor-pointer"
                    >
                      View Active Retention Sandboxes ({activeJobs.length}) →
                    </button>
                  </div>

                  {(!overview || (overview.recentConversions.length === 0 && (overview.activeConversions?.length || 0) === 0)) ? (
                    <div className="py-12 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                      No conversions logged in the system yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Time</th>
                            <th className="py-3 px-4 font-semibold">Conversion Type</th>
                            <th className="py-3 px-4 font-semibold">Duration</th>
                            <th className="py-3 px-4 font-semibold">Size</th>
                            <th className="py-3 px-4 font-semibold">Engine</th>
                            <th className="py-3 px-4 font-semibold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {/* Live In-Progress Operations */}
                          {(overview?.activeConversions || []).map((act) => (
                            <tr key={act.id} className="bg-cyan-950/20">
                              <td className="py-3 px-4 text-cyan-300 whitespace-nowrap">
                                {formatDateTime(act.startedAt)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-bold text-[11px] bg-cyan-500/15 text-cyan-200">
                                  <span>{act.fromFormat}</span>
                                  <span>→</span>
                                  <span>{act.toFormat}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-cyan-300 whitespace-nowrap">
                                {formatDuration(Date.now() - act.startedAt)}
                              </td>
                              <td className="py-3 px-4 text-neutral-400 whitespace-nowrap">
                                {act.sizeBytes ? formatBytes(act.sizeBytes) : '—'}
                              </td>
                              <td className="py-3 px-4 text-neutral-400 whitespace-nowrap">pipeline</td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                                  In Progress
                                </span>
                              </td>
                            </tr>
                          ))}

                          {/* Completed / Failed Operations */}
                          {(overview?.recentConversions || []).slice(0, 10).map((item) => (
                            <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="py-3 px-4 text-neutral-400 whitespace-nowrap">
                                {formatDateTime(item.timestamp)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-bold text-[11px] bg-white/10 text-neutral-200">
                                  <span>{item.fromFormat}</span>
                                  <span>→</span>
                                  <span className="text-[#e05b57]">{item.toFormat}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-neutral-300 whitespace-nowrap">
                                {formatDuration(item.durationMs)}
                              </td>
                              <td className="py-3 px-4 text-neutral-400 whitespace-nowrap">
                                {formatBytes(item.sizeBytes)}
                              </td>
                              <td className="py-3 px-4 text-neutral-400 whitespace-nowrap">
                                {item.engineUsed}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {item.success ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Successful
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-400 border border-red-500/30"
                                    title={item.errorReason || item.error || 'Conversion failed'}
                                  >
                                    <AlertCircle className="w-3 h-3" />
                                    Failed
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: ANALYTICS */}
            {!loading && activeTab === 'analytics' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">Visitor, SEO &amp; Conversion Analytics</h1>
                    <p className="text-xs text-neutral-400 mt-1">
                      Google-compliant 1st-party visitor telemetry, search crawler activity, format rankings, and engine health
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#181818] border border-white/10">
                    {(
                      [
                        ['today', 'Today'],
                        ['7d', '7 Days'],
                        ['30d', '30 Days'],
                        ['90d', '90 Days'],
                      ] as const
                    ).map(([opt, lbl]) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDateRange(opt)}
                        className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                          dateRange === opt
                            ? 'bg-[#b5302d] text-white'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Google Policy Compliance Banner */}
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      <strong>Google-Compliant Privacy Telemetry:</strong> Daily rotating salt hash · Zero raw IPs stored · Zero device fingerprinting · DNT/GPC honored
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-400">
                    {visitorRangeData.privacyRespectCount} DNT/opt-outs honored
                  </span>
                </div>

                {/* Visitor KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-4 sm:p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400">
                      <span>Unique Visitors</span>
                      <Users className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
                      {visitorRangeData.uniqueVisitors.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono">
                      24h rotating anonymous sessions
                    </div>
                  </div>

                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-4 sm:p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400">
                      <span>Page Views</span>
                      <Eye className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
                      {visitorRangeData.totalPageViews.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono">
                      {visitorRangeData.pagesPerVisit} pages / visitor
                    </div>
                  </div>

                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-4 sm:p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400">
                      <span>Top Country / Region</span>
                      <Globe className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="text-2xl font-bold font-mono text-white mt-2 truncate">
                      {visitorRangeData.countries[0]
                        ? `${visitorRangeData.countries[0].code} (${visitorRangeData.countries[0].share}%)`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono truncate">
                      {visitorRangeData.countries[0]?.name || 'Awaiting public traffic'}
                    </div>
                  </div>

                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-4 sm:p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400">
                      <span>Search Bot Crawls</span>
                      <Bot className="w-4 h-4 text-purple-400" />
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
                      {visitorRangeData.crawlers.length.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono truncate">
                      {visitorRangeData.crawlerBots[0]
                        ? `Top: ${visitorRangeData.crawlerBots[0].name}`
                        : 'Googlebot / Bingbot ready'}
                    </div>
                  </div>
                </div>

                {/* Countries + Entry Pages ("Blad mnin dkhal & Landing Pages") */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-white">Visitors by Country / Region</h2>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Resolved strictly from visitor IP or edge geo headers (no raw IPs stored)
                        </p>
                      </div>
                      <Globe className="w-4 h-4 text-neutral-500" />
                    </div>
                    {visitorRangeData.countries.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                        No visitor country data recorded in {dateRangeData.label} yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {visitorRangeData.countries.slice(0, 8).map((c) => (
                          <div key={c.code} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-white px-1.5 py-0.5 rounded bg-white/[0.06]">
                                  {c.code}
                                </span>
                                <span className="text-neutral-200">{c.name}</span>
                                <span className="text-[10px] font-mono text-neutral-500">
                                  ({c.source === 'geo-header' ? 'Geo Header' : c.source === 'ip-lookup' ? 'IP GeoIP' : 'Local'})
                                </span>
                              </div>
                              <span className="font-mono text-neutral-300 tabular-nums">
                                {c.count} <span className="text-neutral-500">({c.share}%)</span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                              <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.max(4, c.share)}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-white">Top Entry Pages (Landing Paths)</h2>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          First route visited when entering the website
                        </p>
                      </div>
                      <Compass className="w-4 h-4 text-neutral-500" />
                    </div>
                    {visitorRangeData.entryPages.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                        No landing pages recorded in {dateRangeData.label} yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {visitorRangeData.entryPages.slice(0, 8).map((p) => (
                          <div key={p.name} className="flex items-center justify-between gap-3 py-1.5 px-3 rounded-lg bg-white/[0.03] border border-white/[0.05] text-xs font-mono">
                            <span className="text-white truncate">{p.name}</span>
                            <span className="text-neutral-300 shrink-0 tabular-nums">
                              {p.count} <span className="text-neutral-500">({p.share}%)</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Channels / Referrers + Browsers / OS / Devices */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-5">
                    <div>
                      <h2 className="text-base font-bold text-white">Traffic Channels &amp; Referrers</h2>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Acquisition breakdown across Organic Search, Direct, Social, Referral &amp; UTM
                      </p>
                    </div>

                    {visitorRangeData.channels.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                        No referral traffic recorded in {dateRangeData.label} yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">Channels</div>
                          {visitorRangeData.channels.map((ch) => (
                            <div key={ch.name} className="flex items-center justify-between text-xs py-1 border-b border-white/[0.05]">
                              <span className="text-neutral-200">{ch.name}</span>
                              <span className="font-mono text-emerald-400 tabular-nums">{ch.count} ({ch.share}%)</span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-2">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">Top Referrer Domains</div>
                          {visitorRangeData.referrers.slice(0, 6).map((ref) => (
                            <div key={ref.name} className="flex items-center justify-between text-xs py-1 border-b border-white/[0.05]">
                              <span className="font-mono text-neutral-200 truncate">{ref.name}</span>
                              <span className="font-mono text-neutral-400 tabular-nums">{ref.count} ({ref.share}%)</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-white">Browsers, OS, Devices &amp; Languages</h2>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Standard HTTP User-Agent &amp; Accept-Language telemetry
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-neutral-500">
                        <Monitor className="w-4 h-4" />
                        <Smartphone className="w-4 h-4" />
                      </div>
                    </div>

                    {visitorRangeData.browsers.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                        No browser telemetry recorded in {dateRangeData.label} yet.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">Browsers</div>
                          {visitorRangeData.browsers.slice(0, 5).map((b) => (
                            <div key={b.name} className="flex justify-between gap-1 text-neutral-200">
                              <span className="truncate">{b.name}</span>
                              <span className="font-mono text-neutral-400">{b.share}%</span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">OS</div>
                          {visitorRangeData.operatingSystems.slice(0, 5).map((o) => (
                            <div key={o.name} className="flex justify-between gap-1 text-neutral-200">
                              <span className="truncate">{o.name}</span>
                              <span className="font-mono text-neutral-400">{o.share}%</span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">Devices</div>
                          {visitorRangeData.devices.map((d) => (
                            <div key={d.name} className="flex justify-between gap-1 text-neutral-200">
                              <span className="truncate">{d.name}</span>
                              <span className="font-mono text-neutral-400">{d.share}%</span>
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono uppercase text-neutral-400">Languages</div>
                          {visitorRangeData.languages.slice(0, 5).map((l) => (
                            <div key={l.name} className="flex justify-between gap-1 text-neutral-200">
                              <span className="font-mono uppercase truncate">{l.name}</span>
                              <span className="font-mono text-neutral-400">{l.share}%</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Search Keywords + SEO & Sandbox-Exit Readiness */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-white">Search Keywords &amp; Landing Intent</h2>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Captured UTM/referrer queries, catalog searches &amp; converter route intent
                        </p>
                      </div>
                      <Search className="w-4 h-4 text-neutral-500" />
                    </div>

                    <div className="p-3 rounded-lg bg-amber-500/[0.07] border border-amber-500/20 text-[11px] text-amber-200/90 leading-relaxed">
                      <strong>Google Privacy Note:</strong> Google Search encrypts organic <code className="font-mono">q=</code> queries over HTTPS, so external search engines withhold raw keywords unless passed via <code className="font-mono">utm_term</code> or on-site search. We pair explicit queries with exact Converter Landing Intent below and recommend connecting Google Search Console for full SERP query impressions.
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="text-[11px] font-mono uppercase text-neutral-400">
                          Captured Keywords ({visitorRangeData.explicitKeywords.length})
                        </div>
                        {visitorRangeData.explicitKeywords.length === 0 ? (
                          <div className="text-xs text-neutral-500 py-3">
                            No explicit search or UTM keywords captured yet.
                          </div>
                        ) : (
                          visitorRangeData.explicitKeywords.slice(0, 6).map((k) => (
                            <div key={k.query} className="flex items-center justify-between text-xs py-1 px-2.5 rounded bg-white/[0.03]">
                              <span className="font-mono text-white truncate">{k.query}</span>
                              <span className="font-mono text-[10px] text-emerald-400 shrink-0 ml-2">
                                {k.count}x · {k.source}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-mono uppercase text-neutral-400">
                          Landing Intent ({visitorRangeData.landingIntents.length})
                        </div>
                        {visitorRangeData.landingIntents.length === 0 ? (
                          <div className="text-xs text-neutral-500 py-3">
                            No converter route intent hits yet.
                          </div>
                        ) : (
                          visitorRangeData.landingIntents.slice(0, 6).map((intent) => (
                            <div key={intent.name} className="flex items-center justify-between text-xs py-1 px-2.5 rounded bg-white/[0.03]">
                              <span className="font-mono text-neutral-200 truncate">{intent.name}</span>
                              <span className="font-mono text-neutral-400 shrink-0 ml-2">{intent.count}x</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Google SEO & Sandbox-Exit Readiness */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-white">Google SEO &amp; Indexing Readiness</h2>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Technical signals for fast Google indexing, E-E-A-T trust, and Sandbox exit
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold whitespace-nowrap shrink-0 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        {overview?.seoAudit?.indexedUrlCount?.toLocaleString() || '2,000+'} Sitemap URLs
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {[
                        ['Google Site Verification', Boolean(overview?.seoAudit?.hasGoogleVerification)],
                        ['Sitemap XML & Robots.txt', Boolean(overview?.seoAudit?.hasSitemapXml && overview?.seoAudit?.hasRobotsTxt)],
                        ['Visible Semantic SSR HTML', true],
                        ['Schema.org Rich Snippets', true],
                        ['OG Social Share Image (1200×630)', Boolean(overview?.seoAudit?.hasOgImage)],
                        ['6 Legal & E-E-A-T Pages', (overview?.seoAudit?.legalPagesCount || 0) >= 6],
                        ['Security & Canonical Headers', true],
                        ['Zero Spyware / Fingerprinting', Boolean(overview?.seoAudit?.googlePolicyCompliant)],
                      ].map(([label, ok]) => (
                        <div key={String(label)} className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                          <span className="text-neutral-200">{label}</span>
                          <span className={`font-mono text-[10px] font-bold uppercase ${ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {ok ? 'Pass' : 'Check'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[11px] text-neutral-400">
                          Crawlers logged: <strong className="text-white">{visitorRangeData.crawlers.length}</strong>{' '}
                          {visitorRangeData.crawlers[0]
                            ? `(Last: ${visitorRangeData.crawlers[0].botName} on ${visitorRangeData.crawlers[0].path})`
                            : '(Welcoming Googlebot, Bingbot, GPTBot, ClaudeBot & PerplexityBot)'}
                        </div>
                        <button
                          type="button"
                          onClick={handlePushCrawlers}
                          disabled={pushingCrawlers}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e05b57] hover:bg-[#cf4c48] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Zap className={`w-3.5 h-3.5 ${pushingCrawlers ? 'animate-pulse' : ''}`} />
                          <span>{pushingCrawlers ? 'Pushing URLs...' : 'Push Crawlers & IndexNow Now'}</span>
                        </button>
                      </div>

                      {crawlerPushResult && (
                        <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.07] space-y-2.5 overflow-hidden">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-neutral-300 break-all">
                              Last Push: <strong className="text-white">{crawlerPushResult.urlsSubmitted}</strong> priority URLs ({crawlerPushResult.origin})
                            </span>
                            <span className="font-mono text-neutral-500 shrink-0">
                              {new Date(crawlerPushResult.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {crawlerPushResult.results.map((res) => (
                              <div
                                key={res.engine}
                                className="p-2.5 rounded bg-black/30 border border-white/[0.06] flex flex-col gap-1 min-w-0 overflow-hidden"
                              >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <span className="text-[11px] font-semibold text-neutral-200 truncate">{res.engine}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
                                      res.ok
                                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                        : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                    }`}
                                  >
                                    {res.status > 0 ? `HTTP ${res.status}` : 'Local / Blocked'}
                                  </span>
                                </div>
                                <span className="text-[11px] text-neutral-400 leading-snug break-words">{res.message}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-mono">
                        <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-neutral-300 hover:text-white hover:underline inline-flex items-center gap-1">
                          <span>/robots.txt</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-[#e05b57] hover:underline inline-flex items-center gap-1">
                          <span>/sitemap.xml</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a href="/llms.txt" target="_blank" rel="noreferrer" className="text-neutral-300 hover:text-white hover:underline inline-flex items-center gap-1">
                          <span>/llms.txt</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a href="/llms-full.txt" target="_blank" rel="noreferrer" className="text-neutral-300 hover:text-white hover:underline inline-flex items-center gap-1">
                          <span>/llms-full.txt</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <a href="/feed.xml" target="_blank" rel="noreferrer" className="text-neutral-300 hover:text-white hover:underline inline-flex items-center gap-1">
                          <span>/feed.xml</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        {overview?.seoAudit?.indexNowKeyUrl && (
                          <a href={overview.seoAudit.indexNowKeyUrl} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline inline-flex items-center gap-1">
                            <span>IndexNow Key</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>

                      <p className="text-[11px] text-neutral-500 leading-relaxed">
                        IndexNow notifies Bing, DuckDuckGo, Yandex, and Copilot/ChatGPT Search immediately on a public domain. For Google Search, submit <code className="text-neutral-300">/sitemap.xml</code> once inside Google Search Console (verification meta tag is already active; Google deprecated unauthenticated sitemap pings).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recent Visitor Sessions (Privacy-Filtered) */}
                <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-white">Recent Visitor Sessions (Privacy-Filtered)</h2>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Country, entry path, browser/OS/device, referral, and keyword/intent — zero raw IPs or PII
                      </p>
                    </div>
                    <span className="text-xs font-mono text-neutral-400">
                      Showing {visitorRangeData.recentVisits.length} latest visits
                    </span>
                  </div>

                  {visitorRangeData.recentVisits.length === 0 ? (
                    <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                      No public visitor sessions recorded yet in {dateRangeData.label}.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                          <tr>
                            <th className="py-2.5 px-3">Time</th>
                            <th className="py-2.5 px-3">Country</th>
                            <th className="py-2.5 px-3">Entry → Path</th>
                            <th className="py-2.5 px-3">Browser · OS · Device</th>
                            <th className="py-2.5 px-3">Channel / Referrer</th>
                            <th className="py-2.5 px-3 text-right">Keyword / Intent</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {visitorRangeData.recentVisits.map((v) => (
                            <tr key={v.id} className="hover:bg-white/[0.02]">
                              <td className="py-2 px-3 text-neutral-400 whitespace-nowrap">{formatDateTime(v.timestamp)}</td>
                              <td className="py-2 px-3 text-white whitespace-nowrap">
                                {v.countryCode} <span className="text-neutral-500 text-[10px]">({v.language})</span>
                              </td>
                              <td className="py-2 px-3 text-neutral-200 truncate max-w-[200px]">
                                {v.entryPath === v.path ? v.path : `${v.entryPath} → ${v.path}`}
                              </td>
                              <td className="py-2 px-3 text-neutral-300 whitespace-nowrap">
                                {v.browser} · {v.os} · {v.deviceType}
                              </td>
                              <td className="py-2 px-3 text-neutral-300 whitespace-nowrap">
                                <span className="text-emerald-400">{v.channel}</span>
                                <span className="text-neutral-500"> · {v.referrerDomain}</span>
                              </td>
                              <td className="py-2 px-3 text-right text-amber-300 truncate max-w-[180px]">
                                {v.keyword || v.landingIntent || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/[0.08]">
                  <h2 className="font-display text-lg font-bold text-white">Conversion &amp; Engine Analytics</h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Top Pairs Ranking */}
                  <div className="lg:col-span-2 bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-white">Format Pair Volume & Success Rate</h2>
                    {dateRangeData.rankedPairs.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                        No conversion data available for {dateRangeData.label}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-white/10">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                            <tr>
                              <th className="py-2.5 px-3">Rank</th>
                              <th className="py-2.5 px-3">Format Pair</th>
                              <th className="py-2.5 px-3">Conversions</th>
                              <th className="py-2.5 px-3">Share %</th>
                              <th className="py-2.5 px-3">Success</th>
                              <th className="py-2.5 px-3 text-right">Data Volume</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {dateRangeData.rankedPairs.map((p, idx) => (
                              <tr key={`${p.from}-${p.to}`} className="hover:bg-white/[0.02]">
                                <td className="py-2.5 px-3 text-neutral-500">#{idx + 1}</td>
                                <td className="py-2.5 px-3 font-bold text-white">
                                  {p.from} → {p.to}
                                </td>
                                <td className="py-2.5 px-3 text-emerald-400">{p.count.toLocaleString()}</td>
                                <td className="py-2.5 px-3 text-neutral-300">{p.share}%</td>
                                <td className="py-2.5 px-3 text-neutral-300">{p.successRate}%</td>
                                <td className="py-2.5 px-3 text-right text-neutral-400">{formatBytes(p.bytes)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Engine Catalog Summary */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-white">Engine Specifications</h2>
                    <div className="space-y-3 text-xs font-mono">
                      <div className="p-3 rounded-lg bg-white/[0.04] flex justify-between">
                        <span className="text-neutral-400">Total Formats:</span>
                        <span className="text-white font-bold">
                          {overview?.catalog.totalCatalogedFormats || ADMIN_CATALOG_FALLBACK.totalCatalogedFormats}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white/[0.04] flex justify-between">
                        <span className="text-neutral-400">Source Engines:</span>
                        <span className="text-white font-bold">
                          {overview?.catalog.convertibleSourceFormatsCount || ADMIN_CATALOG_FALLBACK.convertibleSourceFormatsCount}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white/[0.04] flex justify-between">
                        <span className="text-neutral-400">Total Conversion Pairs:</span>
                        <span className="text-white font-bold">
                          {overview?.catalog.totalDeclaredPairs || ADMIN_CATALOG_FALLBACK.totalDeclaredPairs}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-white/[0.04] flex justify-between">
                        <span className="text-neutral-400">Avg Duration:</span>
                        <span className="text-cyan-400 font-bold">{formatDuration(dateRangeData.avgDurationMs)}</span>
                      </div>
                      <div className="p-3 rounded-lg bg-white/[0.04] flex justify-between">
                        <span className="text-neutral-400">Uptime:</span>
                        <span className="text-emerald-400 font-bold">{formatUptime(overview?.uptimeSeconds || 0)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Failure Causes & Detailed Engine Health */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Detailed Error Causes */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-white">Failure Causes & Diagnostics</h2>
                    {dateRangeData.errorCauses.length === 0 ? (
                      <div className="py-10 text-center text-xs text-emerald-400/80 border border-dashed border-emerald-500/20 rounded-xl">
                        No errors detected in {dateRangeData.label}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-white/10">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                            <tr>
                              <th className="py-2.5 px-3">Cause</th>
                              <th className="py-2.5 px-3">Count</th>
                              <th className="py-2.5 px-3">Share</th>
                              <th className="py-2.5 px-3 text-right">Sample Pair</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {dateRangeData.errorCauses.map((err) => (
                              <tr key={err.cause} className="hover:bg-white/[0.02]">
                                <td className="py-2.5 px-3 text-red-300 font-sans font-medium">{err.cause}</td>
                                <td className="py-2.5 px-3 text-white font-bold">{err.count}</td>
                                <td className="py-2.5 px-3 text-neutral-400">{err.percentage}%</td>
                                <td className="py-2.5 px-3 text-right text-neutral-300">{err.samplePair}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Detailed Engine Health */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-white">Backend Engine Diagnostics</h2>
                    <div className="space-y-3">
                      {(overview?.engineHealth?.engines || []).map((eng) => (
                        <div
                          key={eng.id}
                          className="p-3.5 rounded-lg bg-white/[0.03] border border-white/[0.08] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Cpu className="w-4 h-4 text-[#e05b57]" />
                              <span className="text-xs font-bold text-white">{eng.name}</span>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded ${
                                eng.status === 'healthy'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-red-500/20 text-red-400'
                              }`}
                            >
                              {eng.status} · {eng.latencyMs}ms
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-400">{eng.description}</div>
                          <div className="text-[10px] font-mono text-neutral-500 flex flex-wrap gap-1.5 pt-1">
                            <span>{eng.versionOrInfo}</span>
                            <span>·</span>
                            <span>{eng.sampleFormats.join(', ')}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* User Conversion Quality Feedback */}
                <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                      <h2 className="text-base font-bold text-white">Conversion Quality Feedback</h2>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="text-amber-400 font-bold">
                        {overview?.feedbackSummary?.averageRating
                          ? `${overview.feedbackSummary.averageRating.toFixed(2)} / 5.0`
                          : 'No ratings yet'}
                      </span>
                      <span className="text-neutral-400">
                        ({overview?.feedbackSummary?.totalCount || 0} submissions)
                      </span>
                    </div>
                  </div>

                  {!overview?.feedbackSummary || overview.feedbackSummary.totalCount === 0 ? (
                    <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-xl">
                      User 5-star ratings and optional quality comments from finished conversions will appear here.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                      <div className="space-y-2">
                        {[5, 4, 3, 2, 1].map((star) => {
                          const count = overview.feedbackSummary?.distribution[star as 1 | 2 | 3 | 4 | 5] || 0;
                          const pct =
                            overview.feedbackSummary && overview.feedbackSummary.totalCount > 0
                              ? Math.round((count / overview.feedbackSummary.totalCount) * 100)
                              : 0;
                          return (
                            <div key={star} className="flex items-center gap-2 text-xs font-mono">
                              <span className="w-8 text-neutral-300">{star}★</span>
                              <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
                                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="w-10 text-right text-neutral-400">{count}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="lg:col-span-2 space-y-2 max-h-56 overflow-y-auto pr-1">
                        {overview.feedbackSummary.recent.slice(0, 10).map((fb) => (
                          <div
                            key={fb.id}
                            className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.08] flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-amber-400">{fb.rating}/5 ★</span>
                                <span className="font-mono text-neutral-300">
                                  {fb.fromFormat} → {fb.toFormat}
                                </span>
                                <span className="text-neutral-500 text-[11px]">{fb.engineUsed}</span>
                              </div>
                              <span className="text-[11px] text-neutral-500">
                                {new Date(fb.createdAt).toLocaleString()}
                              </span>
                            </div>
                            {fb.comment && (
                              <p className="text-xs text-neutral-300 leading-relaxed">{fb.comment}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: ADS */}
            {!loading && activeTab === 'ads' && (
              <div className="space-y-6 max-w-3xl">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Ads & Monetization</h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Manage real ad slot placements, AdSense client configuration, and custom script tags.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveAds}
                  className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-6"
                >
                  {/* Master Switch */}
                  <div className="flex items-center justify-between p-4 rounded-xl bg-white/[0.04] border border-white/10">
                    <div>
                      <div className="text-sm font-bold text-white">Master Ads Toggle</div>
                      <div className="text-xs text-neutral-400 mt-0.5">
                        Controls whether ad placements are rendered across public converter pages.
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adsEnabled}
                        onChange={(e) => setAdsEnabled(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-neutral-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#b5302d]" />
                    </label>
                  </div>

                  {/* AdSense Client ID */}
                  <div>
                    <label htmlFor="adsense-client" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Google AdSense Client ID (ca-pub)
                    </label>
                    <input
                      id="adsense-client"
                      type="text"
                      value={adsenseClient}
                      onChange={(e) => setAdsenseClient(e.target.value)}
                      placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#121212] border border-white/15 text-xs font-mono text-white outline-none focus:border-[#b5302d]"
                    />
                  </div>

                  {/* Placements */}
                  <div className="space-y-4 pt-2 border-t border-white/10">
                    <h3 className="text-xs font-bold font-mono uppercase text-neutral-400 tracking-wider">
                      Ad Slot Placements
                    </h3>

                    {/* Header Ad */}
                    <div className="p-4 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">1. Header Banner Slot</span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${headerAdHtml.trim() ? 'bg-emerald-500/20 text-emerald-400' : 'bg-neutral-800 text-neutral-500'}`}>
                          {headerAdHtml.trim() ? 'Configured' : 'Empty'}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={headerAdHtml}
                        onChange={(e) => setHeaderAdHtml(e.target.value)}
                        placeholder="<ins class='adsbygoogle' ...></ins>"
                        className="w-full px-3 py-2 rounded bg-[#121212] border border-white/15 text-xs font-mono text-white outline-none focus:border-[#b5302d]"
                      />
                    </div>

                    {/* Footer Ad */}
                    <div className="p-4 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">2. Footer Banner Slot</span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${footerAdHtml.trim() ? 'bg-emerald-500/20 text-emerald-400' : 'bg-neutral-800 text-neutral-500'}`}>
                          {footerAdHtml.trim() ? 'Configured' : 'Empty'}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={footerAdHtml}
                        onChange={(e) => setFooterAdHtml(e.target.value)}
                        placeholder="<ins class='adsbygoogle' ...></ins>"
                        className="w-full px-3 py-2 rounded bg-[#121212] border border-white/15 text-xs font-mono text-white outline-none focus:border-[#b5302d]"
                      />
                    </div>

                    {/* Sidebar Ad */}
                    <div className="p-4 rounded-lg bg-white/[0.03] border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">3. Sidebar Slot</span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${sidebarAdHtml.trim() ? 'bg-emerald-500/20 text-emerald-400' : 'bg-neutral-800 text-neutral-500'}`}>
                          {sidebarAdHtml.trim() ? 'Configured' : 'Empty'}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={sidebarAdHtml}
                        onChange={(e) => setSidebarAdHtml(e.target.value)}
                        placeholder="<div>Custom ad script or banner code</div>"
                        className="w-full px-3 py-2 rounded bg-[#121212] border border-white/15 text-xs font-mono text-white outline-none focus:border-[#b5302d]"
                      />
                    </div>
                  </div>

                  {/* 1st-Party Ad Performance Metrics */}
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                          Live Ad Performance (1st-Party Telemetry)
                        </h3>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          Measured directly via /api/ads/event across active public placements
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        Tracking Active
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-lg bg-[#121212] border border-white/10">
                        <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5 text-blue-400" />
                          <span>Impressions</span>
                        </div>
                        <div className="text-lg font-bold font-mono text-white mt-1">
                          {(overview?.adMetrics?.totalImpressions || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#121212] border border-white/10">
                        <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                          <MousePointer className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Clicks</span>
                        </div>
                        <div className="text-lg font-bold font-mono text-white mt-1">
                          {(overview?.adMetrics?.totalClicks || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#121212] border border-white/10">
                        <div className="text-[11px] text-neutral-400">Overall CTR</div>
                        <div className="text-lg font-bold font-mono text-amber-400 mt-1">
                          {(overview?.adMetrics?.overallCtr || 0).toFixed(2)}%
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#121212] border border-white/10">
                        <div className="text-[11px] text-neutral-400 flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Est. Revenue</span>
                        </div>
                        <div className="text-lg font-bold font-mono text-emerald-400 mt-1">
                          ${(overview?.adMetrics?.estimatedEarningsUsd || 0).toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {/* Per-Slot Breakdown */}
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                          <tr>
                            <th className="py-2 px-3">Slot</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Impressions</th>
                            <th className="py-2 px-3">Clicks</th>
                            <th className="py-2 px-3 text-right">CTR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {(
                            [
                              ['Header Banner', Boolean(headerAdHtml.trim()), overview?.adMetrics?.bySlot.header],
                              ['Footer Banner', Boolean(footerAdHtml.trim()), overview?.adMetrics?.bySlot.footer],
                              ['Sidebar Slot', Boolean(sidebarAdHtml.trim()), overview?.adMetrics?.bySlot.sidebar],
                            ] as const
                          ).map(([slotLabel, hasCode, m]) => (
                            <tr key={slotLabel}>
                              <td className="py-2 px-3 text-white font-sans font-medium">{slotLabel}</td>
                              <td className="py-2 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    adsEnabled && hasCode
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : 'bg-neutral-800 text-neutral-500'
                                  }`}
                                >
                                  {adsEnabled && hasCode ? 'Live' : hasCode ? 'Paused' : 'Empty'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-neutral-300">{(m?.impressions || 0).toLocaleString()}</td>
                              <td className="py-2 px-3 text-neutral-300">{(m?.clicks || 0).toLocaleString()}</td>
                              <td className="py-2 px-3 text-right text-amber-400">{(m?.ctr || 0).toFixed(2)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingAds}
                      className="px-5 py-2.5 rounded-lg bg-[#b5302d] hover:bg-[#9b2724] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingAds ? 'Saving Settings...' : 'Save Ad Settings'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB: USERS */}
            {!loading && activeTab === 'users' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">Users & Roles</h1>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Inspect user accounts, manage administrator grants, and enforce suspensions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFirestoreSection((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-[#e05b57]" />
                    <span>{showFirestoreSection ? 'Hide Firestore Directory' : 'View Firestore Directory'}</span>
                  </button>
                </div>

                {/* Search & Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[240px] max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search accounts by email, username, or ID..."
                      className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg bg-[#181818] border border-white/15 text-white outline-none focus:border-[#b5302d]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(
                      [
                        ['all', `All (${users.length})`],
                        ['admins', `Admins (${users.filter((u) => u.role === 'admin').length})`],
                        ['suspended', `Suspended (${users.filter((u) => u.disabled).length})`],
                        ['unverified', `Unverified (${users.filter((u) => !u.emailVerified).length})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUserFilter(key)}
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                          userFilter === key
                            ? 'bg-[#b5302d] text-white font-bold'
                            : 'bg-[#181818] border border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Users Table */}
                <div className="bg-[#181818] border border-white/[0.08] rounded-xl overflow-hidden">
                  {filteredUsers.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-500">
                      No user accounts match your filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10 font-medium">
                          <tr>
                            <th className="py-3 px-4">Account</th>
                            <th className="py-3 px-3">Status</th>
                            <th className="py-3 px-3">Role</th>
                            <th className="py-3 px-3">Usage</th>
                            <th className="py-3 px-3">API Key</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {filteredUsers.map((u) => {
                            const busy = busyUserId === u.id;
                            return (
                              <tr key={u.id} className="hover:bg-white/[0.02]">
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-white">{u.email}</div>
                                  <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                                    {u.username} · Joined {formatDateTime(u.createdAt)}
                                  </div>
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px]">
                                  <div className={u.disabled ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                                    {u.disabled ? 'Suspended' : 'Active'}
                                  </div>
                                  <div className="text-neutral-500">
                                    {u.emailVerified ? 'Verified' : 'Pending'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${u.role === 'admin' ? 'bg-[#b5302d]/20 text-[#e05b57] border border-[#b5302d]/30' : 'bg-white/10 text-neutral-300'}`}>
                                    {u.isPrimaryAdmin ? 'Primary Admin' : u.role === 'admin' ? 'Admin' : 'User'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-neutral-400">
                                  <div>{u.successfulConversions} ok / {u.failedConversions} err</div>
                                  <div>{formatBytes(u.bytesConverted)}</div>
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-neutral-500">
                                  {u.apiKeyPreview}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {!u.emailVerified && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handlePatchUser(u.id, { emailVerified: true }, `Verified email for ${u.email}`)}
                                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-neutral-200 cursor-pointer disabled:opacity-50"
                                      >
                                        Verify
                                      </button>
                                    )}
                                    {!u.isPrimaryAdmin && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handlePatchUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' }, u.role === 'admin' ? `Demoted ${u.email}` : `Promoted ${u.email}`)}
                                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-neutral-200 cursor-pointer disabled:opacity-50"
                                        >
                                          {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handlePatchUser(u.id, { disabled: !u.disabled }, u.disabled ? `Activated ${u.email}` : `Suspended ${u.email}`)}
                                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-neutral-200 cursor-pointer disabled:opacity-50"
                                        >
                                          {u.disabled ? 'Unsuspend' : 'Suspend'}
                                        </button>
                                        {confirmDeleteUserId === u.id ? (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void handleDeleteUser(u.id)}
                                            className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                          >
                                            Confirm Delete
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteUserId(u.id)}
                                            className="p-1 rounded text-neutral-500 hover:text-red-400 cursor-pointer"
                                            title="Delete Account"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Firestore Directory (Sub-section) */}
                {showFirestoreSection && (
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-white">Live Firestore Users Directory</h2>
                        <p className="text-xs text-neutral-400">Authenticated via Firebase RBAC security rules</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadFirestoreDirectory()}
                        disabled={fsLoading}
                        className="px-3 py-1.5 rounded bg-white/10 text-xs font-medium text-white hover:bg-white/15 cursor-pointer disabled:opacity-50"
                      >
                        {fsLoading ? 'Syncing...' : 'Reload Firestore'}
                      </button>
                    </div>

                    {fsError && (
                      <div className="p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-xs text-red-300">
                        {fsError}
                      </div>
                    )}

                    {fsUsers.length === 0 ? (
                      <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-lg">
                        {fsLoading ? 'Fetching Firestore records...' : 'No external Firestore records found or not logged in with Firebase Auth.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded border border-white/10">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10">
                            <tr>
                              <th className="py-2 px-3">Email</th>
                              <th className="py-2 px-3">UID</th>
                              <th className="py-2 px-3">Firestore Admin</th>
                              <th className="py-2 px-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {fsUsers.map((fu) => {
                              const isPrimary = fu.email.toLowerCase() === 'tikfyp60@gmail.com';
                              const isFsAdmin = isPrimary || fsAdminUidSet.has(fu.uid);
                              return (
                                <tr key={fu.uid}>
                                  <td className="py-2 px-3 text-white font-sans">{fu.email}</td>
                                  <td className="py-2 px-3 text-neutral-500">{fu.uid}</td>
                                  <td className="py-2 px-3">
                                    <span className={isFsAdmin ? 'text-red-400 font-bold' : 'text-neutral-500'}>
                                      {isFsAdmin ? 'Admin' : 'User'}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {!isPrimary && (
                                      <button
                                        type="button"
                                        disabled={fsBusyUid === fu.uid}
                                        onClick={() =>
                                          isFsAdmin
                                            ? void handleRevokeFsAdmin(fu.uid, fu.email)
                                            : void handleGrantFsAdmin(fu.uid, fu.email)
                                        }
                                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[11px] text-white cursor-pointer"
                                      >
                                        {isFsAdmin ? 'Revoke' : 'Grant'}
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB: JOBS & QUEUE */}
            {!loading && activeTab === 'jobs' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">Jobs & Sandbox Queue</h1>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Temporary file retention sandboxes stored in server disk memory
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {confirmPurge ? (
                      <div className="flex items-center gap-2 bg-red-950/60 border border-red-500/40 p-1.5 rounded-lg">
                        <span className="text-xs font-bold text-red-200">Confirm purge {confirmPurge}?</span>
                        <button
                          type="button"
                          disabled={purgingJobs}
                          onClick={() => void handlePurgeJobs(confirmPurge)}
                          className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Yes, Purge
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPurge(null)}
                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-xs text-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmPurge('expired')}
                          className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/10 text-xs text-neutral-200 font-medium cursor-pointer"
                        >
                          Purge Expired
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPurge('all')}
                          className="px-3 py-1.5 rounded-lg bg-red-600/20 border border-red-500/30 hover:bg-red-600/30 text-xs text-red-300 font-semibold cursor-pointer"
                        >
                          Purge All Sandbox
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-[#181818] border border-white/[0.08] rounded-xl overflow-hidden">
                  {activeJobs.length === 0 ? (
                    <div className="py-16 text-center text-xs text-neutral-500">
                      No active jobs in retention sandbox currently.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-white/[0.04] text-neutral-400 border-b border-white/10 font-semibold">
                          <tr>
                            <th className="py-3 px-4">Job ID</th>
                            <th className="py-3 px-4">Files</th>
                            <th className="py-3 px-4">Pair</th>
                            <th className="py-3 px-4">Engine</th>
                            <th className="py-3 px-4">Size</th>
                            <th className="py-3 px-4">Expires In</th>
                            <th className="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {activeJobs.map((j) => {
                            const remainingSec = Math.max(0, Math.round((j.expiresAt - Date.now()) / 1000));
                            return (
                              <tr key={j.id} className="hover:bg-white/[0.02]">
                                <td className="py-3 px-4 text-neutral-500">{j.id.slice(0, 8)}...</td>
                                <td className="py-3 px-4 font-sans text-white max-w-[180px] truncate">
                                  {j.inputFilename}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="font-bold text-[#e05b57]">{j.inputFormat} → {j.outputFormat}</span>
                                </td>
                                <td className="py-3 px-4 text-neutral-400">{j.engineUsed}</td>
                                <td className="py-3 px-4 text-neutral-400">{formatBytes(j.sizeBytes)}</td>
                                <td className="py-3 px-4">
                                  <span className={remainingSec > 60 ? 'text-neutral-300' : 'text-red-400 font-bold'}>
                                    {Math.floor(remainingSec / 60)}m {remainingSec % 60}s
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteJob(j.id)}
                                    className="p-1 rounded text-neutral-500 hover:text-red-400 cursor-pointer"
                                    title="Delete sandbox immediately"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: SETTINGS */}
            {!loading && activeTab === 'settings' && (
              <div className="space-y-6 max-w-2xl">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Platform Settings</h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Configure operational limits, public maintenance state, and private credentials.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveSettings}
                  className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-6"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="settings-upload" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Max Upload Limit (MB)
                      </label>
                      <input
                        id="settings-upload"
                        type="number"
                        min={1}
                        max={500}
                        value={maxUploadMb}
                        onChange={(e) => setMaxUploadMb(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#121212] border border-white/15 text-sm font-mono text-white outline-none focus:border-[#b5302d]"
                      />
                      <p className="text-[11px] text-neutral-500 mt-1">Enforced across file uploads and URL captures (1–500 MB).</p>
                    </div>

                    <div>
                      <label htmlFor="settings-retention" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Retention Sandbox TTL (Minutes)
                      </label>
                      <input
                        id="settings-retention"
                        type="number"
                        min={1}
                        max={120}
                        value={retentionMinutes}
                        onChange={(e) => setRetentionMinutes(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#121212] border border-white/15 text-sm font-mono text-white outline-none focus:border-[#b5302d]"
                      />
                      <p className="text-[11px] text-neutral-500 mt-1">Minutes before output sandbox directories are automatically purged.</p>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="settings-banner" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Public Announcement Banner (optional)
                    </label>
                    <input
                      id="settings-banner"
                      type="text"
                      maxLength={160}
                      value={announcementBanner}
                      onChange={(e) => setAnnouncementBanner(e.target.value)}
                      placeholder="Leave blank to hide announcement banner across public site"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#121212] border border-white/15 text-xs text-white outline-none focus:border-[#b5302d]"
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <label className="flex items-center justify-between p-3.5 rounded-lg bg-white/[0.03] border border-white/10 cursor-pointer">
                      <div>
                        <div className="text-xs font-semibold text-white">Allow Public Registrations</div>
                        <div className="text-[11px] text-neutral-400">When paused, new email sign-ups return HTTP 403.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={allowRegistration}
                        onChange={(e) => setAllowRegistration(e.target.checked)}
                        className="w-4 h-4 accent-[#b5302d] cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between p-3.5 rounded-lg bg-white/[0.03] border border-white/10 cursor-pointer">
                      <div>
                        <div className="text-xs font-semibold text-white">Maintenance Mode</div>
                        <div className="text-[11px] text-neutral-400">Returns HTTP 503 on conversion endpoints for non-admin traffic.</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={maintenanceMode}
                        onChange={(e) => setMaintenanceMode(e.target.checked)}
                        className="w-4 h-4 accent-[#b5302d] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="px-5 py-2.5 rounded-lg bg-[#b5302d] hover:bg-[#9b2724] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingSettings ? 'Saving...' : 'Save Platform Settings'}
                    </button>
                  </div>
                </form>

                {/* Password Rotation Card */}
                <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#e05b57]" />
                      <span>Rotate Admin Password</span>
                    </h2>
                    <span className="text-[10px] font-mono text-neutral-500 uppercase">
                      {adminSession.mode === 'env' ? 'Environment Managed' : 'Scrypt Hash'}
                    </span>
                  </div>

                  {adminSession.mode === 'env' ? (
                    <p className="text-xs text-neutral-400">
                      Credentials are configured via server environment variables (<code className="font-mono">ADMIN_USERNAME</code> / <code className="font-mono">ADMIN_PASSCODE</code>).
                    </p>
                  ) : (
                    <form onSubmit={handleUpdateAdminPassword} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="settings-cur-pass" className="block text-[11px] text-neutral-400 mb-1">Current Password</label>
                          <input
                            id="settings-cur-pass"
                            type="password"
                            required
                            value={curAdminPass}
                            onChange={(e) => setCurAdminPass(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 text-xs text-white outline-none focus:border-[#b5302d]"
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-new-pass" className="block text-[11px] text-neutral-400 mb-1">New Password</label>
                          <input
                            id="settings-new-pass"
                            type="password"
                            required
                            minLength={6}
                            value={newAdminPass}
                            onChange={(e) => setNewAdminPass(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 text-xs text-white outline-none focus:border-[#b5302d]"
                          />
                        </div>
                        <div>
                          <label htmlFor="settings-confirm-pass" className="block text-[11px] text-neutral-400 mb-1">Confirm New Password</label>
                          <input
                            id="settings-confirm-pass"
                            type="password"
                            required
                            minLength={6}
                            value={confirmNewAdminPass}
                            onChange={(e) => setConfirmNewAdminPass(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-white/15 text-xs text-white outline-none focus:border-[#b5302d]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={savingAdminPass}
                          className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingAdminPass ? 'Updating...' : 'Update Password'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ADMIN-ONLY FOOTER STATUS STRIP */}
          <footer className="mt-12 pt-6 pb-2 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 font-mono">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Convert Bytes Admin · Enterprise Conversion Pipelines</span>
            </div>
            <div className="flex items-center gap-3">
              <span>Retention TTL: {retentionMinutes}m</span>
              <span>·</span>
              <span>Session: Scrypt Authenticated</span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
