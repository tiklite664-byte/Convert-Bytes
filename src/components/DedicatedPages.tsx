import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  Copy,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Globe,
  Grid,
  Image as ImageIcon,
  Layers,
  List,
  Loader2,
  Lock,
  Mail,
  Music,
  PenTool,
  Play,
  Presentation,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Type,
  Webhook,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  BLOG_POSTS,
  getAllPairBlogEntries,
  resolveBlogArticleBySlug,
  type FullBlogArticle,
} from '../utils/blogData';
import type { ApiPageRouteMeta, ResolvedAppRoute } from '../utils/seo';
import { API_PAGE_ROUTES, CATEGORY_CONVERTER_ROUTES, INFO_PAGE_META } from '../utils/seo';
import { FORMAT_CATALOG, FORMAT_CATEGORIES, type FormatCategoryId } from '../data/formats';
import { getCatalogSummary } from '../utils/conversionLogic';
import { buildApiJobPayload, formatBytes } from '../utils/conversionLogic';

interface PageNavProps {
  onNavigate: (path: string) => void;
  title?: string;
  lead?: string;
}

/* ============================================================================
 * 1. LEGAL PAGES: /privacy & /terms (Sticky TOC + Editorial Sections)
 * ========================================================================== */

interface LegalSection {
  id: string;
  title: string;
  body: string[];
  bullets?: string[];
}

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: 'contact-info',
    title: '1. Operator Identity & Contact Information',
    body: [
      'Convert Bytes operates as an independent, self-contained file conversion workspace running bundled conversion engines directly on our Node.js server runtime.',
      'Canonical Domain: Convert Bytes runs exclusively at www.convertb.com as a standalone open-engine conversion platform.',
    ],
    bullets: [
      'Operator: Convert Bytes (Independent Engineering Project)',
      'Support Email: support@convertb.com',
      'Contact form sends inquiries by email when support email delivery is configured; otherwise it displays a direct support email fallback',
      'Service Scope: Free browser conversion queue, optional user dashboard, and REST /api/v2/jobs endpoints',
    ],
  },
  {
    id: 'data-processing',
    title: '2. Data Processing on Convert Bytes',
    body: [
      'When you upload a file or provide a public URL via By URL or /api/v2/jobs, your input is written strictly into an isolated temporary job directory allocated exclusively to that request.',
      'We process the file solely to execute your requested conversion (for example, rendering PDF pages, transcoding audio/video, converting documents, or optimizing images).',
    ],
    bullets: [
      'Source files are deleted immediately after conversion finishes',
      'Converted output artifacts expire automatically after 15 minutes',
      'You can trigger immediate deletion at any time using the Delete button on any finished queue row or via DELETE /api/jobs/:id',
    ],
  },
  {
    id: 'storage-retention',
    title: '3. Data Deletion & Telemetry Storage',
    body: [
      'No permanent user document repository or background content indexing exists. A background sweeper inspects temporary job workspaces every 60 seconds and purges any expired artifacts exceeding the 15-minute retention window.',
      'Optional first-party analytics are off until you accept the privacy notice. After consent, the service may retain page paths, referrer domains, approximate country, browser/device categories, language, campaign labels, and site-search terms for traffic and product reporting; raw IP addresses and uploaded file contents are not stored in those analytics. DNT, GPC, and the opt-out control disable visitor and search analytics. Because this workspace has no external security audit or commercial DPA, avoid uploading regulated or highly sensitive files.',
    ],
  },
  {
    id: 'security-controls',
    title: '4. URL Fetching & Archive Security',
    body: [
      'To protect infrastructure and users against server-side request forgery (SSRF) and malicious containers, every remote import and archive unpack passes strict pre-execution checks.',
    ],
    bullets: [
      'URL imports validate HTTP/HTTPS schemes and block localhost, loopback, link-local, and private RFC1918 IP ranges',
      'Archive unpacking enforces strict path-traversal (ZipSlip) normalization before writing temporary files',
      'Conversions execute via bundled JavaScript, WASM, and Node native packages (Sharp/libvips, PDF-Lib, PDF.js, SheetJS, Mammoth, Fonteditor, Archiver) plus a bundled static FFmpeg binary without system-wide host OS dependencies',
    ],
  },
  {
    id: 'cookies-storage',
    title: '5. Privacy-First Analytics, Advertising & Cookies',
    body: [
      'Convert Bytes strictly follows Google Search & Privacy guidelines: we do NOT run device fingerprinting (no Canvas, WebGL, or AudioContext fingerprinting), do NOT sell visitor profiles, and never store raw visitor IP addresses on disk.',
      'Optional first-party analytics are off until you accept the privacy notice. After consent, page paths, referrer domains, approximate country, browser/device categories, language, campaign labels, and site-search terms may be retained for traffic and product reporting. A pseudonymous session hash rotates daily; raw IP addresses and uploaded file contents are not stored in visitor analytics. Browser Do Not Track (DNT: 1), Global Privacy Control (Sec-GPC: 1), and the opt-out control disable this analytics.',
      'Advertising Disclosure: When advertising placements (such as Google AdSense) are enabled by the site administrator, third-party vendors including Google may use cookies to serve ads based on a user’s prior visits to this website or other websites. Users may opt out of personalized advertising by visiting Google Ads Settings (https://adssettings.google.com) or www.aboutads.info.',
      'Optional Accounts: You can convert files anonymously with zero signup. Your sign-in session is kept in this browser. Display name and conversion presets are saved only in this browser on this device; they are not synced, and clearing site data removes them. If you configure a webhook or use the REST API, its URL or API key is sent to our service for server-side authentication or delivery. Personal conversion history and file names are not stored in your account.',
    ],
  },
  {
    id: 'your-rights',
    title: '6. Your Rights & Support Requests',
    body: [
      'Uploaded files cease to exist on disk within at most 15 minutes — or instantaneously upon clicking Delete. Signed-in users can log out at any time to revoke active session tokens, and any visitor can disable 1st-party analytics in one click at /cookies.',
      'If you submit an inquiry via /contact or support@convertb.com, we use your contact details solely to respond to your technical or privacy question.',
    ],
  },
];

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: 'allowed-usage',
    title: '1. Allowed Usage & Scope',
    body: [
      'Convert Bytes provides free browser-based file conversion tools and programmatic REST endpoints for lawful document, image, audio, video, spreadsheet, vector, CAD, ebook, archive, and font processing.',
      'You must hold sufficient rights or authorization for any content submitted to the service.',
    ],
    bullets: [
      'Vercel direct server uploads are limited to 4 MB; URL imports use the configured limit; browser-only conversions depend on the format and device memory',
      'Automated stress-flooding, port scanning via import/url, or probing internal network addresses is strictly prohibited',
      'Temporary download URLs are intended for immediate retrieval within the 15-minute retention window',
    ],
  },
  {
    id: 'retention-sla',
    title: '2. Ephemeral Processing & Best-Effort Availability',
    body: [
      'Files are converted on a best-effort, stateless per-job basis without a commercial SLA. Because output artifacts auto-expire after 15 minutes, Convert Bytes must not be used as persistent cloud file hosting or backup storage.',
    ],
  },
  {
    id: 'api-usage',
    title: '3. REST API & Account Rules',
    body: [
      'Developers may integrate POST /api/v2/jobs (import/url, convert, export/url), POST /api/convert, and GET /api/formats into local tools or workflows.',
      'Signed-in accounts with a verified email receive free unlimited workspace access, custom presets, webhooks, and a persistent API key (`Authorization: Bearer <token>` or `X-API-Key`) to log jobs and trigger webhooks. Requests must supply valid public URLs (HTTP/HTTPS) and supported target formats.',
    ],
  },
  {
    id: 'liability',
    title: '4. Warranties & Limitation of Liability',
    body: [
      'While we employ tested open-source engines including Sharp, PDF-Lib, PDF.js, Mammoth, SheetJS, FFmpeg, Fonteditor, and Archiver, complex proprietary binary inputs may experience structural approximations. Always verify critical outputs before production distribution, and do not submit regulated sensitive data.',
    ],
  },
  {
    id: 'privacy-link',
    title: '5. Privacy & Security Safeguards',
    body: [
      'All file handling is governed strictly by our Privacy Policy (/privacy) and Security overview (/security). We never inspect, sell, or mine uploaded file payloads.',
    ],
  },
];

const COOKIES_SECTIONS: LegalSection[] = [
  {
    id: 'essential-storage',
    title: '1. Essential Functional Storage',
    body: [
      'Convert Bytes keeps browser storage minimal and functional. We store your light/dark theme choice (cc_theme), optional signed-in account session (cc_token), and your privacy notice preference (cc_privacy_notice) locally in your browser so the interface works reliably.',
    ],
  },
  {
    id: 'privacy-analytics',
    title: '2. Privacy-First Analytics (Zero Fingerprinting)',
    body: [
      'First-party analytics are off until you accept the privacy notice. After consent, they do not use third-party tracking cookies, canvas/WebGL/font fingerprints, or persisted raw IP addresses. They may retain page paths, referrer domains, approximate country, browser/device categories, language, campaign labels, and site-search terms for traffic reports.',
      'The pseudonymous session hash rotates every 24 UTC hours. Browser Do Not Track (DNT), Global Privacy Control (Sec-GPC), and your opt-out choice disable visit and search analytics.',
    ],
    bullets: [
      'No cross-site tracking or behavioral profiling',
      'No raw IP addresses written to database or logs',
      'Instant 1-click opt-out available below',
    ],
  },
  {
    id: 'adsense-cookies',
    title: '3. Google AdSense & Third-Party Ad Cookies',
    body: [
      'When advertising is active on public converter pages, third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to this website or other websites.',
      'Google’s use of advertising cookies enables it and its partners to serve ads to users based on their visit to this site and/or other sites on the Internet.',
    ],
    bullets: [
      'Opt out of personalized Google advertising at https://adssettings.google.com',
      'Opt out of third-party vendor personalized ad cookies at https://www.aboutads.info/choices/',
    ],
  },
];

