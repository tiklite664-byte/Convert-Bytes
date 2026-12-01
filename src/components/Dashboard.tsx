import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Key,
  Layers,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  Server,
  Settings,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import { formatBytes } from '../utils/conversionLogic';

interface DashboardProps {
  currentUser?: {
    email: string;
    username?: string;
    provider?: 'local' | 'google';
    emailVerified?: boolean;
    apiKey?: string;
  } | null;
  onNavigate: (path: string) => void;
  onLogout?: () => void;
  onUserUpdated?: (user: {
    email: string;
    username?: string;
    provider?: 'local' | 'google';
    emailVerified?: boolean;
    apiKey?: string;
  }) => void;
}

interface ActivityBucket {
  label: string;
  successful: number;
  failed: number;
  bytes: number;
}

interface RecentConversion {
  id: string;
  filename: string;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  error?: string;
  timestamp: number;
}

interface UserPreset {
  id: string;
  name: string;
  fromFormat: string;
  toFormat: string;
  notes?: string;
  createdAt: number;
}

interface UserWebhook {
  id: string;
  url: string;
  events: string;
  createdAt: number;
  lastStatusCode?: number;
  lastTriggeredAt?: number;
}

interface HealthResponse {
  status: string;
  uptimeSeconds: number;
  activeJobsInRetention: number;
  engines: Record<string, { available: boolean; version: string }>;
}

type DashboardTab = 'dashboard' | 'presets' | 'account' | 'authorization' | 'webhooks' | 'status';

const LOCAL_PRESETS_KEY_PREFIX = 'cc_local_presets_v1:';

function localPresetsStorageKey(email: string): string {
  return `${LOCAL_PRESETS_KEY_PREFIX}${encodeURIComponent(email.trim().toLowerCase())}`;
}

function localDisplayNameStorageKey(email: string): string {
  return `cc_local_display_name_v1:${encodeURIComponent(email.trim().toLowerCase())}`;
}

function readLocalDisplayName(email: string, fallback: string): string {
  if (!email) return fallback;
  try {
    return localStorage.getItem(localDisplayNameStorageKey(email)) || fallback;
  } catch {
    return fallback;
  }
}

function readLocalPresets(email: string): UserPreset[] {
  if (!email) return [];
  try {
    const raw = localStorage.getItem(localPresetsStorageKey(email));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is UserPreset =>
      item && typeof item === 'object' &&
      typeof item.id === 'string' && typeof item.name === 'string' &&
      typeof item.fromFormat === 'string' && typeof item.toFormat === 'string' &&
      typeof item.createdAt === 'number'
    );
  } catch {
    return [];
  }
}

