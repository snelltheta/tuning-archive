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

test.describe('after full screen', () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

  test('the page is laid out as before: text not enlarged, labels on their keys, keyboard back in place', async ({ page }) => {
    await page.addInitScript(() => {
      (Element.prototype as unknown as { requestFullscreen: undefined }).requestFullscreen = undefined;
    });
    await page.goto('/edo/31/');
    await page.evaluate(() => document.querySelector('kb-shell')!.scrollIntoView({ block: 'center' }));
    const where = () => page.evaluate(() => {
      const kb = document.querySelector('tuning-keyboard')!;
      const key = kb.querySelector('.key polygon')!.getBoundingClientRect();
      const label = kb.querySelector('.key text')!.getBoundingClientRect();
      return {
        top: Math.round(document.querySelector('kb-shell')!.getBoundingClientRect().top),
        // label centre relative to its key's centre
        dx: Math.round(label.x + label.width / 2 - (key.x + key.width / 2)),
        dy: Math.round(label.y + label.height / 2 - (key.y + key.height / 2)),
      };
    });
    const before = await where();
    const shell = page.locator('kb-shell').first();
    await shell.locator('[data-fs]').click();
    await page.setViewportSize({ width: 915, height: 412 }); // turned sideways
    await page.waitForTimeout(200);
    await shell.locator('[data-fs]').click();
    await page.setViewportSize({ width: 412, height: 915 }); // upright again
    await page.waitForTimeout(600);
    const after = await where();
    expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(2);
    expect([after.dx, after.dy]).toEqual([before.dx, before.dy]);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('text-size-adjust') || getComputedStyle(document.documentElement).getPropertyValue('-webkit-text-size-adjust'))).toBe('100%');
  });
});

test.describe('closing while the phone is still turning', () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

  test('closing before the turn ends leaves the page as it was, not a screen-tall blank', async ({ page }) => {
    // Turning sideways never finishes on its own here: the test decides when.
    await page.addInitScript(() => {
      const w = window as any;
      Object.defineProperty(screen, 'orientation', { configurable: true, value: { lock: () => new Promise((res) => (w.__finishTurn = res)), unlock() {} } });
    });
    await page.goto('/edo/31/');
    const shell = page.locator('kb-shell').first();
    const h = () => shell.evaluate((e) => Math.round(e.getBoundingClientRect().height));
    const before = await h();
    await shell.locator('[data-fs]').click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await shell.locator('[data-fs]').click(); // Close, while still turning
    await page.evaluate(() => (window as any).__finishTurn?.());
    await page.waitForTimeout(400);
    await expect(shell).not.toHaveClass(/is-fs|is-pseudo/);
    expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    expect(await h()).toBe(before);
  });

  test('closing before full screen has even begun leaves no full screen behind', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = Element.prototype.requestFullscreen;
      const w = window as any;
      Element.prototype.requestFullscreen = function (this: Element, o?: FullscreenOptions) {
        return new Promise<void>((res) => (w.__goFs = () => orig.call(this, o).then(res)));
      };
    });
    await page.goto('/edo/31/');
    const shell = page.locator('kb-shell').first();
    await shell.locator('[data-fs]').click();
    await shell.locator('[data-fs]').click(); // Close before the browser answered
    await page.evaluate(() => (window as any).__goFs?.());
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await expect(shell).not.toHaveClass(/is-fs|is-pseudo/);
  });
});

test.describe('phone held sideways, not full screen', () => {
  test.use({ viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true });

  for (const path of ['/keyboard/', '/edo/31/', '/edo/31/major/', '/historical/werckmeister-3/']) {
    test(`the whole keyboard fits on screen, and Full screen covers no other control: ${path}`, async ({ page }) => {
      await page.goto(path);
      const r = await page.evaluate(() => {
        const k = document.querySelector('tuning-keyboard')!.getBoundingClientRect();
        const f = document.querySelector('[data-fs]')!.getBoundingClientRect();
        const hit = [...document.querySelectorAll('button, input, select, a')].filter((e) => {
          if (e.matches('[data-fs]') || e.closest('[data-fs]')) return false;
          const b = e.getBoundingClientRect();
          return b.width > 0 && f.left < b.right && b.left < f.right && f.top < b.bottom && b.top < f.bottom;
        });
        return { bottom: k.bottom, h: innerHeight, overlaps: hit.length };
      });
      expect(r.bottom).toBeLessThanOrEqual(r.h);
      expect(r.overlaps).toBe(0);
    });
  }
});

for (const vp of [{ width: 915, height: 412 }, { width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  test(`pressing Play moves nothing on the page (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    for (const path of ['/edo/31/', '/keyboard/', '/']) {
      await page.goto(path);
      const top = () => page.evaluate(() => Math.round(document.querySelector('tuning-keyboard')!.getBoundingClientRect().top + scrollY));
      const before = await top();
      await page.locator('tuning-player button[data-play]').click();
      await page.waitForTimeout(300);
      expect(await top(), path).toBe(before);
    }
  });
}

// Every kind of page with a keyboard, at sideways, upright and desktop sizes.
const FS_PAGES = ['/edo/31/', '/edo/31/major/', '/historical/werckmeister-3/', '/world/maqam-hijaz/', '/chords/major-triad/', '/edo/', '/keyboard/', '/compare/'];
for (const vp of [{ width: 915, height: 412 }, { width: 844, height: 390 }, { width: 740, height: 360 }, { width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  test(`Full screen can be tapped and covers nothing, on every kind of page, at ${vp.width}x${vp.height}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 1000, isMobile: vp.width < 1000 });
    const page = await ctx.newPage();
    for (const url of FS_PAGES) {
      await page.goto(url);
      const btn = page.locator('[data-fs]').first();
      await btn.scrollIntoViewIfNeeded();
      await expect(btn).toBeVisible();
      // Whatever is drawn at the button's middle is the button, and it covers no text or control.
      const r = await page.evaluate(() => {
        const b = document.querySelector('[data-fs]')!;
        const box = b.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        const hits: string[] = [];
        for (const el of document.querySelectorAll('p, h1, h2, h3, li, a, button, input, select, label')) {
          if (el === b || b.contains(el) || el.contains(b) || el.closest('kb-shell') === b.closest('kb-shell')) continue;
          for (const q of el.getClientRects()) if (q.width && q.left < box.right && q.right > box.left && q.top < box.bottom && q.bottom > box.top) hits.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}"`);
        }
        return { onTop: !!top && (top === b || b.contains(top)), hits };
      });
      expect(r, url).toEqual({ onTop: true, hits: [] });
      if (vp.width < 1000) await btn.tap();
      else await btn.click();
      await expect(page.locator('kb-shell.is-fs'), url).toHaveCount(1);
      await page.locator('kb-shell.is-fs [data-fs]').click();
      await expect(page.locator('kb-shell.is-fs')).toHaveCount(0);
      // Pressing Play still moves nothing.
      const play = page.locator('tuning-player [data-play]').first();
      if (await play.count()) {
        await play.scrollIntoViewIfNeeded();
        // Positions on the page (not the screen), so a scroll doesn't count as movement.
        const at = () => page.evaluate(() => [document.querySelector('tuning-keyboard')!.getBoundingClientRect().top + scrollY, document.querySelector('[data-fs]')!.getBoundingClientRect().top + scrollY]);
        const [k0, b0] = await at();
        await play.click();
        await page.waitForTimeout(150);
        const [k1, b1] = await at();
        expect(Math.abs(k1 - k0), url).toBeLessThan(1);
        expect(Math.abs(b1 - b0), url).toBeLessThan(1);
        await play.click();
      }
    }
    await ctx.close();
  });
}
