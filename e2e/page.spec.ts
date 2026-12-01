import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

// The page itself: keyboard-only use, the four languages, and the announcements
// a screen reader user relies on while a real Batch is cut.

type Upload = { name: string; mimeType: string; buffer: Buffer };

/** A Batch with one Pair (two Frames), one file that is not an image and one broken JPEG. */
async function batch(page: Page): Promise<Upload[]> {
  const pair = await page.evaluate(async () => {
    // A landscape Pair: two grey Frames on black film, with a Gap between them.
    const canvas = new OffscreenCanvas(600, 400);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#000';
    context.fillRect(0, 0, 600, 400);
    context.fillStyle = '#9a8f80';
    context.fillRect(20, 20, 270, 360);
    context.fillRect(310, 20, 270, 360);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
    return Array.from(bytes);
  });
  return [
    { name: 'pair.png', mimeType: 'image/png', buffer: Buffer.from(pair) },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a scan') },
    { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(28).fill(0)]) },
  ];
}

async function cut(page: Page, files: Upload[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Choose scans or a zip/ }).click();
  await (await chooser).setFiles(files);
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
    // Listen first: turning on file chooser interception is asynchronous, and a bare
    // key press can otherwise open the native dialog before Playwright is watching.
    const chooser = page.waitForEvent('filechooser');
    await page.goto('/');
    await tabTo(page, /Choose scans or a zip/);
    const dropZone = page.getByRole('button', { name: /Choose scans or a zip/ });
    await expect(dropZone).toBeFocused();

    const outline = await dropZone.evaluate((node) => getComputedStyle(node).outlineStyle);
    expect(outline).not.toBe('none');

    await page.keyboard.press('Enter');
    expect((await chooser).isMultiple()).toBe(true);
  });

  test('announces progress, then the summary, and focuses the download', async ({ page }) => {
    // Progress can be faster than polling, so keep every announcement the live region makes.
    await page.addInitScript(() => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      document.addEventListener('DOMContentLoaded', () => {
        const status = document.querySelector('[role="status"]')!;
        new MutationObserver(() => heard.push(status.textContent ?? '')).observe(status, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
    });
    await page.goto('/');
    await cut(page, await batch(page));

    const download = page.getByRole('link', { name: 'Download Bundle' });
    await expect(download).toBeFocused();
    await expect(page.getByRole('status')).toHaveText('2 frames cut from 1 scan. 2 files skipped.');
    const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard);
    expect(heard).toContain('2 of 2');
    await expect(download).toHaveAttribute('href', /^blob:/);
    await expect(download).toHaveAttribute('download', 'guillotina.zip');
  });

  test('lists each Skipped file with its reason', async ({ page }) => {
    await page.goto('/');
    await cut(page, await batch(page));

    const skipped = page.locator('#skipped-list').getByRole('listitem');
    await expect(skipped).toHaveText([
      'notes.txtNot a JPEG, PNG, WebP or zip file.',
      'broken.jpgThe image could not be read; it may be damaged.',
    ]);

    await page.getByRole('button', { name: 'Español' }).click();
    await expect(skipped.first()).toHaveText('notes.txtNo es un archivo JPEG, PNG, WebP ni zip.');
  });

  test('the result screen is accessible in both themes', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto('/');
      await expectAccessible(page);

      await cut(page, await batch(page));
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

test.describe('in Portuguese', () => {
  test.use({ locale: 'pt-BR' });

  test('picks the browser language', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
    await expect(page).toHaveTitle(/meio quadro/);
    await expect(page.getByText('Suas fotos nunca saem do seu dispositivo.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Português' })).toHaveAttribute('aria-pressed', 'true');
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
