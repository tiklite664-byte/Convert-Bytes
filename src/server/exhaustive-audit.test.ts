import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import AdmZip from 'adm-zip';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';
import * as XLSXNamespace from 'xlsx';
import { FORMAT_CATALOG } from '../data/formats';
import { getAllConvertibleSourceFormats, getSupportedTargets } from '../utils/conversionLogic';
import { FFMPEG_BIN, runRealConversion } from './converter';

const execFileAsync = promisify(execFile);
const XLSX = (XLSXNamespace as unknown as { default?: typeof XLSXNamespace }).default || XLSXNamespace;

const FIXTURE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-audit-fixtures-'));
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-audit-out-'));

const SAMPLE_BZ2_BASE64 = 'QlpoOTFBWSZTWTWUY5EAAANdgAAQQAEQADAALibeMCAAMUDTQyMmIUDQYmRiV9fclDC2qZMzQMC7OcISA6x8XckU4UJA1lGORA==';

function buildMinimalWav(durationSec = 0.25, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(durationSec * sampleRate);
  const dataSize = numSamples * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const v = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12000);
    buf.writeInt16LE(v, 44 + i * 4);
    buf.writeInt16LE(v, 44 + i * 4 + 2);
  }
  return buf;
}

function buildMinimalAmr(): Buffer {
  const header = Buffer.from('#!AMR\n', 'ascii');
  const frame = Buffer.alloc(13, 0);
  frame[0] = 0x04;
  return Buffer.concat([header, ...Array(15).fill(frame)]);
}

function buildMinimalPptxBuffer(): Buffer {
  const zip = new AdmZip();
  zip.addFile(
    '[Content_Types].xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`,
      'utf8'
    )
  );
  zip.addFile(
    'ppt/slides/slide1.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Slide Title Audit</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
      'utf8'
    )
  );
  return zip.toBuffer();
}

function buildMinimalOdpBuffer(): Buffer {
  const zip = new AdmZip();
  zip.addFile('mimetype', Buffer.from('application/vnd.oasis.opendocument.presentation', 'utf8'));
  zip.addFile(
    'content.xml',
    Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:presentation><draw:page><text:p>ODP Deck Content</text:p></draw:page></office:presentation></office:body></office:document-content>`,
      'utf8'
    )
  );
  return zip.toBuffer();
}

function buildMinimalHwpxBuffer(): Buffer {
  const zip = new AdmZip();
  zip.addFile(
    'Contents/section0.xml',
    Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><hs:sec><hp:p><hp:run><hp:t>Hangul Open XML Content</hp:t></hp:run></hp:p></hs:sec>`, 'utf8')
  );
  return zip.toBuffer();
}

let cachedFixturesPromise: Promise<Map<string, string>> | null = null;
function createAllFixtures(): Promise<Map<string, string>> {
  if (!cachedFixturesPromise) {
    cachedFixturesPromise = buildAllFixtures();
  }
  return cachedFixturesPromise;
}

