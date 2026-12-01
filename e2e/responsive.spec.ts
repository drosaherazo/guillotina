import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

// The page at every size it has to work at, in both themes, before and after a Batch:
// nothing scrolls sideways, every touch target is at least 44 px, and axe passes with
// AAA contrast. Run with SCREENSHOTS=1 to refresh docs/screenshots/ for the README.

const SIZES = [
  { name: 'phone-320', width: 320, height: 640, touch: true },
  { name: 'phone-390', width: 390, height: 844, touch: true },
  { name: 'phone-landscape', width: 844, height: 390, touch: true },
  { name: 'tablet-768', width: 768, height: 1024, touch: true },
  { name: 'laptop-1280', width: 1280, height: 800, touch: false },
  { name: 'desktop-1920', width: 1920, height: 1080, touch: false },
] as const;

const SCREENSHOTS = !!process.env.SCREENSHOTS;

/** One landscape Pair: two grey Frames on black film with a Gap between them. */
async function pair(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(600, 400);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#000';
    context.fillRect(0, 0, 600, 400);
    context.fillStyle = '#9a8f80';
    context.fillRect(20, 20, 270, 360);
    context.fillRect(310, 20, 270, 360);
    return Array.from(new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()));
  });
  return Buffer.from(bytes);
}

async function cutOnePairAndOneSkippedFile(page: Page): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#drop').click();
  await (
    await chooser
  ).setFiles([
    { name: 'roll-03/pair.png', mimeType: 'image/png', buffer: await pair(page) },
    { name: 'roll-03/notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a scan') },
  ]);
  await expect(page.locator('#download')).toBeFocused();
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'page scrolls sideways').toBeLessThanOrEqual(0);

  // A heading wider than its box spills over the card edge without scrolling the page.
  const spilling = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('h1, h2, h3, .load__step, .drop__formats')]
      .filter((node) => node.offsetParent !== null && node.scrollWidth > node.clientWidth + 1)
      .map((node) => node.textContent?.trim()),
  );
  expect(spilling, 'text spills out of its box').toEqual([]);
}

async function expectTouchTargets(page: Page, selectors: string[]): Promise<void> {
  for (const selector of selectors) {
    const box = await page.locator(selector).boundingBox();
    expect(box, `${selector} is not rendered`).not.toBeNull();
    expect(box!.width, `${selector} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(44);
  }
}

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .options({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
      rules: { 'color-contrast-enhanced': { enabled: true } },
    })
    .analyze();
  expect(results.violations).toEqual([]);
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      isMobile: size.touch,
      hasTouch: size.touch,
      locale: 'en-US',
    });

    for (const colorScheme of ['light', 'dark'] as const) {
      test(`${colorScheme}: fits, is reachable by touch and accessible, before and after a Batch`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await page.goto('/');
        await page.evaluate(() => document.fonts.ready);

        await expectNoSidewaysScroll(page);
        await expectTouchTargets(page, ['#language', '#drop']);
        await expectAccessible(page);

        await cutOnePairAndOneSkippedFile(page);
        await expectNoSidewaysScroll(page);
        await expectTouchTargets(page, ['#language', '#drop', '#download']);
        await expectAccessible(page);

        if (SCREENSHOTS && (colorScheme === 'light' || ['phone-390', 'laptop-1280'].includes(size.name))) {
          // Leave no hover or focus state in the picture.
          await page.locator('#download').blur();
          if (!size.touch) await page.mouse.move(0, 0);
          await page.screenshot({
            path: `docs/screenshots/${size.name}${colorScheme === 'dark' ? '-dark' : ''}.png`,
            fullPage: true,
            animations: 'disabled',
          });
        }
      });
    }

    test('says "drop them here" only where files can be dragged', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#drop-hint')).toBeVisible({ visible: !size.touch });
    });
  });
}
