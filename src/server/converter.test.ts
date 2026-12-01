import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import AdmZip from 'adm-zip';
import { getOrCreateSampleFile } from './samples';
import { mergePdfFiles, runRealConversion } from './converter';

const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-conv-test-'));

test('PDF -> DOCX and PDF -> TXT produce valid non-empty outputs', async () => {
  const sample = await getOrCreateSampleFile('pdf');
  assert.ok(sample);

  const docxRes = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'PDF', 'DOCX');
  assert.ok(docxRes.sizeBytes > 500);
  const docxHeader = fs.readFileSync(docxRes.outputPath).subarray(0, 2).toString('ascii');
  assert.equal(docxHeader, 'PK');

  const txtRes = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'PDF', 'TXT');
  const txtContent = fs.readFileSync(txtRes.outputPath, 'utf8');
  assert.match(txtContent, /Convert Bytes Sample Quarterly Report/);
});

test('PDF -> PNG/JPG renders real PDF.js + Sharp pages (including uploaded sample PDF)', async () => {
  const sample = await getOrCreateSampleFile('pdf');
  assert.ok(sample);
  const res = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'PDF', 'PNG', { dpi: 150 });
  assert.ok(res.sizeBytes > 1000);
  const sig = fs.readFileSync(res.outputPath).subarray(0, 2).toString('ascii');
  // Multi-page sample.pdf produces a .zip of PNGs
  assert.equal(sig, 'PK');

  const uploadedPdf = path.resolve(process.cwd(), 'public/assets/aistudio/cloudconvert.com__1__53b3fab4.pdf');
  if (fs.existsSync(uploadedPdf)) {
    const jpgRes = await runRealConversion(uploadedPdf, tmpOut, 'cloudconvert.com (1).pdf', 'PDF', 'JPG', { dpi: 150 });
    assert.ok(jpgRes.sizeBytes > 5000);
    assert.equal(fs.readFileSync(jpgRes.outputPath).subarray(0, 2).toString('ascii'), 'PK');
  }
});

test('DOCX -> PDF produces valid %PDF document', async () => {
  const sample = await getOrCreateSampleFile('docx');
  assert.ok(sample);
  const res = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'DOCX', 'PDF');
  assert.ok(res.sizeBytes > 500);
  const pdfMagic = fs.readFileSync(res.outputPath).subarray(0, 4).toString('ascii');
  assert.equal(pdfMagic, '%PDF');
});

test('MD -> EPUB produces valid EPUB ZIP archive', async () => {
  const sample = await getOrCreateSampleFile('md');
  assert.ok(sample);
  const res = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'MD', 'EPUB');
  assert.ok(res.sizeBytes > 500);
  assert.equal(fs.readFileSync(res.outputPath).subarray(0, 2).toString('ascii'), 'PK');
});

test('ZIP -> GZ preserves the complete ZIP payload and every archived file', async () => {
  const zipPath = path.join(tmpOut, 'multi-file.zip');
  const zip = new AdmZip();
  zip.addFile('first.txt', Buffer.from('first payload', 'utf8'));
  zip.addFile('nested/second.txt', Buffer.from('second payload', 'utf8'));
  zip.writeZip(zipPath);
  const originalZip = fs.readFileSync(zipPath);

  const result = await runRealConversion(zipPath, tmpOut, 'multi-file.zip', 'ZIP', 'GZ');
  const decompressed = zlib.gunzipSync(fs.readFileSync(result.outputPath));
  assert.deepEqual(decompressed, originalZip);

  const restoredZip = new AdmZip(decompressed);
  assert.equal(restoredZip.readAsText('first.txt'), 'first payload');
  assert.equal(restoredZip.readAsText('nested/second.txt'), 'second payload');
});

