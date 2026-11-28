import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import AdmZip from 'adm-zip';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';
import { FFMPEG_BIN } from './converter';

const execFileAsync = promisify(execFile);

export interface SampleSpec {
  id: string;
  filename: string;
  ext: string;
  mimeType: string;
  description: string;
}

export const SAMPLE_CATALOG: SampleSpec[] = [
  {
    id: 'txt',
    filename: 'sample-notes.txt',
    ext: 'TXT',
    mimeType: 'text/plain',
    description: 'UTF-8 plain text sample document',
  },
  {
    id: 'pdf',
    filename: 'quarterly-report.pdf',
    ext: 'PDF',
    mimeType: 'application/pdf',
    description: '2-page formatted PDF document',
  },
  {
    id: 'docx',
    filename: 'product-brief.docx',
    ext: 'DOCX',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    description: 'Formatted Microsoft Word document',
  },
  {
    id: 'png',
    filename: 'studio-badge.png',
    ext: 'PNG',
    mimeType: 'image/png',
    description: 'High-contrast PNG graphic (800x600)',
  },
  {
    id: 'svg',
    filename: 'vector-emblem.svg',
    ext: 'SVG',
    mimeType: 'image/svg+xml',
    description: 'Scalable SVG vector illustration',
  },
  {
    id: 'csv',
    filename: 'metrics-2026.csv',
    ext: 'CSV',
    mimeType: 'text/csv',
    description: 'Tabular CSV financial dataset',
  },
  {
    id: 'md',
    filename: 'architecture-notes.md',
    ext: 'MD',
    mimeType: 'text/markdown',
    description: 'Markdown technical specification',
  },
  {
    id: 'wav',
    filename: 'harmonic-chord.wav',
    ext: 'WAV',
    mimeType: 'audio/wav',
    description: '1.5s stereo PCM audio clip',
  },
  {
    id: 'mp4',
    filename: 'motion-test.mp4',
    ext: 'MP4',
    mimeType: 'video/mp4',
    description: '2s H.264 MP4 video clip',
  },
  {
    id: 'dxf',
    filename: 'bracket-schematic.dxf',
    ext: 'DXF',
    mimeType: 'application/dxf',
    description: 'ASCII CAD vector schematic',
  },
  {
    id: 'pptx',
    filename: 'product-deck.pptx',
    ext: 'PPTX',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    description: '2-slide PowerPoint presentation',
  },
  {
    id: 'epub',
    filename: 'field-guide.epub',
    ext: 'EPUB',
    mimeType: 'application/epub+zip',
    description: 'Open EPUB 2.0 e-book archive',
  },
  {
    id: 'zip',
    filename: 'project-bundle.zip',
    ext: 'ZIP',
    mimeType: 'application/zip',
    description: 'Compressed multi-file ZIP archive',
  },
  {
    id: 'ttf',
    filename: 'LiberationSans-Regular.ttf',
    ext: 'TTF',
    mimeType: 'font/ttf',
    description: 'TrueType outline font file',
  },
];

function createStereoWavBuffer(durationSec = 1.5, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(durationSec * sampleRate);
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buf.writeUInt16LE(numChannels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 12) * Math.min(1, (durationSec - t) * 8);
    const left = (Math.sin(2 * Math.PI * 440 * t) * 0.4 + Math.sin(2 * Math.PI * 554.37 * t) * 0.3) * env;
    const right = (Math.sin(2 * Math.PI * 659.25 * t) * 0.4 + Math.sin(2 * Math.PI * 440 * t) * 0.3) * env;
    const offset = 44 + i * 4;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(left * 24000))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(right * 24000))), offset + 2);
  }
  return buf;
}