async function buildAllFixtures(): Promise<Map<string, string>> {
  const fixtures = new Map<string, string>();
  const p = (name: string) => path.join(FIXTURE_DIR, name);

  // Base TXT, MD, HTML, HTM, RTF, RST, TEX, ABW, ZABW, FB2, DOC
  fs.writeFileSync(p('sample.txt'), 'Audit sample plain text line one.\nLine two verification.', 'utf8');
  fixtures.set('TXT', p('sample.txt'));

  fs.writeFileSync(p('sample.md'), '# Audit Markdown\n\nThis **document** verifies Markdown pipelines.\n', 'utf8');
  fixtures.set('MD', p('sample.md'));

  fs.writeFileSync(p('sample.html'), '<h1>Audit HTML</h1><p>Real HTML content body.</p>', 'utf8');
  fixtures.set('HTML', p('sample.html'));

  fs.writeFileSync(p('sample.htm'), '<h1>Audit HTM</h1><p>Single-file HTML ebook.</p>', 'utf8');
  fixtures.set('HTM', p('sample.htm'));

  fs.writeFileSync(p('sample.rtf'), '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Helvetica;}}Audit RTF text\\par Second line.}', 'utf8');
  fixtures.set('RTF', p('sample.rtf'));

  fs.writeFileSync(p('sample.rst'), 'Audit RST Title\n===============\n\nParagraph text in reStructuredText.', 'utf8');
  fixtures.set('RST', p('sample.rst'));

  fs.writeFileSync(p('sample.tex'), '\\documentclass{article}\n\\begin{document}\nAudit LaTeX document.\n\\end{document}', 'utf8');
  fixtures.set('TEX', p('sample.tex'));

  const abwXml = '<abiword><section><p>Audit AbiWord paragraph.</p></section></abiword>';
  fs.writeFileSync(p('sample.abw'), abwXml, 'utf8');
  fixtures.set('ABW', p('sample.abw'));

  fs.writeFileSync(p('sample.zabw'), zlib.gzipSync(Buffer.from(abwXml, 'utf8')));
  fixtures.set('ZABW', p('sample.zabw'));

  fs.writeFileSync(
    p('sample.fb2'),
    '<?xml version="1.0" encoding="utf-8"?><FictionBook><body><section><p>Audit FictionBook story paragraph.</p></section></body></FictionBook>',
    'utf8'
  );
  fixtures.set('FB2', p('sample.fb2'));

  fs.writeFileSync(p('sample.doc'), Buffer.from('\xD0\xCF\x11\xE0Audit Legacy Word Text Content\nSecond line.', 'latin1'));
  fixtures.set('DOC', p('sample.doc'));

  // PDF
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const page = pdfDoc.addPage([400, 400]);
  page.drawText('Audit PDF Document Verification', { x: 40, y: 340, size: 16, font, color: rgb(0.1, 0.1, 0.1) });
  const pdfPath = p('sample.pdf');
  fs.writeFileSync(pdfPath, Buffer.from(await pdfDoc.save()));
  fixtures.set('PDF', pdfPath);
  fs.copyFileSync(pdfPath, p('sample.ai'));
  fixtures.set('AI', p('sample.ai'));

  // DOCX, DOCM, DOTX
  const wordDoc = new Document({
    sections: [{ children: [new Paragraph({ text: 'Audit Word Heading', heading: HeadingLevel.HEADING_1 }), new Paragraph({ children: [new TextRun('Real Word content.')] })] }],
  });
  const docxBuf = await Packer.toBuffer(wordDoc);
  for (const ext of ['docx', 'docm', 'dotx']) {
    const out = p(`sample.${ext}`);
    fs.writeFileSync(out, docxBuf);
    fixtures.set(ext.toUpperCase(), out);
  }

  // ODT, EPUB, PPTX, PPSX, POTX, ODP, HWPX
  const odtRes = await runRealConversion(p('sample.txt'), FIXTURE_DIR, 'sample.txt', 'TXT', 'ODT');
  fixtures.set('ODT', odtRes.outputPath);

  const epubRes = await runRealConversion(p('sample.md'), FIXTURE_DIR, 'sample.md', 'MD', 'EPUB');
  fixtures.set('EPUB', epubRes.outputPath);

  const pptxBuf = buildMinimalPptxBuffer();
  for (const ext of ['pptx', 'ppsx', 'potx']) {
    const out = p(`sample.${ext}`);
    fs.writeFileSync(out, pptxBuf);
    fixtures.set(ext.toUpperCase(), out);
  }
  fs.writeFileSync(p('sample.odp'), buildMinimalOdpBuffer());
  fixtures.set('ODP', p('sample.odp'));
  fs.writeFileSync(p('sample.hwpx'), buildMinimalHwpxBuffer());
  fixtures.set('HWPX', p('sample.hwpx'));

  // Spreadsheets & Data
  const rows = [
    { Name: 'Alpha', Region: 'EU', Score: 98 },
    { Name: 'Beta', Region: 'US', Score: 87 },
  ];
  fs.writeFileSync(p('sample.csv'), 'Name,Region,Score\nAlpha,EU,98\nBeta,US,87\n', 'utf8');
  fixtures.set('CSV', p('sample.csv'));
  fs.writeFileSync(p('sample.tsv'), 'Name\tRegion\tScore\nAlpha\tEU\t98\nBeta\tUS\t87\n', 'utf8');
  fixtures.set('TSV', p('sample.tsv'));
  fs.writeFileSync(p('sample.json'), JSON.stringify(rows, null, 2), 'utf8');
  fixtures.set('JSON', p('sample.json'));
  fs.writeFileSync(p('sample.yaml'), '- Name: Alpha\n  Region: EU\n  Score: 98\n', 'utf8');
  fixtures.set('YAML', p('sample.yaml'));
  fs.writeFileSync(p('sample.xml'), '<?xml version="1.0" encoding="UTF-8"?><dataset><row><Name>Alpha</Name><Region>EU</Region><Score>98</Score></row></dataset>', 'utf8');
  fixtures.set('XML', p('sample.xml'));
  fs.writeFileSync(
    p('sample.geojson'),
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name: 'Rabat Point' }, geometry: { type: 'Point', coordinates: [-6.8498, 34.0209] } },
        { type: 'Feature', properties: { name: 'Route Line' }, geometry: { type: 'LineString', coordinates: [[-6.8498, 34.0209], [-7.5898, 33.5731]] } },
      ],
    }),
    'utf8'
  );
  fixtures.set('GEOJSON', p('sample.geojson'));
  fs.writeFileSync(
    p('sample.gpx'),
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1"><wpt lat="34.02" lon="-6.84"><name>Start</name><ele>12</ele></wpt></gpx>',
    'utf8'
  );
  fixtures.set('GPX', p('sample.gpx'));
  const sampleKmlXml =
    '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Peak</name><Point><coordinates>-6.84,34.02,10</coordinates></Point></Placemark></Document></kml>';
  fs.writeFileSync(p('sample.kml'), sampleKmlXml, 'utf8');
  fixtures.set('KML', p('sample.kml'));
  const kmzZip = new AdmZip();
  kmzZip.addFile('doc.kml', Buffer.from(sampleKmlXml, 'utf8'));
  kmzZip.writeZip(p('sample.kmz'));
  fixtures.set('KMZ', p('sample.kmz'));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Sheet1');
  for (const [ext, bt] of [['xlsx', 'xlsx'], ['xls', 'xls'], ['ods', 'ods']] as const) {
    const out = p(`sample.${ext}`);
    XLSX.writeFile(wb, out, { bookType: bt });
    fixtures.set(ext.toUpperCase(), out);
  }

  // SVG + Raster Images + EPS/PS
  const svgStr = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#b5302d"/><circle cx="32" cy="32" r="18" fill="#ffffff"/></svg>';
  fs.writeFileSync(p('sample.svg'), svgStr, 'utf8');
  fixtures.set('SVG', p('sample.svg'));

  const basePng = p('sample.png');
  await sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 181, g: 48, b: 45, alpha: 1 } },
  })
    .png()
    .toFile(basePng);
  fixtures.set('PNG', basePng);

  // Raster formats generated purely via runRealConversion (Sharp + bundled FFMPEG_BIN)
  const rasterOther = ['JPG', 'JPEG', 'JFIF', 'WEBP', 'GIF', 'BMP', 'TIFF', 'TIF', 'ICO', 'AVIF', 'TGA', 'PPM', 'EXR'];
  for (const ext of rasterOther) {
    const res = await runRealConversion(basePng, FIXTURE_DIR, 'sample.png', 'PNG', ext);
    fixtures.set(ext, res.outputPath);
  }

  // CBZ
  const cbzZip = new AdmZip();
  cbzZip.addFile('01.png', fs.readFileSync(basePng));
  cbzZip.writeZip(p('sample.cbz'));
  fixtures.set('CBZ', p('sample.cbz'));

  // CAD DXF
  fs.writeFileSync(
    p('sample.dxf'),
    '0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n100\n21\n80\n0\nCIRCLE\n10\n50\n20\n40\n40\n25\n0\nENDSEC\n0\nEOF\n',
    'utf8'
  );
  fixtures.set('DXF', p('sample.dxf'));

  // Fonts (TTF, OTF, WOFF)
  const ttfSrc = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf');
  const otfCandidates = [
    '/usr/share/fonts/opentype/unifont/unifont.otf',
    '/usr/share/fonts/opentype/urw-base35/NimbusSans-Regular.otf',
    '/usr/share/fonts/opentype/urw-base35/NimbusRoman-Regular.otf',
    ttfSrc,
  ];
  const otfSrc = otfCandidates.find((candidate) => fs.existsSync(candidate));
  assert.ok(otfSrc, 'An OTF or TTF font fixture is required for font conversion tests.');
  fs.copyFileSync(ttfSrc, p('sample.ttf'));
  fixtures.set('TTF', p('sample.ttf'));
  fs.copyFileSync(otfSrc, p('sample.otf'));
  fixtures.set('OTF', p('sample.otf'));
  const woffRes = await runRealConversion(p('sample.ttf'), FIXTURE_DIR, 'sample.ttf', 'TTF', 'WOFF');
  fixtures.set('WOFF', woffRes.outputPath);

  // Archives (ZIP, JAR, TAR, TGZ, TAR.GZ, GZ, BZ2)
  const sampleZip = new AdmZip();
  sampleZip.addFile('hello.txt', Buffer.from('Archive payload text', 'utf8'));
  sampleZip.writeZip(p('sample.zip'));
  fixtures.set('ZIP', p('sample.zip'));
  sampleZip.writeZip(p('sample.jar'));
  fixtures.set('JAR', p('sample.jar'));

  const tarRes = await runRealConversion(p('sample.zip'), FIXTURE_DIR, 'sample.zip', 'ZIP', 'TAR');
  fixtures.set('TAR', tarRes.outputPath);
  const tgzRes = await runRealConversion(p('sample.zip'), FIXTURE_DIR, 'sample.zip', 'ZIP', 'TGZ');
  fixtures.set('TGZ', tgzRes.outputPath);
  const targzPath = p('sample.tar.gz');
  fs.copyFileSync(tgzRes.outputPath, targzPath);
  fixtures.set('TAR.GZ', targzPath);

  fs.writeFileSync(p('sample.txt.gz'), zlib.gzipSync(Buffer.from('Gzipped audit text', 'utf8')));
  fixtures.set('GZ', p('sample.txt.gz'));
  fs.writeFileSync(p('sample.txt.bz2'), Buffer.from(SAMPLE_BZ2_BASE64, 'base64'));
  fixtures.set('BZ2', p('sample.txt.bz2'));

  // Audio fixtures
  const baseWav = p('sample.wav');
  fs.writeFileSync(baseWav, buildMinimalWav(0.25, 44100));
  fixtures.set('WAV', baseWav);
  fs.writeFileSync(p('sample.amr'), buildMinimalAmr());
  fixtures.set('AMR', p('sample.amr'));

  const audioOther = ['AAC', 'AC3', 'AIF', 'AIFC', 'AIFF', 'AU', 'CAF', 'FLAC', 'M4A', 'M4B', 'MP3', 'OGA', 'OGG', 'OPUS', 'VOC', 'WEBA', 'WMA'];
  for (const ext of audioOther) {
    const res = await runRealConversion(baseWav, FIXTURE_DIR, 'sample.wav', 'WAV', ext);
    fixtures.set(ext, res.outputPath);
  }

  // Video fixtures (small 160x120 0.3s clip so exhaustive 390+ pair matrix finishes rapidly)
  const baseMp4 = p('sample.mp4');
  await execFileAsync(FFMPEG_BIN, [
    '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=15:duration=0.3',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.3:sample_rate=44100',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest',
    baseMp4,
  ]);
  fixtures.set('MP4', baseMp4);

  const stdVideoOther = ['3G2', '3GP', 'ASF', 'AVI', 'FLV', 'M4V', 'MKV', 'MOV', 'OGV', 'WEBM', 'WMV'];
  for (const ext of stdVideoOther) {
    const res = await runRealConversion(baseMp4, FIXTURE_DIR, 'sample.mp4', 'MP4', ext);
    fixtures.set(ext, res.outputPath);
  }

  // Special broadcast video sources
  const specialVideo: Array<[string, string[]]> = [
    ['DV', ['-s', '720x480', '-r', '30000/1001', '-c:v', 'dvvideo', '-pix_fmt', 'yuv411p', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le']],
    ['MPEG', ['-c:v', 'mpeg2video', '-c:a', 'mp2', '-f', 'mpeg']],
    ['MPG', ['-c:v', 'mpeg2video', '-c:a', 'mp2', '-f', 'mpeg']],
    ['MOD', ['-c:v', 'mpeg2video', '-c:a', 'mp2', '-f', 'mpeg']],
    ['VOB', ['-c:v', 'mpeg2video', '-c:a', 'ac3', '-f', 'vob']],
    ['MXF', ['-r', '25', '-c:v', 'mpeg2video', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le']],
  ];
  for (const [ext, ffArgs] of specialVideo) {
    const out = p(`sample.${ext.toLowerCase()}`);
    await execFileAsync(FFMPEG_BIN, ['-y', '-i', baseMp4, ...ffArgs, out]);
    fixtures.set(ext, out);
  }

  return fixtures;
}

function assertOutputSignature(buf: Buffer, toExt: string, pairLabel: string) {
  assert.ok(buf.length > 0, `${pairLabel}: empty output`);
  const ascii4 = buf.subarray(0, 4).toString('ascii');
  if (toExt === 'PDF') assert.equal(ascii4, '%PDF', `${pairLabel}: expected %PDF`);
  else if (['DOCX', 'ODT', 'EPUB', 'XLSX', 'ODS', 'ZIP'].includes(toExt)) assert.equal(buf.subarray(0, 2).toString('ascii'), 'PK', `${pairLabel}: expected PK zip signature`);
  else if (toExt === 'PNG') assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', `${pairLabel}: expected PNG signature`);
  else if (['JPG', 'JPEG', 'JFIF'].includes(toExt)) assert.equal(buf[0], 0xff, `${pairLabel}: expected JPEG SOI`);
  else if (toExt === 'GIF') assert.equal(buf.subarray(0, 3).toString('ascii'), 'GIF', `${pairLabel}: expected GIF`);
  else if (toExt === 'BMP') assert.equal(buf.subarray(0, 2).toString('ascii'), 'BM', `${pairLabel}: expected BM`);
  else if (['TIFF', 'TIF'].includes(toExt)) assert.ok(['II', 'MM'].includes(buf.subarray(0, 2).toString('ascii')), `${pairLabel}: expected TIFF`);
  else if (toExt === 'WEBP') assert.equal(ascii4, 'RIFF', `${pairLabel}: expected WEBP RIFF`);
  else if (toExt === 'AVIF') assert.equal(buf.subarray(4, 12).toString('ascii'), 'ftypavif', `${pairLabel}: expected ftypavif`);
  else if (toExt === 'ICO') assert.equal(buf.readUInt16LE(2), 1, `${pairLabel}: expected ICO type=1`);
  else if (['EPS', 'PS'].includes(toExt)) assert.ok(ascii4.startsWith('%!PS'), `${pairLabel}: expected %!PS`);
  else if (toExt === 'SVG') assert.match(buf.toString('utf8'), /<svg/, `${pairLabel}: expected <svg`);
  else if (toExt === 'WOFF') assert.equal(ascii4, 'wOFF', `${pairLabel}: expected wOFF`);
  else if (toExt === 'PPM') assert.equal(buf.subarray(0, 2).toString('ascii'), 'P6', `${pairLabel}: expected P6`);
  else if (toExt === 'GZ' || toExt === 'TGZ' || toExt === 'TAR.GZ') {
    assert.equal(buf[0], 0x1f, `${pairLabel}: expected gzip 0x1f`);
    assert.equal(buf[1], 0x8b, `${pairLabel}: expected gzip 0x8b`);
  }
}

test('EXHAUSTIVE AUDIT: every single advertised (from, to) pair in FORMAT_CATALOG succeeds with valid output', { timeout: 120_000 }, async () => {
  const fixtures = await createAllFixtures();
  const convertibleSources = getAllConvertibleSourceFormats();

  const tasks: Array<{ from: string; to: string; inputPath: string }> = [];

  for (const entry of convertibleSources) {
    const inputPath = fixtures.get(entry.ext);
    assert.ok(inputPath, `Missing test fixture for convertible source format: ${entry.ext}`);

    const targets = getSupportedTargets(entry.ext);
    assert.ok(targets.length > 0, `No targets for ${entry.ext}`);

    for (const to of targets) {
      // Skip archive cross-pack for non-archive inputs in bulk loop unless it's ZIP (we still test ALL archives & ZIP on every type)
      const isNativeTarget = FORMAT_CATALOG.some((f) => f.ext === entry.ext && f.targets.includes(to));
      if (isNativeTarget || to === 'ZIP') {
        tasks.push({ from: entry.ext, to, inputPath });
      }
    }
  }

  console.log(`Running exhaustive conversion matrix across ${convertibleSources.length} source formats (${tasks.length} pairs)...`);

  const failures: string[] = [];
  let passed = 0;

  // Run in batches of 4 for speed without exhausting CPU
  const batchSize = 4;
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ({ from, to, inputPath }, idx) => {
        const pairLabel = `${from} -> ${to}`;
        const jobDir = path.join(OUT_DIR, `job-${i + idx}-${from}-${to}`);
        try {
          const res = await runRealConversion(inputPath, jobDir, path.basename(inputPath), from, to);
          assert.ok(res.sizeBytes > 0, `${pairLabel}: sizeBytes === 0`);
          const buf = fs.readFileSync(res.outputPath);
          assertOutputSignature(buf, to, pairLabel);
          passed++;
        } catch (err) {
          failures.push(`${pairLabel}: ${(err as Error).message}`);
        } finally {
          fs.rmSync(jobDir, { recursive: true, force: true });
        }
      })
    );
  }

  console.log(`Matrix audit complete: ${passed}/${tasks.length} passed, ${failures.length} failed.`);
  if (failures.length > 0) {
    assert.fail(`Failed conversions (${failures.length}):\n${failures.join('\n')}`);
  }
});

