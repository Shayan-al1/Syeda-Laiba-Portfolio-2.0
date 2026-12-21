import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/* Link previews (WhatsApp, LinkedIn, Instagram...) need the full site address.
   Vercel supplies it at build time, custom domains included. To force one, set SITE_URL in the Vercel project. */
const host = process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '';
const site = host && (/^https?:/.test(host) ? host : `https://${host}`).replace(/\/+$/, '');

const shareTags = () => ({
  name: 'share-tags',
  transformIndexHtml: () => !site ? [] : [
    { tag: 'link', attrs: { rel: 'canonical', href: `${site}/` }, injectTo: 'head' },
    { tag: 'meta', attrs: { property: 'og:url', content: `${site}/` }, injectTo: 'head' },
    { tag: 'meta', attrs: { property: 'og:image', content: `${site}/og.jpg` }, injectTo: 'head' },
    { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
    { tag: 'meta', attrs: { property: 'og:image:height', content: '630' }, injectTo: 'head' },
  ],
});

export default defineConfig({
  base: './',
  plugins: [react(), shareTags()],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
