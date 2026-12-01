import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';

// The whole pipeline in the production build (CSP in force): a Pair goes in,
// a Bundle with its Sides A and B comes out.

test('cuts an uploaded Pair into Sides A and B', async ({ page }) => {
  await page.goto('/');
  const download = page.locator('#download');
  test.skip((await download.count()) === 0, 'Needs the download link from the ui branch');

  // A landscape Pair: two light Frames on dark film, drawn in the page itself.
  const pair = await page.evaluate(async () => {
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

  await page.locator('#files').setInputFiles({ name: 'pair.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pair) });
  await expect(download).toHaveAttribute('href', /^blob:/);
  const [saved] = await Promise.all([page.waitForEvent('download'), download.click()]);

  const bundle = unzipSync(new Uint8Array(await readFile(await saved.path())));
  expect(Object.keys(bundle)).toEqual(['pair_A.jpg', 'pair_B.jpg']);
});
