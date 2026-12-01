import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Two promises the whole project keeps: WCAG 2.2 AA with AAA text contrast,
// and no request ever leaves the site's own origin (docs/adr/0001).

test('meets WCAG 2.2 AA with AAA contrast', async ({ page }) => {
  await page.goto('/');
  // withTags() and withRules() overwrite each other, so set both through options().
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

  const ran = [...results.passes, ...results.incomplete, ...results.inapplicable].map((r) => r.id);
  expect(ran).toEqual(expect.arrayContaining(['color-contrast', 'color-contrast-enhanced', 'html-has-lang']));
});

test('requests nothing from another origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) && url.origin !== origin) {
      foreign.push(request.url());
    }
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(foreign).toEqual([]);
});

test('ships a Content-Security-Policy that blocks other origins', async ({ page }) => {
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("connect-src 'self'");
});