export async function getOrCreateSampleFile(sampleId: string): Promise<{ path: string; spec: SampleSpec } | null> {
  const spec = SAMPLE_CATALOG.find((s) => s.id === sampleId.toLowerCase());
  if (!spec) return null;

  const dir = path.resolve('/tmp', 'cc-samples');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const targetPath = path.join(dir, spec.filename);
  if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
    return { path: targetPath, spec };
  }

  switch (spec.id) {
    case 'txt': {
      const txt = [
        'Convert Bytes — Sample Plain Text Document',
        '==================================================',
        '',
        'This UTF-8 text file verifies real server-side conversion into PDF, DOCX, HTML, Markdown, ODT, RTF, and EPUB.',
        '',
        'Key Highlights:',
        '- Isolated per-job processing workspace',
        '- Automatic source upload removal immediately after conversion',
        '- 15-minute retention purge on output artifacts',
      ].join('\n');
      fs.writeFileSync(targetPath, txt, 'utf8');
      break;
    }

    case 'pdf': {
      const pdfDoc = await PDFDocument.create();
      const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const page1 = pdfDoc.addPage([595, 842]);
      page1.drawText('Convert Bytes Sample Quarterly Report', { x: 54, y: 760, size: 20, font: bold, color: rgb(0.71, 0.19, 0.18) });
      page1.drawText('Document Conversion Verification File', { x: 54, y: 732, size: 12, font: regular, color: rgb(0.35, 0.35, 0.35) });
      const lines = [
        'Executive Summary',
        'This sample PDF was generated to test document extraction, rasterization, and format conversion.',
        'You can convert this file into DOCX, TXT, Markdown, HTML, EPUB, or high-DPI PNG/JPG images.',
        'Key Metrics: Throughput +34%, Error Rate < 0.02%, Average Job Latency 180ms.',
      ];
      lines.forEach((line, idx) => {
        page1.drawText(line, { x: 54, y: 680 - idx * 24, size: 11, font: idx === 0 ? bold : regular, color: rgb(0.12, 0.12, 0.12) });
      });

      const page2 = pdfDoc.addPage([595, 842]);
      page2.drawText('Page 2 — Technical Appendix', { x: 54, y: 760, size: 16, font: bold, color: rgb(0.12, 0.12, 0.12) });
      page2.drawText('Multi-page rendering and text extraction preserves section boundaries cleanly.', { x: 54, y: 726, size: 11, font: regular, color: rgb(0.25, 0.25, 0.25) });
      const bytes = await pdfDoc.save();
      fs.writeFileSync(targetPath, Buffer.from(bytes));
      break;
    }

    case 'docx': {
      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({ text: 'Product Architecture Brief', heading: HeadingLevel.HEADING_1 }),
              new Paragraph({
                children: [
                  new TextRun('This real Microsoft Word (.docx) document demonstrates bidirectional document conversion across PDF, HTML, Markdown, ODT, EPUB, and plain text.'),
                ],
              }),
              new Paragraph({ text: 'Core Pipeline Capabilities', heading: HeadingLevel.HEADING_2 }),
              new Paragraph({ text: '1. Isolated job execution with automatic retention cleanup.' }),
              new Paragraph({ text: '2. Per-conversion quality, resolution, and codec controls.' }),
              new Paragraph({ text: '3. Programmatic /api/v2/jobs REST orchestration.' }),
            ],
          },
        ],
      });
      const buf = await Packer.toBuffer(doc);
      fs.writeFileSync(targetPath, buf);
      break;
    }

    case 'svg': {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#222222"/>
      <stop offset="100%" stop-color="#141414"/>
    </linearGradient>
  </defs>
  <rect width="800" height="500" rx="24" fill="url(#bg)"/>
  <circle cx="400" cy="220" r="96" fill="#b5302d" opacity="0.92"/>
  <circle cx="400" cy="220" r="126" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="8 8"/>
  <path d="M368 220 L392 244 L436 196" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="400" y="388" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="30" font-weight="700">Convert Bytes Vector Test</text>
  <text x="400" y="424" text-anchor="middle" fill="#a3a3a3" font-family="sans-serif" font-size="16">800 x 500 Scalable Graphic</text>
</svg>`;
      fs.writeFileSync(targetPath, svg, 'utf8');
      break;
    }

    case 'png': {
      const svgResult = await getOrCreateSampleFile('svg');
      if (svgResult) {
        await sharp(svgResult.path, { density: 150 }).png().toFile(targetPath);
      }
      break;
    }

    case 'csv': {
      const csv = [
        'Quarter,Region,Conversions,DataProcessedGB,LatencyMs',
        'Q1-2026,EU-Central,482100,1420.5,164',
        'Q2-2026,US-East,519400,1688.2,172',
        'Q3-2026,AP-South,398750,1190.8,189',
        'Q4-2026,EU-West,548980,1842.0,158',
      ].join('\n');
      fs.writeFileSync(targetPath, csv, 'utf8');
      break;
    }

    case 'md': {
      const md = `# Convert Bytes Architecture Notes

This Markdown sample demonstrates real conversion to **PDF**, **DOCX**, **HTML**, **ODT**, and **EPUB**.

## Supported Pipelines

- **Documents**: PDF, DOCX, ODT, HTML, Markdown, RTF, TXT
- **Media**: MP4, WEBM, MKV, GIF, MP3, WAV, FLAC, OPUS
- **Images**: PNG, JPG, WEBP, AVIF, TIFF, ICO, SVG
- **Data & Archives**: XLSX, CSV, JSON, YAML, ZIP, TAR, TGZ

## Security Guarantee

All uploaded files are automatically purged after retention expiry or on immediate user deletion.
`;
      fs.writeFileSync(targetPath, md, 'utf8');
      break;
    }

    case 'wav': {
      fs.writeFileSync(targetPath, createStereoWavBuffer(1.5, 44100));
      break;
    }

    case 'mp4': {
      const wavResult = await getOrCreateSampleFile('wav');
      const args = [
        '-y',
        '-f', 'lavfi',
        '-i', 'testsrc2=size=640x360:rate=24:duration=2',
        ...(wavResult ? ['-i', wavResult.path] : []),
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'ultrafast',
        ...(wavResult ? ['-c:a', 'aac', '-shortest'] : []),
        targetPath,
      ];
      await execFileAsync(FFMPEG_BIN, args);
      break;
    }

    case 'dxf': {
      const dxf = `0
SECTION
2
ENTITIES
0
LINE
8
0
10
0
20
0
11
200
21
0
0
LINE
8
0
10
200
20
0
11
200
21
120
0
LINE
8
0
10
200
20
120
11
0
21
120
0
LINE
8
0
10
0
20
120
11
0
21
0
0
CIRCLE
8
0
10
100
20
60
40
35
0
LINE
8
0
10
0
20
0
11
200
21
120
0
ENDSEC
0
EOF
`;
      fs.writeFileSync(targetPath, dxf, 'utf8');
      break;
    }

    case 'pptx': {
      const zip = new AdmZip();
      zip.addFile(
        '[Content_Types].xml',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
          'utf8'
        )
      );
      zip.addFile(
        'ppt/slides/slide1.xml',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Convert Bytes — Sample Deck</a:t></a:r></a:p><a:p><a:r><a:t>Real Office Open XML slide extraction into PDF, DOCX, HTML, and Markdown.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
          'utf8'
        )
      );
      zip.addFile(
        'ppt/slides/slide2.xml',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Slide 2 — Architecture Highlights</a:t></a:r></a:p><a:p><a:r><a:t>Isolated job execution and automatic 15-minute artifact cleanup.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
          'utf8'
        )
      );
      zip.writeZip(targetPath);
      break;
    }

    case 'epub': {
      const zip = new AdmZip();
      zip.addFile('mimetype', Buffer.from('application/epub+zip', 'utf8'));
      zip.addFile(
        'META-INF/container.xml',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
          'utf8'
        )
      );
      zip.addFile(
        'OEBPS/content.opf',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Convert Bytes Sample Field Guide</dc:title><dc:language>en</dc:language></metadata><manifest><item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>',
          'utf8'
        )
      );
      zip.addFile(
        'OEBPS/chapter1.xhtml',
        Buffer.from(
          '<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 1</title></head><body><h1>Convert Bytes Sample Field Guide</h1><p>This real EPUB archive verifies conversion to PDF, DOCX, HTML, Markdown, FB2, and TXT.</p></body></html>',
          'utf8'
        )
      );
      zip.writeZip(targetPath);
      break;
    }

    case 'zip': {
      const zip = new AdmZip();
      zip.addFile('README.txt', Buffer.from('Convert Bytes sample archive payload.\n', 'utf8'));
      zip.addFile('data/metrics.json', Buffer.from(JSON.stringify({ status: 'ok', items: 42 }, null, 2), 'utf8'));
      zip.writeZip(targetPath);
      break;
    }

    case 'ttf': {
      const bundledTtf = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf');
      fs.copyFileSync(bundledTtf, targetPath);
      break;
    }
  }

  return { path: targetPath, spec };
}
