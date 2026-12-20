import { ArrowRight, BookOpen, ChevronRight, FileText, Image as ImageIcon, Music2, SlidersHorizontal, Video } from 'lucide-react';
import { FORMAT_CATALOG } from '../data/formats';
import {
  BLOG_POSTS,
  getAllPairBlogEntries,
  isDirectPairConversion,
} from '../utils/blogData';
import {
  getCommonConversionsForCategory,
  getDefaultTargetForSource,
  getOptionGroupForTarget,
  getSupportedTargets,
  type OptionGroup,
} from '../utils/conversionLogic';
import {
  FEATURED_SITELINKS,
  getCategoryRouteMeta,
  getFormatPath,
  getPairPath,
  getResolvedFormatEntry,
  getRelatedImageConverters,
  type ResolvedAppRoute,
} from '../utils/seo';
import {
  buildCategoryGuide,
  buildFormatGuide,
  buildPairGuide,
  type ConversionGuide,
} from '../utils/conversionGuides';

const OPTIONS_BY_GROUP: Record<OptionGroup, string[]> = {
  image: ['Quality where supported', 'Width / Height (px)', 'Rotate where supported', 'Grayscale where supported', 'Strip metadata where supported'],
  video: ['Trim where supported', 'Codec where supported', 'Resolution', 'Frame rate', 'Compression where supported'],
  audio: ['Trim where supported', 'Bitrate where supported', 'Sample rate', 'Channels'],
  document: ['Page size where supported', 'Render DPI where supported'],
  spreadsheet: ['Header and column checks', 'Delimiter options where supported', 'First-sheet export where applicable'],
  archive: ['Archive format', 'Extraction check', 'Original file unchanged when packaging'],
};

function ConversionGuideArticle({
  guide,
  links,
  onLinkClick,
}: {
  guide: ConversionGuide;
  links: Array<{ href: string; label: string }>;
  onLinkClick: (event: React.MouseEvent<HTMLAnchorElement>, path: string) => void;
}) {
  return (
    <article className="mt-8 rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6">
      <h2 className="font-display text-[20px] font-bold text-neutral-900 dark:text-white">{guide.title}</h2>
      <p className="mt-2 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">{guide.intro}</p>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        {guide.sections.map((section) => (
          <section key={section.heading}>
            <h3 className="font-display text-[15px] font-bold text-neutral-900 dark:text-white">{section.heading}</h3>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-[13px] text-neutral-600 dark:text-neutral-400 leading-relaxed">{paragraph}</p>
            ))}
            {section.bullets && (
              <ul className="mt-2 list-disc pl-5 space-y-1.5 text-[13px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
      {links.length > 0 && (
        <nav aria-label="Related conversion resources" className="mt-6 pt-4 border-t border-neutral-100 dark:border-white/[0.06] flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={(event) => onLinkClick(event, link.href)} className="font-semibold text-[#e05b57] hover:underline">
              {link.label}
            </a>
          ))}
        </nav>
      )}
    </article>
  );
}

interface FormatDetailsSectionProps {
  route: ResolvedAppRoute;
  onNavigate: (path: string) => void;
}

