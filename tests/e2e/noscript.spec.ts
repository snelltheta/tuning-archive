// M3: with scripts off, text, tables, notation and links still read correctly.
import { test, expect } from '@playwright/test';

test.use({ javaScriptEnabled: false });

const PAGES = [
  { path: '/', table: false },
  { path: '/edo/31/', table: true, notation: false },
  { path: '/edo/31/major/', table: true, notation: true },
  { path: '/historical/werckmeister-3/', table: true, notation: true },
  { path: '/world/maqam-hijaz/', table: true },
  { path: '/chords/harmonic-seventh/', table: true },
  { path: '/learn/cents/', table: false },
  { path: '/edo/', table: true },
  { path: '/scales/tree/', table: false },
];

for (const p of PAGES) {
  test(`reads without scripts: ${p.path}`, async ({ page }) => {
    const res = await page.goto(p.path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
    // Real words on the page, not just controls.
    const words = (await page.locator('main').innerText()).split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
    expect(words).toBeGreaterThan(150);
    // The keyboard is drawn at build time.
    if (p.path !== '/' && p.path !== '/learn/cents/' && p.path !== '/edo/' && p.path !== '/scales/tree/')
      await expect(page.locator('tuning-keyboard svg').first()).toBeVisible();
    if (p.table) {
      const rows = page.locator('main table tbody tr');
      expect(await rows.count()).toBeGreaterThan(3);
      await expect(rows.first()).toBeVisible();
    }
    if (p.notation) await expect(page.locator('.notation svg').first()).toBeVisible();
    // Links are plain anchors that work without scripts.
    const links = page.locator('main a[href^="/"]');
    expect(await links.count()).toBeGreaterThan(5);
    // Breadcrumbs on everything except home.
    if (p.path !== '/') await expect(page.locator('nav[aria-label="Breadcrumb"] a').first()).toBeVisible();
  });
}

test('a link works without scripts', async ({ page }) => {
  await page.goto('/edo/31/');
  await page.locator('main a[href="/edo/32/"]').first().click();
  await expect(page).toHaveURL(/\/edo\/32\/$/);
  await expect(page.locator('h1')).toContainText('32');
});

test('demo fallbacks say what they do', async ({ page }) => {
  await page.goto('/learn/edo/');
  await expect(page.locator('interval-demo p').first()).toContainText('With scripts on');
});
