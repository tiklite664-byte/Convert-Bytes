import {
  Archive,
  ArrowRight,
  BookOpen,
  Compass,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  PenTool,
  Presentation,
  Search,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  FORMAT_CATEGORIES,
  type FormatCategoryId,
  type FormatEntry,
} from '../data/formats';
import {
  filterCatalogFormats,
  getCatalogSummary,
  getCommonConversionsForCategory,
  getDefaultTargetForSource,
} from '../utils/conversionLogic';
import { getCategorySlug, getFormatPath, getPairPath } from '../utils/seo';

interface FormatCatalogProps {
  onSelectConversion: (from: string, to: string) => void;
  onNavigate: (path: string) => void;
  routeCategory?: FormatCategoryId;
  initialSearchQuery?: string;
}

function CategoryIcon({ id, className }: { id: FormatCategoryId; className?: string }) {
  switch (id) {
    case 'documents':
      return <FileText className={className} />;
    case 'images':
      return <ImageIcon className={className} />;
    case 'video':
      return <Film className={className} />;
    case 'audio':
      return <Music className={className} />;
    case 'spreadsheets':
      return <FileSpreadsheet className={className} />;
    case 'slides':
      return <Presentation className={className} />;
    case 'ebooks':
      return <BookOpen className={className} />;
    case 'archives':
      return <Archive className={className} />;
    case 'vector':
      return <PenTool className={className} />;
    case 'cad':
      return <Compass className={className} />;
    case 'fonts':
      return <Type className={className} />;
  }
}

