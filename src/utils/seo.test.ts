import test from 'node:test';
import assert from 'node:assert/strict';
import {
  API_PAGE_ROUTES,
  buildFaqPageJsonLd,
  buildLlmsTxt,
  validateJsonLd,
  buildRobotsTxt,
  buildRssFeedXml,
  buildSeoMetadata,
  buildSitemapIndexXml,
  buildSitemapXml,
  buildWebManifest,
  CATEGORY_CONVERTER_ROUTES,
  getCanonicalPairRedirectPath,
  INFO_PAGE_META,
  injectSeoIntoHtml,
  POPULAR_CONVERSION_LINKS,
  PUBLIC_PAGE_H1_MAP,
  resolveAppRoute,
  TOOL_ROUTES,
} from './seo';
import { isConversionSupported } from './conversionLogic';

test('resolveAppRoute handles home, pair, format, category, tool, and api routes cleanly', () => {
  assert.equal(resolveAppRoute('/').kind, 'home');

  const pair = resolveAppRoute('/docx-to-pdf');
  assert.equal(pair.kind, 'pair');
  if (pair.kind === 'pair') {
    assert.equal(pair.from, 'DOCX');
    assert.equal(pair.to, 'PDF');
  }

  const ttfWoff = resolveAppRoute('/ttf-to-woff');
  assert.equal(ttfWoff.kind, 'pair');
  if (ttfWoff.kind === 'pair') {
    assert.equal(ttfWoff.from, 'TTF');
    assert.equal(ttfWoff.to, 'WOFF');
  }

  const fmt = resolveAppRoute('/pdf-converter');
  assert.equal(fmt.kind, 'format');
  if (fmt.kind === 'format') {
    assert.equal(fmt.ext, 'PDF');
  }

  const cat = resolveAppRoute('/document-converter');
  assert.equal(cat.kind, 'category');
  if (cat.kind === 'category') {
    assert.equal(cat.category.id, 'documents');
  }

  const apiInfo = resolveAppRoute('/apis/file-conversion');
  assert.equal(apiInfo.kind, 'info');
  if (apiInfo.kind === 'info') {
    assert.equal(apiInfo.page, 'api');
  }

  for (const tool of TOOL_ROUTES) {
    const resolved = resolveAppRoute(tool.path);
    assert.equal(resolved.kind, 'tool', `Expected tool route for ${tool.path}`);
    assert.equal(
      isConversionSupported(tool.defaultFrom, tool.defaultTo),
      true,
      `Expected valid pair ${tool.defaultFrom}->${tool.defaultTo} for ${tool.path}`
    );
  }

  for (const apiPage of API_PAGE_ROUTES) {
    const resolved = resolveAppRoute(apiPage.path);
    assert.equal(resolved.kind, 'info', `Expected info/api route for ${apiPage.path}`);
    assert.equal(
      isConversionSupported(apiPage.defaultFrom, apiPage.defaultTo),
      true,
      `Expected valid pair ${apiPage.defaultFrom}->${apiPage.defaultTo} for ${apiPage.path}`
    );
  }
});

test('legacy /convert pair aliases redirect to the canonical pair URL', () => {
  assert.equal(getCanonicalPairRedirectPath('/convert/pdf-to-jpg'), '/pdf-to-jpg');
  assert.equal(getCanonicalPairRedirectPath('/convert/pdf-to-jpg/', '?utm_source=test'), '/pdf-to-jpg?utm_source=test');
  assert.equal(getCanonicalPairRedirectPath('/convert/zip-to-tar.gz'), '/zip-to-tar.gz');
  assert.equal(getCanonicalPairRedirectPath('/PDF-TO-JPG'), '/pdf-to-jpg');
  assert.equal(getCanonicalPairRedirectPath('/pdf-to-jpg'), null);
  assert.equal(getCanonicalPairRedirectPath('/convert/not-a-real-pair'), null);
  assert.equal(getCanonicalPairRedirectPath('/api/convert/url'), null);

  const aliasRoute = resolveAppRoute('/convert/pdf-to-jpg');
  assert.equal(aliasRoute.kind, 'pair');
  assert.equal(buildSeoMetadata(aliasRoute, 'https://example.com').canonicalUrl, 'https://example.com/pdf-to-jpg');

  const sitemap = buildSitemapXml('https://example.com');
  assert.equal(sitemap.includes('https://example.com/pdf-to-jpg</loc>'), true);
  assert.equal(sitemap.includes('/convert/pdf-to-jpg'), false);

  const html = injectSeoIntoHtml(
    '<!doctype html><html><head><title>Old</title></head><body><div id="root"></div></body></html>',
    aliasRoute,
    'https://example.com'
  );
  assert.equal(html.includes('href="/convert/'), false);
  assert.equal(html.includes('href="/pdf-to-jpg"'), true);
});

test('buildSeoMetadata produces tailored title, description, canonical, and Schema.org JSON-LD', () => {
  const route = resolveAppRoute('/docx-to-pdf');
  const meta = buildSeoMetadata(route, 'https://example.com');
  assert.equal(meta.title, 'Word to PDF Converter Online Free | Convert Bytes');
  assert.equal(meta.canonicalUrl, 'https://example.com/docx-to-pdf');
  assert.equal(meta.h1, 'Word to PDF Converter (DOCX to PDF)');
  assert.equal(meta.description.length >= 90 && meta.description.length <= 160, true);
  assert.equal(meta.jsonLd[0]['@type'], 'WebApplication');
  assert.equal(meta.jsonLd[1]['@type'], 'BreadcrumbList');

  const compressPng = buildSeoMetadata(resolveAppRoute('/compress-png'), 'https://example.com');
  assert.equal(compressPng.title, 'Compress PNG | Convert Bytes');
  assert.equal(compressPng.h1, 'Compress PNG Images');

  const docs = buildSeoMetadata(resolveAppRoute('/docs'), 'https://example.com');
  assert.equal(docs.title, 'REST v2 API Documentation | Convert Bytes');
  assert.equal(docs.canonicalUrl, 'https://example.com/docs');
});

test('injectSeoIntoHtml updates metadata while preserving Google verification tag', () => {
  const baseHtml = `<!doctype html><html><head><meta name="google-site-verification" content="ULqS87-elEOuanUC9tY2wNs0-otO21h8pslC2ybKics" /><title>Old</title><meta name="description" content="Old desc" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body></body></html>`;
  const route = resolveAppRoute('/ttf-to-woff');
  const injected = injectSeoIntoHtml(baseHtml, route, 'https://example.com');

  assert.equal(injected.includes('ULqS87-elEOuanUC9tY2wNs0-otO21h8pslC2ybKics'), true);
  assert.equal(injected.includes('<title>TTF to WOFF Converter | Convert Bytes</title>'), true);
  assert.equal(injected.includes('<link rel="canonical" href="https://example.com/ttf-to-woff" />'), true);
  assert.equal(injected.includes('application/ld+json'), true);
  assert.equal(injected.includes('noindex'), false);

  const dashboardHtml = injectSeoIntoHtml(baseHtml, resolveAppRoute('/dashboard'), 'https://example.com');
  assert.equal(dashboardHtml.includes('<meta name="robots" content="noindex, nofollow" />'), true);
});

