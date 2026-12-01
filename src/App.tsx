import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ApiExplorerModal } from './components/ApiExplorerModal';
import type { StandaloneAdminSession } from './components/AdminDashboard';
import { AuthPages, postAuth, storeSupabaseSession } from './components/AuthPages';
import { Footer } from './components/Footer';
import { FormatCatalog } from './components/FormatCatalog';
import { FormatDetailsSection } from './components/FormatDetailsSection';
import { HeroConverter } from './components/HeroConverter';
import { InfoModal } from './components/InfoModal';
import {
  ApiSection,
  ConversionGuideFaqSection,
  QualitySection,
  SecuritySection,
  TrustedStatsStrip,
} from './components/InfoSections';
import { Navbar } from './components/Navbar';
import { OptionsModal } from './components/OptionsModal';
import { PreviewModal } from './components/PreviewModal';
import { UrlImportModal } from './components/UrlImportModal';
import type { ActiveModalType, QueueItem, StatsData } from './types/converter';
import {
  type ConversionOptions,
  getDefaultTargetForSource,
  getSupportedTargets,
  normalizeExtension,
} from './utils/conversionLogic';
import {
  buildZipBlob,
  canConvertLocally,
  convertLocally,
} from './utils/localConverter';
import {
  buildFaqPageJsonLd,
  buildSeoMetadata,
  getPairPath,
  resolveAppRoute,
  validateJsonLd,
  type ResolvedAppRoute,
} from './utils/seo';

const AdminDashboard = lazy(() => import('./components/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const AdminGate = lazy(() => import('./components/AdminDashboard').then((module) => ({ default: module.AdminGate })));
const Dashboard = lazy(() => import('./components/Dashboard').then((module) => ({ default: module.Dashboard })));
const AboutPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.AboutPage })));
const ApiDeveloperPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.ApiDeveloperPage })));
const BlogPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.BlogPage })));
const ContactPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.ContactPage })));
const LegalDocumentPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.LegalDocumentPage })));
const PricingPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.PricingPage })));
const SecurityPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.SecurityPage })));
const StatusPage = lazy(() => import('./components/DedicatedPages').then((module) => ({ default: module.StatusPage })));

const INITIAL_STATS: StatsData = {
  filesConverted: 0,
  bytesProcessed: 0,
  sessionFilesConverted: 0,
  updatedAt: '',
};

function getInitialRouteState(): { route: ResolvedAppRoute; notice: string } {
  if (typeof window === 'undefined') {
    return { route: { kind: 'home', path: '/', defaultFrom: 'DOCX', defaultTo: 'PDF' }, notice: '' };
  }
  const route = resolveAppRoute(
    window.location.pathname,
    window.location.search,
    window.location.hash
  );
  if (route.kind === 'info' && route.page === 'dashboard') {
    const stored = localStorage.getItem('cc_user');
    const token = localStorage.getItem('cc_token');
    const isLoggedOut = localStorage.getItem('cc_logged_out') === 'true';
    if (!stored || !token || isLoggedOut) {
      window.history.replaceState(null, '', '/login');
      return {
        route: resolveAppRoute('/login'),
        notice: 'Please sign in to access your Dashboard.',
      };
    }
  }
  return { route, notice: '' };
}

function getFormatsForRoute(route: ResolvedAppRoute): { from: string; to: string } {
  if (route.kind === 'pair') return { from: route.from, to: route.to };
  if (route.kind === 'format' || route.kind === 'category' || route.kind === 'tool' || route.kind === 'home') {
    return { from: route.defaultFrom, to: route.defaultTo };
  }
  if (route.kind === 'info' && route.apiPage) {
    return { from: route.apiPage.defaultFrom, to: route.apiPage.defaultTo };
  }
  return { from: 'DOCX', to: 'PDF' };
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function createBlobUrlFromBase64(base64?: string, mimeType?: string): string | undefined {
  if (!base64 || typeof window === 'undefined') return undefined;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
    return URL.createObjectURL(blob);
  } catch {
    return undefined;
  }
}

