import fs from 'fs';
import path from 'path';
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas';
import { resolveBlogArticleBySlug } from '../utils/blogData';
import { getFormatEntry } from '../utils/conversionLogic';

const COVER_WIDTH = 1200;
const COVER_HEIGHT = 630;
const MAX_CACHE_ENTRIES = 150;
const coverCache = new Map<string, Buffer>();

let fontsRegistered = false;

function ensureFontsRegistered() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const fontDir = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts');
  const regularPath = path.join(fontDir, 'LiberationSans-Regular.ttf');
  const boldPath = path.join(fontDir, 'LiberationSans-Bold.ttf');
  try {
    if (fs.existsSync(regularPath)) {
      GlobalFonts.registerFromPath(regularPath, 'ConvertBytesSans');
    }
    if (fs.existsSync(boldPath)) {
      GlobalFonts.registerFromPath(boldPath, 'ConvertBytesSansBold');
    }
  } catch {
    // fallback cleanly to available system sans font
  }
}

function drawRoundedRect(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: SKRSContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) {
        current = '';
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const lastIdx = maxLines - 1;
    let last = lines[lastIdx];
    while (ctx.measureText(`${last}...`).width > maxWidth && last.length > 4) {
      last = last.slice(0, -1).trimEnd();
    }
    if (words.join(' ') !== lines.join(' ')) {
      lines[lastIdx] = `${last}...`;
    }
  }
  return lines;
}