export function FormatDetailsSection({ route, onNavigate }: FormatDetailsSectionProps) {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  if (route.kind === 'home' && !route.isFallback) {
    return (
      <section
        aria-label="Popular Online File Converters"
        className="bg-gradient-to-b from-[#fafafa] to-white dark:from-[#141414] dark:to-[#101010] pt-8 sm:pt-10 pb-8 sm:pb-10 px-5 sm:px-8 border-b border-neutral-200/70 dark:border-white/[0.06]"
      >
        <div className="max-w-[1140px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5 sm:mb-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#b5302d]/15 bg-[#b5302d]/[0.07] text-[#b5302d] dark:border-[#e05b57]/20 dark:bg-[#e05b57]/[0.1] dark:text-[#ee7772]">
                <SlidersHorizontal className="size-[18px]" aria-hidden="true" />
              </span>
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#b5302d] dark:text-[#ee7772]">Browse by task</p>
                <h2 className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight">
                  Popular Online File Converters
                </h2>
              </div>
            </div>
            <p className="max-w-[390px] text-[13px] text-neutral-500 dark:text-neutral-400 sm:text-right leading-relaxed">
              Choose a tool to open its supported formats and options.
            </p>
          </div>
          <nav aria-label="Popular conversion shortcuts" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {FEATURED_SITELINKS.slice(0, 12).map((item) => (
              (() => {
                const href = item.href.toLowerCase();
                const isImage = /image|png|jpg|jpeg|webp|avif|jfif|tiff|svg/.test(href);
                const isVideo = /video|mp4|mov|mkv|webm|compress-video/.test(href);
                const isAudio = /audio|mp3|wav|flac|m4a|ogg|aac/.test(href);
                const Icon = isImage ? ImageIcon : isVideo ? Video : isAudio ? Music2 : FileText;
                const iconTone = isImage
                  ? 'bg-sky-500/[0.09] text-sky-600 dark:bg-sky-400/[0.12] dark:text-sky-300'
                  : isVideo
                    ? 'bg-violet-500/[0.09] text-violet-600 dark:bg-violet-400/[0.12] dark:text-violet-300'
                    : isAudio
                      ? 'bg-emerald-500/[0.09] text-emerald-600 dark:bg-emerald-400/[0.12] dark:text-emerald-300'
                      : 'bg-[#b5302d]/[0.08] text-[#b5302d] dark:bg-[#e05b57]/[0.12] dark:text-[#ee7772]';

                return (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(e) => handleLinkClick(e, item.href)}
                    className="group flex min-h-[108px] items-start gap-3.5 rounded-2xl border border-neutral-200/80 bg-white/90 p-4 shadow-sm shadow-neutral-900/[0.025] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#b5302d]/35 hover:shadow-lg hover:shadow-[#b5302d]/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] dark:border-white/[0.08] dark:bg-[#191919] dark:shadow-black/10 dark:hover:border-[#e05b57]/45 dark:hover:shadow-[#b5302d]/[0.12] motion-reduce:transform-none motion-reduce:transition-none sm:p-[18px]"
                  >
                    <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${iconTone}`} aria-hidden="true">
                      <Icon className="size-[19px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="block text-[13.5px] font-semibold text-neutral-900 transition-colors group-hover:text-[#b5302d] dark:text-white dark:group-hover:text-[#ee7772]">
                          {item.label}
                        </span>
                        <ArrowRight className="size-4 shrink-0 text-neutral-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#b5302d] dark:group-hover:text-[#ee7772] motion-reduce:transition-none" aria-hidden="true" />
                      </span>
                      <span className="mt-1.5 block text-[12px] text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </span>
                    </span>
                  </a>
                );
              })()
            ))}
          </nav>
        </div>
      </section>
    );
  }

  if (route.kind !== 'pair' && route.kind !== 'format' && route.kind !== 'category') {
    return null;
  }

  if (route.kind === 'pair') {
    const relatedImages = getRelatedImageConverters(route.path);
    const fromEntry = route.fromEntry ?? getResolvedFormatEntry(route.from);
    const toEntry = route.toEntry ?? getResolvedFormatEntry(route.to);
    const categoryMeta = fromEntry ? getCategoryRouteMeta(fromEntry.category) : null;
    const optionGroup = getOptionGroupForTarget(route.from, route.to);
    const supportedOpts = OPTIONS_BY_GROUP[optionGroup];
    const fromTargets = getSupportedTargets(route.from)
      .filter((t) => t !== route.to)
      .slice(0, 8);
    const toSources = FORMAT_CATALOG.filter(
      (f) => f.ext !== route.from && f.targets.includes(route.to)
    )
      .slice(0, 8)
      .map((f) => f.ext);

    return (
      <section
        aria-label={`${route.from} and ${route.to} format details`}
        className="bg-[#fafafa] dark:bg-[#141414] pt-6 sm:pt-8 pb-2 px-5 sm:px-8 border-b border-neutral-200/70 dark:border-white/[0.06]"
      >
        <div className="max-w-[1140px] mx-auto pb-12">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 mb-6"
          >
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="hover:text-[#e05b57] transition-colors"
            >
              Convert Bytes
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
            {categoryMeta && (
              <>
                <a
                  href={`/${categoryMeta.slug}`}
                  onClick={(e) => handleLinkClick(e, `/${categoryMeta.slug}`)}
                  className="hover:text-[#e05b57] transition-colors"
                >
                  {categoryMeta.title}
                </a>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
              </>
            )}
            <span className="text-neutral-900 dark:text-neutral-200 font-medium">
              {route.from} to {route.to}
            </span>
          </nav>

          {/* Direct Compatibility Notice when directSupported === false */}
          {route.directSupported === false && (
            <div className="mb-6 p-4 rounded-lg border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <strong className="font-semibold text-neutral-900 dark:text-white">
                Compatibility Notice:
              </strong>{' '}
              Direct <span className="font-mono">{route.from}</span> to{' '}
              <span className="font-mono">{route.to}</span> decoding is not available in this
              self-contained workspace. You can still package{' '}
              <span className="font-mono">{route.from}</span> into ZIP/TAR/TGZ archives or pick any
              supported target conversion below.
            </div>
          )}

          {/* Two Format Cards for pair detail route */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display text-[18px] font-bold text-neutral-900 dark:text-white flex flex-wrap items-baseline gap-2">
                  <span>{route.from}</span>
                  <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">
                    – {fromEntry?.name ?? `${route.from} File Format`}
                  </span>
                </h2>
                <p className="mt-2.5 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {(fromEntry?.description ??
                    `${route.from} source file format supported for direct browser-to-server conversion`).replace(/\.$/, '')}.
                  {fromEntry?.engine ? ` Powered by ${fromEntry.engine}.` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-neutral-100 dark:border-white/[0.06]">
                <a
                  href={getFormatPath(route.from)}
                  onClick={(e) => handleLinkClick(e, getFormatPath(route.from))}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#e05b57] hover:underline"
                >
                  <span>{route.from} Converter</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                {getSupportedTargets(route.to).includes(route.from) && (
                  <a
                    href={getPairPath(route.to, route.from)}
                    onClick={(e) => handleLinkClick(e, getPairPath(route.to, route.from))}
                    className="text-xs text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57] hover:underline"
                  >
                    {route.to} to {route.from} Converter
                  </a>
                )}
              </div>
            </article>

            <article className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display text-[18px] font-bold text-neutral-900 dark:text-white flex flex-wrap items-baseline gap-2">
                  <span>{route.to}</span>
                  <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">
                    – {toEntry?.name ?? `${route.to} File Format`}
                  </span>
                </h2>
                <p className="mt-2.5 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {(toEntry?.description ??
                    `${route.to} destination format; compare the converted output with the source before relying on it`).replace(/\.$/, '')}.
                  {toEntry?.engine ? ` Handled via ${toEntry.engine}.` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-neutral-100 dark:border-white/[0.06]">
                <a
                  href={getFormatPath(route.to)}
                  onClick={(e) => handleLinkClick(e, getFormatPath(route.to))}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#e05b57] hover:underline"
                >
                  <span>{route.to} Converter</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href={getPairPath(route.from, route.to)}
                  onClick={(e) => handleLinkClick(e, getPairPath(route.from, route.to))}
                  className="text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57] hover:underline"
                >
                  {route.from} to {route.to} Converter
                </a>
              </div>
            </article>
          </div>

          {/* Supported Per-Conversion Options + Direct Format Guide */}
          {route.directSupported !== false && (
            <div className="mt-6 rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#e05b57]" />
                <span>Possible {route.from} → {route.to} options (availability varies):</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {supportedOpts.map((opt) => (
                  <span
                    key={opt}
                    className="text-[11px] font-mono px-2.5 py-1 rounded bg-neutral-100 dark:bg-[#242424] text-neutral-700 dark:text-neutral-300"
                  >
                    {opt}
                  </span>
                ))}
                {isDirectPairConversion(route.from, route.to) && (
                  <a
                    href={`/blog/${route.from.toLowerCase()}-to-${route.to.toLowerCase()}`}
                    onClick={(e) =>
                      handleLinkClick(e, `/blog/${route.from.toLowerCase()}-to-${route.to.toLowerCase()}`)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e05b57] hover:underline ml-1 whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{route.from} vs {route.to} Guide</span>
                  </a>
                )}
              </div>
            </div>
          )}

          <ConversionGuideArticle
            guide={buildPairGuide(route.from, route.to)}
            links={[
              ...(categoryMeta ? [{ href: `/${categoryMeta.slug}`, label: categoryMeta.title }] : []),
              { href: getFormatPath(route.from), label: `${route.from} Converter Hub` },
              { href: getFormatPath(route.to), label: `${route.to} Converter Hub` },
              ...(isDirectPairConversion(route.from, route.to)
                ? [{ href: `/blog/${route.from.toLowerCase()}-to-${route.to.toLowerCase()}`, label: `${route.from} vs ${route.to} Guide` }]
                : []),
              { href: '/blog', label: 'All Format Guides' },
            ]}
            onLinkClick={handleLinkClick}
          />

          {relatedImages.length > 0 && (
            <nav aria-label="Related image converters" className="mt-8">
              <h3 className="text-sm font-semibold">Related image converters</h3>
              <ul className="mt-2 grid gap-2 text-sm">
                {relatedImages.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} onClick={(event) => handleLinkClick(event, link.href)}
                      className="font-semibold text-[#b5302d] underline dark:text-[#e05b57]">
                      {link.label}
                    </a>
                    <span className="ml-2 text-neutral-600 dark:text-neutral-300">{link.detail}</span>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {/* Related Pairs Internal Linking */}
          {(fromTargets.length > 0 || toSources.length > 0) && (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {fromTargets.length > 0 && (
                <div>
                  <h3 className="font-semibold uppercase tracking-[0.14em] text-[10.5px] text-neutral-500 dark:text-neutral-400 mb-2.5">
                    Other {route.from} Conversions
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {fromTargets.map((target) => {
                      const path = getPairPath(route.from, target);
                      return (
                        <a
                          key={target}
                          href={path}
                          onClick={(e) => handleLinkClick(e, path)}
                          className="font-mono font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#e05b57] hover:underline"
                        >
                          {route.from} to {target} Converter
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {toSources.length > 0 && (
                <div>
                  <h3 className="font-semibold uppercase tracking-[0.14em] text-[10.5px] text-neutral-500 dark:text-neutral-400 mb-2.5">
                    More Conversions to {route.to}
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {toSources.map((src) => {
                      const path = getPairPath(src, route.to);
                      return (
                        <a
                          key={src}
                          href={path}
                          onClick={(e) => handleLinkClick(e, path)}
                          className="font-mono font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#e05b57] hover:underline"
                        >
                          {src} to {route.to} Converter
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (route.kind === 'category') {
    const popularPairs = getCommonConversionsForCategory(route.category.id);
    const categoryFormats = FORMAT_CATALOG.filter((f) => f.category === route.category.id);

    return (
      <section
        aria-label={`${route.category.title} popular conversions`}
        className="bg-[#fafafa] dark:bg-[#141414] pt-6 sm:pt-8 pb-2 px-5 sm:px-8 border-b border-neutral-200/70 dark:border-white/[0.06]"
      >
        <div className="max-w-[1140px] mx-auto pb-10 space-y-6">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400"
          >
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="hover:text-[#e05b57] transition-colors"
            >
              Convert Bytes
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
            <span className="text-neutral-900 dark:text-neutral-200 font-medium">
              {route.category.title}
            </span>
          </nav>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6">
              <h2 className="font-display text-base font-bold text-neutral-900 dark:text-white mb-3">
                Popular {route.category.label} Pairs
              </h2>
              <div className="flex flex-wrap gap-2">
                {popularPairs.map((pair) => {
                  const href = getPairPath(pair.from, pair.to);
                  return (
                    <a
                      key={`${pair.from}-${pair.to}`}
                      href={href}
                      onClick={(e) => handleLinkClick(e, href)}
                      title={pair.label}
                      className="px-3 py-1.5 rounded border border-neutral-200 dark:border-white/[0.08] text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:border-[#b5302d]/70 hover:text-[#e05b57] transition-colors"
                    >
                      {pair.from} to {pair.to}
                    </a>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6">
              {(() => {
                const liveAll = categoryFormats.filter((f) => f.targets.length > 0);
                const archiveAll = categoryFormats.filter((f) => f.targets.length === 0);
                return (
                  <>
                    <h2 className="font-display text-base font-bold text-neutral-900 dark:text-white mb-3">
                      Direct {route.category.label} Converters ({liveAll.length} live
                      {archiveAll.length > 0 ? ` · ${archiveAll.length} archive-only` : ''})
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {liveAll.slice(0, 20).map((fmt) => {
                        const href = getFormatPath(fmt.ext);
                        return (
                          <a
                            key={fmt.ext}
                            href={href}
                            onClick={(e) => handleLinkClick(e, href)}
                            className="px-2.5 py-1 rounded bg-neutral-100 dark:bg-[#242424] text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:text-[#e05b57] transition-colors"
                          >
                            {fmt.ext}
                          </a>
                        );
                      })}
                    </div>
                    {archiveAll.length > 0 && (
                      <p className="mt-3 text-[11.5px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                        <strong className="font-medium text-neutral-700 dark:text-neutral-300">
                          Archive Packaging Only (ZIP/TAR/TGZ):
                        </strong>{' '}
                        {archiveAll.map((f) => f.ext).join(', ')}. Direct codec conversion is not available for these formats.
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          <ConversionGuideArticle
            guide={buildCategoryGuide(route.category.id, route.category.title)}
            links={[
              { href: getPairPath(route.defaultFrom, route.defaultTo), label: `${route.defaultFrom} to ${route.defaultTo}` },
              { href: '/blog', label: 'All Format Guides' },
            ]}
            onLinkClick={handleLinkClick}
          />

          {(() => {
            const catCurated = BLOG_POSTS.filter((p) => p.categoryId === route.category.id);
            const catPairs = getAllPairBlogEntries()
              .filter((e) => e.categoryId === route.category.id)
              .slice(0, 6);
            if (catCurated.length === 0 && catPairs.length === 0) return null;
            return (
              <div className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                    {route.category.label} Conversion Guides &amp; Technical Comparisons
                  </h2>
                  <a
                    href="/blog"
                    onClick={(e) => handleLinkClick(e, '/blog')}
                    className="text-xs font-semibold text-[#e05b57] hover:underline"
                  >
                    All Blog Guides
                  </a>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {catCurated.map((post) => (
                    <a
                      key={post.id}
                      href={`/blog/${post.id}`}
                      onClick={(e) => handleLinkClick(e, `/blog/${post.id}`)}
                      className="px-3 py-2 rounded border border-[#b5302d]/30 bg-[#fafafa] dark:bg-[#151515] hover:border-[#b5302d] text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:text-[#e05b57] transition-colors truncate"
                    >
                      {post.from && post.to ? `${post.from} vs ${post.to}: ` : ''}
                      {post.title}
                    </a>
                  ))}
                  {catPairs.map((entry) => (
                    <a
                      key={entry.slug}
                      href={entry.href}
                      onClick={(e) => handleLinkClick(e, entry.href)}
                      className="px-3 py-2 rounded border border-neutral-200 dark:border-white/[0.08] text-xs font-mono font-medium text-neutral-700 dark:text-neutral-300 hover:border-[#b5302d]/70 hover:text-[#e05b57] transition-colors"
                    >
                      {entry.from} vs {entry.to} Guide
                    </a>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </section>
    );
  }

  // route.kind === 'format' (e.g. /pdf-converter)
  const categoryMeta = getCategoryRouteMeta(route.entry.category);
  const convertFromList = getSupportedTargets(route.ext).slice(0, 18);
  const convertToList = FORMAT_CATALOG.filter(
    (f) => f.ext !== route.ext && f.targets.includes(route.ext)
  )
    .slice(0, 18)
    .map((f) => f.ext);
  const defaultTarget = getDefaultTargetForSource(route.ext);

  return (
    <section
      aria-label={`${route.ext} converter links`}
      className="bg-[#fafafa] dark:bg-[#141414] pt-6 sm:pt-8 pb-2 px-5 sm:px-8 border-b border-neutral-200/70 dark:border-white/[0.06]"
    >
      <div className="max-w-[1140px] mx-auto pb-12">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 mb-6"
        >
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="hover:text-[#e05b57] transition-colors"
          >
            Convert Bytes
          </a>
          <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
          <a
            href={`/${categoryMeta.slug}`}
            onClick={(e) => handleLinkClick(e, `/${categoryMeta.slug}`)}
            className="hover:text-[#e05b57] transition-colors"
          >
            {categoryMeta.title}
          </a>
          <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
          <span className="text-neutral-900 dark:text-neutral-200 font-medium">
            {route.ext} Converter
          </span>
        </nav>

        {route.entry.targets.length === 0 && (
          <div className="mb-6 p-4 rounded-lg border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              Archive Packaging Only (Direct Conversion Unavailable):
            </strong>{' '}
            Direct codec conversion for <span className="font-mono">{route.ext}</span> is not available in this workspace.{' '}
            <span className="font-mono">{route.ext}</span> files can be packaged as ZIP, TAR, or TGZ archives, or converted from other supported formats if applicable.
          </div>
        )}

        <article className="rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-6 mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-[19px] font-bold text-neutral-900 dark:text-white flex flex-wrap items-baseline gap-2">
                <span>{route.ext}</span>
                <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">
                  – {route.entry.name}
                </span>
              </h2>
              <p className="mt-2 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {route.entry.description.replace(/\.$/, '')}.
                {route.entry.engine ? ` Engine: ${route.entry.engine}.` : ''}
              </p>
            </div>
            {route.entry.targets.length > 0 && (
              <a
                href={getPairPath(route.ext, defaultTarget)}
                onClick={(e) => handleLinkClick(e, getPairPath(route.ext, defaultTarget))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded bg-[#b5302d] hover:bg-[#9c2724] text-white shrink-0 whitespace-nowrap"
              >
                <span>
                  Convert {route.ext} to {defaultTarget}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </article>

        <ConversionGuideArticle
          guide={buildFormatGuide(route.entry)}
          links={[
            { href: `/${categoryMeta.slug}`, label: categoryMeta.title },
            ...(route.entry.targets.length > 0
              ? [{ href: getPairPath(route.ext, defaultTarget), label: `${route.ext} to ${defaultTarget}` }]
              : []),
            { href: '/blog', label: 'All Format Guides' },
          ]}
          onLinkClick={handleLinkClick}
        />

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          {convertFromList.length > 0 && (
            <div>
              <h3 className="font-semibold uppercase tracking-[0.14em] text-[11px] text-neutral-500 dark:text-neutral-400 mb-3">
                Convert from {route.ext}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {convertFromList.map((target) => {
                  const path = getPairPath(route.ext, target);
                  return (
                    <a
                      key={target}
                      href={path}
                      onClick={(e) => handleLinkClick(e, path)}
                      className="px-3 py-2 rounded border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] hover:border-[#b5302d]/70 text-xs font-mono font-medium text-neutral-800 dark:text-neutral-200 hover:text-[#e05b57] transition-colors"
                    >
                      {route.ext} to {target}
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {convertToList.length > 0 && (
            <div>
              <h3 className="font-semibold uppercase tracking-[0.14em] text-[11px] text-neutral-500 dark:text-neutral-400 mb-3">
                Convert to {route.ext}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {convertToList.map((src) => {
                  const path = getPairPath(src, route.ext);
                  return (
                    <a
                      key={src}
                      href={path}
                      onClick={(e) => handleLinkClick(e, path)}
                      className="px-3 py-2 rounded border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] hover:border-[#b5302d]/70 text-xs font-mono font-medium text-neutral-800 dark:text-neutral-200 hover:text-[#e05b57] transition-colors"
                    >
                      {src} to {route.ext}
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {route.entry.targets.length > 0 && (
          <div className="mt-8 pt-6 border-t border-neutral-200/70 dark:border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold uppercase tracking-[0.14em] text-[11px] text-neutral-500 dark:text-neutral-400">
                {route.ext} Format Comparison Guides ({route.entry.targets.length} direct targets)
              </h3>
              <a
                href="/blog"
                onClick={(e) => handleLinkClick(e, '/blog')}
                className="text-xs font-semibold text-[#e05b57] hover:underline"
              >
                Browse Technical Blog
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              {route.entry.targets
                .filter((t) => t !== route.ext)
                .slice(0, 8)
                .map((target) => {
                  const blogPath = `/blog/${route.ext.toLowerCase()}-to-${target.toLowerCase()}`;
                  return (
                    <a
                      key={blogPath}
                      href={blogPath}
                      onClick={(e) => handleLinkClick(e, blogPath)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] hover:border-[#b5302d]/70 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#e05b57] transition-colors"
                    >
                      <BookOpen className="w-3 h-3 text-[#e05b57]" />
                      <span>{route.ext} vs {target} Guide</span>
                    </a>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
