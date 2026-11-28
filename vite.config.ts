import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {buildRobotsTxt, buildSitemapXml} from './src/utils/seo';

function emitSeoFilesPlugin(): Plugin {
  return {
    name: 'emit-seo-files',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      const envAppUrl = process.env.APP_URL;
      const publicEnvUrl =
        envAppUrl && envAppUrl !== 'MY_APP_URL'
          ? envAppUrl.replace('://ais-dev-', '://ais-pre-')
          : '';
      const origin =
        process.env.SITE_URL ||
        publicEnvUrl ||
        'https://ais-pre-r2qt2o4fhy2enpuyxbdims-59166843414.europe-west2.run.app';
      fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(origin), 'utf8');
      fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(origin), 'utf8');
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