test('CSV -> XLSX and CSV -> YAML produce real outputs', async () => {
  const sample = await getOrCreateSampleFile('csv');
  assert.ok(sample);
  const xlsxRes = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'CSV', 'XLSX');
  assert.equal(fs.readFileSync(xlsxRes.outputPath).subarray(0, 2).toString('ascii'), 'PK');

  const yamlRes = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'CSV', 'YAML');
  const yamlText = fs.readFileSync(yamlRes.outputPath, 'utf8');
  assert.match(yamlText, /EU-Central/);
});

test('SVG -> PNG and PNG -> WEBP produce real raster images', async () => {
  const svgSample = await getOrCreateSampleFile('svg');
  assert.ok(svgSample);
  // Keep this test's outputs isolated from the larger benchmark test, which
  // converts the same vector-emblem.svg fixture concurrently.
  const svgWebpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-svg-webp-'));
  const pngRes = await runRealConversion(svgSample.path, svgWebpOut, svgSample.spec.filename, 'SVG', 'PNG');
  const pngMagic = fs.readFileSync(pngRes.outputPath).subarray(1, 4).toString('ascii');
  assert.equal(pngMagic, 'PNG');

  const webpRes = await runRealConversion(pngRes.outputPath, svgWebpOut, pngRes.outputFilename, 'PNG', 'WEBP', { quality: 80 });
  const riff = fs.readFileSync(webpRes.outputPath).subarray(0, 4).toString('ascii');
  assert.equal(riff, 'RIFF');
});

test('WAV -> MP3 produces real MPEG audio', async () => {
  const wavSample = await getOrCreateSampleFile('wav');
  assert.ok(wavSample);
  const mp3Res = await runRealConversion(wavSample.path, tmpOut, wavSample.spec.filename, 'WAV', 'MP3', { audioBitrate: '192k' });
  assert.ok(mp3Res.sizeBytes > 1000);
});

test('MP4 -> GIF produces real animated GIF', async () => {
  const mp4Sample = await getOrCreateSampleFile('mp4');
  assert.ok(mp4Sample);
  const gifRes = await runRealConversion(mp4Sample.path, tmpOut, mp4Sample.spec.filename, 'MP4', 'GIF', { resolution: '360p', fps: 10 });
  const gifMagic = fs.readFileSync(gifRes.outputPath).subarray(0, 3).toString('ascii');
  assert.equal(gifMagic, 'GIF');
});

test('DXF -> SVG produces real vector geometry', async () => {
  const dxfSample = await getOrCreateSampleFile('dxf');
  assert.ok(dxfSample);
  const svgRes = await runRealConversion(dxfSample.path, tmpOut, dxfSample.spec.filename, 'DXF', 'SVG');
  const svgText = fs.readFileSync(svgRes.outputPath, 'utf8');
  assert.match(svgText, /<circle/);
  assert.match(svgText, /<line/);
});