const DMCA_SECTIONS: LegalSection[] = [
  {
    id: 'ephemeral-nature',
    title: '1. Ephemeral Automated Processing Notice',
    body: [
      'Convert Bytes operates strictly as an automated, user-directed file format conversion utility. We do not host public file libraries, searchable user uploads, or permanent user media galleries.',
      'All source uploads are deleted immediately upon conversion completion, and temporary converted output links expire automatically within 15 minutes (or immediately upon user deletion).',
    ],
  },
  {
    id: 'takedown-procedure',
    title: '2. Reporting Copyright Concerns (DMCA Notice)',
    body: [
      'We respect intellectual property rights under the Digital Millennium Copyright Act (17 U.S.C. § 512) and applicable international copyright laws. If you believe any page or cached URL reference on Convert Bytes infringes your copyright, please contact our designated agent:',
    ],
    bullets: [
      'Contact Email: support@convertb.com (Subject: DMCA Takedown Notice)',
      'Include identification of the copyrighted work and exact URL in question',
      'Include your contact information and good-faith authorization statement under penalty of perjury',
      'Or use the /contact form; email delivery must be configured for online submissions',
    ],
  },
  {
    id: 'repeat-infringers',
    title: '3. Abuse Prevention & User Responsibility',
    body: [
      'Users may only upload or import files they own or have explicit legal permission to process. Accounts or API keys found automating copyright infringement or URL scraping abuse are suspended immediately.',
    ],
  },
];

export function LegalDocumentPage({
  kind,
  onNavigate,
  title,
  lead,
}: PageNavProps & { kind: 'privacy' | 'terms' | 'cookies' | 'dmca' }) {
  const isPrivacy = kind === 'privacy';
  const isTerms = kind === 'terms';
  const isCookies = kind === 'cookies';
  const sections =
    kind === 'privacy'
      ? PRIVACY_SECTIONS
      : kind === 'terms'
        ? TERMS_SECTIONS
        : kind === 'cookies'
          ? COOKIES_SECTIONS
          : DMCA_SECTIONS;
  const [activeId, setActiveId] = useState(sections[0].id);
  const [showAllUpdates, setShowAllUpdates] = useState(false);
  const [analyticsOptOut, setAnalyticsOptOut] = useState<boolean>(() => {
    try {
      return typeof window === 'undefined' ||
        localStorage.getItem('cc_privacy_notice') !== 'accepted' ||
        localStorage.getItem('cc_analytics_optout') === '1' ||
        navigator.doNotTrack === '1' ||
        Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
    } catch {
      return true;
    }
  });

  const handleToggleOptOut = (nextOptOut: boolean) => {
    const browserOptOut = typeof navigator !== 'undefined' && (
      navigator.doNotTrack === '1' ||
      Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)
    );
    const effectiveOptOut = nextOptOut || browserOptOut;
    setAnalyticsOptOut(effectiveOptOut);
    try {
      localStorage.setItem('cc_analytics_optout', effectiveOptOut ? '1' : '0');
      localStorage.setItem('cc_privacy_notice', nextOptOut ? 'opted-out' : 'accepted');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setActiveId(sections[0].id);
    setShowAllUpdates(false);
  }, [kind, sections]);

  const scrollToSection = (id: string) => {
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const pageTitle = title || INFO_PAGE_META[kind].h1;
  const pageLead = lead || INFO_PAGE_META[kind].heroLead;

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414] min-h-[70vh] py-12 sm:py-16 px-5 sm:px-8">
      <div className="max-w-[1140px] mx-auto">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            November 22, 2026
          </p>
          <h1
            className="mt-2 font-display text-[34px] sm:text-[42px] font-bold tracking-tight text-neutral-900 dark:text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {pageTitle}
          </h1>
          <p className="mt-4 text-[15.5px] text-neutral-600 dark:text-neutral-400 leading-[1.65]">
            {pageLead}
          </p>
        </div>

        {/* Update Notice Banner */}
        <div className="mt-7 p-4 rounded-lg border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a]">
          <div className="text-[13px] text-neutral-700 dark:text-neutral-300">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              November 22, 2026:
            </strong>{' '}
            {isPrivacy
              ? 'Added transparent disclosure for zero-fingerprinting 1st-party analytics, DNT/GPC compliance, and AdSense advertising cookies.'
              : isTerms
                ? 'Updated REST v2 Jobs API task limits and ZipSlip archive safety guidelines.'
                : isCookies
                  ? 'Added 1-click aggregate analytics opt-out toggle and Google AdSense disclosure.'
                  : 'Published designated DMCA agent contact and 15-minute ephemeral retention confirmation.'}
          </div>
          {showAllUpdates && (
            <div className="mt-2.5 pt-2.5 border-t border-neutral-200 dark:border-white/[0.06] text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
              <p>November 15, 2026: Clarified isolated per-job directory lifecycle and immediate DELETE cleanup.</p>
              <p>October 2026: Standardized per-conversion privacy guarantees across {FORMAT_CATALOG.length} indexed formats.</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowAllUpdates((prev) => !prev)}
            className="mt-2 text-xs font-medium text-[#e05b57] hover:underline"
          >
            {showAllUpdates ? 'Hide update history' : 'Show all updates...'}
          </button>
        </div>

        {(isCookies || isPrivacy) && (
          <div className="mt-5 p-4 rounded-lg border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                Privacy-First Aggregate Analytics Preference
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {analyticsOptOut
                  ? 'Analytics are off until you accept the privacy notice or if you opted out / enabled DNT or GPC.'
                  : 'Currently active (uses 24h rotating anonymous hash, zero raw IPs, zero fingerprinting).'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleOptOut(!analyticsOptOut)}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  analyticsOptOut
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10'
                }`}
              >
                {analyticsOptOut ? 'Accept Optional Analytics' : 'Opt Out of Analytics'}
              </button>
            </div>
          </div>
        )}

        <hr className="my-8 border-neutral-200 dark:border-white/[0.08]" />

        {/* Two-Column Editorial Legal Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <aside className="lg:col-span-3 lg:sticky lg:top-8">
            <nav aria-label="Document sections" className="space-y-1.5 text-[13px]">
              {sections.map((sec) => {
                const isActive = activeId === sec.id;
                return (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(sec.id);
                    }}
                    className={`block py-1 transition-colors ${
                      isActive
                        ? 'text-[#e05b57] font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {sec.title}
                  </a>
                );
              })}
              <div className="pt-4 mt-4 border-t border-neutral-200 dark:border-white/[0.08] space-y-1.5 text-xs">
                {[
                  ['/privacy', 'Privacy Policy'],
                  ['/terms', 'Terms of Service'],
                  ['/cookies', 'Cookie & Privacy Preferences'],
                  ['/dmca', 'DMCA & Copyright Policy'],
                  ['/security', 'Security Overview'],
                ].map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(href);
                    }}
                    className="block text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57]"
                  >
                    {label}
                  </a>
                ))}
              </div>
            </nav>
          </aside>

          <div className="lg:col-span-9 space-y-10 max-w-[74ch]">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-8 space-y-3.5">
                <h2 className="font-display text-[21px] sm:text-[23px] font-bold text-neutral-900 dark:text-white tracking-tight">
                  {sec.title}
                </h2>
                {sec.body.map((p, idx) => (
                  <p
                    key={idx}
                    className="text-[14.5px] sm:text-[15px] text-neutral-700 dark:text-neutral-300 leading-[1.7]"
                  >
                    {p}
                  </p>
                ))}
                {sec.bullets && (
                  <ul className="list-disc pl-5 space-y-1.5 text-[14.5px] text-neutral-600 dark:text-neutral-400 leading-[1.65]">
                    {sec.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. BLOG PAGE: /blog & /blog/:slug (Format Guides + Full Pair Directory)
 * ========================================================================== */

interface BlogPageProps extends PageNavProps {
  route?: ResolvedAppRoute;
}

const PAIRS_PER_PAGE = 24;

function getCategoryIcon(categoryId?: string) {
  switch (categoryId) {
    case 'documents':
      return <FileText className="w-3.5 h-3.5" />;
    case 'images':
      return <ImageIcon className="w-3.5 h-3.5" />;
    case 'video':
      return <Film className="w-3.5 h-3.5" />;
    case 'audio':
      return <Music className="w-3.5 h-3.5" />;
    case 'spreadsheets':
      return <FileSpreadsheet className="w-3.5 h-3.5" />;
    case 'slides':
      return <Presentation className="w-3.5 h-3.5" />;
    case 'ebooks':
      return <BookOpen className="w-3.5 h-3.5" />;
    case 'archives':
      return <Archive className="w-3.5 h-3.5" />;
    case 'vector':
      return <PenTool className="w-3.5 h-3.5" />;
    case 'cad':
      return <Layers className="w-3.5 h-3.5" />;
    case 'fonts':
      return <Type className="w-3.5 h-3.5" />;
    default:
      return <Compass className="w-3.5 h-3.5" />;
  }
}

function getCategoryBadgeClass(categoryId?: string): string {
  switch (categoryId) {
    case 'documents':
      return 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20';
    case 'images':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';
    case 'video':
      return 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20';
    case 'audio':
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20';
    case 'spreadsheets':
      return 'bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20';
    case 'slides':
      return 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20';
    case 'ebooks':
      return 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20';
    case 'archives':
      return 'bg-stone-500/10 text-stone-700 dark:text-stone-300 border-stone-500/20';
    case 'vector':
      return 'bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/20';
    case 'cad':
      return 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20';
    case 'fonts':
      return 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20';
    default:
      return 'bg-neutral-500/10 text-neutral-700 dark:text-neutral-300 border-neutral-500/20';
  }
}

function getPaginationRange(current: number, total: number): (number | string)[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
}

function ArticleCoverImage({
  src,
  alt,
  className = '',
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const [imgSrc, setImgSrc] = useState(src);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setImgSrc(src);
    setIsLoaded(false);
  }, [src]);

  return (
    <div className={`relative overflow-hidden bg-neutral-900 ${className}`}>
      <img
        src={imgSrc}
        alt={alt}
        width={1200}
        height={630}
        loading={eager ? 'eager' : 'lazy'}
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          if (imgSrc !== '/og-image.png') {
            setImgSrc('/og-image.png');
          }
        }}
        className={`w-full aspect-[1200/630] object-cover transition-opacity duration-300 ${
          isLoaded ? 'opacity-100' : 'opacity-85'
        }`}
      />
    </div>
  );
}

