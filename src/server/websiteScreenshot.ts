import fs from 'node:fs';
import path from 'node:path';
import chromium from '@sparticuz/chromium';
import puppeteer, { type Page } from 'puppeteer-core';
import sharp from 'sharp';
import type { ConversionOptions } from '../utils/conversionLogic';
import { replaceFileExtension } from '../utils/conversionLogic';
import { resolvesToPublicAddress } from './urlSafety';

export interface WebsiteScreenshotResult {
  outputPath: string;
  outputFilename: string;
  mimeType: string;
  engineUsed: string;
  durationMs: number;
  sizeBytes: number;
}

const SCREENSHOT_FORMATS = new Set(['PNG', 'JPG', 'JPEG', 'WEBP', 'PDF']);
const MAX_PAGE_HEIGHT = 14_000;
const VIEWPORTS = {
  desktop: { width: 1365, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
} as const;

async function addRequestGuard(page: Page): Promise<void> {
  await page.setRequestInterception(true);
  const hostChecks = new Map<string, Promise<boolean>>();

  page.on('request', (request) => {
    const rawUrl = request.url();
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      void request.abort('blockedbyclient').catch(() => {});
      return;
    }

    // Allow in-document data and blob resources while restricting every network
    // request, including script initiated fetches, frames and redirects.
    if (parsed.protocol === 'data:' || parsed.protocol === 'blob:' || parsed.protocol === 'about:') {
      void request.continue().catch(() => {});
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      void request.abort('blockedbyclient').catch(() => {});
      return;
    }

    let check = hostChecks.get(parsed.hostname);
    if (!check) {
      check = resolvesToPublicAddress(parsed.hostname);
      hostChecks.set(parsed.hostname, check);
    }
    void check.then((publicHost) => {
      if (publicHost) return request.continue();
      return request.abort('blockedbyclient');
    }).catch(() => request.abort('blockedbyclient')).catch(() => {});
  });
}

async function preparePage(page: Page, targetUrl: string, options: ConversionOptions): Promise<void> {
  const viewport = VIEWPORTS[options.captureDevice || 'desktop'];
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  await page.setDefaultNavigationTimeout(25_000);
  await page.setDefaultTimeout(10_000);
  await page.emulateMediaType('screen');
  await page.setCacheEnabled(false);
  await addRequestGuard(page);

  const response = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25_000 });
  if (!response) throw new Error('The website did not return a page to capture.');
  if (response.status() >= 400) {
    throw new Error(`The website returned HTTP ${response.status()} and could not be captured.`);
  }

  // Give client-side apps time to hydrate and fonts/images to finish loading.
  await page.waitForFunction(() => document.readyState === 'complete').catch(() => {});
  await page.evaluate(async () => {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 2500))]);
    }
    const images = Array.from(document.images);
    await Promise.race([
      Promise.all(images.map((image) => image.decode().catch(() => {}))),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);
  });
  if (options.captureWaitMs) await new Promise((resolve) => setTimeout(resolve, options.captureWaitMs));

  // Scroll through a reasonable full-page height to trigger lazy-loaded images.
  await page.evaluate(async (maxHeight) => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    let previousHeight = 0;
    for (let y = 0; y < maxHeight; y += 800) {
      window.scrollTo(0, y);
      await wait(120);
      const currentHeight = document.documentElement.scrollHeight;
      if (currentHeight === previousHeight && y >= currentHeight) break;
      previousHeight = currentHeight;
      if (y >= Math.min(currentHeight, maxHeight)) break;
    }
    window.scrollTo(0, 0);
  }, MAX_PAGE_HEIGHT);
}

export async function captureWebsiteToFile(
  targetUrl: string,
  outputDir: string,
  originalName: string,
  toExtInput: string,
  options: ConversionOptions = {}
): Promise<WebsiteScreenshotResult> {
  const start = Date.now();
  const toExt = toExtInput.trim().toUpperCase();
  if (!SCREENSHOT_FORMATS.has(toExt)) {
    throw new Error(`Website capture does not support ${toExt} output.`);
  }

  const url = new URL(targetUrl);
  if (!['http:', 'https:'].includes(url.protocol) || !await resolvesToPublicAddress(url.hostname)) {
    throw new Error('Only public HTTP/HTTPS webpages can be captured.');
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const outputFilename = replaceFileExtension(originalName, toExt);
  const outputPath = path.join(outputDir, outputFilename);
  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;

  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: { ...VIEWPORTS[options.captureDevice || 'desktop'], deviceScaleFactor: 1 },
      executablePath: await chromium.executablePath(),
      headless: true,
    });
    const page = await browser.newPage();
    await preparePage(page, url.toString(), options);

    let mimeType = 'application/pdf';
    if (toExt === 'PDF') {
      const pageSize = options.pageSize || 'A4';
      const pdfBuffer = await page.pdf({
        format: pageSize,
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' },
      });
      fs.writeFileSync(outputPath, Buffer.from(pdfBuffer));
    } else {
      const pageSize = await page.evaluate((captureMode) => ({
        width: window.innerWidth,
        height: captureMode === 'full-page' ? Math.max(document.documentElement.scrollHeight, window.innerHeight) : window.innerHeight,
      }), options.captureMode || 'full-page');
      const captureHeight = Math.min(pageSize.height, MAX_PAGE_HEIGHT);
      const rawScreenshot = Buffer.from(await page.screenshot({
        type: 'png',
        clip: { x: 0, y: 0, width: pageSize.width, height: captureHeight },
        fullPage: false,
        captureBeyondViewport: true,
      }));

      let image = sharp(rawScreenshot);
      if (options.rotate) image = image.rotate(options.rotate);
      if (options.grayscale) image = image.grayscale();
      if (options.width || options.height) {
        image = image.resize({
          width: options.width,
          height: options.height,
          fit: 'inside',
          withoutEnlargement: true,
        });
      }
      if (toExt === 'JPG' || toExt === 'JPEG') {
        const encoded = await image.flatten({ background: '#ffffff' }).jpeg({ quality: options.quality || 90 }).toBuffer();
        fs.writeFileSync(outputPath, encoded);
        mimeType = 'image/jpeg';
      } else if (toExt === 'WEBP') {
        const encoded = await image.webp({ quality: options.quality || 90 }).toBuffer();
        fs.writeFileSync(outputPath, encoded);
        mimeType = 'image/webp';
      } else {
        const encoded = await image.png().toBuffer();
        fs.writeFileSync(outputPath, encoded);
        mimeType = 'image/png';
      }
    }

    const sizeBytes = fs.statSync(outputPath).size;
    if (sizeBytes <= 0) throw new Error('The browser returned an empty screenshot.');
    return {
      outputPath,
      outputFilename,
      mimeType,
      engineUsed: `Chromium Website Capture (${toExt})`,
      durationMs: Date.now() - start,
      sizeBytes,
    };
  } catch (error) {
    fs.rmSync(outputPath, { force: true });
    throw error;
  } finally {
    await browser?.close().catch(() => {});
  }
}
