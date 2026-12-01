import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';

// Guillotina is an installable app that keeps working with no network once it has
// been visited: the service worker precaches the page, the styles, the fonts and the
// cutting worker.

/** Waits until the service worker has precached the site and is active. */
async function installed(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/** A landscape Pair, two light Frames on dark film, drawn in the page itself. */
async function pair(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1200, 800);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#111';
    context.fillRect(0, 0, 1200, 800);
    context.fillStyle = '#d8c8a8';
    context.fillRect(30, 30, 560, 740);
    context.fillRect(610, 30, 560, 740);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return Buffer.from(bytes);
}

test('is installable: a manifest with a name and icons that load', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();

  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: 'Guillotina', start_url: '/', display: 'standalone' });

  const sizes = manifest.icons.map((icon: { sizes: string; purpose: string }) => `${icon.sizes} ${icon.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']));
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok(), icon.src).toBe(true);
    expect(response.headers()['content-type']).toBe('image/png');
  }
});

test('cuts a Pair with no network after one visit', async ({ page, context }) => {
  await page.goto('/');
  await installed(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Guillotina' })).toBeVisible();
  // The self-hosted fonts come from the cache too.
  expect(await page.evaluate(async () => (await document.fonts.ready).check('800 1rem Archivo'))).toBe(true);

  await page.locator('#files').setInputFiles({ name: 'pair.jpg', mimeType: 'image/jpeg', buffer: await pair(page) });
  const download = page.locator('#download');
  await expect(download).toHaveAttribute('href', /^blob:/);
  const [saved] = await Promise.all([page.waitForEvent('download'), download.click()]);

  const bundle = unzipSync(new Uint8Array(await readFile(await saved.path())));
  expect(Object.keys(bundle)).toEqual(['pair_A.jpg', 'pair_B.jpg']);
});
