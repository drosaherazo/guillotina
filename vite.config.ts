/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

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

export default defineConfig({
  base: '/',
  plugins: [contentSecurityPolicy()],
  worker: { format: 'es' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
