import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import i18n from './i18n/plugin.mjs';

export default defineConfig({
  // i18n marks the words on the screens so they can be shown in Bahasa
  // Indonesia (i18n/plugin.mjs).
  plugins: [react({ babel: { plugins: [i18n] } })],
  server: {
    port: 5173,
    // Vite refuses requests for hostnames it does not know, so a
    // trycloudflare URL would be blocked outright. Allowing that one domain
    // lets the dev server be tunnelled for a quick look by someone else.
    // .pt-infashion.com is the VM's dev portal (dev-plm-master and any
    // future sibling), whose nginx proxies to this server.
    allowedHosts: ['.trycloudflare.com', '.pt-infashion.com'],
    // dist/ sits inside the project, so the dev server was watching its own
    // build output: every `npm run build` rewrote dist/index.html and vite
    // answered with a full page reload in whatever browser was open.
    watch: { ignored: ['**/dist/**'] },
    // In the dev container the backend is a sibling service, not localhost.
    // VITE_API_TARGET is set there; on a laptop running `npm run dev` the
    // default still points at the published port.
    proxy: {
      '/api': process.env.VITE_API_TARGET || 'http://localhost:8085',
      '/uploads': process.env.VITE_API_TARGET || 'http://localhost:8085',
    },
  },
  build: { outDir: 'dist' },
});
