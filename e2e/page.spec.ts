import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

// The page itself: keyboard-only use, the three languages, and the announcements
// a screen reader user relies on while the real pipeline cuts a Batch.

/** Real JPEG Pairs, drawn in the page: two light Frames on dark film. */
async function scans(page: Page, count: number) {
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
  return Array.from({ length: count }, (_, i) => ({
    name: `roll-${i + 1}.jpg`,
    mimeType: 'image/jpeg',
    buffer: Buffer.from(pair),
  }));
}

async function tabTo(page: Page, name: RegExp): Promise<void> {
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? '');
    if (name.test(focused)) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .options({
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      },
      rules: { 'color-contrast-enhanced': { enabled: true } },
    })
    .analyze();
  expect(results.violations).toEqual([]);
}

test.describe('in English', () => {
  test.use({ locale: 'en-US' });

  test('keyboard alone reaches the drop zone and opens the file picker', async ({ page }) => {
    await page.goto('/');
    await tabTo(page, /Choose scans or a zip/);
    const dropZone = page.getByRole('button', { name: /Choose scans or a zip/ });
    await expect(dropZone).toBeFocused();

    const outline = await dropZone.evaluate((node) => getComputedStyle(node).outlineStyle);
    expect(outline).not.toBe('none');

    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    expect((await chooser).isMultiple()).toBe(true);
  });

  test('announces progress, then the summary, and focuses the download', async ({ page }) => {
    await page.goto('/');
    const status = page.getByRole('status');

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /Choose scans or a zip/ }).click();
    await (await chooser).setFiles(await scans(page, 12));

    await expect(status).toHaveText(/^\d+ of 12$/);
    const download = page.getByRole('link', { name: 'Download Bundle' });
    await expect(download).toBeFocused();
    await expect(status).toHaveText('24 frames cut from 12 scans. No files skipped.');
    await expect(download).toHaveAttribute('href', /^blob:/);
    await expect(download).toHaveAttribute('download', 'guillotina.zip');
  });

  test('the result screen is accessible in both themes', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto('/');
      await expectAccessible(page);

      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: /Choose scans or a zip/ }).click();
      await (await chooser).setFiles(await scans(page, 2));
      await expect(page.getByRole('link', { name: 'Download Bundle' })).toBeFocused();
      await expectAccessible(page);
    }
  });

  test('the switcher changes the language, lang and title', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByRole('button', { name: 'Italiano' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(page).toHaveTitle(/mezzo formato/);
    await expect(page.getByRole('button', { name: 'Italiano' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /Scegli le scansioni/ })).toBeVisible();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  });
});

test.describe('in Spanish', () => {
  test.use({ locale: 'es-ES' });

  test('picks the browser language', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page).toHaveTitle(/medio fotograma/);
    await expect(page.getByText('Tus fotos nunca salen de tu dispositivo.')).toBeVisible();
    await expectAccessible(page);
  });
});

test.describe('in an unsupported language', () => {
  test.use({ locale: 'de-DE' });

  test('falls back to English', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('never scrolls sideways', async ({ page }) => {
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