function BlogArticleView({
  article,
  onNavigate,
}: {
  article: FullBlogArticle;
  onNavigate: (path: string) => void;
}) {
  const isDirectPair = Boolean(article.from && article.to);

  return (
    <div className="bg-[#fafafa] dark:bg-[#121212] min-h-[80vh] py-8 sm:py-14 px-4 sm:px-8">
      <div className="max-w-[880px] mx-auto space-y-8">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] text-neutral-500 dark:text-neutral-400"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors"
          >
            Convert Bytes
          </a>
          <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">/</span>
          <a
            href="/blog"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/blog');
            }}
            className="hover:text-neutral-900 dark:hover:text-white transition-colors"
          >
            Blog & Guides
          </a>
          <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">/</span>
          <span className="text-neutral-900 dark:text-neutral-200 font-medium truncate max-w-[280px] sm:max-w-[420px]">
            {isDirectPair ? `${article.from} to ${article.to} Guide` : article.title}
          </span>
        </nav>

        {/* Main Article Document */}
        <article className="bg-white dark:bg-[#1a1a1a] border border-neutral-200/90 dark:border-white/[0.08] rounded-2xl p-6 sm:p-10 md:p-12 shadow-xs space-y-8">
          <header className="space-y-5">
            {/* Metadata Chips */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-neutral-600 dark:text-neutral-400">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-semibold border ${getCategoryBadgeClass(
                  article.categoryId
                )}`}
              >
                {getCategoryIcon(article.categoryId)}
                <span>{article.category}</span>
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-neutral-400" />
                <span>{article.readTime}</span>
              </span>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                <span>{article.date}</span>
              </span>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Spec</span>
              </span>
            </div>

            {/* Title */}
            <h1 className="font-display text-[28px] sm:text-[38px] md:text-[42px] font-bold tracking-tight text-neutral-900 dark:text-white leading-[1.16] [text-wrap:balance]">
              {article.title}
            </h1>

            {/* Summary */}
            <p className="text-[16.5px] sm:text-[18px] text-neutral-600 dark:text-neutral-300 leading-relaxed font-normal">
              {article.summary}
            </p>

            {/* Author / Trust bar */}
            <div className="pt-4 border-t border-neutral-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#b5302d]/10 text-[#b5302d] dark:text-[#f87171] font-bold flex items-center justify-center text-[11px]">
                  CB
                </div>
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    Convert Bytes Engineering & Architecture Lab
                  </span>
                  <span className="block text-[11px] text-neutral-400">
                    Peer-reviewed format codecs & conversion benchmarks
                  </span>
                </div>
              </div>
              <span className="text-[11.5px] font-mono text-neutral-500 bg-neutral-100 dark:bg-white/[0.05] px-2.5 py-1 rounded">
                100% Client & Server Safe
              </span>
            </div>
          </header>

          {/* Executive Summary & Key Takeaways Card */}
          <section
            aria-label="Executive Summary"
            className="rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-neutral-50/80 dark:bg-white/[0.02] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center gap-2 text-neutral-900 dark:text-white font-semibold text-sm">
              <Sparkles className="w-4 h-4 text-[#b5302d] dark:text-[#f87171]" />
              <span>Executive Summary & Technical Takeaways</span>
            </div>
            <ul className="space-y-2 text-[14px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {isDirectPair
                    ? `Converting from ${article.from} to ${article.to} preserves core content structures while adapting to target container requirements.`
                    : 'Engineered for maximum fidelity, reproducible rendering, and predictable container output.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  All conversions execute in high-speed isolated sandboxes with zero permanent server telemetry or file caching.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Native engine parameters ensure vector paths, high-res bitmaps, and color profiles remain accurate without watermarks.
                </span>
              </li>
            </ul>
          </section>

          {/* Cover Diagram Frame */}
          <figure className="overflow-hidden rounded-xl border border-neutral-200 dark:border-white/[0.08] shadow-xs">
            <ArticleCoverImage src={article.imageUrl} alt={article.imageAlt} eager />
          </figure>

          {/* Intro Body */}
          <div className="text-[16px] sm:text-[17px] text-neutral-700 dark:text-neutral-300 leading-[1.85] font-normal">
            <p>{article.intro}</p>
          </div>

          {/* Technical Comparison Matrix Table */}
          {article.comparisonRows.length > 0 && (
            <section className="space-y-4 pt-2" aria-labelledby="comparison-heading">
              <div className="space-y-1">
                <h2
                  id="comparison-heading"
                  className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight"
                >
                  {isDirectPair
                    ? `${article.from} vs ${article.to}: Technical Comparison`
                    : 'Technical Comparison Matrix'}
                </h2>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  Direct benchmark specifications comparing container structures, codecs, and portability attributes.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-white/[0.08] shadow-xs">
                <table className="w-full text-left border-collapse text-[13.5px] sm:text-[14px]">
                  <thead>
                    <tr className="bg-neutral-100/80 dark:bg-white/[0.04] border-b border-neutral-200 dark:border-white/[0.08]">
                      <th className="py-3 px-4 font-semibold text-neutral-900 dark:text-white w-1/3">
                        Specification Property
                      </th>
                      <th className="py-3 px-4 font-semibold text-neutral-800 dark:text-neutral-200 w-1/3">
                        {article.from ? `${article.from} (Source)` : 'Source Format'}
                      </th>
                      <th className="py-3 px-4 font-semibold text-[#b5302d] dark:text-[#f87171] bg-[#b5302d]/5 dark:bg-[#b5302d]/10 w-1/3">
                        {article.to ? `${article.to} (Target)` : 'Target Format'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-white/[0.06]">
                    {article.comparisonRows.map((row) => (
                      <tr
                        key={row.label}
                        className="hover:bg-neutral-50/80 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <th
                          scope="row"
                          className="py-3.5 px-4 font-medium text-neutral-900 dark:text-neutral-200 text-xs sm:text-sm"
                        >
                          {row.label}
                        </th>
                        <td className="py-3.5 px-4 text-neutral-600 dark:text-neutral-300 text-xs sm:text-sm">
                          {row.fromValue}
                        </td>
                        <td className="py-3.5 px-4 text-neutral-800 dark:text-neutral-100 bg-[#b5302d]/[0.02] dark:bg-[#b5302d]/[0.04] text-xs sm:text-sm font-medium">
                          {row.toValue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Editorial Sections */}
          <div className="space-y-10 pt-4">
            {article.sections.map((sec, idx) => (
              <section key={idx} className="space-y-3.5">
                <h2 className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight flex items-baseline gap-2">
                  <span className="text-[#b5302d] dark:text-[#f87171] text-lg font-mono">§{idx + 1}</span>
                  <span>{sec.heading}</span>
                </h2>
                {sec.paragraphs.map((p, pIdx) => (
                  <p
                    key={pIdx}
                    className="text-[15.5px] sm:text-[16px] text-neutral-700 dark:text-neutral-300 leading-[1.8]"
                  >
                    {p}
                  </p>
                ))}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="space-y-2 pt-1">
                    {sec.bullets.map((b, bIdx) => (
                      <li
                        key={bIdx}
                        className="flex items-start gap-2 text-[14.5px] sm:text-[15px] text-neutral-600 dark:text-neutral-300 leading-[1.7]"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#b5302d] dark:bg-[#f87171] shrink-0 mt-2.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Interactive Conversion Action Card */}
          <section
            aria-label="Direct Conversion Tool"
            className="rounded-2xl border border-[#b5302d]/30 bg-gradient-to-br from-neutral-900 to-neutral-950 text-white p-6 sm:p-8 space-y-4 shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-[540px]">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#fca5a5]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Ready to convert this format?</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {article.from && article.to
                    ? `Convert ${article.from} to ${article.to} Online`
                    : article.ctaLabel}
                </h2>
                <p className="text-sm text-neutral-300 leading-relaxed">
              Fast conversion with no software installation. Eligible local conversions stay in your browser; Vercel direct server uploads are limited to 4 MB, while public URL imports use the configured limit and temporary job cleanup.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
                <a
                  href={article.ctaHref}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(article.ctaHref);
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#b5302d] hover:bg-[#9e2725] text-white text-sm font-semibold px-6 py-3 rounded-xl transition-colors shadow-sm"
                >
                  <span>{article.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>

          {/* Frequently Asked Questions */}
          {article.faqs.length > 0 && (
            <section className="pt-6 border-t border-neutral-200 dark:border-white/[0.08] space-y-4">
              <h2 className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight">
                Frequently Asked Questions
              </h2>
              <dl className="divide-y divide-neutral-200 dark:divide-white/[0.08] border border-neutral-200 dark:border-white/[0.08] rounded-xl overflow-hidden">
                {article.faqs.map((faq, fIdx) => (
                  <div key={fIdx} className="p-5 space-y-2 bg-neutral-50/50 dark:bg-white/[0.01]">
                    <dt className="text-[15px] font-semibold text-neutral-900 dark:text-white">
                      {faq.question}
                    </dt>
                    <dd className="text-[14px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {faq.answer}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Footer Navigation Bar */}
          <div className="pt-6 border-t border-neutral-200 dark:border-white/[0.08] flex items-center justify-between flex-wrap gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/blog')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300 hover:text-[#b5302d] dark:hover:text-[#f87171] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Knowledge Base & Guides</span>
            </button>
            <a
              href="/docs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/docs');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>API Reference</span>
            </a>
          </div>

          {/* Related Guides */}
          {article.relatedPairs.length > 0 && (
            <nav
              aria-label="Related conversion guides"
              className="pt-6 border-t border-neutral-200 dark:border-white/[0.08] space-y-3"
            >
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                <span>Related Format Conversion Guides</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {article.relatedPairs.map((rel) => (
                  <a
                    key={rel.href}
                    href={rel.href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(rel.href);
                    }}
                    className="group flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a] hover:border-[#b5302d]/60 text-[13px] font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#b5302d] dark:hover:text-[#f87171] transition-all"
                  >
                    <span className="truncate">{rel.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 ml-2 group-hover:translate-x-0.5 transition-transform" />
                  </a>
                ))}
              </div>
            </nav>
          )}
        </article>
      </div>
    </div>
  );
}

export function BlogPage({ onNavigate, route, title }: BlogPageProps) {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/blog';

  const resolvedArticle: FullBlogArticle | null = useMemo(() => {
    if (route?.kind === 'blogArticle') {
      return resolveBlogArticleBySlug(route.article.id) || route.article;
    }
    if (route?.kind === 'blogPairArticle') {
      return resolveBlogArticleBySlug(`${route.from.toLowerCase()}-to-${route.to.toLowerCase()}`);
    }
    if (pathname.startsWith('/blog/') && pathname.length > 6) {
      const slug = pathname.slice(6).split('/')[0]?.trim() || '';
      return resolveBlogArticleBySlug(slug);
    }
    return null;
  }, [route, pathname]);

  const allPairs = useMemo(() => getAllPairBlogEntries(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FormatCategoryId | 'all'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const filteredPairs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPairs.filter((entry) => {
      if (selectedCategory !== 'all' && entry.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        entry.slug.includes(q) ||
        `${entry.from.toLowerCase()} to ${entry.to.toLowerCase()}`.includes(q) ||
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q)
      );
    });
  }, [allPairs, searchQuery, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredPairs.length / PAIRS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const visiblePairs = useMemo(() => {
    const start = (safePage - 1) * PAIRS_PER_PAGE;
    return filteredPairs.slice(start, start + PAIRS_PER_PAGE);
  }, [filteredPairs, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory]);

  if (resolvedArticle) {
    return <BlogArticleView article={resolvedArticle} onNavigate={onNavigate} />;
  }

  const flagshipHero = BLOG_POSTS[0];
  const secondaryFlagships = BLOG_POSTS.slice(1);

  return (
    <div className="bg-[#fafafa] dark:bg-[#121212] min-h-[80vh] py-10 sm:py-16 px-4 sm:px-8">
      <div className="max-w-[1180px] mx-auto space-y-16">
        {/* Editorial Publications Header */}
        <header className="space-y-6 max-w-[860px]">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200 dark:border-white/[0.08] text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <span className="w-2 h-2 rounded-full bg-[#b5302d] animate-pulse" />
            <span className="tracking-wide uppercase text-[11px]">Convert Bytes Technical Publications</span>
          </div>

          <h1 className="font-display text-[34px] sm:text-[46px] md:text-[52px] font-bold tracking-tight text-neutral-900 dark:text-white leading-[1.12] [text-wrap:balance]">
            {title || INFO_PAGE_META.blog.h1}
          </h1>

          <p className="text-[16px] sm:text-[18px] text-neutral-600 dark:text-neutral-300 leading-relaxed font-normal">
            Authoritative format comparisons, lossy vs. lossless codec benchmarks, metadata retention analyses, and verified implementation guides for all {allPairs.length.toLocaleString('en-US')} direct conversion pairs active on Convert Bytes.
          </p>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a]">
              <span className="block text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white font-mono">
                {getCatalogSummary().convertibleSourceFormatsCount}
              </span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">Native Codec Engines</span>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a]">
              <span className="block text-xl sm:text-2xl font-bold text-[#b5302d] dark:text-[#f87171] font-mono">
                {allPairs.length.toLocaleString('en-US')}
              </span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">Verified Pair Guides</span>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a]">
              <span className="block text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white font-mono">100%</span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">Free & Uncapped</span>
            </div>
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a]">
              <span className="block text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">0</span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">Persistent Telemetry</span>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs sm:text-sm font-medium">
            <a
              href="#format-directory-heading"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('format-directory-heading')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 bg-[#b5302d] hover:bg-[#9e2725] text-white px-4 py-2.5 rounded-xl transition-colors shadow-xs"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Explore Directory ({allPairs.length.toLocaleString('en-US')} Pairs)</span>
            </a>
            <a
              href="/docs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/docs');
              }}
              className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300 hover:text-[#b5302d] dark:hover:text-[#f87171] transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>API Documentation</span>
            </a>
            <a
              href="/status"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/status');
              }}
              className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              <Activity className="w-4 h-4" />
              <span>Engine Status</span>
            </a>
          </div>
        </header>

        {/* SECTION 1: Featured Flagship Comparisons (Bento Lead + Spotlight Grid) */}
        <section aria-labelledby="featured-guides-heading" className="space-y-8">
          <div className="flex items-baseline justify-between gap-4 border-b border-neutral-200 dark:border-white/[0.08] pb-4">
            <div>
              <h2
                id="featured-guides-heading"
                className="font-display text-[22px] sm:text-[28px] font-bold text-neutral-900 dark:text-white tracking-tight"
              >
                Featured Flagship Comparisons
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                In-depth editorial benchmarks exploring container architecture, fidelity tradeoffs, and codec standards.
              </p>
            </div>
            <span className="text-xs font-mono text-neutral-400 dark:text-neutral-500 shrink-0">
              {BLOG_POSTS.length} Editorial Guides
            </span>
          </div>

          {/* Lead Flagship Story: Bento Hero Card */}
          {flagshipHero && (
            <article className="group bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-xs hover:border-[#b5302d]/40 transition-all">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
                <div className="lg:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider border ${getCategoryBadgeClass(
                          flagshipHero.categoryId
                        )}`}
                      >
                        {getCategoryIcon(flagshipHero.categoryId)}
                        <span>{flagshipHero.category}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#b5302d]/10 text-[#b5302d] dark:text-[#f87171] text-[11px] font-bold uppercase tracking-wider">
                        Lead Editorial Feature
                      </span>
                      <span className="text-neutral-400 dark:text-neutral-500 tabular-nums">
                        {flagshipHero.readTime}
                      </span>
                    </div>

                    <h3 className="font-display text-[24px] sm:text-[30px] md:text-[34px] font-bold tracking-tight text-neutral-900 dark:text-white leading-[1.18]">
                      <a
                        href={`/blog/${flagshipHero.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/blog/${flagshipHero.id}`);
                        }}
                        className="group-hover:text-[#b5302d] dark:group-hover:text-[#f87171] transition-colors"
                      >
                        {flagshipHero.title}
                      </a>
                    </h3>

                    <p className="text-[15px] sm:text-[16px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {flagshipHero.summary}
                    </p>

                    {/* Key Findings Preview */}
                    <div className="space-y-1.5 pt-1 text-xs sm:text-[13px] text-neutral-600 dark:text-neutral-400">
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Preserves nested table borders, vector paragraph flow, and line metrics</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Embedded font extraction and unicode normalization</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Zero file caching with instant in-memory processing</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-neutral-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <a
                        href={`/blog/${flagshipHero.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/blog/${flagshipHero.id}`);
                        }}
                        className="inline-flex items-center gap-2 bg-[#b5302d] hover:bg-[#9e2725] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-xs"
                      >
                        <span>Read Full Guide</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={flagshipHero.ctaHref}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(flagshipHero.ctaHref);
                        }}
                        className="text-xs sm:text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
                      >
                        Convert PDF to Word
                      </a>
                    </div>
                    <span className="text-xs text-neutral-400 tabular-nums">{flagshipHero.date}</span>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-neutral-950 flex items-center justify-center border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-white/[0.08] overflow-hidden">
                  <a
                    href={`/blog/${flagshipHero.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/blog/${flagshipHero.id}`);
                    }}
                    className="block w-full h-full"
                  >
                    <ArticleCoverImage
                      src={flagshipHero.imageUrl}
                      alt={flagshipHero.imageAlt}
                      className="group-hover:scale-105 transition-transform duration-300 w-full h-full object-cover"
                    />
                  </a>
                </div>
              </div>
            </article>
          )}

          {/* Secondary Spotlight 3-Column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {secondaryFlagships.map((post) => (
              <article
                key={post.id}
                className="group bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.08] rounded-xl overflow-hidden flex flex-col justify-between shadow-xs hover:border-[#b5302d]/40 transition-all"
              >
                <div>
                  <a
                    href={`/blog/${post.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/blog/${post.id}`);
                    }}
                    className="block overflow-hidden border-b border-neutral-100 dark:border-white/[0.06]"
                  >
                    <ArticleCoverImage
                      src={post.imageUrl}
                      alt={post.imageAlt}
                      className="group-hover:scale-105 transition-transform duration-300"
                    />
                  </a>

                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${getCategoryBadgeClass(
                          post.categoryId
                        )}`}
                      >
                        {getCategoryIcon(post.categoryId)}
                        <span>{post.category}</span>
                      </span>
                      <span className="text-neutral-400 dark:text-neutral-500 tabular-nums">
                        {post.readTime}
                      </span>
                    </div>

                    <h3 className="font-display text-[17px] font-bold tracking-tight text-neutral-900 dark:text-white leading-snug">
                      <a
                        href={`/blog/${post.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/blog/${post.id}`);
                        }}
                        className="group-hover:text-[#b5302d] dark:group-hover:text-[#f87171] transition-colors"
                      >
                        {post.title}
                      </a>
                    </h3>

                    <p className="text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                      {post.summary}
                    </p>
                  </div>
                </div>

                <div className="p-5 pt-0">
                  <div className="pt-3 border-t border-neutral-100 dark:border-white/[0.06] flex items-center justify-between text-xs">
                    <a
                      href={`/blog/${post.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/blog/${post.id}`);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#b5302d] dark:text-[#f87171] group-hover:underline"
                    >
                      <span>Read Guide</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </a>
                    <a
                      href={post.ctaHref}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(post.ctaHref);
                      }}
                      className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
                    >
                      {post.from && post.to ? `${post.from} → ${post.to}` : 'Tool'}
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 2: Format Pair Directory & Specification Library */}
        <section aria-labelledby="format-directory-heading" className="space-y-6 pt-6">
          <div className="border-b border-neutral-200 dark:border-white/[0.08] pb-4 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id="format-directory-heading"
                className="font-display text-[22px] sm:text-[28px] font-bold text-neutral-900 dark:text-white tracking-tight"
              >
                Format Pair Directory & Specification Library
              </h2>
              <span className="text-xs font-mono text-neutral-500 bg-neutral-100 dark:bg-white/[0.06] px-2.5 py-1 rounded-md">
                {allPairs.length.toLocaleString('en-US')} Direct Pairs
              </span>
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 max-w-[800px]">
              Every conversion path is documented with exact input/output containers, codec engines, fidelity notes, and direct tool endpoints.
            </p>
          </div>

          {/* Interactive Filter & View Controls */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 max-w-[560px]">
                <label htmlFor="blog-pair-search" className="sr-only">
                  Search conversion pair articles
                </label>
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="blog-pair-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by format or codec (e.g., pdf to docx, webp, mp4, wav to mp3, ttf)..."
                  className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.1] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#b5302d]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white p-1"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* View Mode Toggle: Grid vs Table */}
              <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-[#1a1a1a] rounded-xl border border-neutral-200 dark:border-white/[0.08] self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-[#282828] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                  title="Card Grid View"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-[#282828] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                  title="Tabular Directory View"
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Table</span>
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="overflow-x-auto pb-1">
              <div className="flex items-center gap-1.5 p-1 bg-neutral-100 dark:bg-[#1a1a1a] rounded-xl border border-neutral-200 dark:border-white/[0.06] w-max min-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-white dark:bg-[#282828] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>All Formats</span>
                </button>
                {FORMAT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-white dark:bg-[#282828] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {getCategoryIcon(cat.id)}
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Search feedback counter */}
            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              <span>
                Showing {visiblePairs.length.toLocaleString('en-US')} of{' '}
                {filteredPairs.length.toLocaleString('en-US')} matching format pair guides
              </span>
              <span>
                Page {safePage} of {totalPages}
              </span>
            </div>
          </div>

          {/* No results state */}
          {visiblePairs.length === 0 ? (
            <div className="bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-10 text-center space-y-3">
              <Search className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="text-base font-semibold text-neutral-900 dark:text-white">
                No conversion guide matched &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 max-w-[460px] mx-auto">
                Try searching by a file extension like PDF, DOCX, WEBP, MP4, WAV, or select &ldquo;All Formats&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#b5302d] text-white hover:bg-[#9e2725] transition-colors cursor-pointer"
              >
                Reset Search Filters
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* Card Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visiblePairs.map((entry) => (
                <article
                  key={entry.slug}
                  className="group bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.08] rounded-xl overflow-hidden flex flex-col justify-between shadow-xs hover:border-[#b5302d]/40 transition-all"
                >
                  <div className="p-5 space-y-3">
                    {/* Visual Format Transition Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-white/[0.06] pb-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-neutral-100 dark:bg-white/[0.06] text-neutral-900 dark:text-white border border-neutral-200 dark:border-white/[0.08]">
                          {entry.from}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[#b5302d] dark:text-[#f87171]" />
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#b5302d]/10 text-[#b5302d] dark:text-[#f87171] border border-[#b5302d]/20">
                          {entry.to}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${getCategoryBadgeClass(
                          entry.categoryId
                        )}`}
                      >
                        {getCategoryIcon(entry.categoryId)}
                        <span>{entry.category}</span>
                      </span>
                    </div>

                    <h3 className="font-display text-[15.5px] font-bold text-neutral-900 dark:text-white leading-snug">
                      <a
                        href={entry.href}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(entry.href);
                        }}
                        className="group-hover:text-[#b5302d] dark:group-hover:text-[#f87171] transition-colors"
                      >
                        {entry.title}
                      </a>
                    </h3>

                    <p className="text-[13px] text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                      {entry.summary}
                    </p>
                  </div>

                  <div className="p-5 pt-0">
                    <div className="pt-3 border-t border-neutral-100 dark:border-white/[0.06] flex items-center justify-between gap-2 text-xs">
                      <a
                        href={entry.href}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(entry.href);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#b5302d] dark:text-[#f87171] group-hover:underline"
                      >
                        <span>Read Spec</span>
                        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </a>
                      <a
                        href={entry.toolHref}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(entry.toolHref);
                        }}
                        className="text-[11.5px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
                      >
                        Convert {entry.from} → {entry.to}
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            /* Tabular Directory View */
            <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1a1a] shadow-xs">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-neutral-100/70 dark:bg-white/[0.03] border-b border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-neutral-300">
                    <th className="py-3 px-4 font-semibold">Format Transition</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Specification Summary</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-white/[0.06]">
                  {visiblePairs.map((entry) => (
                    <tr
                      key={entry.slug}
                      className="hover:bg-neutral-50/80 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-neutral-100 dark:bg-white/[0.06] text-neutral-900 dark:text-white border border-neutral-200 dark:border-white/[0.08]">
                            {entry.from}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[#b5302d] dark:text-[#f87171]" />
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#b5302d]/10 text-[#b5302d] dark:text-[#f87171] border border-[#b5302d]/20">
                            {entry.to}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${getCategoryBadgeClass(
                            entry.categoryId
                          )}`}
                        >
                          {getCategoryIcon(entry.categoryId)}
                          <span>{entry.category}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[420px] text-neutral-600 dark:text-neutral-400 truncate">
                        {entry.summary}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={entry.href}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(entry.href);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#b5302d] dark:text-[#f87171] hover:underline"
                          >
                            <span>Guide</span>
                            <ArrowRight className="w-3 h-3" />
                          </a>
                          <span className="text-neutral-300 dark:text-neutral-700">|</span>
                          <a
                            href={entry.toolHref}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(entry.toolHref);
                            }}
                            className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
                          >
                            Convert
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Numbered Accessible Pagination */}
          {totalPages > 1 && (
            <nav
              aria-label="Pair guides pagination"
              className="pt-6 border-t border-neutral-200 dark:border-white/[0.08] flex items-center justify-between flex-wrap gap-3"
            >
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                  document.getElementById('format-directory-heading')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-white/[0.1] bg-white dark:bg-[#1a1a1a] text-neutral-700 dark:text-neutral-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-neutral-400 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1">
                {getPaginationRange(safePage, totalPages).map((p, idx) =>
                  typeof p === 'number' ? (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentPage(p);
                        document.getElementById('format-directory-heading')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`min-w-[34px] h-[34px] px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        p === safePage
                          ? 'bg-[#b5302d] text-white shadow-xs'
                          : 'bg-white dark:bg-[#1a1a1a] border border-neutral-200 dark:border-white/[0.08] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                      }`}
                    >
                      {p}
                    </button>
                  ) : (
                    <span
                      key={idx}
                      className="px-2 text-xs text-neutral-400 dark:text-neutral-500 select-none"
                    >
                      ...
                    </span>
                  )
                )}
              </div>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setCurrentPage((p) => Math.min(totalPages, p + 1));
                  document.getElementById('format-directory-heading')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-white/[0.1] bg-white dark:bg-[#1a1a1a] text-neutral-700 dark:text-neutral-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-neutral-400 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. PRICING PAGE: /pricing (100% Free Workspace Tiers + Capacity Planner)
 * ========================================================================== */

const WORKLOAD_STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

export function PricingPage({ onNavigate, title, lead }: PageNavProps) {
  const [stepIndex, setStepIndex] = useState(2); // 50 jobs default
  const jobsCount = WORKLOAD_STEPS[stepIndex];
  const avgFileMb = 8;
  const estBandwidthGb = ((jobsCount * avgFileMb) / 1024).toFixed(2);

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414]">
      {/* Dark Hero with Interactive Free Capacity Planner */}
      <section className="hero-radial-backdrop py-12 sm:py-16 px-5 sm:px-8 border-b border-white/[0.06]">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6">
            <h1 className="font-display text-[36px] sm:text-[44px] font-bold tracking-tight text-white leading-[1.12]">
              {title || INFO_PAGE_META.pricing.h1}
            </h1>
            <p className="mt-4 text-[15.5px] text-[#a6a6a6] max-w-[500px] leading-relaxed">
              {lead || INFO_PAGE_META.pricing.heroLead}
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-md p-6 sm:p-7 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                Workload &amp; Quota Planner
              </p>
              <div className="mt-3 flex items-baseline justify-center gap-2">
                <span className="font-display text-[38px] sm:text-[44px] font-bold text-white tabular-nums">
                  {jobsCount.toLocaleString('en-US')}
                </span>
                <span className="text-sm text-neutral-400">conversions</span>
              </div>

              <div className="mt-5 px-2">
                <input
                  type="range"
                  aria-label="Planned conversion jobs"
                  min={0}
                  max={WORKLOAD_STEPS.length - 1}
                  step={1}
                  value={stepIndex}
                  onChange={(e) => setStepIndex(Number(e.target.value))}
                  className="w-full accent-[#b5302d] cursor-pointer"
                />
                <div className="mt-1.5 flex justify-between text-[11px] text-neutral-400 font-mono tabular-nums">
                  <span>10 jobs</span>
                  <span>5,000 jobs</span>
                </div>
              </div>

              <p className="mt-4 text-xs sm:text-[13px] text-neutral-300 tabular-nums">
                Total workspace cost: <strong className="text-emerald-400">$0.00 (Free)</strong>
                <span className="mx-2 text-neutral-500">·</span>
                Est. ephemeral throughput (@8 MB avg): <strong className="text-white">{estBandwidthGb} GB</strong>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Honest Workspace Access Tiers */}
      <section className="py-14 px-5 sm:px-8">
        <div className="max-w-[1140px] mx-auto space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <div className="p-6 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] flex flex-col justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                  Anonymous Browser Queue
                </h2>
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Immediate drag-and-drop, URL import, and batch ZIP conversions without creating
                  an account.
                </p>
                <p className="mt-5 text-[30px] font-bold font-display text-neutral-900 dark:text-white tabular-nums">
                  $0 <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">· No signup</span>
                </p>
              </div>
              <div className="mt-6 space-y-3">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/');
                  }}
                  className="block w-full text-center py-2.5 px-4 text-xs font-semibold rounded-md border border-neutral-300 dark:border-white/15 text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
                >
                  Open Converter
                </a>
                <dl className="pt-4 border-t border-neutral-200 dark:border-white/[0.06] space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Max file size</dt>
                    <dd className="font-mono font-semibold text-neutral-900 dark:text-white">4 MB direct · configured URL</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Artifact retention</dt>
                    <dd className="font-mono font-semibold text-neutral-900 dark:text-white">15 min</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="p-6 rounded-xl border border-[#b5302d]/50 bg-white dark:bg-[#1c1a1a] flex flex-col justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                  Signed-In Workspace Account
                </h2>
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Includes device-only conversion presets, API key management, and server-side
                  webhook tools. Personal conversion history is not stored.
                </p>
                <p className="mt-5 text-[30px] font-bold font-display text-neutral-900 dark:text-white tabular-nums">
                  $0 <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">· Free &amp; Unlimited</span>
                </p>
              </div>
              <div className="mt-6 space-y-3">
                <a
                  href="/register"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/register');
                  }}
                  className="block w-full text-center py-2.5 px-4 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white transition-colors"
                >
                  Create Free Account
                </a>
                <dl className="pt-4 border-t border-neutral-200 dark:border-white/[0.06] space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Daily quota</dt>
                    <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">Unlimited (Free)</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Cost per job</dt>
                    <dd className="font-mono font-semibold text-neutral-900 dark:text-white">$0.00 (No credits)</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="p-6 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] flex flex-col justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
                  REST v2 API &amp; Job Builder
                </h2>
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Test POST /api/v2/jobs (import/url, convert, export/url) and multipart uploads
                  directly against the running server.
                </p>
                <p className="mt-5 text-[30px] font-bold font-display text-neutral-900 dark:text-white tabular-nums">
                  $0 <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">· Open API</span>
                </p>
              </div>
              <div className="mt-6 space-y-3">
                <a
                  href="/job-builder"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/job-builder');
                  }}
                  className="block w-full text-center py-2.5 px-4 text-xs font-semibold rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 transition-opacity"
                >
                  Open Job Builder
                </a>
                <dl className="pt-4 border-t border-neutral-200 dark:border-white/[0.06] space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Max file size</dt>
                    <dd className="font-mono font-semibold text-neutral-900 dark:text-white">4 MB direct · configured URL</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500 dark:text-neutral-400">Availability</dt>
                    <dd className="font-mono font-semibold text-neutral-900 dark:text-white">Best-Effort (No SLA)</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              Independent Free Workspace Disclosure:
            </strong>{' '}
            Convert Bytes is an independent open-engine platform (www.convertb.com). No paid
            billing, credit card collection, commercial SLA, or third-party Data Processing Agreement
            (DPA) is sold or offered here.
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 4. SECURITY PAGE: /security
 * ========================================================================== */

