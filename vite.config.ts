import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildRssFeedXml,
  buildSitemapIndexXml,
  buildSitemapXml,
  buildWebManifest,
  injectSeoIntoHtml,
  resolveAppRoute,
  resolveSiteOrigin,
} from './src/utils/seo';

function emitSeoFilesPlugin(): Plugin {
  return {
    name: 'emit-seo-files',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      const origin = resolveSiteOrigin(process.env.SITE_URL || process.env.APP_URL);
      const distIndexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(distIndexPath)) {
        const rawBuiltHtml = fs.readFileSync(distIndexPath, 'utf8');
        fs.writeFileSync(path.join(distDir, '_ssr_template.html'), rawBuiltHtml, 'utf8');
        const preRenderedHome = injectSeoIntoHtml(rawBuiltHtml, resolveAppRoute('/'), origin, process.env.VERCEL_ENV === 'preview');
        fs.writeFileSync(distIndexPath, preRenderedHome, 'utf8');
      }
      fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(origin), 'utf8');
      const sitemapIndexXml = buildSitemapIndexXml(origin);
      fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapIndexXml, 'utf8');
      fs.writeFileSync(path.join(distDir, 'sitemap_index.xml'), sitemapIndexXml, 'utf8');
      for (const segment of ['core', 'pairs', 'blog'] as const) {
        fs.writeFileSync(
          path.join(distDir, `sitemap-${segment}.xml`),
          buildSitemapXml(origin, { includeLastmod: false, segment }),
          'utf8'
        );
      }
      fs.writeFileSync(path.join(distDir, 'llms.txt'), buildLlmsTxt(origin), 'utf8');
      fs.writeFileSync(path.join(distDir, 'llms-full.txt'), buildLlmsFullTxt(origin), 'utf8');
      const rssFeedXml = buildRssFeedXml(origin);
      fs.writeFileSync(path.join(distDir, 'feed.xml'), rssFeedXml, 'utf8');
      fs.writeFileSync(path.join(distDir, 'rss.xml'), rssFeedXml, 'utf8');
      const webManifest = buildWebManifest(origin);
      fs.writeFileSync(path.join(distDir, 'manifest.webmanifest'), webManifest, 'utf8');
      fs.writeFileSync(path.join(distDir, 'site.webmanifest'), webManifest, 'utf8');
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), emitSeoFilesPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
