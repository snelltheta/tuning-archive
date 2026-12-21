import { test, expect, devices } from '@playwright/test';

// Full-screen keyboards: native full screen where the browser allows it, a window-filling
// overlay where it doesn't (iPhone Safari), and keys that still play when turned sideways.

test('full-screen button opens and closes native full screen', async ({ page }) => {
  await page.goto('/edo/31/');
  const shell = page.locator('kb-shell').first();
  await shell.locator('[data-fs]').click();
  await expect(shell).toHaveClass(/is-fs/);
  // The class is set at once; the browser enters full screen a moment later.
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.tagName)).toBe('KB-SHELL');
  await page.keyboard.press('Escape');
  await expect(shell).not.toHaveClass(/is-fs/);
  await expect(page.locator('html')).not.toHaveClass(/kb-fs-open/);
});

test.describe('phone without element full screen', () => {
  const { defaultBrowserType: _b, ...iphone } = devices['iPhone 14'];
  test.use(iphone);

  test('falls back to an overlay, turns the keys sideways and they still play', async ({ page }) => {
    await page.addInitScript(() => {
      (Element.prototype as unknown as { requestFullscreen: undefined }).requestFullscreen = undefined;
    });
    await page.goto('/edo/53/');
    const shell = page.locator('kb-shell').first();
    await shell.locator('[data-fs]').click();
    await expect(shell).toHaveClass(/is-pseudo/);
    const box = await shell.boundingBox();
    const vp = page.viewportSize()!;
    expect(box!.width).toBeCloseTo(vp.width, 0);
    expect(box!.height).toBeCloseTo(vp.height, 0);
    // Every key's centre lands on that key, so touches hit what the player sees.
    const allHit = await page.evaluate(() =>
      [...document.querySelectorAll('kb-shell.is-fs [data-freq]')].every((k) => {
        const r = k.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[data-freq]') === k;
      }),
    );
    expect(allHit).toBe(true);
    // Keys are bigger than on the page.
    const key = await shell.locator('[data-freq]').first().boundingBox();
    expect(Math.min(key!.width, key!.height)).toBeGreaterThan(44);
    await shell.locator('[data-fs]').click();
    await expect(shell).not.toHaveClass(/is-fs/);
  });
});