test('All 11 benchmark category conversions preserve real structure and readable content with zero OS binaries', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const zlib = await import('node:zlib');
  const execFileAsync = promisify(execFile);
  const { PDFParse } = await import('pdf-parse');
  const sharp = (await import('sharp')).default;
  const XLSXMod = await import('xlsx');
  const XLSX = (XLSXMod as unknown as { default?: typeof XLSXMod }).default || XLSXMod;
  const tar = await import('tar');
  const { FFMPEG_BIN } = await import('./converter');

  const extractPdfText = async (pdfPath: string): Promise<string> => {
    const parser = new PDFParse({ data: fs.readFileSync(pdfPath) });
    try {
      const parsed = await parser.getText();
      return (parsed.text || '').trim();
    } finally {
      await parser.destroy().catch(() => {});
    }
  };

  // 1. Documents: TXT -> PDF (verify extracted PDF text & non-blank rendered page)
  const txt = await getOrCreateSampleFile('txt');
  assert.ok(txt);
  const txtPdf = await runRealConversion(txt.path, tmpOut, txt.spec.filename, 'TXT', 'PDF');
  const txtPdfContent = await extractPdfText(txtPdf.outputPath);
  assert.match(txtPdfContent, /Sample Plain Text Document/);
  assert.match(txtPdfContent, /15-minute retention purge/);

  // 2. Images: PNG -> JPG (verify JPEG metadata, preserved source dimensions, and non-uniform image pixels)
  const png = await getOrCreateSampleFile('png');
  assert.ok(png);
  const srcPngMeta = await sharp(png.path).metadata();
  const pngJpg = await runRealConversion(png.path, tmpOut, png.spec.filename, 'PNG', 'JPG', { quality: 88 });
  const jpgMeta = await sharp(pngJpg.outputPath).metadata();
  const jpgStats = await sharp(pngJpg.outputPath).stats();
  assert.equal(jpgMeta.format, 'jpeg');
  assert.equal(jpgMeta.width, srcPngMeta.width);
  assert.equal(jpgMeta.height, srcPngMeta.height);
  assert.ok(jpgStats.channels[0].stdev > 10);

  // 3. Video: MP4 -> WEBM (probe streams via ffmpeg-static: vp9 video + opus audio)
  const mp4 = await getOrCreateSampleFile('mp4');
  assert.ok(mp4);
  const mp4Webm = await runRealConversion(mp4.path, tmpOut, mp4.spec.filename, 'MP4', 'WEBM');
  let webmProbe = '';
  try {
    await execFileAsync(FFMPEG_BIN, ['-v', 'info', '-i', mp4Webm.outputPath]);
  } catch (err: unknown) {
    webmProbe = String((err as { stderr?: string }).stderr || '');
  }
  assert.match(webmProbe, /matroska,webm/i);
  assert.match(webmProbe, /Video: (vp8|vp9)/i);
  assert.match(webmProbe, /640x360/);
  assert.match(webmProbe, /Audio: (opus|vorbis)/i);

  // 4. Audio: WAV -> MP3 (probe stream via ffmpeg-static: mp3 44100Hz stereo)
  const wav = await getOrCreateSampleFile('wav');
  assert.ok(wav);
  const wavMp3 = await runRealConversion(wav.path, tmpOut, wav.spec.filename, 'WAV', 'MP3', { audioBitrate: '192k' });
  let mp3Probe = '';
  try {
    await execFileAsync(FFMPEG_BIN, ['-v', 'info', '-i', wavMp3.outputPath]);
  } catch (err: unknown) {
    mp3Probe = String((err as { stderr?: string }).stderr || '');
  }
  assert.match(mp3Probe, /Audio: mp3/i);
  assert.match(mp3Probe, /44100 Hz/);

  // 5. Spreadsheets: CSV -> XLSX (parse workbook & verify real sheet cells and numeric values)
  const csv = await getOrCreateSampleFile('csv');
  assert.ok(csv);
  const csvXlsx = await runRealConversion(csv.path, tmpOut, csv.spec.filename, 'CSV', 'XLSX');
  const wb = XLSX.read(fs.readFileSync(csvXlsx.outputPath));
  assert.ok(wb.SheetNames.length >= 1);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].Quarter, 'Q1-2026');
  assert.equal(rows[0].Region, 'EU-Central');
  assert.equal(Number(rows[0].Conversions), 482100);

  // 6. Slides: PPTX -> PDF (verify Slide 1 + Slide 2 titles and body preserved in PDF)
  const pptx = await getOrCreateSampleFile('pptx');
  assert.ok(pptx);
  const pptxPdf = await runRealConversion(pptx.path, tmpOut, pptx.spec.filename, 'PPTX', 'PDF');
  const pptxPdfContent = await extractPdfText(pptxPdf.outputPath);
  assert.match(pptxPdfContent, /Slide 1/);
  assert.match(pptxPdfContent, /Sample Deck/);
  assert.match(pptxPdfContent, /Slide 2/);
  assert.match(pptxPdfContent, /Architecture Highlights/);

  // 7. E-books: EPUB -> PDF (verify chapter heading & paragraph preserved in PDF)
  const epub = await getOrCreateSampleFile('epub');
  assert.ok(epub);
  const epubPdf = await runRealConversion(epub.path, tmpOut, epub.spec.filename, 'EPUB', 'PDF');
  const epubPdfContent = await extractPdfText(epubPdf.outputPath);
  assert.match(epubPdfContent, /Convert Bytes Sample Field Guide/);
  assert.match(epubPdfContent, /This real EPUB archive verifies conversion/);

  // 8. Archives: ZIP -> TAR (extract TAR and verify exact inner file tree and JSON payload)
  const zip = await getOrCreateSampleFile('zip');
  assert.ok(zip);
  const zipTar = await runRealConversion(zip.path, tmpOut, zip.spec.filename, 'ZIP', 'TAR');
  const tarExtractDir = fs.mkdtempSync(path.join(tmpOut, 'tar-verify-'));
  await tar.x({ file: zipTar.outputPath, cwd: tarExtractDir });
  assert.match(fs.readFileSync(path.join(tarExtractDir, 'README.txt'), 'utf8'), /sample archive payload/);
  const metricsJson = JSON.parse(fs.readFileSync(path.join(tarExtractDir, 'data/metrics.json'), 'utf8'));
  assert.equal(metricsJson.items, 42);

  // 9. Vector: SVG -> PNG (verify PNG aspect ratio 800:500 and real rendered graphics variance)
  const svg = await getOrCreateSampleFile('svg');
  assert.ok(svg);
  const svgPng = await runRealConversion(svg.path, tmpOut, svg.spec.filename, 'SVG', 'PNG');
  const svgPngMeta = await sharp(svgPng.outputPath).metadata();
  const svgPngStats = await sharp(svgPng.outputPath).stats();
  assert.equal(svgPngMeta.format, 'png');
  assert.ok((svgPngMeta.width || 0) >= 800);
  assert.equal(Math.round(((svgPngMeta.width || 1) / (svgPngMeta.height || 1)) * 10), 16);
  assert.ok(svgPngStats.channels[0].stdev > 10);

  // 10. CAD: DXF -> SVG (verify 5 LINE + 1 CIRCLE geometry elements and viewBox)
  const dxf = await getOrCreateSampleFile('dxf');
  assert.ok(dxf);
  const dxfSvg = await runRealConversion(dxf.path, tmpOut, dxf.spec.filename, 'DXF', 'SVG');
  const dxfSvgText = fs.readFileSync(dxfSvg.outputPath, 'utf8');
  assert.match(dxfSvgText, /<svg[^>]+viewBox=/);
  assert.equal((dxfSvgText.match(/<line /g) || []).length, 5);
  assert.equal((dxfSvgText.match(/<circle /g) || []).length, 1);

  // 11. Fonts: TTF -> WOFF (parse WOFF header, sfnt tables, and verify zlib-compressed glyph tables decompress)
  const ttf = await getOrCreateSampleFile('ttf');
  assert.ok(ttf);
  const ttfWoff = await runRealConversion(ttf.path, tmpOut, ttf.spec.filename, 'TTF', 'WOFF');
  const woffBuf = fs.readFileSync(ttfWoff.outputPath);
  assert.equal(woffBuf.subarray(0, 4).toString('ascii'), 'wOFF');
  const numTables = woffBuf.readUInt16BE(12);
  assert.ok(numTables >= 10);
  const tableTags: string[] = [];
  for (let i = 0; i < numTables; i++) {
    const entryOffset = 44 + i * 20;
    const tag = woffBuf.subarray(entryOffset, entryOffset + 4).toString('ascii');
    const offset = woffBuf.readUInt32BE(entryOffset + 4);
    const compLen = woffBuf.readUInt32BE(entryOffset + 8);
    const origLen = woffBuf.readUInt32BE(entryOffset + 12);
    const chunk = woffBuf.subarray(offset, offset + compLen);
    const rawTable = compLen < origLen ? zlib.inflateSync(chunk) : chunk;
    assert.equal(rawTable.length, origLen);
    tableTags.push(tag);
  }
  assert.ok(tableTags.includes('head'));
  assert.ok(tableTags.includes('cmap'));
  assert.ok(tableTags.includes('glyf'));
});

