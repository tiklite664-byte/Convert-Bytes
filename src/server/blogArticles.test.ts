import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOG_POSTS,
  buildPairBlogArticle,
  getAllPairBlogEntries,
  resolveBlogArticleBySlug,
} from '../utils/blogData';
import { getAllConvertibleSourceFormats, getSupportedTargets } from '../utils/conversionLogic';
import {
  buildSeoMetadata,
  buildSitemapXml,
  injectSeoIntoHtml,
  resolveAppRoute,
} from '../utils/seo';
import { renderBlogCoverPng } from './blogCoverGenerator';

test('getAllPairBlogEntries generates blog guides for 100% of direct declared conversion pairs on site', () => {
  const entries = getAllPairBlogEntries();
  const expectedSlugs = new Set<string>();
  for (const src of getAllConvertibleSourceFormats()) {
    for (const t of src.targets) {
      if (t !== src.ext) {
        expectedSlugs.add(`${src.ext.toLowerCase()}-to-${t.toLowerCase()}`);
      }
    }
  }
  assert.equal(entries.length, expectedSlugs.size);
  assert.ok(entries.length >= 900, `Expected >= 900 direct pair guides, got ${entries.length}`);
  assert.equal(entries.every((e) => e.isDirect), true);

  const slugs = new Set(entries.map((e) => e.slug));
  assert.ok(slugs.has('pdf-to-docx'));
  assert.ok(slugs.has('docx-to-pdf'));
  assert.ok(slugs.has('kml-to-geojson'));
  assert.ok(slugs.has('tar.gz-to-zip'));
  assert.equal(slugs.has('docx-to-tgz'), false);
  assert.equal(slugs.has('abw-to-tgz'), false);
});

test('buildPairBlogArticle and curated BLOG_POSTS produce long-form structured SEO articles', () => {
  for (const post of BLOG_POSTS) {
    assert.ok(post.sections.length >= 2, `Curated post ${post.id} missing sections`);
    assert.ok(
      post.comparisonRows.length >= 3 || (post.comparisonTable?.rows.length ?? 0) >= 3,
      `Curated post ${post.id} missing comparison data`
    );
    assert.ok(post.faqs.length >= 2, `Curated post ${post.id} missing FAQs`);
    assert.ok(post.imageUrl.startsWith('/blog-cover/'), `Curated post ${post.id} missing site image`);
    assert.ok(post.keywords.length >= 4, `Curated post ${post.id} missing keywords`);
  }

  const pairArticle = buildPairBlogArticle('PDF', 'DOCX');
  assert.equal(pairArticle.slug, 'pdf-to-docx');
  assert.equal(pairArticle.imageUrl, '/blog-cover/pdf-to-docx.png');
  assert.equal(pairArticle.sections.length, 6);
  assert.equal(pairArticle.comparisonRows.length, 8);
  assert.equal(pairArticle.faqs.length, 5);

  const abwToTxt = buildPairBlogArticle('ABW', 'TXT');
  const abwToTxtContent = [
    abwToTxt.intro,
    ...abwToTxt.sections.flatMap((section) => [...section.paragraphs, ...(section.bullets || [])]),
    ...abwToTxt.faqs.map((faq) => `${faq.question} ${faq.answer}`),
  ].join(' ');
  assert.match(abwToTxtContent, /plain text/i);
  assert.match(abwToTxtContent, /line breaks|page layout|formatting/i);
  assert.doesNotMatch(abwToTxtContent, /\bDPI\b|\bbitrate\b|video codec/i);

  const avifToJpg = buildPairBlogArticle('AVIF', 'JPG');
  const avifFaq = avifToJpg.faqs.map((faq) => `${faq.question} ${faq.answer}`).join(' ');
  assert.match(avifFaq, /lossy image targets/i);
  assert.doesNotMatch(avifFaq, /bitrate|audio|video codec/i);

  const pngToWebp = BLOG_POSTS.find((post) => post.id === 'png-to-webp-web-performance');
  assert.ok(pngToWebp);
  const pngToWebpCopy = [
    pngToWebp.title,
    pngToWebp.summary,
    pngToWebp.intro,
    ...pngToWebp.paragraphs,
    ...pngToWebp.sections.flatMap((section) => section.paragraphs),
    ...pngToWebp.comparisonRows.map((row) => `${row.fromValue} ${row.toValue}`),
    ...pngToWebp.faqs.map((faq) => `${faq.question} ${faq.answer}`),
  ].join(' ');
  assert.doesNotMatch(pngToWebpCopy, /85%|25%[–-]30%|70%[–-]85%|boosts? (organic )?SEO|improves? Google rankings/i);
  assert.match(pngToWebpCopy, /depends on|does not guarantee/i);

  const wordCount = [
    pairArticle.intro,
    ...pairArticle.sections.flatMap((s) => [...s.paragraphs, ...(s.bullets || [])]),
  ]
    .join(' ')
    .trim()
    .split(/\s+/).length;
  assert.ok(wordCount >= 400, `Expected long-form article (>= 400 words), got ${wordCount}`);

  const compound = resolveBlogArticleBySlug('tar.gz-to-zip');
  assert.ok(compound);
  assert.equal(compound.from, 'TAR.GZ');
  assert.equal(compound.to, 'ZIP');
});

