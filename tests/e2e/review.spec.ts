import { test, expect, devices, type Page } from '@playwright/test';
import { applyDecisions, validate, type ReviewFile } from '../../worker/merge';

// The review page against a stand-in for /api/review that keeps state the way the Worker
// does (same merge code), so a reload shows what was "committed".
const { defaultBrowserType: _b, ...phone } = devices['Pixel 7'];
test.use(phone);

const KEY = 'correct horse battery staple tuning';

async function fakeStore(page: Page, file: ReviewFile = { version: 1, pages: {} }) {
  const posts: unknown[] = [];
  await page.route('**/api/review', async (route) => {
    const req = route.request();
    if (req.headers().authorization !== `Bearer ${KEY}`) return route.fulfill({ status: 401, json: { error: 'bad-key' } });
    if (req.method() === 'GET') return route.fulfill({ json: { pages: file.pages } });
    const body = req.postDataJSON();
    posts.push(body);
    const d = validate(body);
    if (typeof d === 'string') return route.fulfill({ status: 400, json: { message: d } });
    file = applyDecisions(file, d);
    return route.fulfill({ json: { pages: file.pages, saved: d.length } });
  });
  return { posts, file: () => file };
}

async function login(page: Page) {
  await page.goto('/review/');
  await page.fill('#key', KEY);
  await page.click('#login-form button[type=submit]');
  await expect(page.locator('#card h1')).toBeVisible();
}

test('the review page is noindex and not linked from the site', async ({ page }) => {
  await page.goto('/review/');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await page.goto('/');
  await expect(page.locator('a[href^="/review"]')).toHaveCount(0);
});

test('a wrong key is refused', async ({ page }) => {
  await fakeStore(page);
  await page.goto('/review/');
  await page.fill('#key', 'x'.repeat(30));
  await page.click('#login-form button[type=submit]');
  await expect(page.locator('#login-msg')).toContainText('not right');
});

test('approve and flag, save to the store, and see it all after a reload', async ({ page }) => {
  const store = await fakeStore(page);
  await login(page);
  const total = await page.locator('#count').textContent();
  expect(total).toMatch(/^0 of \d+ approved$/);
  const first = await page.locator('#card code').textContent();
  await page.click('#b-ok');
  await expect(page.locator('#toast')).toContainText('Approved');
  await expect(page.locator('#card code')).not.toHaveText(first!);
  const second = await page.locator('#card code').textContent();
  await page.click('#b-flag');
  await page.click('[data-q="Wrong number: "]');
  await page.locator('#note').pressSequentially('third is 386 not 384');
  await page.click('#flag-save');
  await expect(page.locator('#count')).toHaveText(/^1 of/);
  await expect(page.locator('#sync')).toContainText('2 waiting');
  await page.click('#menu-btn');
  await page.click('#save-now');
  await expect(page.locator('#sync')).toContainText('Saved');
  expect(store.file().pages[first!]?.status).toBe('approved');
  expect(store.file().pages[second!]).toMatchObject({ status: 'flagged', note: 'Wrong number: third is 386 not 384' });

  await page.reload();
  await expect(page.locator('#count')).toHaveText(/^1 of/);
  await page.click('[data-filter=flagged]');
  await expect(page.locator('#card code')).toHaveText(second!);
  await expect(page.locator('.mynote')).toContainText('third is 386');
});

test('an approval whose intro has since changed shows as changed, not approved', async ({ page }) => {
  await fakeStore(page, { version: 1, pages: { '31-edo': { status: 'approved', hash: '0000000000000000', at: '2026-12-01T10:00:00.000Z' } } });
  await login(page);
  await expect(page.locator('[data-filter=changed] b')).toHaveText('1');
  await page.click('[data-filter=changed]');
  await expect(page.locator('#card code')).toHaveText('31-edo');
  await expect(page.locator('.warn')).toContainText('changed after you approved it');
  await expect(page.locator('#count')).toHaveText(/^0 of/);
});

test('undo puts a page back', async ({ page }) => {
  await fakeStore(page);
  await login(page);
  const first = await page.locator('#card code').textContent();
  await page.click('#b-ok');
  await page.click('#toast button');
  await expect(page.locator('#card code')).toHaveText(first!);
  await expect(page.locator('#count')).toHaveText(/^0 of/);
});