export function renderBlogCoverPng(slugRaw: string): Buffer | null {
  const slug = slugRaw.trim().toLowerCase().replace(/\.png$/i, '');
  if (!slug || slug.length > 120) return null;

  const cached = coverCache.get(slug);
  if (cached) {
    // Refresh LRU order
    coverCache.delete(slug);
    coverCache.set(slug, cached);
    return cached;
  }

  const article = resolveBlogArticleBySlug(slug);
  if (!article) return null;

  ensureFontsRegistered();
  const canvas = createCanvas(COVER_WIDTH, COVER_HEIGHT);
  const ctx = canvas.getContext('2d');

  // Deep studio matte background
  const bgGrad = ctx.createLinearGradient(0, 0, COVER_WIDTH, COVER_HEIGHT);
  bgGrad.addColorStop(0, '#181818');
  bgGrad.addColorStop(1, '#101010');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Architectural subtle grid lines matching hero aesthetic
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COVER_WIDTH; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, COVER_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= COVER_HEIGHT; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(COVER_WIDTH, y);
    ctx.stroke();
  }

  // Crimson radial studio glow on upper right
  const glow = ctx.createRadialGradient(880, 220, 40, 880, 220, 440);
  glow.addColorStop(0, 'rgba(181, 48, 45, 0.28)');
  glow.addColorStop(0.55, 'rgba(181, 48, 45, 0.08)');
  glow.addColorStop(1, 'rgba(181, 48, 45, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Outer frame border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 24, 24, COVER_WIDTH - 48, COVER_HEIGHT - 48, 20);
  ctx.stroke();

  // Top Header Row: Brand logo dot + Convert Bytes + Category label
  ctx.fillStyle = '#b5302d';
  drawRoundedRect(ctx, 64, 58, 34, 34, 8);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px ConvertBytesSansBold, sans-serif';
  ctx.fillText('CB', 69, 81);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px ConvertBytesSansBold, sans-serif';
  ctx.fillText('Convert Bytes', 112, 82);

  ctx.fillStyle = '#a3a3a3';
  ctx.font = '18px ConvertBytesSans, sans-serif';
  const catText = article.category;
  const catWidth = ctx.measureText(catText).width;
  ctx.fillText(catText, COVER_WIDTH - 64 - catWidth, 82);

  // Subtle horizontal divider below header
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 114);
  ctx.lineTo(COVER_WIDTH - 64, 114);
  ctx.stroke();

  if (article.from && article.to) {
    const fromEntry = getFormatEntry(article.from);
    const toEntry = getFormatEntry(article.to);
    const fromFullName = fromEntry?.name || article.from;
    const toFullName = toEntry?.name || article.to;
    const engineName = fromEntry?.engine || 'Open-Engine Worker';

    // FROM card
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    drawRoundedRect(ctx, 64, 148, 440, 178, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#a3a3a3';
    ctx.font = '15px ConvertBytesSans, sans-serif';
    ctx.fillText('SOURCE FORMAT', 92, 184);

    ctx.fillStyle = '#ffffff';
    const fromFontSize = article.from.length > 5 ? 46 : 62;
    ctx.font = `bold ${fromFontSize}px ConvertBytesSansBold, sans-serif`;
    ctx.fillText(article.from, 92, 254);

    ctx.fillStyle = '#d4d4d4';
    ctx.font = '18px ConvertBytesSans, sans-serif';
    const fromNameLine = wrapTextLines(ctx, fromFullName, 384, 1)[0] || fromFullName;
    ctx.fillText(fromNameLine, 92, 296);

    // Center Arrow Connector
    ctx.fillStyle = '#b5302d';
    drawRoundedRect(ctx, 540, 207, 120, 60, 30);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(576, 237);
    ctx.lineTo(622, 237);
    ctx.moveTo(608, 224);
    ctx.lineTo(622, 237);
    ctx.lineTo(608, 250);
    ctx.stroke();

    // TO card
    ctx.fillStyle = 'rgba(181, 48, 45, 0.14)';
    drawRoundedRect(ctx, 696, 148, 440, 178, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 91, 87, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#fca5a5';
    ctx.font = '15px ConvertBytesSans, sans-serif';
    ctx.fillText('TARGET FORMAT', 724, 184);

    ctx.fillStyle = '#ffffff';
    const toFontSize = article.to.length > 5 ? 46 : 62;
    ctx.font = `bold ${toFontSize}px ConvertBytesSansBold, sans-serif`;
    ctx.fillText(article.to, 724, 254);

    ctx.fillStyle = '#f5f5f5';
    ctx.font = '18px ConvertBytesSans, sans-serif';
    const toNameLine = wrapTextLines(ctx, toFullName, 384, 1)[0] || toFullName;
    ctx.fillText(toNameLine, 724, 296);

    // Article Headline below diagram
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px ConvertBytesSansBold, sans-serif';
    const headlineLines = wrapTextLines(ctx, article.title, COVER_WIDTH - 128, 2);
    headlineLines.forEach((line, idx) => {
      ctx.fillText(line, 64, 392 + idx * 46);
    });

    // Footer metadata bar
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 526);
    ctx.lineTo(COVER_WIDTH - 64, 526);
    ctx.stroke();

    ctx.fillStyle = '#a3a3a3';
    ctx.font = '18px ConvertBytesSans, sans-serif';
    ctx.fillText(
      `Format Conversion Guide  ·  Engine: ${engineName}  ·  100% Free  ·  Zero Watermarks`,
      64,
      568
    );
  } else {
    // Editorial curated article cover layout
    ctx.fillStyle = '#e05b57';
    ctx.font = 'bold 18px ConvertBytesSansBold, sans-serif';
    ctx.fillText('TECHNICAL FORMAT COMPARISON GUIDE', 64, 180);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px ConvertBytesSansBold, sans-serif';
    const headlineLines = wrapTextLines(ctx, article.title, COVER_WIDTH - 128, 3);
    headlineLines.forEach((line, idx) => {
      ctx.fillText(line, 64, 246 + idx * 58);
    });

    ctx.fillStyle = '#b3b3b3';
    ctx.font = '22px ConvertBytesSans, sans-serif';
    const summaryLines = wrapTextLines(ctx, article.summary, COVER_WIDTH - 128, 2);
    summaryLines.forEach((line, idx) => {
      ctx.fillText(line, 64, 444 + idx * 32);
    });

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 526);
    ctx.lineTo(COVER_WIDTH - 64, 526);
    ctx.stroke();

    ctx.fillStyle = '#a3a3a3';
    ctx.font = '18px ConvertBytesSans, sans-serif';
    ctx.fillText(
      `${article.readTime}  ·  ${article.date}  ·  Convert Bytes`,
      64,
      568
    );
  }

  const buffer = canvas.toBuffer('image/png');
  if (coverCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = coverCache.keys().next().value;
    if (oldestKey) coverCache.delete(oldestKey);
  }
  coverCache.set(slug, buffer);
  return buffer;
}