export function SecurityPage({ onNavigate, title, lead }: PageNavProps) {
  const pillars = [
    {
      icon: Lock,
      title: 'Isolated Per-Job Workspaces',
      desc: 'Every uploaded file or URL import is assigned an isolated server directory scoped solely to that job ID. Jobs cannot traverse or read sibling job artifacts.',
    },
    {
      icon: Trash2,
      title: 'Automatic 15-Minute Deletion',
      desc: 'Source uploads are unlinked immediately once conversion finishes. Converted download artifacts auto-expire within 15 minutes or immediately on Delete click.',
    },
    {
      icon: ShieldCheck,
      title: 'Strict SSRF URL Filtering',
      desc: 'Remote fetches via import/url and /api/convert-url validate HTTP/HTTPS targets and reject localhost, loopback, IPv6 unique-local, and private network ranges.',
    },
    {
      icon: Archive,
      title: 'ZipSlip Archive Safeguards',
      desc: 'Archive extraction validates every entry path against resolved canonical roots so malformed ZIP/TAR archives cannot write outside the sandbox folder.',
    },
    {
      icon: Layers,
      title: 'Bundled Open-Source Engines',
      desc: 'Conversions execute through vetted Node/WASM packages (Sharp/libvips, PDF-Lib, PDF.js, SheetJS, Mammoth, Fonteditor, Archiver) plus a bundled static FFmpeg binary without system-wide OS installs.',
    },
    {
      icon: FileCheck2,
      title: 'Zero Data Mining or Profiling',
      desc: 'Uploaded files are not analyzed for advertising or used to train models. Optional first-party analytics require consent and may retain pseudonymous visit and site-search details; raw IPs and uploaded file contents are not written to those analytics records.',
    },
  ];

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414] min-h-[70vh]">
      <section className="hero-radial-backdrop py-12 sm:py-16 px-5 sm:px-8 border-b border-white/[0.06]">
        <div className="max-w-[1140px] mx-auto">
          <h1 className="font-display text-[36px] sm:text-[44px] font-bold tracking-tight text-white leading-tight">
            {title || INFO_PAGE_META.security.h1}
          </h1>
          <p className="mt-4 text-[15.5px] sm:text-[16.5px] text-[#a6a6a6] max-w-2xl leading-relaxed">
            {lead || INFO_PAGE_META.security.heroLead}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy');
              }}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white transition-colors"
            >
              Read Privacy Policy
            </a>
            <a
              href="/status"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/status');
              }}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-white/15 text-neutral-200 hover:bg-white/10 transition-colors"
            >
              View Engine Status
            </a>
          </div>
        </div>
      </section>

      <section className="py-14 px-5 sm:px-8">
        <div className="max-w-[1140px] mx-auto space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pillars.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="p-6 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] space-y-3"
              >
                <span className="w-9 h-9 rounded-md bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </span>
                <h2 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                  {title}
                </h2>
                <p className="text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {desc}
                </p>
              </div>
            ))}
          </div>

          <div className="p-6 rounded-xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/15 space-y-2">
            <h2 className="font-display text-sm font-bold text-neutral-900 dark:text-white">
              Governance &amp; Audit Scope Transparency
            </h2>
            <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
              Convert Bytes is an independent open-engine platform (www.convertb.com). While we
              enforce per-job isolation, SSRF checks, ZipSlip validation, Bearer session tokens for
              Dashboard endpoints, and 15-minute file expiry in code, this workspace has <strong>not</strong> undergone an external ISO 27001 audit and
              does <strong>not</strong> offer a commercial Data Processing Agreement (DPA) or SLA. Use
              it for everyday, non-sensitive, or testing files. On Vercel, direct server uploads are limited to 4 MB; browser-only conversions depend on the format and device, and URL imports follow the configured limit.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 5. ABOUT PAGE: /about & /about#imprint
 * ========================================================================== */