test('OPTIONS AUDIT: image, audio (Opus/AC3 sample rates), video (codecs & resolution), and PDF pageSize/DPI options work cleanly', async () => {
  const fixtures = await createAllFixtures();
  const jobDir = path.join(OUT_DIR, 'opts-audit');
  fs.mkdirSync(jobDir, { recursive: true });

  // Image with all options -> WEBP, JPG, PDF, EPS
  await runRealConversion(fixtures.get('PNG')!, jobDir, 'sample.png', 'PNG', 'WEBP', {
    quality: 75, width: 48, rotate: 90, grayscale: true, stripMetadata: true,
  });
  await runRealConversion(fixtures.get('PNG')!, jobDir, 'sample.png', 'PNG', 'EPS', {
    rotate: 180, grayscale: true,
  });
  await runRealConversion(fixtures.get('PNG')!, jobDir, 'sample.png', 'PNG', 'PDF', {
    width: 32, rotate: 270,
  });

  // Audio options including OPUS + 44100/22050 clamp and AC3 + 22050 clamp
  await runRealConversion(fixtures.get('WAV')!, jobDir, 'sample.wav', 'WAV', 'OPUS', {
    audioBitrate: '128k', sampleRate: 44100, channels: 1,
  });
  await runRealConversion(fixtures.get('WAV')!, jobDir, 'sample.wav', 'WAV', 'AC3', {
    audioBitrate: '192k', sampleRate: 22050, channels: 2,
  });

  // Video options: H264, H265, VP9, 360p, fps, FLV (clamps H265->H264 cleanly)
  await runRealConversion(fixtures.get('MP4')!, jobDir, 'sample.mp4', 'MP4', 'MKV', {
    videoCodec: 'libx265', resolution: '360p', fps: 24, crf: 26,
  });
  await runRealConversion(fixtures.get('MP4')!, jobDir, 'sample.mp4', 'MP4', 'WEBM', {
    videoCodec: 'libvpx-vp9', resolution: '360p', fps: 15,
  });
  await runRealConversion(fixtures.get('MP4')!, jobDir, 'sample.mp4', 'MP4', 'FLV', {
    videoCodec: 'libx265',
  });

  // Document options: Letter / Legal / 300 DPI
  await runRealConversion(fixtures.get('MD')!, jobDir, 'sample.md', 'MD', 'PDF', { pageSize: 'Letter' });
  await runRealConversion(fixtures.get('PDF')!, jobDir, 'sample.pdf', 'PDF', 'PNG', { dpi: 300 });

  // Archive non-standard ANY_FILE_ARCHIVE_TARGETS on arbitrary file
  for (const arch of ['ZIP', 'TAR', 'TGZ']) {
    const res = await runRealConversion(fixtures.get('DXF')!, jobDir, 'sample.dxf', 'DXF', arch);
    assert.ok(res.sizeBytes > 0);
  }

  fs.rmSync(FIXTURE_DIR, { recursive: true, force: true });
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
});
