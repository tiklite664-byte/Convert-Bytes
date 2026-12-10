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

export interface StandaloneAdminSession {
  token: string;
  username: string;
  mode: 'env' | 'claimed' | 'supabase';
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

interface GoogleSearchConsoleReport {
  siteUrl: string;
  startDate: string;
  endDate: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  topPages: Array<{
    page: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
}

export interface SeoAuditSummary {
  origin: string;
  sitemapUrlCount: number;
  hasGoogleVerification: boolean;
  hasOgImage: boolean;
  hasRobotsTxt: boolean;
  hasSitemapXml: boolean;
  hasLlmsTxt: boolean;
  searchConsoleConfigured?: boolean;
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
  uploadLimits?: {
    configuredMaxMb: number;
    websiteDirectUploadMaxMb: number;
  };
  catalog: {
    totalCatalogedFormats: number;
    uniqueFormatsCount: number;
    convertibleSourceFormatsCount: number;
    totalDeclaredPairs: number;
    directConversionPairsCount: number;
    supportedPairsFromConvertibleSourcesCount: number;
    allSupportedPairsCount: number;
    archivePackagingPairsCount: number;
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
  alerts?: SystemAlertItem[];
  analyticsAvailability?: {
    traffic: 'disabled' | 'available';
    conversionEventHistory: 'not-collected' | 'available';
    adEventTracking: 'disabled' | 'available';
    revenueReporting: 'unavailable' | 'available';
    conversionStatsScope: 'ephemeral-function-instance' | 'local-data-directory';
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
            setupAllowed?: boolean;
            defaultUsername?: string;
          };
          const resolvedMode = data.mode === 'unclaimed' && data.setupAllowed ? 'unclaimed' :
            data.mode === 'env' ? 'env' : 'claimed';
          setAuthMode(resolvedMode);
          setUsername(data.defaultUsername || '');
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
          {authMode === 'unclaimed'
            ? 'Set your private administrator username and password once. Credentials are hashed on the server and remain exclusive to /admin.'
            : 'Enter your private administrator credentials to unlock platform governance.'}
        </p>

        {statusLoading ? (
          <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Checking administrator security state...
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

            <div className="pt-2 flex flex-wrap justify-center gap-4">
              <button type="button" onClick={() => onNavigate('/login')}
                className="text-xs text-neutral-600 dark:text-neutral-300 hover:underline">
                Sign in with Google or email
              </button>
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
  const [crawlerUrlInput, setCrawlerUrlInput] = useState('');
  const [gscInspectUrl, setGscInspectUrl] = useState('https://www.convertb.com/');
  const [gscRange, setGscRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [gscReport, setGscReport] = useState<GoogleSearchConsoleReport | null>(null);
  const [gscError, setGscError] = useState('');
  const [loadingGsc, setLoadingGsc] = useState(false);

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


  useEffect(() => {
    void fetchAdminData(false);
  }, [fetchAdminData]);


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
    const urls = [...new Set(crawlerUrlInput.split(/[\s,]+/).map((url) => url.trim()).filter(Boolean))];
    if (!urls.length) {
      notify('Paste the changed canonical URLs you want to notify.', false);
      return;
    }
    setPushingCrawlers(true);
    try {
      const resp = await fetch('/api/admin/seo/push-crawlers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ urls }),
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
          ? `IndexNow accepted ${data.report?.urlsSubmitted ?? 0} changed URL notifications (${okCount}/${totalCount} endpoint). This does not guarantee indexing.`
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

  const openGoogleUrlInspection = () => {
    try {
      const targetUrl = new URL(gscInspectUrl.trim());
      if (targetUrl.origin !== 'https://www.convertb.com' || targetUrl.hash) {
        notify('Enter a canonical https://www.convertb.com URL without a fragment.', false);
        return;
      }
      const inspection = new URL('https://search.google.com/search-console/inspect');
      inspection.searchParams.set('resource_id', 'https://www.convertb.com/');
      inspection.searchParams.set('url', targetUrl.href);
      window.open(inspection.toString(), '_blank', 'noopener,noreferrer');
    } catch {
      notify('Enter a valid canonical URL to inspect in Google Search Console.', false);
    }
  };

  const openGoogleSitemaps = () => {
    const sitemaps = new URL('https://search.google.com/search-console/sitemaps');
    sitemaps.searchParams.set('resource_id', 'https://www.convertb.com/');
    window.open(sitemaps.toString(), '_blank', 'noopener,noreferrer');
  };

  const loadGoogleSearchConsoleReport = async () => {
    setLoadingGsc(true);
    setGscError('');
    try {
      const response = await fetch(`/api/admin/seo/search-console?range=${gscRange}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load Google Search Console data.');
      setGscReport(data.report as GoogleSearchConsoleReport);
    } catch (error) {
      setGscError((error as Error).message || 'Could not load Google Search Console data.');
      setGscReport(null);
    } finally {
      setLoadingGsc(false);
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
                  {/* Conversion event history */}
                  <div className="bg-[#181818] border border-white/[0.08] rounded-xl p-5 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-neutral-400">
                      <span className="text-xs font-medium">Logged Conversion Events</span>
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                        <Layers className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                        {overview?.analyticsAvailability?.conversionEventHistory === 'not-collected'
                          ? 'Not collected'
                          : dateRangeData.totalConversions.toLocaleString()}
                      </div>
                      <div className="mt-2 text-[11px] font-mono flex items-center gap-1.5">
                        {overview?.analyticsAvailability?.conversionEventHistory === 'not-collected' ? (
                          <div className="text-neutral-500 leading-relaxed">
                            <div>Detailed event history is disabled to avoid storing conversion activity.</div>
                            <div className="mt-1">
                              Temporary counter: {(overview?.stats.filesConverted || 0).toLocaleString()} successful · {formatBytes(overview?.stats.bytesProcessed || 0)} processed; may reset on Vercel.
                            </div>
                          </div>
                        ) : dateRangeData.totalChange ? (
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
                          {dateRangeData.totalConversions > 0 ? dateRangeData.successfulConversions.toLocaleString() : '—'}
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
                          {dateRangeData.totalConversions > 0 ? dateRangeData.failedConversions.toLocaleString() : '—'}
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
                          {dateRangeData.totalConversions > 0 ? formatDuration(dateRangeData.avgDurationMs) : '—'}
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
                        {dateRangeData.totalBytesProcessed > 0 ? 'in selected range' : 'current counter; may reset on Vercel'}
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
                          Pair-level conversion history is not collected, so this dashboard cannot rank formats or infer activity by date.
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
                            {overview?.analyticsAvailability?.conversionEventHistory === 'available'
                              ? 'Recorded conversion events for the selected period'
                              : 'Unavailable: per-conversion history is not collected'}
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

                      {overview?.analyticsAvailability?.conversionEventHistory !== 'available' ? (
                        <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-8 text-center text-xs text-amber-200/80">
                          Time-series data is unavailable because completed conversion events are not stored.
                        </div>
                      ) : viewActivityAsTable ? (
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
                      <span>{overview?.analyticsAvailability?.conversionEventHistory === 'available' ? `Total: ${dateRangeData.totalConversions} events` : 'Event history: not collected'}</span>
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
                            {overview?.analyticsAvailability?.conversionEventHistory === 'available' ? `Diagnosed conversion error groups for ${dateRangeData.label}` : 'Per-conversion errors are not collected'}
                          </p>
                        </div>
                        <span className="text-xs font-mono text-neutral-400 bg-white/[0.05] px-2.5 py-1 rounded-md border border-white/10">
                          {overview?.analyticsAvailability?.conversionEventHistory === 'available' ? `${dateRangeData.failedConversions} errors` : 'Not tracked'}
                        </span>
                      </div>

                      {overview?.analyticsAvailability?.conversionEventHistory !== 'available' ? (
                        <div className="py-10 text-center text-xs text-neutral-400 border border-dashed border-white/10 rounded-xl">
                          Detailed failure logs are disabled; this panel cannot determine whether failures occurred.
                        </div>
                      ) : dateRangeData.errorCauses.length === 0 ? (
                        <div className="py-10 text-center text-xs text-emerald-400/80 border border-dashed border-emerald-500/20 bg-emerald-950/10 rounded-xl flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                          <span>Zero conversion failures were recorded in {dateRangeData.label}.</span>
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
                            Latest live probe of backend engines ({overview?.engineHealth?.totalSupportedFormats || 99} formats); this is a point-in-time check, not uptime history.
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
                        Active jobs are live only. Completed conversion event history is not stored.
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
                      No live conversion jobs are running. Completed conversion history is not stored.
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
              <div className="space-y-6 max-w-6xl">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">Analytics &amp; Diagnostics</h1>
                    <p className="text-xs text-neutral-400 mt-1">
                      Live engine and catalog checks, plus honest conversion counters. No visitor profiling is collected.
                    </p>
                  </div>
                  <button type="button" onClick={() => window.open('https://vercel.com/toolshub-s-ai/convertbytes468/analytics', '_blank', 'noopener,noreferrer')} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-neutral-200 hover:bg-white/[0.06]">
                    Open Vercel Analytics setup <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] p-4 text-sm text-sky-100">
                  <div className="flex items-start gap-3">
                    <Shield className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <div>
                      <p className="font-semibold">Privacy mode: visitor analytics are off</p>
                      <p className="mt-1 text-xs leading-relaxed text-sky-100/75">
                        This dashboard does not collect page views, unique visitors, IP addresses, device details, referrers, search terms, or visitor sessions. Vercel Web Analytics is also currently disabled for this project, so real traffic totals are not available here.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400"><span>Successful conversions</span><CheckCircle2 className="h-4 w-4 text-emerald-400" /></div>
                    <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">{(overview?.stats.filesConverted || 0).toLocaleString()}</div>
                    <p className="mt-1 text-[11px] text-neutral-500">Counter scope: {overview?.analyticsAvailability?.conversionStatsScope === 'ephemeral-function-instance' ? 'this temporary server instance' : 'local data directory'}.</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400"><span>Input bytes processed</span><HardDrive className="h-4 w-4 text-cyan-400" /></div>
                    <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">{formatBytes(overview?.stats.bytesProcessed || 0)}</div>
                    <p className="mt-1 text-[11px] text-neutral-500">Aggregate counter only; no file names or file contents.</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400"><span>Visitor/page-view tracking</span><EyeOff className="h-4 w-4 text-neutral-400" /></div>
                    <div className="mt-2 font-mono text-2xl font-bold text-neutral-300">Off</div>
                    <p className="mt-1 text-[11px] text-neutral-500">Vercel Web Analytics is not enabled.</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-5">
                    <div className="flex items-center justify-between text-xs text-neutral-400"><span>Conversion event history</span><Activity className="h-4 w-4 text-amber-400" /></div>
                    <div className="mt-2 font-mono text-2xl font-bold text-neutral-300">Not collected</div>
                    <p className="mt-1 text-[11px] text-neutral-500">Pair rankings and per-conversion timelines are unavailable by design.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-white">Live conversion engine health</h2>
                      <p className="mt-1 text-xs text-neutral-400">Checked from the running server when this page loads.</p>
                    </div>
                    {!overview?.engineHealth ? (
                      <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-xs text-neutral-500">Engine health is unavailable.</p>
                    ) : (
                      <>
                        <div className={`rounded-lg border p-3 text-xs ${overview.engineHealth.overallStatus === 'operational' ? 'border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-300' : 'border-amber-500/20 bg-amber-500/[0.05] text-amber-200'}`}>
                          Status: <strong>{overview.engineHealth.overallStatus}</strong> · {overview.engineHealth.healthyCount}/{overview.engineHealth.totalEngines} engines healthy
                        </div>
                        <div className="space-y-2">
                          {overview.engineHealth.engines.map((engine) => (
                            <div key={engine.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-xs">
                              <span className="truncate text-neutral-200">{engine.name}</span>
                              <span className={engine.status === 'healthy' ? 'text-emerald-400' : 'text-amber-300'}>{engine.status}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </section>

                  <section className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-white">Verified technical checks</h2>
                      <p className="mt-1 text-xs text-neutral-400">Code/configuration checks only; this does not indicate Google indexing or ranking.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {[
                      ['Verification meta tag present', Boolean(overview?.seoAudit?.hasGoogleVerification)],
                        ['Sitemap route and URLs', Boolean(overview?.seoAudit?.hasSitemapXml && (overview?.seoAudit?.sitemapUrlCount || 0) > 0)],
                        ['robots.txt route', Boolean(overview?.seoAudit?.hasRobotsTxt)],
                        ['llms.txt route', Boolean(overview?.seoAudit?.hasLlmsTxt)],
                        ['Open Graph image file', Boolean(overview?.seoAudit?.hasOgImage)],
                      ].map(([label, passed]) => (
                        <div key={String(label)} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] p-2.5">
                          <span className="text-neutral-200">{label}</span>
                          <span className={`font-mono text-[10px] font-bold uppercase ${passed ? 'text-emerald-400' : 'text-amber-400'}`}>{passed ? 'Present' : 'Check'}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-neutral-500">Sitemap contains {overview?.seoAudit?.sitemapUrlCount?.toLocaleString() ?? '—'} URLs. These are configuration checks; they do not confirm Google has verified the property or indexed the pages.</p>
                    <div className="rounded-lg border border-white/[0.07] bg-black/20 p-3 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-xs font-semibold text-white">Real Google Search Console data</h3>
                          <p className="mt-1 text-[11px] leading-relaxed text-neutral-400">Search clicks, impressions and average position come directly from Search Console. Only aggregate page metrics are requested; Convert Bytes does not save visitor-level analytics.</p>
                        </div>
                        <span className={`rounded border px-2 py-1 text-[10px] font-mono font-bold ${overview?.seoAudit?.searchConsoleConfigured ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/30 bg-amber-500/10 text-amber-300'}`}>
                          {overview?.seoAudit?.searchConsoleConfigured ? 'Credentials present' : 'Setup required'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor="gsc-range" className="text-[11px] text-neutral-400">Period</label>
                        <select id="gsc-range" value={gscRange} onChange={(event) => { setGscRange(event.target.value as '7d' | '28d' | '90d'); setGscReport(null); setGscError(''); }} className="rounded-lg border border-white/10 bg-[#121212] px-2.5 py-2 text-xs text-neutral-200">
                          <option value="7d">7 days</option>
                          <option value="28d">28 days</option>
                          <option value="90d">90 days</option>
                        </select>
                        <button type="button" onClick={loadGoogleSearchConsoleReport} disabled={loadingGsc} className="rounded-lg bg-[#e05b57] px-3 py-2 text-xs font-semibold text-white hover:bg-[#cf4c48] disabled:opacity-50">
                          {loadingGsc ? 'Loading…' : gscReport ? 'Refresh Search Console' : 'Load Search Console data'}
                        </button>
                      </div>
                      {gscError && (
                        <p role="alert" className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-3 text-[11px] leading-relaxed text-amber-200">{gscError}</p>
                      )}
                      {gscReport && (
                        <div className="space-y-3">
                          <p className="text-[10px] font-mono text-neutral-500">{gscReport.startDate} – {gscReport.endDate} · Google data can lag by a few days · fetched live, not stored here</p>
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                            {[
                              ['Google clicks', gscReport.clicks.toLocaleString()],
                              ['Impressions', gscReport.impressions.toLocaleString()],
                              ['Average CTR', `${(gscReport.ctr * 100).toFixed(2)}%`],
                              ['Average position', gscReport.position ? gscReport.position.toFixed(1) : '—'],
                            ].map(([label, value]) => (
                              <div key={label} className="rounded-lg border border-white/[0.06] bg-white/[0.03] p-2.5">
                                <p className="text-[10px] text-neutral-500">{label}</p>
                                <p className="mt-1 text-sm font-mono font-bold text-white">{value}</p>
                              </div>
                            ))}
                          </div>
                          {gscReport.topPages.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-white/[0.04] text-neutral-500"><tr><th className="p-2">Top page</th><th className="p-2 text-right">Clicks</th><th className="p-2 text-right">Impressions</th></tr></thead>
                                <tbody className="divide-y divide-white/[0.05]">
                                  {gscReport.topPages.slice(0, 5).map((page) => (
                                    <tr key={page.page}><td className="max-w-[260px] truncate p-2 font-mono text-neutral-300">{page.page.replace('https://www.convertb.com', '') || '/'}</td><td className="p-2 text-right font-mono text-white">{page.clicks.toLocaleString()}</td><td className="p-2 text-right font-mono text-neutral-300">{page.impressions.toLocaleString()}</td></tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                      <label htmlFor="gsc-inspect-url" className="block text-[11px] text-neutral-400">Canonical page URL</label>
                      <input id="gsc-inspect-url" type="url" value={gscInspectUrl} onChange={(event) => setGscInspectUrl(event.target.value)} className="w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:ring-1 focus:ring-[#e05b57]" />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={openGoogleUrlInspection} className="rounded-lg bg-[#e05b57] px-3 py-2 text-xs font-semibold text-white hover:bg-[#cf4c48]">Inspect URL in Google</button>
                        <button type="button" onClick={openGoogleSitemaps} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-neutral-200 hover:bg-white/[0.05]">Open sitemap report</button>
                      </div>

                      <p className="text-[11px] text-neutral-500 leading-relaxed">
                        IndexNow sends change notifications to participating search engines; each engine decides whether to crawl or index a URL. For Google, submit <code className="text-neutral-300">/sitemap.xml</code> in Search Console and use URL Inspection for a small number of priority pages. Repeated requests do not speed up recrawling.
                      </p>
                    </div>
                  </section>
                </div>

                <section className="rounded-xl border border-white/[0.08] bg-[#181818] p-5 space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-white">Notify IndexNow about changed pages</h2>
                    <p className="mt-1 text-xs text-neutral-400">Notifications are discovery hints only; they do not guarantee a crawl or indexing and do not submit to Google.</p>
                  </div>
                  <label htmlFor="indexnow-url-list" className="block text-[11px] text-neutral-400">Paste changed canonical URLs listed in the sitemap, one per line.</label>
                  <textarea id="indexnow-url-list" value={crawlerUrlInput} onChange={(event) => setCrawlerUrlInput(event.target.value)} rows={3} placeholder={'https://www.convertb.com/\nhttps://www.convertb.com/avif-to-jpg'} className="w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs font-mono text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:ring-1 focus:ring-[#e05b57]" />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-neutral-500">Submitting a changed URL is optional. Repeated notifications do not speed up Google.</p>
                    <button type="button" onClick={handlePushCrawlers} disabled={pushingCrawlers || !crawlerUrlInput.trim()} className="inline-flex items-center gap-2 rounded-lg bg-[#e05b57] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#cf4c48] disabled:opacity-50">
                      <Zap className={`h-3.5 w-3.5 ${pushingCrawlers ? 'animate-pulse' : ''}`} />
                      {pushingCrawlers ? 'Submitting…' : 'Notify IndexNow'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono">
                    <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-neutral-300 hover:underline">/robots.txt <ExternalLink className="inline h-3 w-3" /></a>
                    <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-neutral-300 hover:underline">/sitemap.xml <ExternalLink className="inline h-3 w-3" /></a>
                    {overview?.seoAudit?.indexNowKeyUrl && <a href={overview.seoAudit.indexNowKeyUrl} target="_blank" rel="noreferrer" className="text-neutral-300 hover:underline">IndexNow key <ExternalLink className="inline h-3 w-3" /></a>}
                  </div>
                  {crawlerPushResult && (
                    <div className="rounded-lg border border-white/[0.07] bg-black/20 p-3 text-xs text-neutral-300">
                      Last request sent {crawlerPushResult.urlsSubmitted} URLs at {new Date(crawlerPushResult.timestamp).toLocaleString()}.
                      <div className="mt-2 space-y-1">
                        {crawlerPushResult.results.map((result) => <p key={result.engine}>{result.engine}: {result.status > 0 ? `HTTP ${result.status}` : 'unavailable'} — {result.message}</p>)}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB: ADS */}
            {!loading && activeTab === 'ads' && (
              <div className="space-y-6 max-w-3xl">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Ads & Monetization</h1>
                    <p className="text-xs text-neutral-400 mt-1">
                      Manage ad slot configuration. Impression, click, and revenue tracking are not active.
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

                  {/* Ads metrics are deliberately not shown while collection is disabled. */}
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white">Ad reporting status</h3>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-white/10">Disabled</span>
                    </div>
                    <p className="text-xs leading-relaxed text-neutral-400">
                      This page does not record impressions or clicks. Revenue is not estimated from assumed CPM/CPC values; use the official AdSense report for verified earnings.
                    </p>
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
                        Configured URL Import / Self-Hosted Limit (MB)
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
                      <p className="text-[11px] text-neutral-500 mt-1">
                        URL import and self-hosted limit (1–500 MB). Current direct upload limit on this deployment: <strong className="text-neutral-300">{overview?.uploadLimits?.websiteDirectUploadMaxMb ?? 'checking…'} MB</strong>. The direct upload uses the lower deployment cap; the public converter shows it before asking for upload consent.
                      </p>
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
                      {adminSession.mode === 'supabase' ? 'Supabase' : adminSession.mode === 'env' ? 'Environment Managed' : 'Scrypt Hash'}
                    </span>
                  </div>

                  {adminSession.mode === 'supabase' ? (
                    <p className="text-xs text-neutral-400">Manage your password through your account provider.</p>
                  ) : adminSession.mode === 'env' ? (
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