test('injectSeoIntoHtml marks preview deployments noindex', () => {
  const rendered = injectSeoIntoHtml('<html><head><title>Old</title><meta name="robots" content="index, follow" /></head><body><div id="root"></div></body></html>', resolveAppRoute('/'), 'https://preview.example.com', true);
  assert.match(rendered, /<meta name="robots" content="noindex, nofollow"\s*\/>/);
  assert.doesNotMatch(rendered, /rel="alternate" hreflang/);
});

test('buildRobotsTxt and buildSitemapXml expose crawlable categories, tools, apis, formats, and pair URLs', () => {
  const robots = buildRobotsTxt('https://example.com');
  assert.equal(robots.includes('Sitemap: https://example.com/sitemap.xml'), true);
  assert.equal(robots.includes('Sitemap: https://example.com/feed.xml'), false);
  const index = buildSitemapIndexXml('https://example.com');
  assert.equal(index.includes('<loc>https://example.com/sitemap-core.xml</loc>'), true);
  assert.equal(index.includes('<loc>https://example.com/sitemap-pairs.xml</loc>'), true);
  assert.equal(index.includes('<loc>https://example.com/sitemap-blog.xml</loc>'), true);
  const count = (xmlText: string) => (xmlText.match(/<loc>/g) || []).length;
  const fullCount = count(buildSitemapXml('https://example.com'));
  const segmentTotal = (['core', 'pairs', 'blog'] as const).reduce(
    (sum, segment) => sum + count(buildSitemapXml('https://example.com', { segment })),
    0
  );
  assert.equal(segmentTotal, fullCount);
  assert.equal(robots.includes('Disallow: /dashboard'), true);
  assert.equal(robots.includes('Disallow: /api/'), true);

  const xml = buildSitemapXml('https://example.com');
  assert.equal(xml.includes('/dashboard'), false);
  assert.equal(xml.startsWith('<?xml version="1.0"'), true);
  for (const cat of CATEGORY_CONVERTER_ROUTES) {
    assert.equal(xml.includes(`https://example.com/${cat.slug}</loc>`), true);
  }
  for (const tool of TOOL_ROUTES) {
    const meta = buildSeoMetadata(resolveAppRoute(tool.path), 'https://example.com');
    assert.equal(
      xml.includes(`https://example.com${tool.path}</loc>`),
      !meta.robots?.startsWith('noindex'),
      `Sitemap membership must match indexability for ${tool.path}`
    );
  }
  for (const apiPage of API_PAGE_ROUTES) {
    assert.equal(xml.includes(`https://example.com${apiPage.path}</loc>`), true);
  }
  assert.equal(xml.includes('https://example.com/pdf-converter</loc>'), true);
  assert.equal(xml.includes('https://example.com/docx-to-pdf</loc>'), true);
  assert.equal(xml.includes('https://example.com/ttf-to-woff</loc>'), true);
  assert.equal(xml.includes('https://example.com/apis/file-conversion</loc>'), true);

  assert.equal(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'), true);
  assert.equal(xml.trimEnd().endsWith('</urlset>'), true);
  assert.equal(/<html|<!doctype/i.test(xml), false);

  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(locs).size, locs.length);

  const ampXml = buildSitemapXml('https://example.com?a=1&b=2');
  assert.equal(ampXml.includes('&amp;'), true);

  assert.equal(robots.includes('Disallow: /admin'), true);
  assert.equal(xml.includes('/admin'), false);

  const adminRoute = resolveAppRoute('/admin');
  assert.equal(adminRoute.kind, 'info');
  if (adminRoute.kind === 'info') {
    assert.equal(adminRoute.page, 'admin');
  }
  const adminSubRoute = resolveAppRoute('/admin/users');
  assert.equal(adminSubRoute.kind, 'info');
  if (adminSubRoute.kind === 'info') {
    assert.equal(adminSubRoute.page, 'admin');
  }
  const adminMeta = buildSeoMetadata(adminRoute, 'https://example.com');
  assert.equal(adminMeta.robots, 'noindex, nofollow');
});

test('AI to PDF and unsupported catalog pair routes never leak homepage metadata', () => {
  const aiToPdfRoute = resolveAppRoute('/ai-to-pdf');
  assert.equal(aiToPdfRoute.kind, 'pair');
  if (aiToPdfRoute.kind === 'pair') {
    assert.equal(aiToPdfRoute.from, 'AI');
    assert.equal(aiToPdfRoute.to, 'PDF');
    assert.equal(aiToPdfRoute.directSupported, true);
  }
  const aiToPdfMeta = buildSeoMetadata(aiToPdfRoute, 'https://example.com');
  assert.equal(aiToPdfMeta.title, 'AI to PDF Converter | Convert Bytes');
  assert.equal(aiToPdfMeta.canonicalUrl, 'https://example.com/ai-to-pdf');
  assert.equal(aiToPdfMeta.robots?.startsWith('index, follow'), true);

  const xml = buildSitemapXml('https://example.com');
  assert.equal(xml.includes('https://example.com/ai-to-pdf</loc>'), true);
  assert.equal(xml.includes('https://example.com/xml-converter</loc>'), true);
  assert.equal(xml.includes('https://example.com/xml-to-json</loc>'), true);
  assert.match(xml, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);

  const xmlJsonRoute = resolveAppRoute('/xml-to-json');
  assert.equal(xmlJsonRoute.kind, 'pair');
  if (xmlJsonRoute.kind === 'pair') {
    assert.equal(xmlJsonRoute.directSupported, true);
  }
  const xmlJsonMeta = buildSeoMetadata(xmlJsonRoute, 'https://example.com');
  assert.equal(xmlJsonMeta.title, 'XML to JSON Converter | Convert Bytes');
  assert.equal(xmlJsonMeta.robots?.startsWith('index, follow'), true);

  const cavsFmtMeta = buildSeoMetadata(resolveAppRoute('/cavs-converter'), 'https://example.com');
  assert.match(cavsFmtMeta.title, /Archive Packaging & Compatibility/);
  assert.match(cavsFmtMeta.h1, /Compatibility & Packaging/);

  const cavsMp4Meta = buildSeoMetadata(resolveAppRoute('/cavs-to-mp4'), 'https://example.com');
  assert.equal(cavsMp4Meta.title, 'CAVS to MP4 Compatibility | Convert Bytes');
  assert.equal(cavsMp4Meta.robots, 'noindex, follow');

  const heicRoute = resolveAppRoute('/heic-to-jpg');
  assert.equal(heicRoute.kind, 'pair');
  if (heicRoute.kind === 'pair') {
    assert.equal(heicRoute.directSupported, false);
  }
  const heicMeta = buildSeoMetadata(heicRoute, 'https://example.com');
  assert.equal(heicMeta.title, 'HEIC to JPG Compatibility | Convert Bytes');
  assert.equal(heicMeta.canonicalUrl, 'https://example.com/heic-to-jpg');
  assert.equal(heicMeta.robots, 'noindex, follow');

  const csvXmlRoute = resolveAppRoute('/csv-to-xml');
  assert.equal(csvXmlRoute.kind, 'pair');
  const csvXmlMeta = buildSeoMetadata(csvXmlRoute, 'https://example.com');
  assert.equal(csvXmlMeta.title, 'CSV to XML Converter | Convert Bytes');
  assert.equal(csvXmlMeta.canonicalUrl, 'https://example.com/csv-to-xml');
  assert.equal(csvXmlMeta.robots?.startsWith('index, follow'), true);

  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  for (const loc of locs) {
    const pathname = new URL(loc).pathname;
    if (pathname === '/') continue;
    const r = resolveAppRoute(pathname);
    const m = buildSeoMetadata(r, 'https://example.com');
    assert.notEqual(r.kind, 'home', `Sitemap URL ${loc} fell back to home`);
    assert.equal(m.canonicalUrl, loc, `Canonical mismatch for ${loc}`);
    assert.equal(m.robots?.includes('noindex'), false, `Unexpected noindex directive on sitemap URL ${loc}`);
  }

  const unknownMeta = buildSeoMetadata(resolveAppRoute('/does-not-exist-xyz'), 'https://example.com');
  assert.equal(unknownMeta.robots, 'noindex, follow');
});

