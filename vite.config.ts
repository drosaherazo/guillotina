/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Photos never leave the browser (docs/adr/0001). The production page carries a
 * Content-Security-Policy that forbids every connection to another origin, so even
 * a misbehaving dependency cannot send anything out. It is added at build time only,
 * because the dev server needs inline scripts and a websocket for hot reload.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'guillotina:content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * Installable, and works offline once visited: a service worker precaches every file
 * the build emits, so the page and the cutting worker load with no network at all.
 *
 * A new version waits until every Guillotina tab is closed before taking over
 * (no skipWaiting, no clientsClaim). The cutting worker is loaded only when a Batch
 * starts, so swapping caches under an open tab would leave it asking for a file
 * the new deploy no longer has.
 *
 * Colours mirror the brand tokens in src/ui/styles.css (docs/brand.md): ink for the
 * browser bar, matching the film edge at the top of the page, and the light ground
 * for the splash screen.
 */
const progressiveWebApp = VitePWA({
  registerType: 'prompt',
  injectRegister: 'script',
  manifest: {
    id: '/',
    name: 'Guillotina',
    short_name: 'Guillotina',
    description: 'Cut half-frame film scans into single frames. Your photos never leave your device.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#0e0a1a',
    background_color: '#b3a6ff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{html,js,css,svg,png,woff2}'],
    navigateFallback: '/index.html',
    cleanupOutdatedCaches: true,
    skipWaiting: false,
    clientsClaim: false,
  },
});

export default defineConfig({
  base: '/',
  plugins: [contentSecurityPolicy(), progressiveWebApp],
  worker: { format: 'es' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