export function AboutPage({ onNavigate, title, lead }: PageNavProps) {
  const summary = getCatalogSummary();

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414] min-h-[70vh] py-12 sm:py-16 px-5 sm:px-8">
      <div className="max-w-[1140px] mx-auto space-y-14">
        <header className="max-w-3xl">
          <h1 className="font-display text-[36px] sm:text-[44px] font-bold tracking-tight text-neutral-900 dark:text-white leading-tight">
            {title || INFO_PAGE_META.about.h1}
          </h1>
          <p className="mt-4 text-[15.5px] sm:text-[16.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
            {lead || INFO_PAGE_META.about.heroLead}
          </p>
        </header>

        {/* Key Figures Strip */}
        <section aria-label="Key figures">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400 mb-4">
            Key Figures
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              [
                `${summary.uniqueFormatsCount} Unique Formats`,
                `${summary.totalCatalogedFormats} entries across ${FORMAT_CATEGORIES.length} categories · ${summary.convertibleSourceFormatsCount} live engines`,
              ],
              [`${FORMAT_CATEGORIES.length} Categories`, 'Dedicated landing routes and quick category filtering'],
              ['15 Minutes', 'Maximum temporary retention for finished download artifacts'],
              ['4 MB on Vercel', 'Direct server upload cap; browser-only conversions and public URL imports have separate limits'],
            ].map(([stat, desc]) => (
              <div
                key={stat}
                className="p-5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919]"
              >
                <div className="font-display text-2xl font-bold text-neutral-900 dark:text-white tabular-nums">
                  {stat}
                </div>
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Why Convert Bytes */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            ['Custom Workflows', 'Chain URL imports, format options (DPI, codec, quality), and ZIP packaging in one queue or API call.'],
            ['Browser-First Privacy', 'Upload files without registering an account, preview supported outputs in-browser, or delete them anytime.'],
            ['Free REST API Sandbox', 'Use POST /api/v2/jobs with clean import/url, convert, and export/url task objects at zero cost.'],
            ['Open Format Inspection', 'Every format page exposes target compatibility and engine attribution right before converting.'],
          ].map(([title, desc]) => (
            <div
              key={title}
              className="p-6 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919]"
            >
              <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-2 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {desc}
              </p>
            </div>
          ))}
        </section>

        {/* Imprint & Legal Notice Anchor (/about#imprint) */}
        <section
          id="imprint"
          className="scroll-mt-10 pt-10 border-t border-neutral-200 dark:border-white/[0.08] max-w-3xl space-y-3"
        >
          <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
            Imprint &amp; Independent Operator Notice
          </h2>
          <p className="text-[14.5px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
            Convert Bytes (https://www.convertb.com) is an independent open-engine file conversion
            platform engineered for fast, self-contained document and media transformations.
          </p>
          <ul className="list-disc pl-5 space-y-1 text-[13.5px] text-neutral-600 dark:text-neutral-400">
            <li>Platform Name: Convert Bytes (https://www.convertb.com)</li>
            <li>Support Email: support@convertb.com (or email-enabled form at /contact)</li>
            <li>Service Model: Free best-effort browser &amp; REST conversion platform (no SLA / DPA)</li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-4 text-xs font-medium">
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/contact');
              }}
              className="text-[#e05b57] hover:underline"
            >
              Contact Form
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/privacy');
              }}
              className="text-neutral-500 dark:text-neutral-400 hover:underline"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/terms');
              }}
              className="text-neutral-500 dark:text-neutral-400 hover:underline"
            >
              Terms of Service
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. CONTACT PAGE: /contact
 * ========================================================================== */