export default function App() {
  const initialState = useMemo(() => getInitialRouteState(), []);
  const [route, setRoute] = useState<ResolvedAppRoute>(initialState.route);
  const initialFormats = getFormatsForRoute(route);

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return typeof window === 'undefined' || localStorage.getItem('cc_theme_preference') !== 'light';
    } catch {
      return true;
    }
  });
  const [sourceFormat, setSourceFormat] = useState(initialFormats.from);
  const [targetFormat, setTargetFormat] = useState(initialFormats.to);
  const [userPickedFormats, setUserPickedFormats] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [stats, setStats] = useState<StatsData>(INITIAL_STATS);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [editingOptionsItem, setEditingOptionsItem] = useState<QueueItem | null>(null);
  const [previewItem, setPreviewItem] = useState<QueueItem | null>(null);
  const [urlImportOpen, setUrlImportOpen] = useState(false);
  const [localModeEnabled, setLocalModeEnabled] = useState(() => {
    try {
      return typeof window === 'undefined' || localStorage.getItem('cc_local_conversion_preference') !== 'off';
    } catch {
      return true;
    }
  });
  const [authNotice, setAuthNotice] = useState<string>(initialState.notice);
  const [privacyNoticeDone, setPrivacyNoticeDone] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && Boolean(localStorage.getItem('cc_privacy_notice'));
    } catch {
      return true;
    }
  });
  const [publicConfig, setPublicConfig] = useState<{
    maxUploadMb: number;
    serverUploadMaxMb?: number;
    retentionMinutes: number;
    allowRegistration: boolean;
    maintenanceMode: boolean;
    announcementBanner: string;
    adsEnabled: boolean;
    adsenseClient: string;
    headerAdHtml: string;
    footerAdHtml: string;
    sidebarAdHtml: string;
  } | null>(null);
  const [adminSession, setAdminSession] = useState<StandaloneAdminSession | null>(null);
  const [currentUser, setCurrentUser] = useState<{
    email: string;
    username?: string;
    role?: 'admin' | 'user';
    provider?: 'local' | 'google';
    emailVerified?: boolean;
    apiKey?: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    if (localStorage.getItem('cc_logged_out') === 'true') {
      return null;
    }
    const stored = localStorage.getItem('cc_user');
    const token = localStorage.getItem('cc_token');
    if (stored && token) {
      try {
        return JSON.parse(stored);
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false;
    let checking = false;
    const validate = async () => {
      const original = localStorage.getItem('cc_token');
      if (!original || checking) return;
      checking = true;
      try {
        let token = original;
        const refreshToken = sessionStorage.getItem('cc_supabase_refresh');
        let expires = 0;
        try {
          const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
          expires = Number(JSON.parse(atob(encoded)).exp) * 1000;
        } catch { /* Legacy sessions cannot be renewed. */ }
        if (refreshToken && expires < Date.now() + 120000) {
          const data = await postAuth('refresh', { refreshToken });
          if (cancelled || localStorage.getItem('cc_token') !== original) return;
          storeSupabaseSession(data);
          token = data.token!;
        }
        const response = await fetch('/api/auth/me', {
          headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
        });
        if (cancelled || localStorage.getItem('cc_token') !== token) return;
        if (response.ok) {
          const data = await response.json();
          if (data.user) {
            localStorage.setItem('cc_user', JSON.stringify(data.user));
            setCurrentUser(data.user);
          }
        } else if (response.status === 401) {
          localStorage.removeItem('cc_user');
          localStorage.removeItem('cc_token');
          sessionStorage.removeItem('cc_supabase_refresh');
          setCurrentUser(null);
          if (window.location.pathname.startsWith('/dashboard')) {
            setAuthNotice('Your session expired. Please sign in to continue.');
            window.history.replaceState(null, '', '/login');
            setRoute(resolveAppRoute('/login'));
          }
        }
      } catch {
        // Network errors are not evidence that a session was revoked.
      } finally {
        checking = false;
      }
    };
    void validate();
    const timer = window.setInterval(() => { void validate(); }, 60000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);


  const handleLogout = async () => {
    const token = localStorage.getItem('cc_token');
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // non-fatal
      }
    }
    sessionStorage.removeItem('cc_supabase_refresh');
    sessionStorage.removeItem('cc_supabase_pkce');
    localStorage.removeItem('cc_user');
    localStorage.removeItem('cc_token');
    localStorage.setItem('cc_logged_out', 'true');
    setCurrentUser(null);
    setAuthNotice('');
    navigateTo('/login');
  };

  const handleLoginSuccess = (
    user: {
      email: string;
      username?: string;
      role?: 'admin' | 'user';
      provider?: 'local' | 'google';
      emailVerified?: boolean;
      apiKey?: string;
    },
    token?: string
  ) => {
    localStorage.removeItem('cc_logged_out');
    localStorage.setItem('cc_user', JSON.stringify(user));
    if (token) localStorage.setItem('cc_token', token);
    setAuthNotice('');
    setCurrentUser(user);
    setRoute(resolveAppRoute('/dashboard'));
    if (typeof window !== 'undefined' && window.location.pathname !== '/dashboard') {
      window.history.pushState(null, '', '/dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLogout = useCallback(async () => {
    const tok = adminSession?.token;
    setAdminSession(null);
    if (tok) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` },
        });
      } catch {
        // non-fatal
      }
    }
  }, [adminSession]);

  const seo = useMemo(() => {
    let origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.convertb.com';
    if (typeof window !== 'undefined' && window.location.hostname.toLowerCase() === 'convertb.com') {
      origin = 'https://www.convertb.com';
    }
    return buildSeoMetadata(route, origin);
  }, [route]);

  const refreshStats = useCallback(async () => {
    try {
      const resp = await fetch('/api/stats');
      if (resp.ok) {
        const data = (await resp.json()) as StatsData;
        setStats(data);
      }
    } catch {
      // non-fatal
    }
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const resp = await fetch('/api/config');
      if (resp.ok) {
        const data = await resp.json();
        setPublicConfig(data);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    refreshStats();
    refreshPublicConfig();
  }, [refreshStats, refreshPublicConfig]);

  useEffect(() => {
    if (publicConfig?.adsEnabled) {
      if (publicConfig.headerAdHtml) {
        void fetch('/api/ads/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot: 'header', type: 'impression' }),
        }).catch(() => {});
      }
      if (publicConfig.footerAdHtml) {
        void fetch('/api/ads/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot: 'footer', type: 'impression' }),
        }).catch(() => {});
      }
      if (publicConfig.sidebarAdHtml) {
        void fetch('/api/ads/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot: 'sidebar', type: 'impression' }),
        }).catch(() => {});
      }
    }
  }, [publicConfig?.adsEnabled, publicConfig?.headerAdHtml, publicConfig?.footerAdHtml, publicConfig?.sidebarAdHtml]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('cc_theme_preference', darkMode ? 'dark' : 'light');
    } catch {
      // Preferences stay optional when browser storage is unavailable.
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('cc_local_conversion_preference', localModeEnabled ? 'on' : 'off');
    } catch {
      // Preferences stay optional when browser storage is unavailable.
    }
  }, [localModeEnabled]);

  // Google-compliant, zero-fingerprinting 1st-party page visit analytics (respects DNT, GPC, and opt-out)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (route.kind === 'info' && (route.page === 'admin' || route.page === 'dashboard')) return;
    const currentPath = window.location.pathname || '/';
    let entryPath = currentPath;
    try {
      const savedEntry = sessionStorage.getItem('cc_entry_path');
      if (savedEntry) {
        entryPath = savedEntry;
      } else {
        sessionStorage.setItem('cc_entry_path', currentPath);
      }
    } catch {
      // ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    const width = window.innerWidth;
    const viewportClass: 'desktop' | 'tablet' | 'mobile' =
      width >= 1024 ? 'desktop' : width >= 640 ? 'tablet' : 'mobile';

    // Analytics is opt-in: no visit data is recorded until the visitor accepts.
    let optedOut = true;
    try {
      optedOut = localStorage.getItem('cc_privacy_notice') !== 'accepted' ||
        localStorage.getItem('cc_analytics_optout') === '1' ||
        navigator.doNotTrack === '1' ||
        Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
    } catch {
      optedOut = true;
    }

    let timezoneRegion: string | undefined;
    try {
      timezoneRegion = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      timezoneRegion = undefined;
    }

    void fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: currentPath,
        entryPath,
        referrer: document.referrer || undefined,
        acceptLanguage: navigator.language || undefined,
        timezoneRegion,
        viewportClass,
        utmSource: params.get('utm_source') || undefined,
        utmMedium: params.get('utm_medium') || undefined,
        utmCampaign: params.get('utm_campaign') || undefined,
        utmTerm: params.get('utm_term') || undefined,
        urlQuery: params.get('q') || params.get('query') || undefined,
        optedOut,
      }),
    }).catch(() => {});
  }, [route.path, route.kind]);

  // Keep document <head> SEO tags, canonical link, and Schema.org JSON-LD synchronized on SPA navigation
  useEffect(() => {
    document.title = seo.title;
    upsertMeta('name', 'description', seo.description);
    if (seo.keywords && seo.keywords.length > 0) {
      upsertMeta('name', 'keywords', seo.keywords.join(', '));
    } else {
      const kwEl = document.head.querySelector('meta[name="keywords"]');
      if (kwEl) kwEl.remove();
    }
    upsertMeta('property', 'og:type', seo.ogType);
    upsertMeta('property', 'og:title', seo.ogTitle);
    upsertMeta('property', 'og:description', seo.ogDescription);
    upsertMeta('property', 'og:url', seo.ogUrl);
    upsertMeta('property', 'og:site_name', seo.ogSiteName);
    upsertMeta('property', 'og:image', seo.ogImageUrl || `${window.location.origin}/og-image.png`);
    upsertMeta('name', 'twitter:title', seo.twitterTitle);
    upsertMeta('name', 'twitter:description', seo.twitterDescription);
    upsertMeta('name', 'twitter:image', seo.ogImageUrl || `${window.location.origin}/og-image.png`);
    if (seo.robots) {
      upsertMeta('name', 'robots', seo.robots);
    } else {
      const robotsEl = document.head.querySelector('meta[name="robots"]');
      if (robotsEl) robotsEl.remove();
    }

    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = seo.canonicalUrl;

    let ldScript = document.getElementById('cc-jsonld') as HTMLScriptElement | null;
    const validJsonLd = seo.jsonLd.filter((item) => validateJsonLd(item));
    if (validJsonLd.length > 0) {
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.id = 'cc-jsonld';
        ldScript.type = 'application/ld+json';
        document.head.appendChild(ldScript);
      }
      ldScript.textContent = JSON.stringify(validJsonLd.length === 1 ? validJsonLd[0] : validJsonLd);
    } else if (ldScript) {
      ldScript.remove();
    }

    let faqLdScript = document.getElementById('cc-faq-jsonld') as HTMLScriptElement | null;
    const faqLdObj = buildFaqPageJsonLd(seo.faqItems);
    if (faqLdObj && validateJsonLd(faqLdObj)) {
      if (!faqLdScript) {
        faqLdScript = document.createElement('script');
        faqLdScript.id = 'cc-faq-jsonld';
        faqLdScript.type = 'application/ld+json';
        document.head.appendChild(faqLdScript);
      }
      faqLdScript.textContent = JSON.stringify(faqLdObj);
    } else if (faqLdScript) {
      faqLdScript.remove();
    }
  }, [seo]);

  const applyResolvedRoute = useCallback((nextRoute: ResolvedAppRoute, shouldScroll = true) => {
    if (nextRoute.kind === 'info' && nextRoute.page === 'dashboard') {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('cc_user') : null;
      const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
      const isLoggedOut = typeof window !== 'undefined' && localStorage.getItem('cc_logged_out') === 'true';
      if (!currentUser && (!stored || !token || isLoggedOut)) {
        setAuthNotice('Please sign in to access your Dashboard.');
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.history.replaceState(null, '', '/login');
        }
        setRoute(resolveAppRoute('/login'));
        return;
      }
    } else if (nextRoute.kind !== 'info' || nextRoute.page !== 'login') {
      setAuthNotice('');
    }
    setRoute(nextRoute);
    if (nextRoute.kind === 'pair') {
      setSourceFormat(nextRoute.from);
      setTargetFormat(nextRoute.to);
      setActiveModal(null);
      if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextRoute.kind === 'format' || nextRoute.kind === 'category' || nextRoute.kind === 'tool') {
      setSourceFormat(nextRoute.defaultFrom);
      setTargetFormat(nextRoute.defaultTo);
      setActiveModal(null);
      if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextRoute.kind === 'info' || nextRoute.kind === 'blogArticle' || nextRoute.kind === 'blogPairArticle') {
      setActiveModal(null);
      if ('apiPage' in nextRoute && nextRoute.apiPage) {
        setSourceFormat(nextRoute.apiPage.defaultFrom);
        setTargetFormat(nextRoute.apiPage.defaultTo);
      }
      if (nextRoute.page === 'imprint') {
        requestAnimationFrame(() => {
          document.getElementById('imprint')?.scrollIntoView({ behavior: 'smooth' });
        });
      } else if (nextRoute.page === 'dashboard') {
        if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (shouldScroll) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      setSourceFormat(nextRoute.defaultFrom);
      setTargetFormat(nextRoute.defaultTo);
      setUserPickedFormats(false);
      setActiveModal(null);
      if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentUser]);

  useEffect(() => {
    const onPopState = () => {
      const next = resolveAppRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      applyResolvedRoute(next, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyResolvedRoute]);

  const navigateTo = useCallback(
    (targetPath: string) => {
      const [rawPath, rawHash] = targetPath.split('#');
      const [pathname, search = ''] = rawPath.split('?');
      const normalizedPath = pathname || '/';
      const hash = rawHash ? `#${rawHash}` : '';
      const fullUrl = `${normalizedPath}${search ? `?${search}` : ''}${hash}`;

      if (window.location.pathname + window.location.search + window.location.hash !== fullUrl) {
        window.history.pushState(null, '', fullUrl);
      }

      const resolved = resolveAppRoute(normalizedPath, search ? `?${search}` : '', hash);
      applyResolvedRoute(resolved, true);
    },
    [applyResolvedRoute]
  );

  const handleChangeFormats = (from: string, to: string) => {
    setUserPickedFormats(true);
    setSourceFormat(from);
    setTargetFormat(to);
    if (route.kind === 'pair') {
      const nextPairUrl = getPairPath(from, to);
      window.history.replaceState(null, '', nextPairUrl);
      setRoute(resolveAppRoute(nextPairUrl));
    }
  };

  const handleAutoShowcaseStep = useCallback((from: string, to: string) => {
    setSourceFormat(from);
    setTargetFormat(to);
  }, []);

  const handleAddFiles = (files: File[], preferredTarget?: string) => {
    const newItems: QueueItem[] = files.map((file) => {
      const ext = normalizeExtension(file.name) || sourceFormat;
      const supported = getSupportedTargets(ext);
      const chosenTarget =
        preferredTarget && supported.includes(preferredTarget)
          ? preferredTarget
          : ext === sourceFormat && supported.includes(targetFormat)
            ? targetFormat
            : getDefaultTargetForSource(ext);

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        filename: file.name,
        sizeBytes: file.size,
        fromFormat: ext,
        toFormat: chosenTarget,
        options: {},
        status: 'ready',
        progress: 0,
      };
    });

    if (newItems[0]) {
      setSourceFormat(newItems[0].fromFormat);
      setTargetFormat(newItems[0].toFormat);
    }

    setQueue((prev) => [...prev, ...newItems]);
  };

  const handleUpdateItem = (id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleRemoveItem = async (id: string) => {
    const existing = queue.find((q) => q.id === id);
    setQueue((prev) => prev.filter((item) => item.id !== id));
    if (existing?.inlineBlobUrl) {
      URL.revokeObjectURL(existing.inlineBlobUrl);
    }
    if (existing?.jobId) {
      fetch(`/api/jobs/${existing.jobId}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const convertItem = async (item: QueueItem) => {
    handleUpdateItem(item.id, { status: 'converting', progress: 35, error: undefined });

    if (localModeEnabled && canConvertLocally(item.fromFormat, item.toFormat, item.options)) {
      try {
        const localRes = await convertLocally(item.file, item.fromFormat, item.toFormat, item.options);
        if (item.inlineBlobUrl) {
          URL.revokeObjectURL(item.inlineBlobUrl);
        }
        const blobUrl = URL.createObjectURL(localRes.blob);
        handleUpdateItem(item.id, {
          status: 'finished',
          progress: 100,
          processedLocally: true,
          outputFilename: localRes.outputFilename,
          outputFormat: localRes.outputFormat,
          outputSizeBytes: localRes.sizeBytes,
          mimeType: localRes.mimeType,
          engineUsed: localRes.engineUsed,
          durationMs: localRes.durationMs,
          downloadUrl: blobUrl,
          previewUrl: blobUrl,
          inlineBlobUrl: blobUrl,
        });

        return;
      } catch {
        // Fall through seamlessly to server engine if browser decoder cannot handle this specific file
      }
    }

    const formData = new FormData();
    formData.append('file', item.file);
    formData.append('fromFormat', item.fromFormat);
    formData.append('toFormat', item.toFormat);
    formData.append('options', JSON.stringify(item.options));

    try {
      const serverUploadMaxMb = publicConfig?.serverUploadMaxMb ?? publicConfig?.maxUploadMb ?? 150;
      if (item.file.size > serverUploadMaxMb * 1024 * 1024) {
        throw new Error(`This conversion needs the server, which accepts files up to ${serverUploadMaxMb} MB on this deployment. This file may still work with a browser-only conversion if you choose a supported format pair.`);
      }
      const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
      const resp = await fetch('/api/convert', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Conversion failed.');
      }

      if (item.inlineBlobUrl) {
        URL.revokeObjectURL(item.inlineBlobUrl);
      }
      const blobUrl = createBlobUrlFromBase64(data.inlineDataBase64, data.mimeType);
      handleUpdateItem(item.id, {
        status: 'finished',
        progress: 100,
        processedLocally: false,
        jobId: data.jobId,
        outputFilename: data.outputFilename,
        outputFormat: data.outputFormat,
        outputSizeBytes: data.sizeBytes,
        mimeType: data.mimeType,
        engineUsed: data.engineUsed,
        durationMs: data.durationMs,
        downloadUrl: blobUrl || data.downloadUrl,
        previewUrl: blobUrl || data.previewUrl,
        inlineBlobUrl: blobUrl,
      });

      if (data.stats) {
        setStats(data.stats);
      } else {
        refreshStats();
      }
    } catch (err) {
      handleUpdateItem(item.id, {
        status: 'error',
        progress: 0,
        error: (err as Error).message,
      });
    }
  };

  const handleConvertSingle = (id: string) => {
    const item = queue.find((q) => q.id === id);
    if (item) {
      void convertItem(item);
    }
  };

  const handleConvertAll = async () => {
    const targets = queue.filter((q) => q.status === 'ready' || q.status === 'error');
    for (const item of targets) {
      await convertItem(item);
    }
  };

  const handleClearFinished = () => {
    const finished = queue.filter((q) => q.status === 'finished');
    setQueue((prev) => prev.filter((q) => q.status !== 'finished'));
    for (const item of finished) {
      if (item.inlineBlobUrl) {
        URL.revokeObjectURL(item.inlineBlobUrl);
      }
      if (item.jobId) {
        fetch(`/api/jobs/${item.jobId}`, { method: 'DELETE' }).catch(() => {});
      }
    }
  };

  const handleDownloadAllZip = async () => {
    const finished = queue.filter((q) => q.status === 'finished');
    if (finished.length === 0) return;

    const hasLocalOnly = finished.some((q) => !q.jobId && q.downloadUrl);
    if (hasLocalOnly) {
      const entries: { filename: string; data: Uint8Array }[] = [];
      for (const item of finished) {
        if (!item.downloadUrl) continue;
        const resp = await fetch(item.downloadUrl);
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        entries.push({
          filename: item.outputFilename || item.filename,
          data: new Uint8Array(buf),
        });
      }
      if (entries.length === 0) {
        throw new Error('No converted outputs are available to archive.');
      }
      const zipBlob = buildZipBlob(entries);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'convertbytes-batch.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return;
    }

    const jobIds = finished.filter((q) => q.jobId).map((q) => q.jobId!);
    if (jobIds.length === 0) return;

    const resp = await fetch('/api/jobs/batch-zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobIds }),
    });
    if (!resp.ok) {
      let message = 'Failed to create batch ZIP archive.';
      try {
        const data = (await resp.json()) as { error?: string };
        if (data?.error) message = data.error;
      } catch {
        // non-JSON response fallback
      }
      throw new Error(message);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'convertbytes-batch.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveOptions = (id: string, options: ConversionOptions) => {
    handleUpdateItem(id, { options });
  };

  const handleSubmitFeedback = async (id: string, rating: number, comment: string) => {
    const target = queue.find((q) => q.id === id);
    if (!target) return;

    handleUpdateItem(id, {
      feedback: {
        rating,
        comment: comment.trim() || undefined,
        submitted: Boolean(target.feedback?.submitted),
        submitting: true,
        error: undefined,
      },
    });

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
      const resp = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          jobId: target.jobId || target.id,
          rating,
          comment,
          fromFormat: target.fromFormat,
          toFormat: target.outputFormat || target.toFormat,
          engineUsed: target.engineUsed,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not save feedback.');
      }

      handleUpdateItem(id, {
        feedback: {
          rating,
          comment: comment.trim() || undefined,
          submitted: true,
          submitting: false,
          error: undefined,
        },
      });
    } catch (err) {
      const message = (err as Error).message || 'Could not save feedback.';
      handleUpdateItem(id, {
        feedback: {
          rating,
          comment: comment.trim() || undefined,
          submitted: Boolean(target.feedback?.submitted),
          submitting: false,
          error: message,
        },
      });
      throw err;
    }
  };

  const handleUrlConverted = (result: {
    jobId: string;
    inputFilename: string;
    inputFormat: string;
    inputSizeBytes: number;
    outputFilename: string;
    outputFormat: string;
    sizeBytes: number;
    mimeType: string;
    engineUsed: string;
    durationMs: number;
    downloadUrl: string;
    previewUrl: string;
    inlineDataBase64?: string;
  }) => {
    const dummyFile = new File([], result.inputFilename);
    const blobUrl = createBlobUrlFromBase64(result.inlineDataBase64, result.mimeType);
    const newItem: QueueItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file: dummyFile,
      filename: result.inputFilename,
      sizeBytes: result.inputSizeBytes,
      fromFormat: result.inputFormat,
      toFormat: result.outputFormat,
      options: {},
      status: 'finished',
      progress: 100,
      jobId: result.jobId,
      outputFilename: result.outputFilename,
      outputFormat: result.outputFormat,
      outputSizeBytes: result.sizeBytes,
      mimeType: result.mimeType,
      engineUsed: result.engineUsed,
      durationMs: result.durationMs,
      downloadUrl: blobUrl || result.downloadUrl,
      previewUrl: blobUrl || result.previewUrl,
      inlineBlobUrl: blobUrl,
    };
    setQueue((prev) => [...prev, newItem]);
    refreshStats();
  };

  const handleCaptureUrl = async (url: string, toFormat: string, options: { captureDevice: 'desktop' | 'tablet' | 'mobile'; captureMode: 'viewport' | 'full-page'; captureWaitMs: number }) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
    const resp = await fetch('/api/convert/url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ url, toFormat, options }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Website capture failed.');
    }
    handleUrlConverted(data);
  };

  const handleMergePdfs = async () => {
    const pdfItems = queue.filter((q) => q.fromFormat === 'PDF' && q.file.size > 0);
    if (pdfItems.length < 2) return;
    const formData = new FormData();
    for (const item of pdfItems) {
      formData.append('files', item.file);
    }
    const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
    const resp = await fetch('/api/merge-pdf', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'PDF merge failed.');
    }
    handleUrlConverted(data);
  };

  const isConvertingAny = queue.some((q) => q.status === 'converting');
  const convertingQueueItems = queue.filter((q) => q.status === 'converting');
  const globalBatchProgress = convertingQueueItems.length > 0
    ? Math.round(convertingQueueItems.reduce((acc, q) => acc + (q.progress || 0), 0) / convertingQueueItems.length)
    : queue.every((q) => q.status === 'finished') && queue.length > 0 ? 100 : 0;
  const routeCategory = route.kind === 'category' ? route.category.id : undefined;

  if (route.kind === 'info' && route.page === 'admin') {
    return (
      <div className="min-h-screen flex flex-col bg-[#fafafa] dark:bg-[#121212] text-neutral-900 dark:text-neutral-100">
        <Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-sm text-neutral-500">Loading admin workspace…</div>}>
          {!adminSession ? (
            <AdminGate onAuthenticated={setAdminSession} onNavigate={navigateTo} />
          ) : (
            <AdminDashboard
              key={adminSession.username}
              adminSession={adminSession}
              onNavigate={navigateTo}
              onLogout={handleAdminLogout}
              onUsernameUpdated={(username) =>
                setAdminSession((prev) => (prev ? { ...prev, username } : prev))
              }
              onSettingsUpdated={refreshPublicConfig}
            />
          )}
        </Suspense>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] dark:bg-[#141414] text-neutral-900 dark:text-neutral-100">
      <Navbar
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        onNavigate={navigateTo}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {(publicConfig?.maintenanceMode || publicConfig?.announcementBanner) && (
        <div
          className={`px-4 py-2 text-center text-xs font-medium border-b ${
            publicConfig.maintenanceMode
              ? 'bg-[#b5302d] text-white border-[#9b2724]'
              : 'bg-neutral-900 dark:bg-[#1f1f1f] text-neutral-100 border-white/10'
          }`}
        >
          {publicConfig.maintenanceMode
            ? 'Scheduled maintenance in progress: file conversions are temporarily paused.'
            : publicConfig.announcementBanner}
        </div>
      )}

      {publicConfig?.adsEnabled && publicConfig?.headerAdHtml && (
        <div
          onClick={() => {
            void fetch('/api/ads/event', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slot: 'header', type: 'click' }),
            }).catch(() => {});
          }}
          className="w-full bg-neutral-100 dark:bg-[#1a1a1a] border-b border-neutral-200 dark:border-white/10 py-3 px-4 text-center overflow-x-auto cursor-pointer"
          dangerouslySetInnerHTML={{ __html: publicConfig.headerAdHtml }}
        />
      )}

      <main className="flex-1">
        <Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-sm text-neutral-500">Loading page…</div>}>
        {route.kind === 'blogArticle' || route.kind === 'blogPairArticle' ? (
          <BlogPage route={route} onNavigate={navigateTo} />
        ) : route.kind === 'info' ? (
          <>
            {(route.page === 'privacy' ||
              route.page === 'terms' ||
              route.page === 'cookies' ||
              route.page === 'dmca') && (
              <LegalDocumentPage
                kind={route.page}
                title={seo.h1}
                lead={seo.heroLead}
                onNavigate={navigateTo}
              />
            )}
            {route.page === 'blog' && (
              <BlogPage route={route} title={seo.h1} onNavigate={navigateTo} />
            )}
            {route.page === 'pricing' && (
              <PricingPage title={seo.h1} lead={seo.heroLead} onNavigate={navigateTo} />
            )}
            {route.page === 'security' && (
              <SecurityPage title={seo.h1} lead={seo.heroLead} onNavigate={navigateTo} />
            )}
            {(route.page === 'about' || route.page === 'imprint') && (
              <AboutPage title={seo.h1} lead={seo.heroLead} onNavigate={navigateTo} />
            )}
            {route.page === 'contact' && (
              <ContactPage title={seo.h1} lead={seo.heroLead} onNavigate={navigateTo} />
            )}
            {route.page === 'status' && <StatusPage title={seo.h1} lead={seo.heroLead} />}
            {route.page === 'login' && (
              <AuthPages
                mode="login"
                notice={authNotice}
                onNavigate={navigateTo}
                onLoginSuccess={handleLoginSuccess}
              />
            )}
            {route.page === 'register' && (
              <AuthPages mode="register" onNavigate={navigateTo} onLoginSuccess={handleLoginSuccess} />
            )}
            {route.page === 'verifyEmail' && (
              <AuthPages mode="verify" onNavigate={navigateTo} onLoginSuccess={handleLoginSuccess} />
            )}
            {route.page === 'dashboard' &&
              (currentUser ? (
                <Dashboard
                  key={route.path + currentUser.email}
                  currentUser={currentUser}
                  onNavigate={navigateTo}
                  onLogout={handleLogout}
                  onUserUpdated={(updated) => setCurrentUser(updated)}
                />
              ) : (
                <AuthPages
                  mode="login"
                  notice={authNotice || 'Please sign in to access your Dashboard.'}
                  onNavigate={navigateTo}
                  onLoginSuccess={handleLoginSuccess}
                />
              ))}
            {route.page === 'api' && route.apiPage && (
              <ApiDeveloperPage
                apiPage={route.apiPage}
                onNavigate={navigateTo}
                onJobCompleted={refreshStats}
              />
            )}
          </>
        ) : (
          <>
            <HeroConverter
              heroTitle={seo.h1}
              heroSubtitle={seo.heroLead}
              sourceFormat={sourceFormat}
              targetFormat={targetFormat}
              onChangeFormats={handleChangeFormats}
              queue={queue}
              onAddFiles={handleAddFiles}
              onUpdateItem={handleUpdateItem}
              onRemoveItem={handleRemoveItem}
              onConvertAll={handleConvertAll}
              onConvertSingle={handleConvertSingle}
              onOpenOptions={(item) => setEditingOptionsItem(item)}
              onOpenPreview={(item) => setPreviewItem(item)}
              onOpenUrlImport={() => setUrlImportOpen(true)}
              onClearFinished={handleClearFinished}
              onDownloadAllZip={handleDownloadAllZip}
              isConvertingAny={isConvertingAny}
              globalBatchProgress={globalBatchProgress}
              autoShowcase={route.kind === 'home' && !userPickedFormats && activeModal === null}
              onAutoShowcaseStep={handleAutoShowcaseStep}
              urlCaptureMode={route.kind === 'tool' && Boolean(route.tool.openUrlImport)}
              isMergePdfMode={route.kind === 'tool' && route.tool.path === '/merge-pdf'}
              onCaptureUrl={handleCaptureUrl}
              onMergePdfs={handleMergePdfs}
              onSubmitFeedback={handleSubmitFeedback}
              localModeEnabled={localModeEnabled}
              onToggleLocalMode={() => setLocalModeEnabled((prev) => !prev)}
            />

            <FormatDetailsSection route={route} onNavigate={navigateTo} />

            {publicConfig?.adsEnabled && publicConfig?.sidebarAdHtml && (
              <div className="max-w-[1140px] mx-auto px-5 sm:px-8 pt-6">
                <div
                  onClick={() => {
                    void fetch('/api/ads/event', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ slot: 'sidebar', type: 'click' }),
                    }).catch(() => {});
                  }}
                  className="w-full rounded-xl bg-neutral-100 dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/10 p-4 text-center overflow-x-auto cursor-pointer"
                  dangerouslySetInnerHTML={{ __html: publicConfig.sidebarAdHtml }}
                />
              </div>
            )}

            <div
              className="bg-[#fafafa] dark:bg-[#141414] pt-4 sm:pt-5 pb-6 px-5 sm:px-8"
            >
              <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-8 items-start">
                <FormatCatalog
                  onSelectConversion={handleChangeFormats}
                  onNavigate={navigateTo}
                  routeCategory={routeCategory}
                  initialSearchQuery={route.kind === 'home' ? route.searchQuery : undefined}
                />
                <SecuritySection onOpenModal={(m) => setActiveModal(m)} onNavigate={navigateTo} />
                <ApiSection onOpenModal={(m) => setActiveModal(m)} onNavigate={navigateTo} />
                <QualitySection />
              </div>
            </div>

            <ConversionGuideFaqSection
              howToTitle={seo.howToTitle}
              howToSteps={seo.howToSteps}
              faqTitle={seo.faqTitle}
              faqItems={seo.faqItems}
            />

            <TrustedStatsStrip stats={stats} />
          </>
        )}
        </Suspense>
      </main>

      {publicConfig?.adsEnabled && publicConfig?.footerAdHtml && (
        <div
          onClick={() => {
            void fetch('/api/ads/event', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slot: 'footer', type: 'click' }),
            }).catch(() => {});
          }}
          className="w-full bg-neutral-100 dark:bg-[#1a1a1a] border-t border-neutral-200 dark:border-white/10 py-3 px-4 text-center overflow-x-auto cursor-pointer"
          dangerouslySetInnerHTML={{ __html: publicConfig.footerAdHtml }}
        />
      )}

      <Footer
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        onNavigate={navigateTo}
      />

      {editingOptionsItem && (
        <OptionsModal
          item={editingOptionsItem}
          onClose={() => setEditingOptionsItem(null)}
          onSave={handleSaveOptions}
        />
      )}

      {previewItem && (
        <PreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}

      {urlImportOpen && (
        <UrlImportModal
          defaultTarget={targetFormat}
          onClose={() => setUrlImportOpen(false)}
          onConverted={handleUrlConverted}
        />
      )}

      {activeModal === 'api' && (
        <ApiExplorerModal
          onClose={() => setActiveModal(null)}
          onJobCompleted={refreshStats}
        />
      )}

      {activeModal && activeModal !== 'api' && (
        <InfoModal type={activeModal} onClose={() => setActiveModal(null)} />
      )}

      {!privacyNoticeDone &&
        !(
          route.kind === 'info' &&
          (route.page === 'login' || route.page === 'register' || route.page === 'dashboard')
        ) && (
          <aside
            aria-label="Privacy and cookie preferences"
            className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-40 rounded-xl border border-neutral-200 dark:border-white/15 bg-white/95 dark:bg-[#191919]/95 backdrop-blur-md shadow-xl p-3.5 text-xs"
          >
            <div className="flex flex-col gap-2.5">
              <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                Optional analytics are off until you accept; no raw IPs or fingerprinting. Server files auto-delete in 15 min.{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/privacy');
                  }}
                  className="text-[#c84844] hover:underline font-medium"
                >
                  Privacy
                </a>
                {' · '}
                <a
                  href="/cookies"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/cookies');
                  }}
                  className="text-[#c84844] hover:underline font-medium"
                >
                  Cookies
                </a>
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem('cc_analytics_optout', '1');
                      localStorage.setItem('cc_privacy_notice', 'opted-out');
                    } catch {
                      // ignore
                    }
                    setPrivacyNoticeDone(true);
                  }}
                  className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 font-medium cursor-pointer"
                >
                  Opt Out
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem('cc_analytics_optout', '0');
                      localStorage.setItem('cc_privacy_notice', 'accepted');
                    } catch {
                      // ignore
                    }
                    setPrivacyNoticeDone(true);
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white font-semibold cursor-pointer"
                >
                  Accept
                </button>
              </div>
            </div>
          </aside>
        )}
    </div>
  );
}