test('HTML webpage capture produces valid PNG, JPG, and PDF outputs', async () => {
  const htmlPath = path.join(tmpOut, 'sample-site.html');
  fs.writeFileSync(
    htmlPath,
    '<!doctype html><html><head><title>Example Capture Page</title></head><body><h1>Example Domain</h1><p>This domain is for use in illustrative examples in documents.</p></body></html>',
    'utf8'
  );

  const sharp = (await import('sharp')).default;
  const pngRes = await runRealConversion(htmlPath, tmpOut, 'sample-site.html', 'HTML', 'PNG');
  const pngMeta = await sharp(pngRes.outputPath).metadata();
  assert.equal(pngMeta.format, 'png');
  assert.equal(pngMeta.width, 1280);
  assert.equal(pngMeta.height, 800);

  const jpgRes = await runRealConversion(htmlPath, tmpOut, 'sample-site.html', 'HTML', 'JPG', { quality: 85 });
  const jpgMeta = await sharp(jpgRes.outputPath).metadata();
  assert.equal(jpgMeta.format, 'jpeg');

  const pdfRes = await runRealConversion(htmlPath, tmpOut, 'sample-site.html', 'HTML', 'PDF');
  assert.equal(fs.readFileSync(pdfRes.outputPath).subarray(0, 5).toString('ascii'), '%PDF-');
});