export function ContactPage({ onNavigate, title, lead }: PageNavProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setStatus({ ok: false, text: data.error || 'Failed to submit inquiry.' });
      } else {
        setStatus({ ok: true, text: data.message || 'Your message was sent to support.' });
        setName('');
        setEmail('');
        setMessage('');
      }
    } catch {
      setStatus({ ok: false, text: 'Network error submitting inquiry.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414] min-h-[70vh] py-12 sm:py-16 px-5 sm:px-8">
      <div className="max-w-[980px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-4">
          <h1 className="font-display text-[36px] sm:text-[42px] font-bold tracking-tight text-neutral-900 dark:text-white leading-tight">
            {title || INFO_PAGE_META.contact.h1}
          </h1>
          <p className="text-[15px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
            {lead || INFO_PAGE_META.contact.heroLead}
          </p>
          <div className="p-4 rounded-lg border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400">
            <p className="font-semibold text-neutral-900 dark:text-white">Direct Support &amp; Operator Info</p>
            <p>Email: <span className="font-mono text-neutral-800 dark:text-neutral-200">support@convertb.com</span></p>
            <p>Scope: Independent free conversion platform (www.convertb.com). Best-effort engineering support.</p>
          </div>
          <div className="pt-2 space-y-2.5 text-sm">
            <a
              href="/status"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/status');
              }}
              className="flex items-center gap-2 text-[#e05b57] hover:underline font-medium"
            >
              <Activity className="w-4 h-4" />
              <span>Check Live Engine Status</span>
            </a>
            <a
              href="/docs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/docs');
              }}
              className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300 hover:text-[#e05b57] hover:underline"
            >
              <BookOpen className="w-4 h-4" />
              <span>Browse REST API Documentation</span>
            </a>
            <a
              href="/security"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/security');
              }}
              className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300 hover:text-[#e05b57] hover:underline"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Review Security Safeguards</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] space-y-4"
          >
            <div>
              <label htmlFor="page-contact-name" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1.5">
                Your Name
              </label>
              <input
                id="page-contact-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-white/10 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
              />
            </div>

            <div>
              <label htmlFor="page-contact-email" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1.5">
                Email Address
              </label>
              <input
                id="page-contact-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-white/10 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
              />
            </div>

            <div>
              <label htmlFor="page-contact-msg" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1.5">
                Message
              </label>
              <textarea
                id="page-contact-msg"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your format question or API use case..."
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-white/10 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
              />
            </div>

            {status && (
              <p
                role="status"
                className={`text-xs px-3.5 py-2.5 rounded-md ${
                  status.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                }`}
              >
                {status.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-50 text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{submitting ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 7. STATUS PAGE: /status
 * ========================================================================== */

interface HealthPayload {
  status: string;
  timestamp: string;
  uptimeSeconds: number;
  activeJobsInRetention: number;
  engines: Record<string, { available: boolean; version: string; checkMode?: 'runtime' | 'configured' }>;
}

export function StatusPage({ title, lead }: { title?: string; lead?: string } = {}) {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState('');
  const runtimeChecks = Object.values(health?.engines || {}).filter((engine) => engine.checkMode === 'runtime');
  const runtimeChecksPassed = runtimeChecks.length > 0 && runtimeChecks.every((engine) => engine.available);

  const loadHealth = () => {
    setError('');
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => setError('Unable to reach backend /api/health endpoint.'));
  };

  useEffect(() => {
    loadHealth();
  }, []);

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414] min-h-[70vh] py-12 sm:py-16 px-5 sm:px-8">
      <div className="max-w-[900px] mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-[34px] sm:text-[40px] font-bold tracking-tight text-neutral-900 dark:text-white leading-tight">
              {title || INFO_PAGE_META.status.h1}
            </h1>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {lead || INFO_PAGE_META.status.heroLead}
            </p>
          </div>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#191919] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Probe</span>
          </button>
        </div>

        {!health && !error && (
          <div className="flex items-center gap-2 text-sm text-neutral-500 py-8">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Checking worker engines...</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {health && (
          <div className="space-y-6">
            <div className={`p-5 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${runtimeChecksPassed ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60' : 'bg-amber-50 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60'}`}>
              <div className={`inline-flex items-center gap-2.5 text-sm font-semibold ${runtimeChecksPassed ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                <CheckCircle2 className="w-5 h-5" />
                <span>{runtimeChecksPassed ? 'Health endpoint responding · live probes passed' : 'Health endpoint responding · a live probe is unavailable'}</span>
              </div>
              <div className={`text-xs font-mono tabular-nums ${runtimeChecksPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                Uptime: {health.uptimeSeconds}s · Runtime probes: {runtimeChecks.filter((engine) => engine.available).length}/{runtimeChecks.length} · Retention Jobs: {health.activeJobsInRetention}
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] divide-y divide-neutral-200 dark:divide-white/[0.06]">
              {Object.entries(health.engines).map(([key, info]) => (
                <div key={key} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-neutral-900 dark:text-white capitalize">
                      {key.replace(/([A-Z])/g, ' $1')}
                    </h2>
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {info.version}
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${info.available ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{info.checkMode === 'configured' ? 'Configured · not live-tested' : info.available ? 'Live probe passed' : 'Unavailable'}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 8. API, DOCS & JOB BUILDER PAGES: /apis/*, /docs, /job-builder, /integrations
 * ========================================================================== */

export function ApiDeveloperPage({
  apiPage,
  onNavigate,
  onJobCompleted,
}: {
  apiPage: ApiPageRouteMeta;
  onNavigate: (path: string) => void;
  onJobCompleted?: () => void;
}) {
  const [sourceUrl, setSourceUrl] = useState(
    'https://raw.githubusercontent.com/mdn/learning-area/main/html/introduction-to-html/getting-started/index.html'
  );
  const [targetFormat, setTargetFormat] = useState(apiPage.defaultTo.toLowerCase());
  const [webhookUrl, setWebhookUrl] = useState('');
  const [langTab, setLangTab] = useState<'raw' | 'curl' | 'node' | 'python'>('raw');
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [jobError, setJobError] = useState('');
  const [jobResult, setJobResult] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    setTargetFormat(apiPage.defaultTo.toLowerCase());
    setJobError('');
    setJobResult(null);
  }, [apiPage]);

  const payload = buildApiJobPayload(sourceUrl, targetFormat, undefined, webhookUrl);
  const payloadJson = JSON.stringify(payload, null, 2);

  const apiOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://www.convertb.com';
  const snippetByTab: Record<'raw' | 'curl' | 'node' | 'python', string> = {
    raw: `POST /api/v2/jobs\nContent-Type: application/json\n\n${payloadJson}`,
    curl: `curl -X POST ${apiOrigin}/api/v2/jobs \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(payload)}'`,
    node: `const res = await fetch('${apiOrigin}/api/v2/jobs', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify(${payloadJson}),\n});\nconst job = await res.json();`,
    python: `import requests\n\npayload = ${payloadJson}\nres = requests.post("${apiOrigin}/api/v2/jobs", json=payload)\nprint(res.json())`,
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippetByTab[langTab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExecuteJob = async () => {
    setRunning(true);
    setJobError('');
    setJobResult(null);
    try {
      const resp = await fetch('/api/v2/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadJson,
      });
      const data = await resp.json();
      if (!resp.ok) {
        setJobError(data.error || 'API job execution failed.');
      } else {
        setJobResult(data);
        onJobCompleted?.();
      }
    } catch {
      setJobError('Network error executing POST /api/v2/jobs.');
    } finally {
      setRunning(false);
    }
  };

  const downloadUrl =
    (jobResult?.data as { tasks?: Array<{ result?: { files?: Array<{ url?: string; filename?: string; size?: number }> } }> } | undefined)
      ?.tasks?.[2]?.result?.files?.[0];

  return (
    <div className="bg-[#fafafa] dark:bg-[#141414]">
      {/* Dark API Hero with Animated Orbital Showcase */}
      <section className="hero-radial-backdrop py-12 sm:py-16 px-5 sm:px-8 border-b border-white/[0.06]">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 text-center lg:text-left">
            <h1
              className="font-display text-[36px] sm:text-[44px] font-bold tracking-tight text-white leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              {apiPage.h1}
            </h1>
            <p className="mt-4 text-[15.5px] text-[#a6a6a6] max-w-[500px] mx-auto lg:mx-0 leading-[1.6]">
              {apiPage.heroLead}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                onClick={() => document.getElementById('live-job-builder')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white transition-colors"
              >
                <span>Open Job Builder</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="/docs"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/docs');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md border border-white/15 bg-white/[0.04] hover:bg-white/10 text-neutral-100 transition-colors"
              >
                <span>API Documentation</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6 relative flex items-center justify-center py-4">
            <div className="relative flex w-full max-w-md items-center justify-center">
              <div className="pointer-events-none absolute size-[260px] sm:size-[300px] rounded-full border border-white/[0.06] animate-orbit-slow" />
              <div className="pointer-events-none absolute size-[190px] sm:size-[220px] rounded-full border border-white/[0.08] animate-orbit-fast" />
              <div className="pointer-events-none absolute size-40 rounded-full bg-[#b5302d]/20 blur-3xl" />

              <div className="relative z-10 flex items-center gap-3 sm:gap-4">
                <div className="flex h-[6.5rem] w-24 sm:h-[7rem] sm:w-28 flex-col items-center justify-center gap-2 rounded-[0.85rem] border border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.02] backdrop-blur-md">
                  <FileText className="w-6 h-6 text-neutral-200" />
                  <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-neutral-100">
                    {apiPage.defaultFrom}
                  </span>
                </div>
                <div className="flex items-center">
                  <div className="relative h-px w-5 sm:w-7 overflow-hidden bg-gradient-to-r from-neutral-700 to-[#b5302d]/70">
                    <div className="absolute inset-0 h-px animate-arrow-sweep bg-gradient-to-r from-transparent via-[#f08b88] to-transparent" />
                  </div>
                  <div className="relative mx-1 flex size-9 items-center justify-center rounded-full border border-[#b5302d]/45 bg-[#b5302d]/15 text-[#e25753]">
                    <RefreshCw className="w-4 h-4 animate-spin-pulse" />
                    <div className="pointer-events-none absolute inset-0 animate-ping rounded-full ring-1 ring-[#e05b57]/25" />
                  </div>
                  <div className="relative h-px w-5 sm:w-7 overflow-hidden bg-gradient-to-r from-[#b5302d]/70 to-neutral-700">
                    <div className="absolute inset-0 h-px animate-arrow-sweep bg-gradient-to-r from-transparent via-[#f08b88] to-transparent" />
                  </div>
                </div>
                <div className="flex h-[6.5rem] w-24 sm:h-[7rem] sm:w-28 flex-col items-center justify-center gap-2 rounded-[0.85rem] border border-[#b5302d]/40 bg-gradient-to-br from-white/[0.07] to-white/[0.02] animate-output-pulse backdrop-blur-md">
                  <FileCode2 className="w-6 h-6 text-[#e0706c]" />
                  <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-neutral-100">
                    {apiPage.defaultTo}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capability Grid */}
      <section className="py-14 px-5 sm:px-8 border-b border-neutral-200 dark:border-white/[0.06]">
        <div className="max-w-[1140px] mx-auto">
          <div className="max-w-2xl">
            <h2 className="font-display text-[26px] sm:text-[30px] font-bold tracking-tight text-neutral-900 dark:text-white">
              Everything you need to convert files via API
            </h2>
            <p className="mt-2.5 text-[14.5px] text-neutral-600 dark:text-neutral-400">
              Built for deterministic document, media, archive, vector, and webfont conversions
              using self-contained Node, WASM, and bundled static FFmpeg engines with zero external
              OS installs required.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(() => {
              const summary = getCatalogSummary();
              return [
                { icon: Layers, title: `${summary.convertibleSourceFormatsCount} Live Engines · ${summary.totalCatalogedFormats} Cataloged`, text: `Direct codecs for ${summary.convertibleSourceFormatsCount} unique source formats (including XML & PDF-compatible AI), plus archive packaging across ${summary.uniqueFormatsCount} unique (${summary.totalCatalogedFormats} category) entries.` },
                { icon: ShieldCheck, title: 'Sandboxed Workspaces', text: 'SSRF-checked remote imports, ZipSlip protection, and automatic 15-minute deletion.' },
                { icon: SlidersHorizontal, title: 'Per-Job Options', text: 'Pass quality, DPI, width, height, rotation, bitrate, codec, and page size parameters in JSON.' },
                { icon: Webhook, title: 'REST Task Graph & Webhooks', text: 'Compose import/url, convert, and export/url steps with optional webhook_url notifications in POST /api/v2/jobs.' },
                { icon: Server, title: 'Direct Form Uploads', text: 'Prefer multipart uploads? Post files directly to POST /api/convert or remote URLs to /api/convert-url.' },
                { icon: Workflow, title: 'Batch ZIP Archives', text: 'Combine finished job IDs into a compressed bundle using POST /api/jobs/batch-zip.' },
                { icon: Globe, title: 'All API Endpoints', text: 'Switch across PDF, HTML capture, media transcoding, thumbnail, and archive endpoints.' },
                { icon: Code2, title: 'Format Discovery', text: 'Query GET /api/formats and GET /api/health anytime for live capability telemetry.' },
              ];
            })().map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="p-5 rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] space-y-2.5"
              >
                <span className="w-8 h-8 rounded-md bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </span>
                <h3 className="font-display text-sm font-bold text-neutral-900 dark:text-white">
                  {title}
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Interactive Job Builder & Multi-Language Code Snippets */}
      <section id="live-job-builder" className="scroll-mt-8 py-14 px-5 sm:px-8 border-b border-neutral-200 dark:border-white/[0.06]">
        <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2 text-[#e05b57] text-xs font-semibold uppercase tracking-wider">
              <Terminal className="w-4 h-4" />
              <span>Interactive Job Builder</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-neutral-900 dark:text-white">
              Run POST /api/v2/jobs Live
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Customize a public import URL and target format, copy ready-to-use snippets, or run
              the request live against your server right now.
            </p>

            <div className="space-y-3 pt-2">
              <div>
                <label htmlFor="api-page-url" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1">
                  Import Source URL (import/url)
                </label>
                <input
                  id="api-page-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#191919] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
                />
              </div>

              <div>
                <label htmlFor="api-page-target" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1">
                  Target Format (output_format)
                </label>
                <select
                  id="api-page-target"
                  value={targetFormat}
                  onChange={(e) => setTargetFormat(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-semibold rounded-md border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#191919] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
                >
                  {['pdf', 'txt', 'md', 'docx', 'rtf', 'epub', 'png', 'jpg', 'webp', 'zip', 'tar', 'mp3', 'webm'].map((f) => (
                    <option key={f} value={f}>
                      {f.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="api-page-webhook" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1">
                  Webhook URL <span className="font-normal text-neutral-500">(optional completion callback)</span>
                </label>
                <input
                  id="api-page-webhook"
                  type="url"
                  placeholder="https://example.com/webhooks/convertbytes"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#191919] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#b5302d]"
                />
              </div>

              <button
                type="button"
                onClick={handleExecuteJob}
                disabled={running}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-50 text-white transition-colors"
              >
                {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>{running ? 'Running Job...' : 'Execute Live Job'}</span>
              </button>
            </div>

            {jobError && (
              <p className="text-xs px-3 py-2 rounded bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                {jobError}
              </p>
            )}

            {jobResult && (
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/60 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-emerald-800 dark:text-emerald-300">
                  <span>Job Finished</span>
                  {downloadUrl?.url && (
                    <a
                      href={downloadUrl.url}
                      download={downloadUrl.filename}
                      className="text-[#e05b57] hover:underline"
                    >
                      Download ({formatBytes(downloadUrl.size ?? 0)})
                    </a>
                  )}
                </div>
                <pre className="max-h-40 overflow-auto text-[11px] font-mono text-neutral-700 dark:text-neutral-300">
                  {JSON.stringify(jobResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] overflow-hidden">
              <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#222222] border-b border-neutral-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['raw', 'Raw Request'],
                      ['curl', 'cURL'],
                      ['node', 'Node.js'],
                      ['python', 'Python'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLangTab(key)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                        langTab === key
                          ? 'bg-[#b5302d] text-white'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto text-neutral-800 dark:text-neutral-200">
                <code>{snippetByTab[langTab]}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Specialized API Endpoints Directory */}
      <section className="py-12 px-5 sm:px-8">
        <div className="max-w-[1140px] mx-auto">
          <h2 className="font-display text-lg font-bold text-neutral-900 dark:text-white mb-4">
            API Reference &amp; Endpoints
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {API_PAGE_ROUTES.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.path);
                }}
                className={`px-3 py-2 rounded-md border transition-colors ${
                  item.path === apiPage.path
                    ? 'border-[#b5302d] bg-[#b5302d]/10 text-[#e05b57] font-semibold'
                    : 'border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] text-neutral-700 dark:text-neutral-300 hover:border-[#b5302d]/50'
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="mt-8 pt-6 border-t border-neutral-200 dark:border-white/[0.06] flex flex-wrap gap-3 text-xs">
            {CATEGORY_CONVERTER_ROUTES.slice(0, 6).map((cat) => (
              <a
                key={cat.id}
                href={`/${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/${cat.slug}`);
                }}
                className="text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57] hover:underline"
              >
                {cat.title}
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
