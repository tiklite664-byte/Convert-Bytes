import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import AdmZip from 'adm-zip';
import sharp from 'sharp';
import * as tar from 'tar';
import { FORMAT_CATALOG } from '../data/formats';
import { getAllConvertibleSourceFormats, getSupportedTargets } from '../utils/conversionLogic';
import { buildSeoMetadata, buildSitemapXml, resolveAppRoute } from '../utils/seo';
import { FFMPEG_BIN, runRealConversion } from './converter';
import { getOrCreateSampleFile } from './samples';

const execFileAsync = promisify(execFile);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-matrix-test-'));

function createTinyWav(durationSec = 0.25, sampleRate = 22050): Buffer {
  const numSamples = Math.floor(durationSec * sampleRate);
  const numChannels = 2;
  const dataSize = numSamples * numChannels * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * 2, 28);
  buf.writeUInt16LE(numChannels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    buf.writeInt16LE(val, 44 + i * 4);
    buf.writeInt16LE(val, 46 + i * 4);
  }
  return buf;
}

async function createSampleFileForExt(ext: string): Promise<{ inputPath: string; filename: string }> {
  const upper = ext.toUpperCase();
  const safeName = `sample.${upper.toLowerCase()}`;
  const outPath = path.join(tmpDir, safeName);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return { inputPath: outPath, filename: safeName };
  }

  // Direct reusable samples
  const directSample = await getOrCreateSampleFile(upper.toLowerCase());
  if (directSample) {
    return { inputPath: directSample.path, filename: directSample.spec.filename };
  }

  // Spreadsheets & structured data
  if (upper === 'XLSX' || upper === 'XLS' || upper === 'ODS' || upper === 'TSV' || upper === 'JSON' || upper === 'YAML' || upper === 'XML') {
    const csv = await getOrCreateSampleFile('csv');
    assert.ok(csv);
    if (upper === 'XML') {
      fs.writeFileSync(
        outPath,
        '<?xml version="1.0" encoding="UTF-8"?>\n<catalog><item id="1"><name>MatrixWidget</name><price>19.99</price></item></catalog>',
        'utf8'
      );
      return { inputPath: outPath, filename: safeName };
    }
    const conv = await runRealConversion(csv.path, tmpDir, csv.spec.filename, 'CSV', upper);
    fs.copyFileSync(conv.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // GeoJSON / KML / KMZ / GPX
  if (upper === 'GEOJSON') {
    fs.writeFileSync(
      outPath,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { name: 'Rabat Point' }, geometry: { type: 'Point', coordinates: [-6.8498, 34.0209] } },
          { type: 'Feature', properties: { name: 'Route Line' }, geometry: { type: 'LineString', coordinates: [[-6.8498, 34.0209], [-7.5898, 33.5731]] } },
        ],
      }),
      'utf8'
    );
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'KML') {
    fs.writeFileSync(
      outPath,
      '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Peak</name><Point><coordinates>-6.84,34.02,10</coordinates></Point></Placemark></Document></kml>',
      'utf8'
    );
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'KMZ') {
    const zip = new AdmZip();
    zip.addFile(
      'doc.kml',
      Buffer.from('<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>PeakKMZ</name><Point><coordinates>-6.84,34.02,10</coordinates></Point></Placemark></Document></kml>', 'utf8')
    );
    zip.writeZip(outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'GPX') {
    fs.writeFileSync(
      outPath,
      '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1"><wpt lat="34.02" lon="-6.84"><name>Start</name><ele>12</ele></wpt></gpx>',
      'utf8'
    );
    return { inputPath: outPath, filename: safeName };
  }

  // Adobe Illustrator (.ai) PDF-compatible
  if (upper === 'AI') {
    const pdf = await getOrCreateSampleFile('pdf');
    assert.ok(pdf);
    fs.copyFileSync(pdf.path, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // Fonts: OTF / WOFF
  if (upper === 'OTF') {
    const ttf = await getOrCreateSampleFile('ttf');
    assert.ok(ttf);
    fs.copyFileSync(ttf.path, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'WOFF') {
    const ttf = await getOrCreateSampleFile('ttf');
    assert.ok(ttf);
    const res = await runRealConversion(ttf.path, tmpDir, ttf.spec.filename, 'TTF', 'WOFF');
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // Archives: JAR / TAR / TGZ / TAR.GZ / GZ / BZ2
  if (upper === 'JAR') {
    const zip = await getOrCreateSampleFile('zip');
    assert.ok(zip);
    fs.copyFileSync(zip.path, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'TAR' || upper === 'TGZ' || upper === 'TAR.GZ' || upper === 'GZ') {
    const zip = await getOrCreateSampleFile('zip');
    assert.ok(zip);
    const res = await runRealConversion(zip.path, tmpDir, zip.spec.filename, 'ZIP', upper);
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'BZ2') {
    const bz2B64 =
      'QlpoOTFBWSZTWdDSUpcAAARfgAAQQAAQABhAABAGBZ8AIAAhqNDQ02o9QoaaYAOib6wNvn0KJJLNWwSLr4u5IpwoSGhpKUuA';
    fs.writeFileSync(outPath, Buffer.from(bz2B64, 'base64'));
    return { inputPath: outPath, filename: safeName };
  }

  // E-books & Documents
  if (upper === 'DOCM' || upper === 'DOTX') {
    const docx = await getOrCreateSampleFile('docx');
    assert.ok(docx);
    fs.copyFileSync(docx.path, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'DOC') {
    fs.writeFileSync(outPath, 'Legacy DOC binary header\x00\x01\x02Sample Word 97-2003 text paragraph.', 'latin1');
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'ODT') {
    const txt = await getOrCreateSampleFile('txt');
    assert.ok(txt);
    const res = await runRealConversion(txt.path, tmpDir, txt.spec.filename, 'TXT', 'ODT');
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'RTF') {
    const txt = await getOrCreateSampleFile('txt');
    assert.ok(txt);
    const res = await runRealConversion(txt.path, tmpDir, txt.spec.filename, 'TXT', 'RTF');
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'HTML' || upper === 'HTM') {
    fs.writeFileSync(outPath, '<!doctype html><html><head><title>Sample</title></head><body><h1>Hello</h1><p>Body text.</p></body></html>', 'utf8');
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'RST') {
    fs.writeFileSync(outPath, 'Sample Title\n============\n\nParagraph in reStructuredText format.\n', 'utf8');
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'TEX') {
    fs.writeFileSync(outPath, '\\documentclass{article}\n\\begin{document}\nHello LaTeX conversion.\n\\end{document}\n', 'utf8');
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'ABW') {
    fs.writeFileSync(outPath, '<abiword><section><p>Hello AbiWord XML document.</p></section></abiword>', 'utf8');
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'ZABW') {
    const xmlBuf = Buffer.from('<abiword><section><p>Hello ZABW gzipped document.</p></section></abiword>', 'utf8');
    fs.writeFileSync(outPath, zlib.gzipSync(xmlBuf));
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'HWPX') {
    const zip = new AdmZip();
    zip.addFile('Contents/section0.xml', Buffer.from('<hp:p><hp:run><hp:t>Hello HWPX Korean Document</hp:t></hp:run></hp:p>', 'utf8'));
    zip.writeZip(outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'FB2') {
    const epub = await getOrCreateSampleFile('epub');
    assert.ok(epub);
    const res = await runRealConversion(epub.path, tmpDir, epub.spec.filename, 'EPUB', 'FB2');
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'CBZ') {
    const png = await getOrCreateSampleFile('png');
    assert.ok(png);
    const zip = new AdmZip();
    zip.addFile('001-cover.png', fs.readFileSync(png.path));
    zip.writeZip(outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'PPTX' || upper === 'PPSX' || upper === 'POTX') {
    const pptx = await getOrCreateSampleFile('pptx');
    assert.ok(pptx);
    fs.copyFileSync(pptx.path, outPath);
    return { inputPath: outPath, filename: safeName };
  }
  if (upper === 'ODP') {
    const zip = new AdmZip();
    zip.addFile(
      'content.xml',
      Buffer.from('<office:document-content><office:body><office:presentation><draw:page><text:p>Slide 1 ODP</text:p></draw:page></office:presentation></office:body></office:document-content>', 'utf8')
    );
    zip.writeZip(outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // Images
  const imageExts = new Set(['JPG', 'JPEG', 'JFIF', 'WEBP', 'GIF', 'BMP', 'TIFF', 'TIF', 'ICO', 'AVIF', 'TGA', 'PPM', 'EXR']);
  if (imageExts.has(upper)) {
    const png = await getOrCreateSampleFile('png');
    assert.ok(png);
    const smallPng = path.join(tmpDir, 'tiny-raster.png');
    if (!fs.existsSync(smallPng)) {
      await sharp(png.path).resize(64, 64).png().toFile(smallPng);
    }
    const res = await runRealConversion(smallPng, tmpDir, 'tiny-raster.png', 'PNG', upper);
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // Audio (short 0.25s clip for speed)
  const audioExts = new Set(['AAC', 'AC3', 'AIF', 'AIFC', 'AIFF', 'AMR', 'AU', 'CAF', 'FLAC', 'M4A', 'M4B', 'MP3', 'OGA', 'OGG', 'OPUS', 'VOC', 'WAV', 'WEBA', 'WMA']);
  if (audioExts.has(upper)) {
    const baseWav = path.join(tmpDir, 'tiny.wav');
    if (!fs.existsSync(baseWav)) {
      fs.writeFileSync(baseWav, createTinyWav(0.25, 22050));
    }
    if (upper === 'AMR') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', baseWav, '-ar', '8000', '-ac', '1', '-ab', '12.2k', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'AU' || upper === 'CAF' || upper === 'VOC') {
      const res = await runRealConversion(baseWav, tmpDir, 'tiny.wav', 'WAV', upper, { sampleRate: 22050, channels: 1 });
      fs.copyFileSync(res.outputPath, outPath);
      return { inputPath: outPath, filename: safeName };
    }
    const res = await runRealConversion(baseWav, tmpDir, 'tiny.wav', 'WAV', upper);
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  // Video (short 0.25s 160x120 clip for fast matrix verification)
  const videoExts = new Set(['3G2', '3GP', 'ASF', 'AVI', 'DV', 'FLV', 'M4V', 'MKV', 'MOD', 'MOV', 'MP4', 'MPEG', 'MPG', 'MXF', 'OGV', 'VOB', 'WEBM', 'WMV']);
  if (videoExts.has(upper)) {
    const tinyMp4 = path.join(tmpDir, 'tiny.mp4');
    if (!fs.existsSync(tinyMp4)) {
      const tinyWav = path.join(tmpDir, 'tiny.wav');
      if (!fs.existsSync(tinyWav)) fs.writeFileSync(tinyWav, createTinyWav(0.3, 44100));
      await execFileAsync(FFMPEG_BIN, [
        '-y',
        '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=15:duration=0.3',
        '-i', tinyWav,
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast',
        '-c:a', 'aac', '-shortest',
        tinyMp4,
      ]);
    }
    if (upper === 'MP4') {
      fs.copyFileSync(tinyMp4, outPath);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'DV') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-s', '720x480', '-r', '30000/1001', '-c:v', 'dvvideo', '-pix_fmt', 'yuv411p', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === '3G2') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-c:v', 'libx264', '-c:a', 'aac', '-f', '3g2', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'ASF') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-c:v', 'wmv2', '-c:a', 'wmav2', '-f', 'asf', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'MOD') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-c:v', 'mpeg2video', '-c:a', 'mp2', '-f', 'mpeg', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'MPEG' || upper === 'MPG' || upper === 'VOB') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-c:v', 'mpeg2video', '-c:a', 'mp2', '-f', upper === 'VOB' ? 'svcd' : 'mpeg', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    if (upper === 'MXF') {
      await execFileAsync(FFMPEG_BIN, ['-y', '-i', tinyMp4, '-s', '720x480', '-r', '25', '-c:v', 'mpeg2video', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-f', 'mxf', outPath]);
      return { inputPath: outPath, filename: safeName };
    }
    const res = await runRealConversion(tinyMp4, tmpDir, 'tiny.mp4', 'MP4', upper);
    fs.copyFileSync(res.outputPath, outPath);
    return { inputPath: outPath, filename: safeName };
  }

  throw new Error(`No sample generator defined for format: ${upper}`);
}

test('Pass A: Every declared conversion pair (1,000+ routes) and sitemap URL resolves cleanly with valid SEO metadata', () => {
  const uniqueSources = getAllConvertibleSourceFormats();
  const allSources = uniqueSources;

  let directPairsCount = 0;
  let allPairsIncludingArchiveCount = 0;

  for (const src of allSources) {
    // 1. Format page check
    const fmtPath = `/${src.ext.toLowerCase()}-converter`;
    const fmtRoute = resolveAppRoute(fmtPath);
    assert.equal(fmtRoute.kind, 'format', `Format route ${fmtPath} failed to resolve`);
    const fmtMeta = buildSeoMetadata(fmtRoute, 'https://example.com');
    assert.ok(!fmtMeta.robots?.startsWith('noindex'), `Format route ${fmtPath} unexpectedly marked noindex`);

    // 2. Declared direct targets from catalog
    const uniqueDirectTargets = Array.from(new Set(src.targets.filter((t) => t !== src.ext)));
    for (const target of uniqueDirectTargets) {
      directPairsCount++;
      const pairPath = `/${src.ext.toLowerCase()}-to-${target.toLowerCase()}`;
      const pairRoute = resolveAppRoute(pairPath);
      assert.equal(pairRoute.kind, 'pair', `Declared pair ${pairPath} did not resolve to kind=pair`);
      if (pairRoute.kind === 'pair') {
        assert.equal(pairRoute.directSupported, true, `Declared pair ${pairPath} missing directSupported=true`);
        assert.equal(pairRoute.from, src.ext);
        assert.equal(pairRoute.to, target);
      }
      const meta = buildSeoMetadata(pairRoute, 'https://example.com');
      assert.equal(meta.canonicalUrl, `https://example.com${pairPath}`);
      assert.ok(!meta.robots?.startsWith('noindex'), `Declared pair ${pairPath} unexpectedly marked noindex`);
      assert.ok(meta.description.length >= 90 && meta.description.length <= 165, `Bad description length for ${pairPath}: ${meta.description.length}`);
    }

    // 3. All supported targets (including archive packaging targets). Archive
    // wrappers remain usable, but are not direct converters and should not be indexed.
    const allTargets = getSupportedTargets(src.ext).filter((t) => t !== src.ext);
    for (const target of allTargets) {
      allPairsIncludingArchiveCount++;
      const pairPath = `/${src.ext.toLowerCase()}-to-${target.toLowerCase()}`;
      const pairRoute = resolveAppRoute(pairPath);
      assert.equal(pairRoute.kind, 'pair', `Supported pair ${pairPath} failed resolution`);
      const isDirectPair = src.targets.includes(target);
      if (pairRoute.kind === 'pair') {
        assert.equal(pairRoute.directSupported, isDirectPair, `Incorrect direct-support flag for ${pairPath}`);
      }
      const meta = buildSeoMetadata(pairRoute, 'https://example.com');
      assert.equal(
        meta.robots?.startsWith('noindex'),
        !isDirectPair,
        `Unexpected indexability for ${pairPath}`
      );
    }
  }

  // Verify every single URL in sitemap.xml
  const sitemapXml = buildSitemapXml('https://example.com');
  const locs = [...sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length > 1000, `Expected 1,000+ sitemap URLs, got ${locs.length}`);
  assert.ok(allPairsIncludingArchiveCount > 1000, `Expected 1,000+ supported pairs, got ${allPairsIncludingArchiveCount}`);
  const sitemapPairLocs = locs.filter((loc) => {
    const pathname = new URL(loc).pathname;
    return /^\/[^/]+-to-[a-z0-9.]+$/.test(pathname);
  });
  assert.equal(sitemapPairLocs.length, directPairsCount, 'Sitemap must include every direct pair and no archive-only wrappers');
  for (const loc of sitemapPairLocs) {
    const route = resolveAppRoute(new URL(loc).pathname);
    assert.equal(route.kind, 'pair');
    if (route.kind === 'pair') assert.equal(route.directSupported, true, `Non-direct pair leaked into sitemap: ${loc}`);
  }

  for (const loc of locs) {
    const pathname = new URL(loc).pathname;
    const resolved = resolveAppRoute(pathname);
    const meta = buildSeoMetadata(resolved, 'https://example.com');
    assert.equal(meta.canonicalUrl, loc, `Canonical mismatch on ${loc}`);
    assert.ok(!meta.robots?.startsWith('noindex'), `Unexpected robots tag on ${loc}`);
  }

  console.log(
    `[Matrix Pass A Summary] catalogEntries=${FORMAT_CATALOG.length}, convertibleSources=${uniqueSources.length}, directPairs=${directPairsCount}, allSupportedPairs=${allPairsIncludingArchiveCount}, sitemapUrls=${locs.length}`
  );
});

test('Pass B: Every single convertible source format in the catalog executes a real sample conversion successfully', async () => {
  const sourcesToTest = getAllConvertibleSourceFormats();

  let testedCount = 0;
  for (const src of sourcesToTest) {
    const primaryTarget =
      src.targets.find((t) => t !== src.ext && !['EPS', 'PS'].includes(t)) || src.targets[0];
    assert.ok(primaryTarget, `No target found for convertible source ${src.ext}`);

    const { inputPath, filename } = await createSampleFileForExt(src.ext);
    const subOut = path.join(tmpDir, `out-${src.ext.replace(/[^A-Z0-9]/gi, '_')}`);
    const result = await runRealConversion(inputPath, subOut, filename, src.ext, primaryTarget);

    assert.ok(fs.existsSync(result.outputPath), `Output missing for ${src.ext} -> ${primaryTarget}`);
    assert.ok(result.sizeBytes > 0, `Empty output (0 bytes) for ${src.ext} -> ${primaryTarget}`);

    // Extra structural checks per family
    if (primaryTarget === 'PDF') {
      assert.equal(fs.readFileSync(result.outputPath).subarray(0, 5).toString('ascii'), '%PDF-');
    } else if (primaryTarget === 'SVG') {
      assert.match(fs.readFileSync(result.outputPath, 'utf8'), /<svg/i);
    } else if (primaryTarget === 'JSON') {
      const parsed = JSON.parse(fs.readFileSync(result.outputPath, 'utf8'));
      assert.ok(parsed && (Array.isArray(parsed) ? parsed.length > 0 : Object.keys(parsed).length > 0));
    } else if (primaryTarget === 'TAR') {
      const extractCheck = path.join(subOut, 'tar-check');
      fs.mkdirSync(extractCheck, { recursive: true });
      await tar.x({ file: result.outputPath, cwd: extractCheck });
      assert.ok(fs.readdirSync(extractCheck).length > 0);
    }
    testedCount++;
  }

  console.log(`[Matrix Pass B Summary] testedConvertibleFormats=${testedCount}/${sourcesToTest.length} (100% pass)`);
});