test('PDF optimization and mergePdfFiles produce valid multi-page PDF documents', async () => {
  const sample = await getOrCreateSampleFile('pdf');
  assert.ok(sample);

  const optRes = await runRealConversion(sample.path, tmpOut, sample.spec.filename, 'PDF', 'PDF');
  assert.equal(fs.readFileSync(optRes.outputPath).subarray(0, 5).toString('ascii'), '%PDF-');

  const mergedOut = path.join(tmpOut, 'merged-output.pdf');
  const mergedPages = await mergePdfFiles([sample.path, sample.path], mergedOut);
  assert.equal(mergedPages >= 2, true);
  assert.equal(fs.readFileSync(mergedOut).subarray(0, 5).toString('ascii'), '%PDF-');
});

test('PDF-compatible Adobe Illustrator (.ai) converts to valid PDF and PNG', async () => {
  const sample = await getOrCreateSampleFile('pdf');
  assert.ok(sample);
  const aiSamplePath = path.join(tmpOut, 'artwork.ai');
  fs.copyFileSync(sample.path, aiSamplePath);

  const pdfRes = await runRealConversion(aiSamplePath, tmpOut, 'artwork.ai', 'AI', 'PDF');
  assert.equal(fs.readFileSync(pdfRes.outputPath).subarray(0, 5).toString('ascii'), '%PDF-');

  const pngRes = await runRealConversion(aiSamplePath, tmpOut, 'artwork.ai', 'AI', 'PNG', { dpi: 150 });
  assert.ok(pngRes.sizeBytes > 1000);
  assert.equal(fs.readFileSync(pngRes.outputPath).subarray(0, 2).toString('ascii'), 'PK');
});