test('all 13 target SEO keyword routes resolve cleanly with tailored titles, 120-160 char descriptions, canonical URLs, and sitemap entries', () => {
  const checks: Array<{ path: string; expectedCanonicalPath: string; titleMatch: RegExp; h1Match: RegExp }> = [
    { path: '/mp3-converter', expectedCanonicalPath: '/mp3-converter', titleMatch: /Convert Bytes MP3/i, h1Match: /Convert Bytes MP3/i },
    { path: '/mp4-converter', expectedCanonicalPath: '/mp4-converter', titleMatch: /Convert Bytes to MP4 Free/i, h1Match: /Convert Bytes MP4 Free/i },
    { path: '/to-mp4', expectedCanonicalPath: '/mp4-converter', titleMatch: /Convert Bytes to MP4 Free/i, h1Match: /Convert Bytes MP4 Free/i },
    { path: '/pdf-converter', expectedCanonicalPath: '/pdf-converter', titleMatch: /Convert Bytes PDF/i, h1Match: /Convert Bytes PDF/i },
    { path: '/mp3-to-mp4', expectedCanonicalPath: '/mp3-to-mp4', titleMatch: /Convert Bytes MP3 to MP4/i, h1Match: /MP3 to MP4/i },
    { path: '/mov-to-mp4', expectedCanonicalPath: '/mov-to-mp4', titleMatch: /Convert Bytes MOV to MP4/i, h1Match: /MOV to MP4/i },
    { path: '/compress-video', expectedCanonicalPath: '/compress-video', titleMatch: /Convert Bytes Compress Video/i, h1Match: /Compress Video Free/i },
    { path: '/pdf-to-jpg', expectedCanonicalPath: '/pdf-to-jpg', titleMatch: /Convert Bytes PDF to JPG/i, h1Match: /PDF to JPG/i },
    { path: '/mp4-to-mp3', expectedCanonicalPath: '/mp4-to-mp3', titleMatch: /MP4 to MP3 Converter/i, h1Match: /MP4 to MP3/i },
    { path: '/webp-to-png', expectedCanonicalPath: '/webp-to-png', titleMatch: /WEBP to PNG Converter/i, h1Match: /WEBP to PNG/i },
    { path: '/png-to-webp', expectedCanonicalPath: '/png-to-webp', titleMatch: /PNG to WEBP Converter/i, h1Match: /PNG to WEBP/i },
    { path: '/webp-to-jpg', expectedCanonicalPath: '/webp-to-jpg', titleMatch: /WEBP to JPG Converter/i, h1Match: /WEBP to JPG/i },
    { path: '/mp4-to-gif', expectedCanonicalPath: '/mp4-to-gif', titleMatch: /MP4 to GIF Converter/i, h1Match: /MP4 to GIF/i },
    { path: '/video-converter', expectedCanonicalPath: '/video-converter', titleMatch: /MOV to MP4 Free.*Compress Video/i, h1Match: /Video Converter/i },
  ];

  for (const item of checks) {
    const r = resolveAppRoute(item.path);
    assert.notEqual(r.kind, 'home', `Expected non-home resolution for ${item.path}`);
    const meta = buildSeoMetadata(r, 'https://example.com');
    assert.match(meta.title, item.titleMatch, `Title mismatch for ${item.path}`);
    assert.match(meta.h1, item.h1Match, `H1 mismatch for ${item.path}`);
    assert.equal(meta.canonicalUrl, `https://example.com${item.expectedCanonicalPath}`, `Canonical mismatch for ${item.path}`);
    assert.equal(meta.robots?.startsWith('index, follow'), true, `Expected indexable route for ${item.path}`);
    assert.equal(
      meta.description.length >= 120 && meta.description.length <= 160,
      true,
      `Expected description length 120-160 for ${item.path}, got ${meta.description.length}: "${meta.description}"`
    );
  }

  const toMp4Route = resolveAppRoute('/to-mp4');
  assert.equal(toMp4Route.kind, 'format');
  if (toMp4Route.kind === 'format') {
    assert.equal(toMp4Route.defaultFrom, 'MOV');
    assert.equal(toMp4Route.defaultTo, 'MP4');
  }

  const xml = buildSitemapXml('https://example.com');
  assert.equal(xml.includes('https://example.com/compress-video</loc>'), true);
  assert.equal(xml.includes('https://example.com/mp3-to-mp4</loc>'), true);
  assert.equal(xml.includes('https://example.com/mov-to-mp4</loc>'), true);
  assert.equal(xml.includes('https://example.com/pdf-to-jpg</loc>'), true);
  assert.equal(xml.includes('https://example.com/mp4-to-mp3</loc>'), true);
  assert.equal(xml.includes('https://example.com/webp-to-png</loc>'), true);
  assert.equal(xml.includes('https://example.com/png-to-webp</loc>'), true);
  assert.equal(xml.includes('https://example.com/webp-to-jpg</loc>'), true);
  assert.equal(xml.includes('https://example.com/mp4-to-gif</loc>'), true);
  assert.equal(xml.includes('https://example.com/jfif-to-jpg</loc>'), true);
});

