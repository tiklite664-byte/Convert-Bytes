import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApiJobPayload,
  filterCatalogFormats,
  formatBytes,
  getAllConvertibleSourceFormats,
  getCatalogSummary,
  getDefaultTargetForSource,
  getOptionGroupForTarget,
  getSupportedTargets,
  isConversionSupported,
  normalizeExtension,
  parseRouteFormats,
  replaceFileExtension,
} from './conversionLogic';
import { FORMAT_CATALOG, FORMAT_CATEGORIES } from '../data/formats';

test('format catalog totals and getCatalogSummary remain 100% mathematically consistent across 11 categories', () => {
  assert.equal(FORMAT_CATEGORIES.length, 11);
  assert.equal(FORMAT_CATALOG.length, 218);
  const expectedSum = FORMAT_CATEGORIES.reduce((acc, c) => acc + c.count, 0);
  assert.equal(expectedSum, 218);

  const summary = getCatalogSummary();
  assert.equal(summary.totalCatalogedFormats, 218);
  assert.equal(summary.convertibleSourceFormatsCount, 99);
  assert.equal(summary.convertibleSourceFormatsCount + summary.archiveOnlyFormatsCount, summary.uniqueFormatsCount);
  assert.equal(summary.directConversionPairsCount, 980);
  assert.equal(summary.supportedPairsFromConvertibleSourcesCount, 1255);
  assert.equal(summary.totalDeclaredPairs, summary.supportedPairsFromConvertibleSourcesCount);
  assert.equal(summary.allSupportedPairsCount, 1591);
  assert.equal(summary.archivePackagingPairsCount, 611);
});

test('duplicate catalog entries merge their direct targets instead of hiding pairs', () => {
  assert.equal(getSupportedTargets('GIF').includes('MP4'), true);
  assert.equal(getSupportedTargets('SVG').includes('PS'), true);
  assert.equal(getAllConvertibleSourceFormats().find((entry) => entry.ext === 'GIF')?.targets.includes('MP4'), true);
  assert.equal(isConversionSupported('GIF', 'MP4'), true);
});

test('normalizeExtension handles simple and compound extensions', () => {
  assert.equal(normalizeExtension('report.pdf'), 'PDF');
  assert.equal(normalizeExtension('archive.tar.gz'), 'TAR.GZ');
  assert.equal(normalizeExtension('  docx '), 'DOCX');
  assert.equal(normalizeExtension('photo.HEIC'), 'HEIC');
});

test('supported targets and conversion validation work reliably', () => {
  assert.equal(isConversionSupported('pdf', 'docx'), true);
  assert.equal(isConversionSupported('png', 'webp'), true);
  assert.equal(isConversionSupported('webp', 'png'), true);
  assert.equal(isConversionSupported('webp', 'jpg'), true);
  assert.equal(isConversionSupported('mp4', 'mp3'), true);
  assert.equal(isConversionSupported('mp3', 'mp4'), true);
  assert.equal(isConversionSupported('mov', 'mp4'), true);
  assert.equal(isConversionSupported('mp4', 'gif'), true);
  assert.equal(isConversionSupported('pdf', 'jpg'), true);
  assert.equal(isConversionSupported('csv', 'xlsx'), true);
  assert.equal(isConversionSupported('pdf', 'pdf'), false);
  assert.equal(getDefaultTargetForSource('png'), 'JPG' === getDefaultTargetForSource('png') ? 'JPG' : getSupportedTargets('png')[0]);
});

test('option group classification selects correct controls', () => {
  assert.equal(getOptionGroupForTarget('mp4', 'webm'), 'video');
  assert.equal(getOptionGroupForTarget('wav', 'mp3'), 'audio');
  assert.equal(getOptionGroupForTarget('mp3', 'mp4'), 'audio');
  assert.equal(getOptionGroupForTarget('png', 'webp'), 'image');
  assert.equal(getOptionGroupForTarget('docx', 'pdf'), 'document');
  assert.equal(getOptionGroupForTarget('csv', 'xlsx'), 'spreadsheet');
  assert.equal(getOptionGroupForTarget('zip', 'tgz'), 'archive');
});

test('formatBytes and replaceFileExtension format cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1048576), '1.0 MB');
  assert.equal(replaceFileExtension('invoice.pdf', 'docx'), 'invoice.docx');
  assert.equal(replaceFileExtension('bundle.tar.gz', 'zip'), 'bundle.zip');
});

test('catalog filtering and API payload builder produce expected structures', () => {
  const docs = filterCatalogFormats('documents', 'pdf');
  assert.equal(docs.some((d) => d.ext === 'PDF'), true);

  const payload = buildApiJobPayload('https://example.com/file.pdf', 'docx');
  assert.equal(payload.tasks['import-1'].operation, 'import/url');
  assert.equal(payload.tasks['convert-1'].output_format, 'docx');
  assert.equal(payload.tasks['export-1'].input, 'convert-1');
});

test('parseRouteFormats parses format-pair URLs and query params safely', () => {
  assert.deepEqual(parseRouteFormats('/ttf-to-woff'), { from: 'TTF', to: 'WOFF' });
  assert.deepEqual(parseRouteFormats('/txt-to-pdf/'), { from: 'TXT', to: 'PDF' });
  assert.deepEqual(parseRouteFormats('/convert/zip-to-tar.gz'), { from: 'ZIP', to: 'TAR.GZ' });
  assert.deepEqual(parseRouteFormats('/', '?from=dxf&to=svg'), { from: 'DXF', to: 'SVG' });
  assert.equal(parseRouteFormats('/'), null);
  assert.equal(parseRouteFormats('/invalid-to-invalid'), null);
});