test('MP3 -> MP4 produces valid H.264/AAC MP4 container and MP4 -> WEBM supports CRF compression', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);
  const { FFMPEG_BIN } = await import('./converter');

  const wavSample = await getOrCreateSampleFile('wav');
  assert.ok(wavSample);
  const mp3Res = await runRealConversion(wavSample.path, tmpOut, wavSample.spec.filename, 'WAV', 'MP3', { audioBitrate: '192k' });
  const mp4Res = await runRealConversion(mp3Res.outputPath, tmpOut, mp3Res.outputFilename, 'MP3', 'MP4', { audioBitrate: '192k' });
  assert.equal(mp4Res.mimeType, 'video/mp4');
  assert.ok(mp4Res.sizeBytes > 2000);

  let mp4Probe = '';
  try {
    await execFileAsync(FFMPEG_BIN, ['-v', 'info', '-i', mp4Res.outputPath]);
  } catch (err: unknown) {
    mp4Probe = String((err as { stderr?: string }).stderr || '');
  }
  assert.match(mp4Probe, /mov,mp4/i);
  assert.match(mp4Probe, /Video: h264/i);
  assert.match(mp4Probe, /Audio: aac/i);

  const mp4Sample = await getOrCreateSampleFile('mp4');
  assert.ok(mp4Sample);
  const compressedWebm = await runRealConversion(mp4Sample.path, tmpOut, mp4Sample.spec.filename, 'MP4', 'WEBM', {
    resolution: '360p',
    crf: 28,
  });
  assert.ok(compressedWebm.sizeBytes > 1000);
});

test('PNG -> WEBP -> PNG and WEBP -> JPG preserve valid image outputs', async () => {
  const sharp = (await import('sharp')).default;
  const pngSample = await getOrCreateSampleFile('png');
  assert.ok(pngSample);

  const webpRes = await runRealConversion(pngSample.path, tmpOut, pngSample.spec.filename, 'PNG', 'WEBP', { quality: 82 });
  assert.equal((await sharp(webpRes.outputPath).metadata()).format, 'webp');

  const backToPng = await runRealConversion(webpRes.outputPath, tmpOut, webpRes.outputFilename, 'WEBP', 'PNG');
  assert.equal((await sharp(backToPng.outputPath).metadata()).format, 'png');

  const toJpg = await runRealConversion(webpRes.outputPath, tmpOut, webpRes.outputFilename, 'WEBP', 'JPG', { quality: 85 });
  assert.equal((await sharp(toJpg.outputPath).metadata()).format, 'jpeg');
});

test('Minimal/empty ODP, PPTX, and RTF never produce 0-byte MD or TXT outputs', async () => {
  const AdmZip = (await import('adm-zip')).default;

  const odpZip = new AdmZip();
  odpZip.addFile(
    'content.xml',
    Buffer.from('<office:document-content><office:body><office:presentation><draw:page/></office:presentation></office:body></office:document-content>', 'utf8')
  );
  const odpPath = path.join(tmpOut, 'minimal.odp');
  odpZip.writeZip(odpPath);
  for (const tgt of ['MD', 'TXT']) {
    const res = await runRealConversion(odpPath, tmpOut, 'minimal.odp', 'ODP', tgt);
    assert.ok(res.sizeBytes > 0, `ODP -> ${tgt} produced 0 bytes`);
  }

  const pptxZip = new AdmZip();
  pptxZip.addFile('ppt/presentation.xml', Buffer.from('<p:presentation/>', 'utf8'));
  const pptxPath = path.join(tmpOut, 'minimal.pptx');
  pptxZip.writeZip(pptxPath);
  for (const tgt of ['MD', 'TXT']) {
    const res = await runRealConversion(pptxPath, tmpOut, 'minimal.pptx', 'PPTX', tgt);
    assert.ok(res.sizeBytes > 0, `PPTX -> ${tgt} produced 0 bytes`);
  }

  const rtfPath = path.join(tmpOut, 'minimal.rtf');
  fs.writeFileSync(rtfPath, '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\fs20}', 'utf8');
  for (const tgt of ['MD', 'TXT']) {
    const res = await runRealConversion(rtfPath, tmpOut, 'minimal.rtf', 'RTF', tgt);
    assert.ok(res.sizeBytes > 0, `RTF -> ${tgt} produced 0 bytes`);
  }
});