test('home SERP metadata emits WebSite, SiteNavigationElement sitelinks, og:image, JFIF->JPG, and crawlable SSR shell', () => {
  const homeMeta = buildSeoMetadata(resolveAppRoute('/'), 'https://example.com');
  assert.equal(homeMeta.title, 'ConvertB.com | Convert Bytes Online File Converter');
  assert.equal(homeMeta.description.length >= 120 && homeMeta.description.length <= 160, true);
  assert.equal(homeMeta.jsonLd.some((d) => d['@type'] === 'WebSite' && d['name'] === 'Convert Bytes'), true);
  assert.equal(homeMeta.jsonLd.some((d) => d['@type'] === 'WebApplication' && d['name'] === 'Convert Bytes'), true);
  assert.equal(homeMeta.jsonLd.some((d) => d['@type'] === 'HowTo'), true);
  assert.equal(homeMeta.jsonLd.some((d) => d['@type'] === 'FAQPage'), true);
  assert.equal(homeMeta.howToSteps.length, 3);
  assert.equal(homeMeta.faqItems.length, 4);
  const sitelinksList = homeMeta.jsonLd.find((d) => d['@type'] === 'ItemList') as
    | { itemListElement?: Array<{ name?: string; url?: string }> }
    | undefined;
  assert.ok(sitelinksList?.itemListElement && sitelinksList.itemListElement.length >= 6);
  assert.ok(sitelinksList.itemListElement.some((s) => s.url === 'https://example.com/jfif-to-jpg'));
  assert.ok(sitelinksList.itemListElement.some((s) => s.url === 'https://example.com/mp4-to-mp3'));
  assert.ok(sitelinksList.itemListElement.some((s) => s.url === 'https://example.com/image-converter'));
  assert.ok(sitelinksList.itemListElement.some((s) => s.url === 'https://example.com/mov-to-mp4'));
  assert.ok(sitelinksList.itemListElement.some((s) => s.url === 'https://example.com/pdf-converter'));

  const jfifMeta = buildSeoMetadata(resolveAppRoute('/jfif-to-jpg'), 'https://example.com');
  assert.equal(jfifMeta.title, 'JFIF to JPG Converter Online Free | Convert Bytes');
  assert.equal(jfifMeta.robots?.startsWith('index, follow'), true);
  assert.equal(jfifMeta.jsonLd.some((d) => d['@type'] === 'HowTo'), true);
  assert.equal(jfifMeta.jsonLd.some((d) => d['@type'] === 'FAQPage'), true);
  assert.equal(jfifMeta.description.length >= 120 && jfifMeta.description.length <= 160, true);

  const shellHtml = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body><div id="root"></div></body></html>`;
  const rendered = injectSeoIntoHtml(shellHtml, resolveAppRoute('/'), 'https://example.com');
  assert.equal(rendered.includes('<meta name="application-name" content="Convert Bytes" />'), true);
  assert.equal(rendered.includes('<meta property="og:image" content="https://example.com/og-image.png" />'), true);
  assert.equal(rendered.includes('<meta property="og:image:width" content="1200" />'), true);
  assert.equal(rendered.includes('<meta property="og:image:height" content="630" />'), true);
  assert.equal(rendered.includes('<a href="/jfif-to-jpg">JFIF to JPG Converter</a>'), true);
  for (const path of ['/avif-to-jpg', '/avif-to-png', '/webp-to-png']) {
    assert.ok(rendered.includes(`<a href="${path}">`));
    assert.ok(sitelinksList.itemListElement.some((entry) => entry.url === `https://example.com${path}`));
    assert.ok(buildSitemapXml('https://example.com').includes(`<loc>https://example.com${path}</loc>`));
  }
  assert.equal(rendered.includes('<a href="/mp4-to-mp3">MP4 to MP3 Converter</a>'), true);
  assert.match(rendered, /<div id="root"><\/div><!--SSR_SHELL_START--><noscript>[\s\S]+<h1>Convert Bytes File Converter<\/h1>[\s\S]+<\/noscript>/);
  assert.equal(rendered.includes('Frequently Asked Questions'), true);

  const cadMeta = buildSeoMetadata(resolveAppRoute('/cad-converter'), 'https://example.com');
  assert.equal(cadMeta.description.includes('0 more'), false);
  for (const cat of CATEGORY_CONVERTER_ROUTES) {
    const m = buildSeoMetadata(resolveAppRoute(`/${cat.slug}`), 'https://example.com');
    assert.equal(m.description.length >= 120 && m.description.length <= 160, true, `${cat.slug} desc len ${m.description.length}`);
  }
  for (const tool of TOOL_ROUTES) {
    const m = buildSeoMetadata(resolveAppRoute(tool.path), 'https://example.com');
    assert.equal(m.description.length >= 120 && m.description.length <= 160, true, `${tool.path} desc len ${m.description.length}`);
  }
  for (const apiPage of API_PAGE_ROUTES) {
    const m = buildSeoMetadata(resolveAppRoute(apiPage.path), 'https://example.com');
    assert.equal(m.description.length >= 120 && m.description.length <= 160, true, `${apiPage.path} desc len ${m.description.length}`);
  }
});

test('Organization, SearchAction, hreflang, ?q= parameter hygiene, llms.txt, and webmanifest work cleanly', () => {
  const homeMeta = buildSeoMetadata(resolveAppRoute('/'), 'https://example.com');
  assert.equal(homeMeta.jsonLd.some((d) => d['@type'] === 'Organization' && d.name === 'Convert Bytes'), true);
  const organization = homeMeta.jsonLd.find((d) => d['@type'] === 'Organization') as
    | { alternateName?: string[] }
    | undefined;
  assert.deepEqual(organization?.alternateName, ['ConvertB.com', 'convertb.com', 'www.convertb.com', 'ConvertB']);
  const webSite = homeMeta.jsonLd.find((d) => d['@type'] === 'WebSite') as
    | { potentialAction?: { '@type'?: string; target?: string } }
    | undefined;
  assert.equal(webSite?.potentialAction?.['@type'], 'SearchAction');
  assert.equal(webSite?.potentialAction?.target, 'https://example.com/?q={search_term_string}');

  const shellHtml = `<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body><div id="root"></div></body></html>`;
  const rendered = injectSeoIntoHtml(shellHtml, resolveAppRoute('/'), 'https://example.com');
  assert.equal(rendered.includes('<link rel="alternate" hreflang="en" href="https://example.com/" />'), true);
  assert.equal(rendered.includes('<link rel="alternate" hreflang="x-default" href="https://example.com/" />'), true);

  const searchRoute = resolveAppRoute('/', '?q=webp');
  assert.equal(searchRoute.kind, 'home');
  if (searchRoute.kind === 'home') {
    assert.equal(searchRoute.searchQuery, 'webp');
  }
  const searchMeta = buildSeoMetadata(searchRoute, 'https://example.com');
  assert.equal(searchMeta.canonicalUrl, 'https://example.com/');
  assert.equal(searchMeta.robots, 'noindex, follow');

  const llms = buildLlmsTxt('https://example.com');
  assert.equal(llms.includes('# Convert Bytes'), true);
  assert.equal(llms.includes('https://example.com/jfif-to-jpg'), true);
  assert.equal(llms.includes('https://example.com/sitemap.xml'), true);

  const manifest = JSON.parse(buildWebManifest('https://example.com')) as {
    short_name: string;
    theme_color: string;
    icons: Array<{ src: string }>;
  };
  assert.equal(manifest.short_name, 'Convert Bytes');
  assert.equal(manifest.theme_color, '#b5302d');
  assert.equal(manifest.icons[0].src, 'https://example.com/favicon.svg');
});