export function FormatCatalog({
  onSelectConversion,
  onNavigate,
  routeCategory,
  initialSearchQuery,
}: FormatCatalogProps) {
  const [activeCategory, setActiveCategory] = useState<FormatCategoryId>(routeCategory ?? 'documents');
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery ?? '');
  const [selectedFormat, setSelectedFormat] = useState<FormatEntry | null>(null);

  useEffect(() => {
    if (routeCategory) {
      setActiveCategory(routeCategory);
      setSearchQuery('');
      setSelectedFormat(null);
    }
  }, [routeCategory]);

  useEffect(() => {
    if (typeof initialSearchQuery === 'string') {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    let optedOut = true;
    try {
      optedOut = typeof window === 'undefined' ||
        localStorage.getItem('cc_privacy_notice') !== 'accepted' ||
        localStorage.getItem('cc_analytics_optout') === '1' ||
        navigator.doNotTrack === '1' ||
        Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
    } catch {
      optedOut = true;
    }
    if (optedOut) return;
    const timer = window.setTimeout(() => {
      void fetch('/api/analytics/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      }).catch(() => {});
    }, 900);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const visibleFormats = useMemo(() => {
    if (searchQuery.trim()) {
      return filterCatalogFormats('all', searchQuery);
    }
    return filterCatalogFormats(activeCategory, '');
  }, [activeCategory, searchQuery]);

  const commonConversions = useMemo(
    () => getCommonConversionsForCategory(activeCategory),
    [activeCategory]
  );

  const activeCategoryObj = FORMAT_CATEGORIES.find((c) => c.id === activeCategory);

  const handleSelectTile = (e: React.MouseEvent<HTMLAnchorElement>, fmt: FormatEntry) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setSelectedFormat((prev) => (prev?.ext === fmt.ext && prev?.category === fmt.category ? null : fmt));
  };

  return (
    <section id="catalog" className="min-w-0 max-h-[60vh] overflow-y-auto pr-2">
      {/* Heading & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-[#b5302d] shrink-0" />
          <h2 className="font-display text-[21px] sm:text-[23px] font-bold text-neutral-900 dark:text-white tracking-tight">
            Format Catalog
          </h2>
        </div>

        <div className="relative w-full sm:w-48 shrink-0">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Filter format catalog"
            placeholder="Find format (e.g. WEBP)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#1c1c1c] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#b5302d]"
          />
        </div>
      </div>

      {(() => {
        const summary = getCatalogSummary();
        return (
          <p className="mt-2.5 text-[14px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Convert Bytes catalogs {summary.uniqueFormatsCount} unique formats (
            {summary.totalCatalogedFormats} entries across {FORMAT_CATEGORIES.length} categories):{' '}
            {summary.convertibleSourceFormatsCount} unique source formats provide {summary.directConversionPairsCount.toLocaleString('en-US')} direct conversion pairs. Including ZIP/TAR/TGZ packaging for all inputs, the catalog exposes {summary.allSupportedPairsCount.toLocaleString('en-US')} supported source/output pairs; {summary.archiveOnlyFormatsCount} of the unique formats are packaging-only inputs.
          </p>
        );
      })()}

      {/* 11 Category Tabs */}
      <nav
        aria-label="Format categories"
        className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-200 dark:border-white/[0.08] pb-3"
      >
        {FORMAT_CATEGORIES.map((cat) => {
          const isActive = !searchQuery.trim() && activeCategory === cat.id;
          const catHref = `/${getCategorySlug(cat.id)}`;
          return (
            <a
              key={cat.id}
              href={catHref}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setSearchQuery('');
                setActiveCategory(cat.id);
                setSelectedFormat(null);
              }}
              className={`inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                isActive
                  ? 'border-[#b5302d] text-[#e05b57] font-semibold'
                  : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <CategoryIcon id={cat.id} className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums">
                {cat.count}
              </span>
            </a>
          );
        })}
      </nav>

      {/* Two-Column Subgrid matching screenshot: Formats Grid Left + Common Conversions Right */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-7">
          <div className="flex items-center justify-between text-[10.5px] tracking-[0.14em] uppercase text-neutral-500 dark:text-neutral-400 font-semibold">
            <span>
              {searchQuery.trim()
                ? 'SEARCH RESULTS'
                : `${activeCategoryObj?.label.toUpperCase()} FORMATS`}
            </span>
            <span className="tabular-nums font-mono font-normal lowercase tracking-normal flex items-center gap-2">
              <span>{visibleFormats.length} listed</span>
              {!searchQuery.trim() && (
                <a
                  href={`/${getCategorySlug(activeCategory)}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    onNavigate(`/${getCategorySlug(activeCategory)}`);
                  }}
                  className="normal-case font-sans text-[11px] text-[#e05b57] hover:underline"
                >
                  Open page
                </a>
              )}
            </span>
          </div>

          {visibleFormats.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400 py-4">
              No formats matched &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="mt-3 space-y-4 max-h-[60vh] overflow-y-auto pr-1.5">
              {(() => {
                const liveList = visibleFormats.filter((f) => f.targets.length > 0);
                const archiveOnlyList = visibleFormats.filter((f) => f.targets.length === 0);
                return (
                  <>
                    {liveList.length > 0 && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400 mb-2">
                          Direct Conversion Supported ({liveList.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {liveList.map((fmt) => {
                            const isSelected =
                              selectedFormat?.ext === fmt.ext &&
                              selectedFormat?.category === fmt.category;
                            return (
                              <a
                                key={`${fmt.category}-${fmt.ext}`}
                                href={getFormatPath(fmt.ext)}
                                onClick={(e) => handleSelectTile(e, fmt)}
                                title={`${fmt.name} — Direct conversion supported`}
                                className={`px-2.5 py-1 rounded text-[11.5px] font-mono font-semibold border transition-colors whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#b5302d] text-white border-[#b5302d]'
                                    : 'bg-white dark:bg-[#1e1e1e] text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-white/10 hover:border-[#b5302d]/70 hover:text-[#e05b57]'
                                }`}
                              >
                                {fmt.ext}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {archiveOnlyList.length > 0 && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400 mb-2">
                          Archive Packaging Only · Direct Decode Unavailable ({archiveOnlyList.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {archiveOnlyList.map((fmt) => {
                            const isSelected =
                              selectedFormat?.ext === fmt.ext &&
                              selectedFormat?.category === fmt.category;
                            return (
                              <a
                                key={`${fmt.category}-${fmt.ext}`}
                                href={getFormatPath(fmt.ext)}
                                onClick={(e) => handleSelectTile(e, fmt)}
                                title={`${fmt.name} — Archive packaging only (ZIP/TAR/TGZ)`}
                                className={`px-2.5 py-1 rounded text-[11.5px] font-mono font-semibold border border-dashed transition-colors whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#b5302d] text-white border-[#b5302d]'
                                    : 'bg-neutral-100/80 dark:bg-[#171717] text-neutral-500 dark:text-neutral-400 border-neutral-300/80 dark:border-white/[0.08] hover:border-white/25'
                                }`}
                              >
                                {fmt.ext}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>

        <div className="md:col-span-5 md:pl-5 md:border-l border-neutral-200 dark:border-white/[0.06]">
          <div className="text-[10.5px] tracking-[0.14em] uppercase text-neutral-500 dark:text-neutral-400 font-semibold mb-3">
            COMMON CONVERSION TYPES
          </div>
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            {commonConversions.map((conv) => {
              const pairPath = getPairPath(conv.from, conv.to);
              return (
                <div key={`${conv.from}-${conv.to}`} className="flex flex-col items-start">
                  <a
                    href={pairPath}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      onSelectConversion(conv.from, conv.to);
                      onNavigate(pairPath);
                    }}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-mono font-semibold text-neutral-900 dark:text-neutral-100 hover:text-[#e05b57] transition-colors"
                  >
                    <span>{conv.from}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{conv.to}</span>
                  </a>
                  <span className="text-[12px] text-neutral-500 dark:text-neutral-400">
                    {conv.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Format Detail Drawer */}
      {selectedFormat && (
        <div className="mt-5 p-4 rounded-lg bg-white dark:bg-[#1b1b1b] border border-neutral-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-bold text-[#e05b57]">
                {selectedFormat.ext}
              </span>
              <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                {selectedFormat.name}
              </span>
              <span className="text-xs text-neutral-400">·</span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {selectedFormat.engine}
              </span>
              <span
                className={`text-[10.5px] font-medium px-2 py-0.5 rounded border ${
                  selectedFormat.targets.length > 0
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                {selectedFormat.targets.length > 0
                  ? 'Direct Conversion'
                  : 'Archive Packaging Only'}
              </span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {selectedFormat.description}
              {selectedFormat.targets.length > 0
                ? ` — Converts to ${selectedFormat.targets.slice(0, 8).join(', ')}${selectedFormat.targets.length > 8 ? '...' : ''}.`
                : ' — Direct codec conversion is unavailable here; only ZIP, TAR, and TGZ archive packaging is supported.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={getFormatPath(selectedFormat.ext)}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigate(getFormatPath(selectedFormat.ext));
              }}
              className="px-3 py-2 text-xs font-medium rounded border border-neutral-300 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 whitespace-nowrap"
            >
              Format Page
            </a>
            {selectedFormat.targets.length > 0 && (
              <a
                href={getPairPath(selectedFormat.ext, getDefaultTargetForSource(selectedFormat.ext))}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  const target = getDefaultTargetForSource(selectedFormat.ext);
                  onSelectConversion(selectedFormat.ext, target);
                  onNavigate(getPairPath(selectedFormat.ext, target));
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded bg-[#b5302d] hover:bg-[#9c2724] text-white whitespace-nowrap"
              >
                <span>Convert {selectedFormat.ext}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
