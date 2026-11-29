import assert from 'node:assert/strict';
import test from 'node:test';
import AdmZip from 'adm-zip';
import { parseTrimTimestampSeconds } from './conversionLogic';
import {
  buildZipBytes,
  canConvertLocally,
  computeTargetDimensions,
  convertTextOrTabularLocally,
  getLocalEngineLabel,
} from './localConverter';

test('canConvertLocally identifies browser-native raster and text/data conversions accurately', () => {
  assert.equal(canConvertLocally('PNG', 'WEBP'), true);
  assert.equal(canConvertLocally('jpg', 'png'), true);
  assert.equal(canConvertLocally('SVG', 'PNG'), true);
  assert.equal(canConvertLocally('CSV', 'JSON'), true);
  assert.equal(canConvertLocally('MD', 'HTML'), true);

  // Server-only pipelines and server-only document options fall back cleanly
  assert.equal(canConvertLocally('PDF', 'DOCX'), false);
  assert.equal(canConvertLocally('MP4', 'MP3'), false);
  assert.equal(canConvertLocally('PNG', 'PDF'), false);
  assert.equal(canConvertLocally('PNG', 'PNG'), false);
  assert.equal(canConvertLocally('MD', 'HTML', { pageSize: 'Letter' }), false);

  assert.equal(getLocalEngineLabel('PNG', 'WEBP'), 'Browser Canvas (Zero-Upload)');
  assert.equal(getLocalEngineLabel('CSV', 'JSON'), 'Client Data Engine (Zero-Upload)');
});

test('computeTargetDimensions preserves aspect ratio without enlarging small images', () => {
  assert.deepEqual(computeTargetDimensions(800, 600, 1200, 1200), { width: 800, height: 600 });
  assert.deepEqual(computeTargetDimensions(1600, 800, 800, undefined), { width: 800, height: 400 });
  assert.deepEqual(computeTargetDimensions(1600, 800, 1200, 300), { width: 600, height: 300 });
});

test('convertTextOrTabularLocally converts CSV, TSV, JSON, MD, HTML, and TXT accurately', () => {
  const csv = 'name,role,notes\n"Alice, A.",Admin,"Line 1"\nBob,User,Simple';
  const jsonRes = convertTextOrTabularLocally(csv, 'team.csv', 'CSV', 'JSON');
  const parsed = JSON.parse(jsonRes.content) as Array<Record<string, string>>;
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'Alice, A.');
  assert.equal(parsed[0].role, 'Admin');

  const csvRoundTrip = convertTextOrTabularLocally(jsonRes.content, 'team.json', 'JSON', 'CSV');
  assert.match(csvRoundTrip.content, /"Alice, A\.",Admin,Line 1/);

  const mdHtml = convertTextOrTabularLocally('# Title\n\nHello **world**', 'readme.md', 'MD', 'HTML');
  assert.match(mdHtml.content, /<h1>Title<\/h1>/);
  assert.match(mdHtml.content, /<title>readme<\/title>/);

  const htmlTxt = convertTextOrTabularLocally('<h1>Hello</h1><p>World &amp; Friends</p>', 'page.html', 'HTML', 'TXT');
  assert.equal(htmlTxt.content, 'Hello\nWorld & Friends');
});

test('buildZipBytes builds valid PKZIP archive readable by AdmZip and deduplicates filenames', () => {
  const zipBytes = buildZipBytes([
    { filename: 'photo.webp', data: new TextEncoder().encode('webp-bytes-1') },
    { filename: 'photo.webp', data: new TextEncoder().encode('webp-bytes-2') },
    { filename: 'notes.txt', data: new TextEncoder().encode('hello zip') },
  ]);

  const zip = new AdmZip(Buffer.from(zipBytes));
  const names = zip.getEntries().map((e) => e.entryName);
  assert.deepEqual(names, ['photo.webp', 'photo-2.webp', 'notes.txt']);
  assert.equal(zip.readAsText('photo.webp'), 'webp-bytes-1');
  assert.equal(zip.readAsText('photo-2.webp'), 'webp-bytes-2');
  assert.equal(zip.readAsText('notes.txt'), 'hello zip');
});

test('parseTrimTimestampSeconds accepts seconds, MM:SS, HH:MM:SS and rejects malformed inputs', () => {
  assert.equal(parseTrimTimestampSeconds('0'), 0);
  assert.equal(parseTrimTimestampSeconds('12.5'), 12.5);
  assert.equal(parseTrimTimestampSeconds('01:30'), 90);
  assert.equal(parseTrimTimestampSeconds('01:02:03.5'), 3723.5);
  assert.equal(parseTrimTimestampSeconds(''), undefined);
  assert.equal(parseTrimTimestampSeconds('-5'), undefined);
  assert.equal(parseTrimTimestampSeconds('01:75'), undefined);
  assert.equal(parseTrimTimestampSeconds('10; rm -rf /'), undefined);
});
