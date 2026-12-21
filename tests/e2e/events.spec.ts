// M5: every analytics event fires, with only the agreed fields, against a stub counter.
import { test, expect, type Page } from '@playwright/test';
import { instrument, pointer } from './helpers';

async function stubCounter(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__counted = [];
    w.goatcounter = { count: (o: any) => w.__counted.push(o) };
    (navigator as any).requestMIDIAccess = async () => ({ outputs: new Map([['o', { id: 'o', name: 'Stub', send() {} }]]) });
  });
}
const counted = (page: Page) => page.evaluate(() => (window as any).__counted as { path: string; title: string; event: boolean }[]);
const last = async (page: Page, name: string) => {
  const c = (await counted(page)).filter((x) => x.title === name);
  return c[c.length - 1];
};

test.beforeEach(async ({ page }) => {
  await instrument(page);
  await stubCounter(page);
});

test('play, key, download, midi_on and app events', async ({ page }) => {
  await page.goto('/edo/31/');
  await page.locator('tuning-player button[data-play]').click();
  await expect.poll(async () => (await last(page, 'play'))?.path).toBe('play?page=31-edo&family=edo&button=play');
  await expect(page.locator('tuning-player button[data-compare-btn]')).toHaveCount(0); // 31 notes: no 12-note match

  await page.locator('tuning-keyboard').first().scrollIntoViewIfNeeded();
  await pointer(page, 'pointerdown', 1, 0);
  await pointer(page, 'pointerup', 1, 0);
  await pointer(page, 'pointerdown', 1, 5);
  await pointer(page, 'pointerup', 1, 5);
  const keys = (await counted(page)).filter((x) => x.title === 'key');
  expect(keys.map((k) => k.path)).toEqual(['key?page=31-edo&family=edo&input=touch']); // first key per view only

  await page.locator('[data-midi-switch]').check();
  await expect.poll(async () => (await last(page, 'midi_on'))?.path).toBe('midi_on?page=31-edo');

  await page.locator('[data-app-card] summary').click();
  await expect.poll(async () => (await last(page, 'app_click'))?.path).toBe('app_click?page=31-edo');
  await page.locator('[data-signup] input[type=email]').fill('someone@example.com');
  await page.locator('[data-signup] button[type=submit]').click();
  await expect.poll(async () => (await last(page, 'app_signup'))?.path).toBe('app_signup?page=31-edo');
  // The email address never reaches the counter.
  expect(JSON.stringify(await counted(page))).not.toContain('example.com');

  // Downloads: stop the navigation, keep the click.
  await page.route('**/files/**', (r) => r.fulfill({ body: 'x' }));
  const dl = page.locator('a[data-download="scl"]').first();
  await dl.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await dl.click();
  await expect.poll(async () => (await last(page, 'download'))?.path).toBe('download?page=31-edo&file_type=scl');
  expect((await counted(page)).every((c) => c.event === true)).toBe(true);
});

test('link_follow', async ({ page }) => {
  await page.goto('/edo/31/');
  const link = page.locator('a[data-link-type="sideways"][href^="/edo/"]').first();
  const href = await link.getAttribute('href');
  await link.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await link.click();
  await expect.poll(async () => (await last(page, 'link_follow'))?.path).toBe(`link_follow?from=31-edo&to=${href}&type=sideways`);
});

test('search sends only the query length', async ({ page }) => {
  await page.goto('/search/');
  await page.locator('input[type=search]').fill('werckmeister');
  await expect.poll(async () => (await last(page, 'search'))?.path, { timeout: 8000 }).toBe('search?length=12');
  expect(JSON.stringify(await counted(page))).not.toContain('werck');
});

test('demo plays count as play events', async ({ page }) => {
  await page.goto('/learn/cents/');
  await page.locator('chord-demo button').first().click();
  await expect.poll(async () => (await last(page, 'play'))?.path).toBe('play?page=learn/cents&family=learn&button=demo');
});

test('compare event', async ({ page }) => {
  await page.goto('/historical/werckmeister-3/');
  await page.locator('tuning-player button[data-compare-btn]').click();
  await expect.poll(async () => (await last(page, 'play'))?.path).toBe('play?page=werckmeister-3&family=historical&button=compare');
});