export function Dashboard({ currentUser, onNavigate, onLogout, onUserUpdated }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard');
  const [provider, setProvider] = useState<'local' | 'google'>(currentUser?.provider || 'local');
  const [emailVerified, setEmailVerified] = useState<boolean>(Boolean(currentUser?.emailVerified));
  const [username, setUsername] = useState<string>(() =>
    readLocalDisplayName(currentUser?.email || '', currentUser?.username || '')
  );
  const [stats, setStats] = useState({
    successful: 0,
    failed: 0,
    bytesConverted: 0,
    successRate: 100,
  });
  const [activity, setActivity] = useState<ActivityBucket[]>([]);
  const [recentConversions, setRecentConversions] = useState<RecentConversion[]>([]);
  const [presets, setPresets] = useState<UserPreset[]>(() => readLocalPresets(currentUser?.email || ''));
  const [webhooks, setWebhooks] = useState<UserWebhook[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [apiKey, setApiKey] = useState(currentUser?.apiKey || '');
  const [copiedKey, setCopiedKey] = useState(false);
  const [timeRange, setTimeRange] = useState<'24h' | 'month' | 'year' | 'all'>('24h');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Forms state
  const [presetName, setPresetName] = useState('');
  const [presetFrom, setPresetFrom] = useState('DOCX');
  const [presetTo, setPresetTo] = useState('PDF');
  const [presetNotes, setPresetNotes] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null);

  const [editUsername, setEditUsername] = useState(() =>
    readLocalDisplayName(currentUser?.email || '', currentUser?.username || '')
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const [regeneratingKey, setRegeneratingKey] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ ok: boolean; msg: string } | null>(null);

  const email = currentUser?.email || '';

  const showNotification = (msg: string, ok = true) => {
    setActionNotice({ ok, msg });
    setTimeout(() => setActionNotice(null), 3500);
  };

  useEffect(() => {
    const handleResetTab = () => setActiveTab('dashboard');
    window.addEventListener('reset-dashboard-tab', handleResetTab);
    return () => window.removeEventListener('reset-dashboard-tab', handleResetTab);
  }, []);

  useEffect(() => {
    setPresets(readLocalPresets(currentUser?.email || ''));
    const localName = readLocalDisplayName(currentUser?.email || '', currentUser?.username || '');
    setUsername(localName);
    setEditUsername(localName);
  }, [currentUser?.email]);

  const fetchDashboardData = useCallback(
    async (range: '24h' | 'month' | 'year' | 'all' = timeRange) => {
      setIsRefreshing(true);
      try {
        const token = localStorage.getItem('cc_token') || '';
        const resp = await fetch(`/api/user/dashboard-stats?range=${encodeURIComponent(range)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (resp.status === 401) {
          if (onLogout) onLogout();
          return;
        }
        if (resp.ok) {
          const data = await resp.json();
          if (data.provider) setProvider(data.provider);
          if (typeof data.emailVerified === 'boolean') setEmailVerified(data.emailVerified);
          if (typeof data.username === 'string') {
            const localName = readLocalDisplayName(email, data.username);
            setUsername(localName);
            setEditUsername(localName);
          }
          if (data.apiKey) setApiKey(data.apiKey);
          if (Array.isArray(data.webhooks)) setWebhooks(data.webhooks);
        }
      } catch {
        // Non-fatal
      } finally {
        setIsRefreshing(false);
      }
    },
    [onLogout, timeRange]
  );

  useEffect(() => {
    void fetchDashboardData(timeRange);
  }, [fetchDashboardData, timeRange, currentUser]);

  const fetchHealth = useCallback(async () => {
    try {
      const resp = await fetch('/api/health');
      if (resp.ok) {
        setHealth((await resp.json()) as HealthResponse);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'status' || !health) {
      void fetchHealth();
    }
  }, [activeTab, fetchHealth, health]);

  const handleCopyApiKey = () => {
    if (!apiKey) return;
    navigator.clipboard.writeText(apiKey);
    setCopiedKey(true);
    showNotification('API Key copied to clipboard.');
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleRegenerateApiKey = async () => {
    setRegeneratingKey(true);
    try {
      const token = localStorage.getItem('cc_token') || '';
      const resp = await fetch('/api/user/api-key/regenerate', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not rotate API key.');
      }
      setApiKey(data.apiKey);
      showNotification('New live API key generated for API access.');
    } catch (err) {
      showNotification((err as Error).message, false);
    } finally {
      setRegeneratingKey(false);
    }
  };

  const handleAddPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim() || !presetFrom.trim() || !presetTo.trim()) return;
    setSavingPreset(true);
    try {
      const preset: UserPreset = {
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: presetName.trim().slice(0, 80),
        fromFormat: presetFrom.trim().toUpperCase().slice(0, 16),
        toFormat: presetTo.trim().toUpperCase().slice(0, 16),
        notes: presetNotes.trim().slice(0, 120) || undefined,
        createdAt: Date.now(),
      };
      const next = [preset, ...presets].slice(0, 50);
      localStorage.setItem(localPresetsStorageKey(email), JSON.stringify(next));
      setPresets(next);

      setPresetName('');
      setPresetNotes('');
      showNotification('Preset saved on this device only.');
    } catch (err) {
      showNotification((err as Error).message, false);
    } finally {
      setSavingPreset(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    try {
      const next = presets.filter((preset) => preset.id !== presetId);
      localStorage.setItem(localPresetsStorageKey(email), JSON.stringify(next));
      setPresets(next);

      showNotification('Preset removed.');
    } catch (err) {
      showNotification((err as Error).message, false);
    }
  };

  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWebhookUrl.trim()) return;
    setSavingWebhook(true);
    try {
      const token = localStorage.getItem('cc_token') || '';
      const resp = await fetch('/api/user/webhooks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url: newWebhookUrl.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not register webhook.');
      }
      setWebhooks((prev) => [data.webhook, ...prev]);
      setNewWebhookUrl('');
      showNotification('Webhook endpoint registered.');
    } catch (err) {
      showNotification((err as Error).message, false);
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleTestWebhook = async (webhookId: string) => {
    setTestingWebhookId(webhookId);
    try {
      const token = localStorage.getItem('cc_token') || '';
      const resp = await fetch(`/api/user/webhooks/${encodeURIComponent(webhookId)}/test`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Webhook test request failed.');
      }
      if (Array.isArray(data.webhooks)) {
        setWebhooks(data.webhooks);
      }
      if (data.ok) {
        showNotification(`Test ping delivered successfully (HTTP ${data.statusCode}).`);
      } else {
        showNotification(
          data.error || `Test ping returned HTTP ${data.statusCode ?? 0}.`,
          false
        );
      }
    } catch (err) {
      showNotification((err as Error).message, false);
    } finally {
      setTestingWebhookId(null);
    }
  };

  const handleDeleteWebhook = async (webhookId: string) => {
    try {
      const token = localStorage.getItem('cc_token') || '';
      const resp = await fetch(`/api/user/webhooks/${encodeURIComponent(webhookId)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to remove webhook.');
      }
      setWebhooks(data.webhooks || []);
      showNotification('Webhook removed.');
    } catch (err) {
      showNotification((err as Error).message, false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const token = localStorage.getItem('cc_token') || '';
      const nextUsername = editUsername.trim().slice(0, 60);
      const usernameChanged = Boolean(nextUsername) && nextUsername !== username;
      if (newPassword) {
        const resp = await fetch('/api/user/account', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Could not update your password.');
        }
      }

      if (usernameChanged && nextUsername) {
        localStorage.setItem(localDisplayNameStorageKey(email), nextUsername);
        setUsername(nextUsername);
        setEditUsername(nextUsername);
        const storedUser = localStorage.getItem('cc_user');
        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          localStorage.setItem('cc_user', JSON.stringify({ ...parsedUser, username: nextUsername }));
        }
        if (onUserUpdated && currentUser) {
          onUserUpdated({ ...currentUser, username: nextUsername });
        }
      }

      if (!usernameChanged && !newPassword) {
        showNotification('No changes to save.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      showNotification(
        usernameChanged && newPassword
          ? 'Display name saved on this device and password updated.'
          : usernameChanged
            ? 'Display name saved on this device only.'
            : 'Password updated.'
      );
    } catch (err) {
      showNotification((err as Error).message, false);
    } finally {
      setSavingAccount(false);
    }
  };

  const maxBucketTotal = Math.max(
    1,
    ...activity.map((b) => b.successful + b.failed)
  );
  const totalInRange = activity.reduce((acc, b) => acc + b.successful + b.failed, 0);

  const sidebarGroups: Array<{
    title: string;
    items: Array<{ id: string; label: string; icon: typeof Activity; tab?: DashboardTab; path?: string }>;
  }> = [
    {
      title: 'Workspace',
      items: [
        { id: 'dashboard', label: 'Overview', icon: Activity, tab: 'dashboard' },
        { id: 'presets', label: 'Saved Presets', icon: Layers, tab: 'presets' },
        { id: 'account', label: 'Account', icon: Settings, tab: 'account' },
      ],
    },
    {
      title: 'Developers & API',
      items: [
        { id: 'authorization', label: 'API Key', icon: Key, tab: 'authorization' },
        { id: 'webhooks', label: 'Webhooks', icon: Webhook, tab: 'webhooks' },
        { id: 'status', label: 'Engines & Status', icon: Server, tab: 'status' },
        { id: 'job-builder', label: 'Job Builder', icon: Terminal, path: '/job-builder' },
        { id: 'docs', label: 'API Docs', icon: BookOpen, path: '/docs' },
      ],
    },
  ];

  return (
    <div className="bg-[#141414] min-h-[90vh] text-white flex flex-col md:flex-row">
      {actionNotice && (
        <div
          className={`fixed bottom-6 right-6 z-50 border px-4 py-2.5 rounded-lg shadow-2xl flex items-center gap-2 text-sm ${
            actionNotice.ok
              ? 'bg-[#1f1f1f] border-emerald-500/40 text-white'
              : 'bg-[#2a1215] border-red-500/50 text-red-200'
          }`}
        >
          {actionNotice.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{actionNotice.msg}</span>
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-[#181818] border-r border-white/[0.06] py-6 px-4 shrink-0">
        {sidebarGroups.map((group) => (
          <div key={group.title} className="mb-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 px-3 mb-2">
              {group.title}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.tab ? activeTab === item.tab : false;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.path) {
                          onNavigate(item.path);
                        } else if (item.tab) {
                          setActiveTab(item.tab);
                        }
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded text-[13.5px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.08] text-white font-semibold'
                          : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? 'text-[#e53e3e]' : 'text-neutral-500'}`} />
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        <div className="pt-4 border-t border-white/[0.06] px-3 space-y-2">
          <div className="text-xs text-neutral-400 truncate" title={email}>
            {email}
          </div>
          <button
            type="button"
            onClick={() => {
              if (onLogout) onLogout();
            }}
            className="w-full flex items-center gap-2.5 text-xs text-red-400 hover:text-red-300 transition-colors py-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 max-w-[1040px]">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[26px] font-bold text-white tracking-tight">Dashboard</h1>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Signed in as <span className="text-neutral-200">{email}</span>
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {emailVerified && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-950/50 px-2.5 py-1.5 rounded border border-emerald-700/40">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Verified Email
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="px-3.5 py-1.5 bg-[#c53030] hover:bg-[#b91c1c] text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  + Convert File
                </button>
              </div>
            </div>

            {/* 100% Free & Unlimited Banner (replaces fake credits/billing completely) */}
            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Zap className="w-5 h-5 text-emerald-400" />
                    <span className="text-[20px] font-bold text-white tracking-tight">
                      100% Free &amp; Unlimited Access
                    </span>
                    <span className="text-xs font-mono font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-700/40 px-2 py-0.5 rounded">
                      $0.00 / forever
                    </span>
                  </div>
                  <p className="text-[13.5px] text-neutral-400 mt-1.5 leading-relaxed">
                    Every converter, preset, webhook, and REST v2 endpoint is free with no credits,
                    daily minute limits, or paid subscriptions (150 MB max per file, 15-minute auto-deletion).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void fetchDashboardData(timeRange)}
                  aria-label="Refresh dashboard statistics"
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded bg-white/[0.06] hover:bg-white/[0.1] text-xs text-neutral-200 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/20 px-4 py-3 text-xs leading-relaxed text-neutral-300">
              <strong className="text-emerald-300">Privacy on this device:</strong>{' '}
              Display name, presets, theme, and local-conversion preferences stay in this browser on this device. They are not uploaded or synced, and clearing this browser&apos;s site data removes them. Personal conversion history is not stored. API keys and webhook URLs are sent to the service when you use those server-side features. Server-side conversions process files for your request; source files are removed after processing and output files expire within 15 minutes.
            </div>

            {/* Activity is intentionally not retained for privacy. */}
            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-[15px] font-semibold text-white">Conversion Activity</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {totalInRange === 0
                      ? 'Personal conversion history is not stored, so there is no activity to display.'
                      : `${totalInRange} conversion${totalInRange === 1 ? '' : 's'} recorded in this window.`}
                  </p>
                </div>
                <span className="text-xs text-neutral-400 font-mono">
                  Peak: {Math.max(0, ...activity.map((b) => b.successful + b.failed))} / bucket
                </span>
              </div>

              <div className="h-44 relative flex flex-col justify-end border-b border-white/10 pb-2 mb-4">
                {totalInRange === 0 ? (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-neutral-400">
                    Conversion history is not retained for privacy.
                  </div>
                ) : null}

                <div className="flex items-end gap-2 h-36 px-2">
                  {activity.map((bucket) => {
                    const total = bucket.successful + bucket.failed;
                    const successPct = Math.round((bucket.successful / maxBucketTotal) * 100);
                    const failPct = Math.round((bucket.failed / maxBucketTotal) * 100);
                    return (
                      <div
                        key={bucket.label}
                        className="flex-1 flex flex-col items-center justify-end h-full group"
                        title={`${bucket.label}: ${bucket.successful} succeeded, ${bucket.failed} failed`}
                      >
                        <div className="w-full max-w-[28px] flex flex-col justify-end h-full gap-0.5">
                          {bucket.failed > 0 && (
                            <div
                              className="w-full bg-red-500/80 rounded-t transition-all"
                              style={{ height: `${Math.max(6, failPct)}%` }}
                            />
                          )}
                          {bucket.successful > 0 && (
                            <div
                              className="w-full bg-emerald-500 rounded-t transition-all"
                              style={{ height: `${Math.max(6, successPct)}%` }}
                            />
                          )}
                          {total === 0 && <div className="w-full h-[2px] bg-white/10 rounded" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-between text-[10.5px] text-neutral-500 font-mono px-2 mb-4 overflow-x-auto gap-1">
                {activity.map((b) => (
                  <span key={b.label} className="flex-1 text-center truncate">
                    {b.label}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-[13px] text-neutral-400 border-t border-white/[0.06]">
                <div className="flex items-center gap-4">
                  {(
                    [
                      ['24h', 'Last 24h'],
                      ['month', 'Last 14 Days'],
                      ['all', 'Last 12 Months'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="timerange"
                        checked={timeRange === key}
                        onChange={() => setTimeRange(key)}
                        className="text-[#e53e3e] focus:ring-0 bg-[#141414] border-white/20"
                      />
                      <span className={timeRange === key ? 'text-white font-medium' : ''}>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Succeeded
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-500/80" /> Failed
                  </span>
                </div>
              </div>
            </div>

            {/* Privacy-preserving activity summary; no history is retained. */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                <div className="text-[28px] font-bold text-white tabular-nums">{stats.successful ? stats.successful : '—'}</div>
                <div className="text-[12.5px] text-neutral-400 mt-1">Successful conversions</div>
              </div>
              <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                <div className="text-[28px] font-bold text-white tabular-nums">{stats.failed ? stats.failed : '—'}</div>
                <div className="text-[12.5px] text-neutral-400 mt-1">Failed conversions</div>
              </div>
              <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                <div className="text-[28px] font-bold text-white tabular-nums">
                  {stats.successful + stats.failed > 0 ? `${stats.successRate}%` : '—'}
                </div>
                <div className="text-[12.5px] text-neutral-400 mt-1">Success rate</div>
              </div>
              <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                <div className="text-[28px] font-bold text-white tabular-nums">
                  {stats.bytesConverted > 0 ? formatBytes(stats.bytesConverted) : '—'}
                </div>
                <div className="text-[12.5px] text-neutral-400 mt-1">Total volume processed</div>
              </div>
            </div>

            {/* No per-user conversion history is stored. */}
            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15px] font-semibold text-white">Conversion history</h3>
                <span className="text-xs text-neutral-400">Not stored</span>
              </div>
              {recentConversions.length === 0 ? (
                <div className="text-center py-8 text-xs text-neutral-400 border border-dashed border-white/10 rounded-lg">
                  Personal conversion history is not saved. This keeps file names and conversion activity out of account storage.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-neutral-400">
                        <th className="py-2 pr-3 font-medium">File</th>
                        <th className="py-2 pr-3 font-medium">Conversion</th>
                        <th className="py-2 pr-3 font-medium">Engine</th>
                        <th className="py-2 pr-3 font-medium">Size</th>
                        <th className="py-2 pr-3 font-medium">Time</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {recentConversions.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-3 font-medium text-neutral-200 max-w-[200px] truncate">
                            {item.filename}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-neutral-300">
                            {item.fromFormat || '?'} → {item.toFormat || '?'}
                          </td>
                          <td className="py-2.5 pr-3 text-neutral-400">{item.engineUsed}</td>
                          <td className="py-2.5 pr-3 font-mono text-neutral-400">
                            {formatBytes(item.sizeBytes || 0)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-neutral-400">
                            {item.durationMs} ms
                          </td>
                          <td className="py-2.5">
                            {item.success ? (
                              <span className="text-emerald-400 font-medium">Finished</span>
                            ) : (
                              <span className="text-red-400 font-medium" title={item.error}>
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

        {/* TAB 2: DEVICE-LOCAL PRESETS */}
        {activeTab === 'presets' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-[26px] font-bold text-white tracking-tight">Saved Presets</h1>
              <p className="text-xs text-neutral-400 mt-1">
                Create and launch conversion shortcuts saved only in this browser on this device.
              </p>
            </div>

            <div className="rounded-lg border border-sky-800/50 bg-sky-950/20 px-4 py-3 text-xs leading-relaxed text-neutral-300">
              Presets stay on this device and are never uploaded or synced. Clearing this browser&apos;s site data removes them. Anyone with access to this browser profile may be able to see them.
            </div>

            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6 space-y-5">
              <form onSubmit={handleAddPreset} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  required
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name (e.g. Podcast MP3)"
                  className="sm:col-span-5 bg-[#141414] border border-white/15 rounded px-3.5 py-2 text-white text-sm outline-none focus:border-[#e53e3e]"
                />
                <input
                  type="text"
                  required
                  value={presetFrom}
                  onChange={(e) => setPresetFrom(e.target.value.toUpperCase())}
                  placeholder="From (e.g. MP4)"
                  className="sm:col-span-2 bg-[#141414] border border-white/15 rounded px-3 py-2 text-white text-sm font-mono uppercase outline-none focus:border-[#e53e3e]"
                />
                <input
                  type="text"
                  required
                  value={presetTo}
                  onChange={(e) => setPresetTo(e.target.value.toUpperCase())}
                  placeholder="To (e.g. MP3)"
                  className="sm:col-span-2 bg-[#141414] border border-white/15 rounded px-3 py-2 text-white text-sm font-mono uppercase outline-none focus:border-[#e53e3e]"
                />
                <button
                  type="submit"
                  disabled={savingPreset}
                  className="sm:col-span-3 px-4 py-2 bg-[#c53030] hover:bg-[#b91c1c] text-white text-xs font-semibold rounded flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingPreset ? 'Saving...' : 'Save Preset'}</span>
                </button>
              </form>

              <div className="space-y-2.5 pt-2">
                {presets.length === 0 ? (
                  <div className="text-center py-8 text-xs text-neutral-400 border border-dashed border-white/10 rounded-lg">
                    You have no saved presets yet. Create one above to jump straight to any format pair.
                  </div>
                ) : (
                  presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="p-3.5 rounded bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-white">{preset.name}</div>
                        <div className="text-xs text-neutral-400 font-mono mt-0.5">
                          {preset.fromFormat} → {preset.toFormat}
                          {preset.notes ? ` · ${preset.notes}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(
                              `/${preset.fromFormat.toLowerCase()}-to-${preset.toFormat.toLowerCase()}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Use Preset</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePreset(preset.id)}
                          aria-label={`Delete preset ${preset.name}`}
                          className="p-1.5 rounded text-neutral-400 hover:text-red-400 hover:bg-white/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ACCOUNT */}
        {activeTab === 'account' && (
          <div className="space-y-6">
            <h1 className="text-[26px] font-bold text-white tracking-tight">Account Settings</h1>
            <form
              onSubmit={handleSaveAccount}
              className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-neutral-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    disabled
                    value={email}
                    className="w-full bg-[#141414] border border-white/10 rounded px-3.5 py-2.5 text-neutral-300 text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-neutral-300 mb-1">
                    Authentication Status
                  </label>
                  <div className="bg-[#141414] border border-white/10 rounded px-3.5 py-2.5 text-[13.5px] flex items-center justify-between">
                    <span className="text-neutral-200">
                      {provider === 'google' ? 'Google Sign-In' : 'Email & Password'}
                    </span>
                    <span className="text-emerald-400 text-xs font-medium">
                      {emailVerified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="dash-username"
                  className="block text-[13px] font-medium text-neutral-300 mb-1"
                >
                  Display Name
                </label>
                <input
                  id="dash-username"
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  maxLength={60}
                  className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Saved only in this browser on this device. It is not synced to your account.
                </p>
              </div>

              {provider === 'local' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
                  <div>
                    <label
                      htmlFor="dash-current-pass"
                      className="block text-[13px] font-medium text-neutral-300 mb-1"
                    >
                      Current Password (optional)
                    </label>
                    <input
                      id="dash-current-pass"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Required only when changing password"
                      className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="dash-new-pass"
                      className="block text-[13px] font-medium text-neutral-300 mb-1"
                    >
                      New Password (optional)
                    </label>
                    <input
                      id="dash-new-pass"
                      type="password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full bg-[#141414] border border-white/15 focus:border-[#e53e3e] rounded px-3.5 py-2.5 text-white text-[14px] outline-none"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-neutral-400 pt-1">
                  Your password is managed by Google. Only your workspace display name can be customized here.
                </p>
              )}

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="px-4 py-2 bg-[#c53030] hover:bg-[#b91c1c] text-white text-[13.5px] font-medium rounded transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingAccount ? 'Saving...' : 'Save Changes'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onLogout) onLogout();
                  }}
                  className="text-xs text-red-400 hover:underline cursor-pointer"
                >
                  Log out of this session
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: API AUTHORIZATION */}
        {activeTab === 'authorization' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-[26px] font-bold text-white tracking-tight">API Key &amp; Usage</h1>
              <button
                type="button"
                disabled={regeneratingKey}
                onClick={() => void handleRegenerateApiKey()}
                className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-neutral-200 text-xs font-medium rounded transition-colors cursor-pointer disabled:opacity-50"
              >
                {regeneratingKey ? 'Rotating...' : 'Regenerate Key'}
              </button>
            </div>

            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6 space-y-5">
              <p className="text-[13.5px] text-neutral-300 leading-relaxed">
                Pass this secret key as <code className="text-[#f0716e] bg-white/[0.06] px-1.5 py-0.5 rounded">Authorization: Bearer &lt;API_KEY&gt;</code> or{' '}
                <code className="text-[#f0716e] bg-white/[0.06] px-1.5 py-0.5 rounded">X-API-Key</code> when calling{' '}
                <code className="text-[#f0716e] bg-white/[0.06] px-1.5 py-0.5 rounded">/api/convert</code> or{' '}
                <code className="text-[#f0716e] bg-white/[0.06] px-1.5 py-0.5 rounded">/api/v2/jobs</code> to authenticate server-side API requests and trigger configured webhooks. Personal conversion history is not saved.
              </p>

              <div>
                <label className="block text-[13px] font-medium text-neutral-300 mb-1">
                  Live Secret API Key
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={apiKey}
                    className="flex-1 bg-[#141414] border border-white/15 rounded px-3.5 py-2.5 text-neutral-200 text-[13.5px] font-mono select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopyApiKey}
                    className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-[13.5px] font-medium rounded transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="p-4 rounded bg-[#141414] border border-white/10">
                <div className="text-xs font-semibold text-neutral-300 mb-2">Example REST Request</div>
                <pre className="text-[11.5px] text-neutral-300 font-mono overflow-x-auto leading-relaxed">
{`curl -X POST /api/v2/jobs \\
  -H "Authorization: Bearer ${apiKey || 'cc_live_...'}" \\
  -H "Content-Type: application/json" \\
  -d '{"tasks":{"import-1":{"operation":"import/url","url":"https://example.com/sample.txt"},"convert-1":{"operation":"convert","input":"import-1","output_format":"pdf"},"export-1":{"operation":"export/url","input":"convert-1"}}}'`}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: WEBHOOKS (Real SSRF-checked webhooks triggered on job completion) */}
        {activeTab === 'webhooks' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-[26px] font-bold text-white tracking-tight">Webhooks</h1>
              <p className="text-xs text-neutral-400 mt-1">
                Receive HTTP POST JSON notifications for server-side API jobs. Browser-only conversions do not send webhook events.
              </p>
            </div>

            <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6 space-y-5">
              <form onSubmit={handleAddWebhook} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  required
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  placeholder="https://your-server.example.com/webhook"
                  className="flex-1 bg-[#141414] border border-white/15 rounded px-3.5 py-2 text-white text-sm outline-none focus:border-[#e53e3e]"
                />
                <button
                  type="submit"
                  disabled={savingWebhook}
                  className="px-4 py-2 bg-[#c53030] hover:bg-[#b91c1c] text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-50"
                >
                  {savingWebhook ? 'Registering...' : 'Register Webhook'}
                </button>
              </form>
              <p className="text-[11px] leading-relaxed text-neutral-500">
                Registering a webhook sends its URL to the service for server-side delivery. Webhook settings are separate from device-only presets and are not part of conversion history.
              </p>

              <div className="space-y-2.5 pt-2">
                {webhooks.length === 0 ? (
                  <div className="text-center py-8 text-xs text-neutral-400 border border-dashed border-white/10 rounded-lg">
                    No webhooks registered yet. Public HTTP/HTTPS URLs are accepted (localhost/private IPs are blocked for security).
                  </div>
                ) : (
                  webhooks.map((wh) => (
                    <div
                      key={wh.id}
                      className="p-3.5 rounded bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-mono text-white truncate">{wh.url}</div>
                        <div className="text-xs text-neutral-400 mt-0.5 flex flex-wrap gap-3">
                          <span>Events: {wh.events}</span>
                          {wh.lastTriggeredAt && (
                            <span>
                              Last delivery: HTTP {wh.lastStatusCode ?? 0} at{' '}
                              {new Date(wh.lastTriggeredAt).toLocaleTimeString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-emerald-400 font-medium">Active</span>
                        <button
                          type="button"
                          disabled={testingWebhookId === wh.id}
                          onClick={() => void handleTestWebhook(wh.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs text-neutral-100 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>{testingWebhookId === wh.id ? 'Pinging...' : 'Test Ping'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteWebhook(wh.id)}
                          aria-label={`Remove webhook ${wh.url}`}
                          className="p-1.5 rounded text-neutral-400 hover:text-red-400 hover:bg-white/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: LIVE ENGINE TELEMETRY */}
        {activeTab === 'status' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-[26px] font-bold text-white tracking-tight">
                Conversion Engines &amp; Health
              </h1>
              <button
                type="button"
                onClick={() => void fetchHealth()}
                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-xs text-white rounded flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {health ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                    <div className="text-xs text-neutral-400">API Status</div>
                    <div className="text-lg font-bold text-emerald-400 mt-1 capitalize">
                      {health.status}
                    </div>
                  </div>
                  <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                    <div className="text-xs text-neutral-400">Server Uptime</div>
                    <div className="text-lg font-bold text-white mt-1 tabular-nums">
                      {health.uptimeSeconds}s
                    </div>
                  </div>
                  <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-5">
                    <div className="text-xs text-neutral-400">Jobs in 15m Retention</div>
                    <div className="text-lg font-bold text-white mt-1 tabular-nums">
                      {health.activeJobsInRetention}
                    </div>
                  </div>
                </div>

                <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-6 space-y-2.5">
                  {Object.entries(health.engines).map(([key, eng]) => (
                    <div
                      key={key}
                      className="p-3 rounded bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{key}</div>
                        <div className="text-xs text-neutral-400 font-mono mt-0.5">{eng.version}</div>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          eng.available ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {eng.available ? 'Operational' : 'Unavailable'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-[#1a1a1a] border border-white/[0.08] rounded-lg p-8 text-center text-xs text-neutral-400">
                Loading live telemetry from /api/health...
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