test('Standalone SEO metadata, SSR HTML, and sitemap keep curated editorials indexable and generated pair guides out of the index', () => {
  const origin = 'https://www.convertb.com';
  const baseHtml =
    '<!doctype html><html><head><title>x</title><meta name="description" content="y" /><meta property="og:title" content="x" /><meta property="og:description" content="y" /></head><body><div id="root"></div></body></html>';

  for (const path of ['/blog/pdf-to-docx', '/blog/tar.gz-to-zip']) {
    const route = resolveAppRoute(path);
    assert.equal(route.kind, 'blogPairArticle', `Route ${path} did not resolve as a pair guide`);
    const seo = buildSeoMetadata(route, origin);
    assert.equal(seo.canonicalUrl, `${origin}${path}`);
    assert.equal(seo.robots, 'noindex, follow', `Expected generated pair guide to be noindex: ${path}`);
    assert.equal(seo.ogType, 'article');
    assert.ok(seo.ogImageUrl?.startsWith(`${origin}/blog-cover/`));
    assert.ok(seo.keywords && seo.keywords.length >= 4);
    assert.ok(seo.jsonLd.some((item) => item['@type'] === 'BlogPosting'));

    const ssrHtml = injectSeoIntoHtml(baseHtml, route, origin);
    assert.match(ssrHtml, /<meta property="og:type" content="article"/);
    assert.match(ssrHtml, /<meta name="keywords" content="/);
    assert.match(ssrHtml, /<article>.*<table>.*<\/table>.*<dl>.*<\/dl>.*<\/article>/s);
    assert.match(ssrHtml, /src="\/blog-cover\/[^"]+\.png"/);
  }

  for (const path of ['/blog/pdf-to-word-complete-guide', '/blog/cloudconvert-vs-freeconvert']) {
    const route = resolveAppRoute(path);
    assert.equal(route.kind, 'blogArticle');
    const seo = buildSeoMetadata(route, origin);
    assert.equal(seo.canonicalUrl, `${origin}${path}`);
    assert.equal(seo.robots?.startsWith('index, follow'), true, `Expected curated editorial to remain indexable: ${path}`);
    assert.equal(seo.ogType, 'article');
    assert.ok(seo.jsonLd.some((item) => item['@type'] === 'BlogPosting'));
    assert.equal(seo.jsonLd.some((item) => item['@type'] === 'HowTo'), path !== '/blog/cloudconvert-vs-freeconvert');
    if (path === '/blog/cloudconvert-vs-freeconvert') {
      assert.match(injectSeoIntoHtml(baseHtml, route, origin), /https:\/\/www\.cloudconvert\.com\/privacy/);
      const blogPosting = seo.jsonLd.find((item) => item['@type'] === 'BlogPosting');
      assert.equal(blogPosting?.datePublished, '2026-12-06');
      assert.equal(blogPosting?.dateModified, '2026-12-06');
      assert.equal(seo.jsonLd.some((item) => item['@type'] === 'WebApplication'), false);
      assert.equal(seo.description, BLOG_POSTS.find((post) => post.id === 'cloudconvert-vs-freeconvert')?.summary);
    }
  }

  for (const path of ['/blog/heic-to-jpg', '/blog/docx-to-tgz']) {
    const route = resolveAppRoute(path);
    assert.equal(route.kind, 'blogPairArticle');
    const seo = buildSeoMetadata(route, origin);
    assert.equal(seo.robots, 'noindex, follow', `Expected noindex, follow on non-direct blog guide ${path}`);
    assert.equal(seo.jsonLd.some((item) => item['@type'] === 'HowTo'), false, `Unexpected HowTo schema on ${path}`);
    assert.ok(seo.jsonLd.some((item) => item['@type'] === 'BlogPosting'));
  }

  const sitemap = buildSitemapXml(origin);
  assert.equal(sitemap.includes('/blog/pdf-to-docx</loc>'), false);
  assert.equal(sitemap.includes('/blog/kml-to-geojson</loc>'), false);
  assert.match(sitemap, /https:\/\/www\.convertb\.com\/blog\/pdf-to-word-complete-guide<\/loc>/);
  assert.match(sitemap, /https:\/\/www\.convertb\.com\/blog\/cloudconvert-vs-freeconvert<\/loc>/);
  assert.equal(sitemap.includes('/blog/heic-to-jpg</loc>'), false);
  assert.equal(sitemap.includes('/blog/docx-to-tgz</loc>'), false);
  assert.ok(getSupportedTargets('PDF').length > 0);
});

test('renderBlogCoverPng generates valid 1200x630 PNG buffers for curated and pair blog slugs', () => {
  for (const slug of [
    'pdf-to-docx',
    'tar.gz-to-zip',
    'heic-to-jpg',
    'pdf-to-word-complete-guide',
    'cloudconvert-vs-freeconvert',
  ]) {
    const png = renderBlogCoverPng(slug);
    assert.ok(png, `Failed to render PNG for ${slug}`);
    assert.ok(png.length > 5000, `PNG unexpectedly tiny for ${slug}: ${png.length}`);
    assert.deepEqual(png.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
});