test('info/legal/blog routes emit unique H1s (never Convert Any File), RSS includes blog posts, and sitemap excludes noindex wrapper guides', () => {
  const origin = 'https://example.com';
  const shellHtml =
    '<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body><div id="root"></div></body></html>';

  // Ensure every configured INFO_PAGE_META entry has a unique, non-generic H1
  const allMetaH1s = Object.values(INFO_PAGE_META).map((m) => m.h1);
  assert.equal(new Set(allMetaH1s).size, allMetaH1s.length);
  for (const h1Val of allMetaH1s) {
    assert.notEqual(h1Val, 'Convert Any File');
  }

  const auditedInfoPaths: Array<[string, string, string]> = [
    ['/pricing', 'Pricing and Usage', `${origin}/pricing`],
    ['/security', 'Security & File Isolation', `${origin}/security`],
    ['/about', 'About Convert Bytes', `${origin}/about`],
    ['/blog', 'Format Conversion Guides & Technical Blog', `${origin}/blog`],
    ['/privacy', 'Privacy Policy', `${origin}/privacy`],
    ['/terms', 'Terms of Service', `${origin}/terms`],
    ['/cookies', 'Cookie Policy', `${origin}/cookies`],
    ['/dmca', 'DMCA & Copyright Policy', `${origin}/dmca`],
    ['/contact', 'Contact Support', `${origin}/contact`],
    ['/status', 'Conversion Engine Status', `${origin}/status`],
    ['/imprint', 'Imprint & Independent Operator Notice', `${origin}/imprint`],
  ];

  const seenH1s = new Set<string>();
  for (const [path, expectedH1, expectedCanonical] of auditedInfoPaths) {
    const route = resolveAppRoute(path);
    assert.equal(route.kind, 'info', `Expected info route for ${path}`);
    const meta = buildSeoMetadata(route, origin);
    assert.equal(meta.h1, expectedH1, `H1 mismatch for ${path}`);
    assert.equal(meta.canonicalUrl, expectedCanonical, `Canonical mismatch for ${path}`);
    assert.notEqual(meta.h1, 'Convert Any File', `${path} leaked homepage H1`);
    assert.equal(seenH1s.has(meta.h1), false, `Duplicate H1 on ${path}`);
    seenH1s.add(meta.h1);

    const rendered = injectSeoIntoHtml(shellHtml, route, origin);
    assert.equal(rendered.includes('<h1>Convert Any File</h1>'), false, `${path} SSR HTML leaked Convert Any File`);
    assert.equal(rendered.includes(`<h1>${expectedH1.replace(/&/g, '&amp;')}</h1>`), true, `${path} missing expected H1 in SSR HTML`);
  }

  // Verify hash-based /about#imprint and alias paths resolve cleanly with unique H1s & fragment-free canonicals
  const imprintHashRoute = resolveAppRoute('/about', '', '#imprint');
  assert.equal(imprintHashRoute.kind, 'info');
  if (imprintHashRoute.kind === 'info') {
    assert.equal(imprintHashRoute.page, 'imprint');
  }
  const imprintHashMeta = buildSeoMetadata(imprintHashRoute, origin);
  assert.equal(imprintHashMeta.h1, 'Imprint & Independent Operator Notice');
  assert.equal(imprintHashMeta.canonicalUrl, `${origin}/about`);

  for (const [aliasPath, expectedPage] of [
    ['/about-us', 'about'],
    ['/contact-us', 'contact'],
    ['/privacy-policy', 'privacy'],
    ['/terms-of-service', 'terms'],
    ['/cookie-policy', 'cookies'],
    ['/copyright', 'dmca'],
    ['/api', 'api'],
  ] as const) {
    const r = resolveAppRoute(aliasPath);
    assert.equal(r.kind, 'info', `Expected info route for alias ${aliasPath}`);
    if (r.kind === 'info') {
      assert.equal(r.page, expectedPage);
    }
    const m = buildSeoMetadata(r, origin);
    assert.notEqual(m.h1, 'Convert Any File');
  }

  // Verify all 11 public pages in PUBLIC_PAGE_H1_MAP return unique, non-fallback H1s via buildSeoMetadata
  const public11Paths = [
    '/pricing',
    '/about',
    '/security',
    '/privacy',
    '/terms',
    '/cookies',
    '/dmca',
    '/contact',
    '/status',
    '/blog',
    '/api',
  ] as const;
  assert.equal(Object.keys(PUBLIC_PAGE_H1_MAP).length, 11);
  const seenPublicH1s = new Set<string>();
  for (const p of public11Paths) {
    const r = resolveAppRoute(p);
    const m = buildSeoMetadata(r, origin);
    assert.equal(m.h1, PUBLIC_PAGE_H1_MAP[p], `PUBLIC_PAGE_H1_MAP mismatch for ${p}`);
    assert.notEqual(m.h1, 'Convert Any File', `${p} leaked generic H1`);
    assert.equal(seenPublicH1s.has(m.h1), false, `Duplicate H1 for ${p}`);
    seenPublicH1s.add(m.h1);
  }

  // Homepage uses the branded H1
  const homeMeta = buildSeoMetadata(resolveAppRoute('/'), origin);
  assert.equal(homeMeta.h1, 'Convert Bytes File Converter');

  // Pair & format SSR HTML links to corresponding format guides
  const docxPdfHtml = injectSeoIntoHtml(shellHtml, resolveAppRoute('/docx-to-pdf'), origin);
  assert.equal(docxPdfHtml.includes('href="/blog/docx-to-pdf"'), true);

  const pdfFmtHtml = injectSeoIntoHtml(shellHtml, resolveAppRoute('/pdf-converter'), origin);
  assert.equal(pdfFmtHtml.includes('href="/blog/pdf-to-docx"'), true);

  // RSS feed includes curated blog posts, enclosures, and direct guides
  const rss = buildRssFeedXml(origin);
  assert.equal(rss.includes('https://example.com/blog/pdf-to-word-complete-guide</link>'), true);
  assert.equal(rss.includes('https://example.com/blog-cover/pdf-to-word-complete-guide.png'), true);
  assert.equal(rss.includes('https://example.com/blog/'), true);
  assert.equal(rss.includes('https://example.com/blog/tsv-to-csv</link>'), false);

  // Curated editorial posts remain indexable; template-generated pair guides are noindexed and kept out of the sitemap.
  const xml = buildSitemapXml(origin);
  assert.equal(xml.includes('https://example.com/blog/heic-to-jpg</loc>'), false);
  assert.equal(xml.includes('https://example.com/blog/docx-to-tgz</loc>'), false);
  assert.equal(xml.includes('https://example.com/blog/tsv-to-csv</loc>'), false);
  assert.equal(xml.includes('https://example.com/blog/pdf-to-word-complete-guide</loc>'), true);
  assert.equal(buildSeoMetadata(resolveAppRoute('/blog/tsv-to-csv'), origin).robots, 'noindex, follow');
  assert.equal(xml.includes('<changefreq>daily</changefreq>'), false);

  // Generated canonical and sitemap URLs must stay on our domain. Competitor names may appear in comparison content.
  const defaultOrigin = 'https://www.convertb.com';
  const defaultHomeHtml = injectSeoIntoHtml(shellHtml, resolveAppRoute('/'), defaultOrigin);
  const defaultBlogHtml = injectSeoIntoHtml(shellHtml, resolveAppRoute('/blog/pdf-to-docx'), defaultOrigin);
  const combinedArtifacts = [
    defaultHomeHtml,
    defaultBlogHtml,
    buildRobotsTxt(defaultOrigin),
    buildLlmsTxt(defaultOrigin),
    buildRssFeedXml(defaultOrigin),
    buildWebManifest(defaultOrigin),
    buildSitemapXml(defaultOrigin),
  ].join('\n');
  assert.equal(
    /(?:<loc>|rel="canonical" href=")https?:\/\/(?:www\.)?(?:cloudconvert|lunaweb|zeloconvert)\./i.test(combinedArtifacts),
    false,
    'Generated canonical or sitemap URL points to a competitor domain'
  );
  assert.equal(buildSeoMetadata(resolveAppRoute('/')).canonicalUrl, 'https://www.convertb.com/');
});

test('buildFaqPageJsonLd converts FAQ items into valid Schema.org FAQPage object', () => {
  const items = [
    { question: 'Is it free?', answer: 'Yes, 100% free.' },
    { question: 'Are files secure?', answer: 'Deleted in 15 minutes.' },
  ];
  const ld = buildFaqPageJsonLd(items);
  assert.ok(ld);
  assert.equal(ld['@context'], 'https://schema.org');
  assert.equal(ld['@type'], 'FAQPage');
  const mainEntity = ld['mainEntity'] as Array<any>;
  assert.equal(mainEntity.length, 2);
  assert.equal(mainEntity[0]['@type'], 'Question');
  assert.equal(mainEntity[0]['name'], 'Is it free?');
  assert.equal(mainEntity[0]['acceptedAnswer']['@type'], 'Answer');
  assert.equal(mainEntity[0]['acceptedAnswer']['text'], 'Yes, 100% free.');

  assert.equal(buildFaqPageJsonLd([]), null);
});

test('validateJsonLd checks schema fields and logs errors on invalid payloads', () => {
  assert.equal(validateJsonLd({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Q', acceptedAnswer: { '@type': 'Answer', text: 'A' } }] }), true);
  assert.equal(validateJsonLd({}), false);
  assert.equal(validateJsonLd([]), false);
  assert.equal(validateJsonLd({ '@context': 'https://schema.org' }), false);
  assert.equal(validateJsonLd({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] }), false);
  assert.equal(validateJsonLd({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: ' ', acceptedAnswer: { '@type': 'Answer', text: 'A' } }] }), false);
  assert.equal(validateJsonLd({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [] }), false);
  assert.equal(validateJsonLd({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: '' }), false);

  for (const routePath of ['/', '/docx-to-pdf', '/blog/pdf-to-word-complete-guide', '/about']) {
    const meta = buildSeoMetadata(resolveAppRoute(routePath), 'https://example.com');
    assert.ok(meta.jsonLd.length > 0);
    for (const ld of meta.jsonLd) {
      assert.equal(validateJsonLd(ld), true, `Expected valid JSON-LD for ${routePath}: ${String(ld['@type'])}`);
    }
  }
});

test('buildSitemapXml includes optional lastmod for every URL defaulting to current date', () => {
  const today = new Date().toISOString().slice(0, 10);
  const defaultXml = buildSitemapXml('https://example.com');
  const urlCount = [...defaultXml.matchAll(/<url>/g)].length;
  const todayLastmods = [...defaultXml.matchAll(new RegExp(`<lastmod>${today}</lastmod>`, 'g'))].length;
  assert.ok(urlCount > 1000);
  assert.equal(todayLastmods, urlCount);

  const customXml = buildSitemapXml('https://example.com', { lastmod: '2026-12-01' });
  const customLastmods = [...customXml.matchAll(/<lastmod>2026-12-01<\/lastmod>/g)].length;
  assert.equal(customLastmods, urlCount);

  const omittedXml = buildSitemapXml('https://example.com', { includeLastmod: false });
  assert.equal(omittedXml.includes('<lastmod>'), false);
  assert.equal([...omittedXml.matchAll(/<url>/g)].length, urlCount);
});

test('all 32 POPULAR_CONVERSION_LINKS resolve cleanly, emit FAQPage + WebApplication JSON-LD, appear in sitemap, and injectSeoIntoHtml is idempotent', () => {
  assert.equal(POPULAR_CONVERSION_LINKS.length, 32);
  const origin = 'https://www.convertb.com';
  const xml = buildSitemapXml(origin);
  const seenHrefs = new Set<string>();

  const homeMeta = buildSeoMetadata(resolveAppRoute('/'), origin);
  const homeWebApp = homeMeta.jsonLd.find((d) => d['@type'] === 'WebApplication') as
    | { isAccessibleForFree?: boolean; offers?: { price?: string }; featureList?: string[] }
    | undefined;
  assert.ok(homeWebApp);
  assert.equal(homeWebApp.isAccessibleForFree, true);
  assert.equal(homeWebApp.offers?.price, '0');
  assert.equal(homeWebApp.featureList?.some((f) => f.includes('200+ formats')), true);

  for (const item of POPULAR_CONVERSION_LINKS) {
    assert.equal(seenHrefs.has(item.href), false, `Duplicate popular conversion href: ${item.href}`);
    seenHrefs.add(item.href);

    const route = resolveAppRoute(item.href);
    assert.equal(route.kind, 'pair', `Expected pair route for ${item.href}`);
    if (route.kind === 'pair') {
      assert.equal(isConversionSupported(route.from, route.to), true, `Expected supported pair for ${item.href}`);
      assert.notEqual(route.directSupported, false, `Expected direct pair for ${item.href}`);
    }

    const meta = buildSeoMetadata(route, origin);
    assert.equal(meta.canonicalUrl, `${origin}${item.href}`);
    assert.ok(meta.title.length > 10);
    assert.ok(meta.description.length >= 90 && meta.description.length <= 160);
    assert.ok(meta.h1.length > 5);
    assert.equal(meta.faqItems.length >= 3, true);
    assert.equal(meta.jsonLd.some((d) => d['@type'] === 'FAQPage'), true, `Missing FAQPage JSON-LD for ${item.href}`);
    assert.equal(meta.jsonLd.some((d) => d['@type'] === 'WebApplication'), true, `Missing WebApplication JSON-LD for ${item.href}`);
    assert.equal(xml.includes(`<loc>${origin}${item.href}</loc>`), true, `Missing ${item.href} in sitemap.xml`);
  }

  const baseShell = '<!doctype html><html><head><title>Convert Bytes</title><meta name="description" content="desc" /><meta property="og:title" content="t" /><meta property="og:description" content="d" /></head><body><div id="root"></div></body></html>';
  const preRenderedHome = injectSeoIntoHtml(baseShell, resolveAppRoute('/'), origin);
  const reRenderedPair = injectSeoIntoHtml(preRenderedHome, resolveAppRoute('/mp4-to-mp3'), origin);
  assert.equal([...reRenderedPair.matchAll(/<link rel="canonical"/g)].length, 1);
  assert.equal(reRenderedPair.includes(`<link rel="canonical" href="${origin}/mp4-to-mp3" />`), true);
  assert.equal(reRenderedPair.includes('<h1>MP4 to MP3 Converter</h1>'), true);
  assert.equal(reRenderedPair.includes('<h1>Convert Any File</h1>'), false);
  assert.equal([...reRenderedPair.matchAll(/<!--SSR_SHELL_START-->/g)].length, 1);
});





test('priority conversion pages have dedicated metadata and remain prominent in the sitemap', () => {
  const origin = 'https://www.convertb.com';
  const priorityPairs = [
    ['/pdf-to-docx', 'PDF to Word Converter Online Free | Convert Bytes', 'PDF to Word Converter (PDF to DOCX)', 'PDF', 'DOCX'],
    ['/docx-to-pdf', 'Word to PDF Converter Online Free | Convert Bytes', 'Word to PDF Converter (DOCX to PDF)', 'DOCX', 'PDF'],
    ['/wav-to-mp3', 'WAV to MP3 Converter Online Free | Convert Bytes', 'WAV to MP3 Converter', 'WAV', 'MP3'],
    ['/jpg-to-png', 'JPG to PNG Converter Online Free | Convert Bytes', 'JPG to PNG Converter', 'JPG', 'PNG'],
  ] as const;

  for (const [path, expectedTitle, expectedH1, from, to] of priorityPairs) {
    assert.equal(isConversionSupported(from, to), true, `Expected supported pair ${from}->${to}`);
    const route = resolveAppRoute(path);
    assert.equal(route.kind, 'pair');
    if (route.kind === 'pair') {
      assert.notEqual(route.directSupported, false);
    }
    const meta = buildSeoMetadata(route, origin);
    assert.equal(meta.title, expectedTitle);
    assert.equal(meta.h1, expectedH1);
    assert.equal(meta.robots?.startsWith('index, follow'), true);
    assert.equal(meta.canonicalUrl, `${origin}${path}`);
    assert.equal(meta.description.length >= 120 && meta.description.length <= 160, true, `Description length for ${path}: ${meta.description.length}`);
  }

  assert.deepEqual(
    POPULAR_CONVERSION_LINKS.slice(0, 4).map((item) => item.href),
    ['/pdf-to-docx', '/docx-to-pdf', '/wav-to-mp3', '/mp4-to-mp3']
  );
  assert.equal(POPULAR_CONVERSION_LINKS.length, 32);

  const homeMeta = buildSeoMetadata(resolveAppRoute('/'), origin);
  assert.match(homeMeta.description, /ConvertB\.com is the official home of Convert Bytes/);
  assert.match(homeMeta.heroLead, /Selected formats run in your browser/);
  assert.equal(homeMeta.heroLead.includes('straight from your browser'), false);
  const privacyMeta = buildSeoMetadata(resolveAppRoute('/privacy'), origin);
  assert.equal(privacyMeta.description.includes('at most 15 minutes'), false);
  assert.equal(privacyMeta.description.includes('temporary server files'), true);

  const sitemap = buildSitemapXml(origin);
  for (const path of ['/pdf-to-docx', '/docx-to-pdf', '/wav-to-mp3', '/webp-to-jpg', '/webp-to-png']) {
    assert.equal(
      sitemap.includes(`<loc>${origin}${path}</loc><lastmod>`),
      true,
      `Expected priority URL ${path} in sitemap`
    );
    assert.equal(
      sitemap.includes(`<loc>${origin}${path}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>0.95</priority>`) ||
      sitemap.includes(`<loc>${origin}${path}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority>`),
      true,
      `Expected high sitemap priority for ${path}`
    );
  }
});


test('priority conversion copy is specific and unsupported HEIC does not promise conversion', () => {
  const origin = 'https://www.convertb.com';
  const cases = [['/avif-to-jpg', 'transparency'], ['/avif-to-png', 'lossless'], ['/m4a-to-mp3', 'bitrate'], ['/webm-to-mp4', 'H.264']] as const;
  for (const [path, detail] of cases) {
    const meta = buildSeoMetadata(resolveAppRoute(path), origin);
    assert.ok(meta.heroLead.includes(detail) || meta.faqItems.some(f => f.answer.includes(detail)));
    assert.ok(!meta.heroLead.includes('preserving structure, fonts'));
    assert.ok(meta.robots?.startsWith('index, follow'));
  }
  const unsupported = buildSeoMetadata(resolveAppRoute('/heic-to-png'), origin);
  assert.ok(unsupported.robots?.startsWith('noindex'));
  assert.equal(unsupported.howToSteps.length, 0);
  assert.ok(unsupported.faqItems.some(f => f.answer.includes('not currently available')));
});

test('AdSense script is route-gated, deduplicated, and legal/info SSR is substantive', () => {
  const origin = 'https://www.convertb.com';
  const baseHtml = '<!doctype html><html><head><meta name="google-adsense-account" content="ca-pub-4480464845251405" /><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4480464845251405"></script><title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body><div id="root"></div></body></html>';
  const scriptCount = (html: string) => [...html.matchAll(/adsbygoogle\.js/g)].length;

  for (const path of ['/', '/png-to-jpg', '/image-converter', '/pdf-converter', '/merge-pdf', '/blog', '/blog/pdf-to-word-complete-guide', '/about', '/pricing', '/security']) {
    const html = injectSeoIntoHtml(baseHtml, resolveAppRoute(path), origin);
    assert.equal(scriptCount(html), 1, `Expected one AdSense script for ${path}`);
    assert.equal([...html.matchAll(/name="google-adsense-account"/g)].length, 1, `Expected one AdSense meta for ${path}`);
  }

  for (const path of ['/privacy', '/terms', '/cookies', '/dmca', '/contact', '/status', '/login', '/register', '/verify-email', '/dashboard', '/admin', '/heic-to-jpg', '/heic-converter', '/compress-pdf', '/blog/png-to-jpg', '/docs', '/apis/merge-pdf']) {
    const html = injectSeoIntoHtml(baseHtml, resolveAppRoute(path), origin);
    assert.equal(scriptCount(html), 0, `Expected no AdSense script for ${path}`);
  }

  const disabled = injectSeoIntoHtml(baseHtml, resolveAppRoute('/'), origin, false, { adsEnabled: false });
  assert.equal(scriptCount(disabled), 0);
  const preview = injectSeoIntoHtml(baseHtml, resolveAppRoute('/'), origin, true);
  assert.equal(scriptCount(preview), 0);

  const privacy = injectSeoIntoHtml(baseHtml, resolveAppRoute('/privacy'), origin);
  assert.match(privacy, /Google AdSense, including Auto ads/);
  assert.match(privacy, /partner-sites/);
  assert.match(privacy, /adssettings\.google\.com/);
  assert.match(privacy, /mailto:support@convertb\.com/);
  assert.match(privacy, /Last reviewed: December 15, 2026/);

  const contact = injectSeoIntoHtml(baseHtml, resolveAppRoute('/contact'), origin);
  assert.match(contact, /mailto:support@convertb\.com/);
  assert.match(contact, /What happens to your message/);

  const cookies = injectSeoIntoHtml(baseHtml, resolveAppRoute('/cookies'), origin);
  assert.match(cookies, /<h1>Cookie Policy<\/h1>/);
  assert.match(cookies, /cc_theme_preference/);
  assert.doesNotMatch(cookies, /Cookie &amp; Privacy Preferences|Cookie & Privacy Preferences/);
});

test('pair category and format SSR guides contain route-specific limitations and checks', () => {
  const origin = 'https://www.convertb.com';
  const baseHtml = '<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /></head><body><div id="root"></div></body></html>';

  const pair = injectSeoIntoHtml(baseHtml, resolveAppRoute('/png-to-jpg'), origin);
  assert.match(pair, /When JPG is the better destination/);
  assert.match(pair, /does not preserve an alpha channel/);
  assert.match(pair, /Settings and processing route/);
  assert.match(pair, /PNG Converter Hub/);
  assert.match(pair, /JPG Converter Hub/);

  const category = injectSeoIntoHtml(baseHtml, resolveAppRoute('/image-converter'), origin);
  assert.match(category, /Image Converter: Choosing a Format and Checking the Result/);
  assert.match(category, /What to check after converting/);
  assert.match(category, /archive-packaging or compatibility only/);

  const format = injectSeoIntoHtml(baseHtml, resolveAppRoute('/heic-converter'), origin);
  assert.match(format, /HEIC Compatibility Guide/);
  assert.match(format, /Direct decoding is not available/);
  assert.match(format, /packaging does not make it readable/);
});

test('feature claim metadata matches implemented merge compression OCR and API routes', () => {
  const origin = 'https://www.convertb.com';
  const merge = buildSeoMetadata(resolveAppRoute('/merge-pdf'), origin);
  assert.equal(merge.h1, 'Merge PDF Files');
  assert.match(merge.description, /2 to 20 PDF files/);
  assert.doesNotMatch(`${merge.title} ${merge.description} ${merge.heroLead}`, /ZIP bundle|package/i);
  assert.ok(merge.faqItems.some((item) => item.answer.includes('not a ZIP bundle')));

  const compressPng = buildSeoMetadata(resolveAppRoute('/compress-png'), origin);
  assert.match(compressPng.description, /Same-format PNG optimization is not offered/);
  assert.doesNotMatch(compressPng.description, /lossless optimization/);

  const compressJpg = buildSeoMetadata(resolveAppRoute('/compress-jpg'), origin);
  assert.doesNotMatch(compressJpg.description, /isolated server-side/);

  const ocr = buildSeoMetadata(resolveAppRoute('/pdf-ocr'), origin);
  assert.equal(ocr.h1, 'PDF Text Extraction');
  assert.ok(ocr.faqItems.some((item) => item.answer.includes('does not perform OCR') || item.answer.includes('No. It extracts')));

  const iwork = buildSeoMetadata(resolveAppRoute('/apis/iwork-to-pdf'), origin);
  assert.match(iwork.h1, /Compatibility/);
  assert.match(iwork.description, /cannot be decoded directly/);

  const compressPdfApi = buildSeoMetadata(resolveAppRoute('/apis/compress-pdf'), origin);
  assert.match(compressPdfApi.h1, /Rendering & Export/);
  assert.match(compressPdfApi.description, /not guaranteed/);

  const mergeApi = buildSeoMetadata(resolveAppRoute('/apis/merge-pdf'), origin);
  assert.match(mergeApi.description, /\/api\/merge-pdf/);
  assert.doesNotMatch(mergeApi.description, /ZIP downloads/);

  const watermark = buildSeoMetadata(resolveAppRoute('/apis/watermark'), origin);
  assert.match(watermark.description, /Adding a watermark is not supported/);

  const robots = buildRobotsTxt(origin);
  assert.match(robots, /User-agent: Mediapartners-Google/);
  assert.match(robots, /User-agent: AdsBot-Google/);
});

test('archive-packaging-only pairs stay usable but leave the indexable sitemap', () => {
  const origin = 'https://www.convertb.com';
  const packaging = buildSeoMetadata(resolveAppRoute('/docx-to-zip'), origin);
  assert.equal(packaging.robots, 'noindex, follow');
  const direct = buildSeoMetadata(resolveAppRoute('/webp-to-png'), origin);
  assert.ok(direct.robots?.startsWith('index, follow'));

  const sitemap = buildSitemapXml(origin, { includeLastmod: false });
  assert.equal(sitemap.includes(`<loc>${origin}/docx-to-zip</loc>`), false);
  assert.equal(sitemap.includes(`<loc>${origin}/webp-to-png</loc>`), true);

  const shell = '<!doctype html><html><head><title>Old</title><meta name="description" content="Old" /></head><body><div id="root"></div></body></html>';
  const homeRoute = resolveAppRoute('/');
  assert.equal(homeRoute.kind, 'home');
  if (homeRoute.kind === 'home') {
    assert.equal(homeRoute.defaultFrom, 'PDF');
    assert.equal(homeRoute.defaultTo, 'JPG');
  }

  const directHtml = injectSeoIntoHtml(shell, resolveAppRoute('/pdf-to-jpg'), origin, false);
  assert.match(directHtml, /<link rel="canonical" href="https:\/\/www\.convertb\.com\/pdf-to-jpg" \/>/);
  assert.match(directHtml, /<meta name="robots" content="index, follow/);
  assert.match(directHtml, />PDF to JPG Converter<\/a>/);
  assert.doesNotMatch(directHtml, />\/pdf-to-jpg<\/a>/);

  const packagingHtml = injectSeoIntoHtml(shell, resolveAppRoute('/docx-to-zip'), origin, false);
  assert.match(packagingHtml, /<link rel="canonical" href="https:\/\/www\.convertb\.com\/docx-to-zip" \/>/);
  assert.match(packagingHtml, /<meta name="robots" content="noindex, follow" \/>/);
  assert.match(packagingHtml, />DOCX to PDF Converter<\/a>/);
  assert.doesNotMatch(packagingHtml, />\/docx-to-zip<\/a>/);
  assert.equal(packagingHtml.includes('adsbygoogle.js'), false);
  assert.match(packagingHtml, /Related Direct Conversions/);
  assert.match(packagingHtml, /href="\/docx-to-pdf"/);

  const formatHtml = injectSeoIntoHtml(shell, resolveAppRoute('/pdf-converter'), origin, false);
  assert.match(formatHtml, /href="\/pdf-to-tiff"/);
  const categoryHtml = injectSeoIntoHtml(shell, resolveAppRoute('/image-converter'), origin, false);
  assert.match(categoryHtml, /Images Format Converters/);
  assert.match(categoryHtml, /href="\/webp-converter"/);
});