test('Single-frame OGV converts to valid GIF and silent OGV -> MP3 returns clean missing-audio error', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);
  const { FFMPEG_BIN } = await import('./converter');

  const ogvPath = path.join(tmpOut, 'single-frame.ogv');
  await execFileAsync(FFMPEG_BIN, [
    '-y',
    '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=0.05',
    '-frames:v', '1',
    '-c:v', 'libtheora',
    ogvPath,
  ]);

  const gifRes = await runRealConversion(ogvPath, tmpOut, 'single-frame.ogv', 'OGV', 'GIF');
  assert.ok(gifRes.sizeBytes > 100);
  assert.equal(fs.readFileSync(gifRes.outputPath).subarray(0, 3).toString('ascii'), 'GIF');

  await assert.rejects(
    () => runRealConversion(ogvPath, tmpOut, 'single-frame.ogv', 'OGV', 'MP3'),
    (err: Error) => {
      assert.match(err.message, /does not contain an audio track/i);
      assert.doesNotMatch(err.message, /\/tmp\/cc-jobs/i);
      return true;
    }
  );
});

test('OTF font converts cleanly to PNG, JPG, PDF, and WOFF', async () => {
  const sysOtf = '/usr/share/fonts/opentype/unifont/unifont.otf';
  let otfInput = sysOtf;
  if (!fs.existsSync(sysOtf)) {
    const ttf = await getOrCreateSampleFile('ttf');
    assert.ok(ttf);
    otfInput = path.join(tmpOut, 'fallback.otf');
    fs.copyFileSync(ttf.path, otfInput);
  }
  for (const tgt of ['PNG', 'JPG', 'PDF', 'WOFF']) {
    const res = await runRealConversion(otfInput, tmpOut, 'test-font.otf', 'OTF', tgt);
    assert.ok(res.sizeBytes > 500, `OTF -> ${tgt} produced small/empty file`);
  }
});

test('FFmpeg trims video and audio clips cleanly using trimStart and trimEnd', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);
  const { buildFfmpegTrimInputArgs, FFMPEG_BIN } = await import('./converter');

  assert.deepEqual(buildFfmpegTrimInputArgs({ trimStart: '00:05', trimEnd: '00:15' }), ['-ss', '5', '-t', '10']);
  assert.deepEqual(buildFfmpegTrimInputArgs({ trimEnd: '00:04' }), ['-t', '4']);
  assert.deepEqual(buildFfmpegTrimInputArgs({ trimStart: '10', trimEnd: '5' }), ['-ss', '10']);

  const longMp4 = path.join(tmpOut, 'two-sec.mp4');
  await execFileAsync(FFMPEG_BIN, [
    '-y',
    '-f', 'lavfi', '-i', 'color=c=blue:s=128x128:d=2.0',
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono',
    '-t', '2.0',
    '-c:v', 'libx264', '-c:a', 'aac',
    longMp4,
  ]);

  const trimmedVid = await runRealConversion(longMp4, tmpOut, 'two-sec.mp4', 'MP4', 'MOV', {
    trimStart: '0.2',
    trimEnd: '0.7',
  });
  assert.ok(trimmedVid.sizeBytes > 500);

  let vidProbe = '';
  try {
    await execFileAsync(FFMPEG_BIN, ['-v', 'info', '-i', trimmedVid.outputPath]);
  } catch (err: unknown) {
    vidProbe = String((err as { stderr?: string }).stderr || '');
  }
  assert.match(vidProbe, /Duration:\s*00:00:00\.[456]/);

  const wavSample = await getOrCreateSampleFile('wav');
  assert.ok(wavSample);
  const trimmedAudio = await runRealConversion(wavSample.path, tmpOut, wavSample.spec.filename, 'WAV', 'MP3', {
    trimStart: '0.1',
    trimEnd: '0.4',
  });
  assert.ok(trimmedAudio.sizeBytes > 200);
});





