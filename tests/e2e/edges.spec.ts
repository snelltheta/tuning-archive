// Pressing right at a key's edge: one press, one release. Pressed hexagons and two-row keys are
// drawn a little smaller, which must not move the edge the finger or mouse is on.
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { instrument } from './helpers';

test.beforeEach(async ({ page }) => instrument(page));

const PAGES = { piano: '/historical/werckmeister-3/', hexagons: '/edo/31/', '72 EDO': '/edo/72/', 'two-row': '/world/maqam-hijaz/' };
type P = { x: number; y: number };

/** Points just inside every edge of a spread of keys, on screen and with that key on top. */
const edgePoints = (page: Page) =>
  page.evaluate(() => {
    const kb = document.querySelector('tuning-keyboard')!;
    const keys = [...kb.querySelectorAll<SVGGElement>('.key')];
    const every = Math.max(1, Math.floor(keys.length / 5));
    const out: { step: string; x: number; y: number }[] = [];
    keys.forEach((k, n) => {
      if (n % every) return;
      const poly = k.querySelector('polygon')!;
      const m = (poly as SVGGraphicsElement).getScreenCTM()!;
      const pts = poly.getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }));
      const c = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const e = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const d = Math.hypot(c.x - e.x, c.y - e.y);
        const at = { x: e.x + ((c.x - e.x) / d) * 0.7, y: e.y + ((c.y - e.y) / d) * 0.7 };
        if (document.elementFromPoint(at.x, at.y)?.closest('.key') === k) out.push({ step: k.dataset.step!, ...at });
      });
    });
    return out;
  });

/** The web font arriving moves the page a few pixels, so wait for it before measuring. */
async function settled(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const kb = document.querySelector('tuning-keyboard')!;
    if (!kb.closest('.is-fs')) kb.scrollIntoView({ block: 'center' });
    let was = '';
    for (let same = 0; same < 5; ) {
      await new Promise((f) => requestAnimationFrame(f));
      const { x, y, width } = kb.getBoundingClientRect();
      const now = [x, y, width].join();
      same = now === was ? same + 1 : 0;
      was = now;
    }
  });
}

/** One finger, or the mouse. */
async function hand(page: Page, touch: boolean) {
  const cdp: CDPSession | null = touch ? await page.context().newCDPSession(page) : null;
  const t = (type: string, p?: P) => cdp!.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p ? [p] : [] });
  return {
    down: async (p: P) => (touch ? void (await t('touchStart', p)) : (await page.mouse.move(p.x, p.y), await page.mouse.down())),
    move: async (p: P) => (touch ? void (await t('touchMove', p)) : await page.mouse.move(p.x, p.y)),
    up: async () => (touch ? void (await t('touchEnd')) : await page.mouse.up()),
  };
}
const clear = (page: Page) => page.evaluate(() => void ((window as any).__notes = []));
const counts = (page: Page) =>
  page.evaluate(() => {
    const n = (window as any).__notes as { on: boolean }[];
    return { on: n.filter((x) => x.on).length, off: n.filter((x) => !x.on).length };
  });

const SCREENS = [
  { name: 'mouse', touch: false, use: { viewport: { width: 1280, height: 800 } } },
  { name: 'phone upright', touch: true, use: { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 } },
  { name: 'phone sideways', touch: true, use: { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 } },
];
for (const s of SCREENS)
  test.describe(`key edges, ${s.name}`, () => {
    test.use(s.use);
    for (const [shape, url] of Object.entries(PAGES))
      for (const full of [false, true])
        test(`${shape}${full ? ', full screen' : ''}: held still at an edge, a key plays once; crossing an edge changes note once`, async ({ page }) => {
          await page.goto(url);
          if (full) {
            await page.locator('[data-fs]').first().click();
            await expect(page.locator('kb-shell.is-fs')).toHaveCount(1);
            await page.waitForTimeout(300);
          }
          await settled(page);
          const h = await hand(page, s.touch);
          const pts = await edgePoints(page);
          expect(pts.length).toBeGreaterThan(8);
          const wrong: string[] = [];
          for (const p of pts) {
            await clear(page);
            await h.down(p);
            // "Still": a real finger or hand trembles by a fraction of a pixel.
            for (let i = 0; i < 6; i++) await h.move({ x: p.x + (i % 2 ? 0.3 : -0.3), y: p.y + (i % 3 ? 0.2 : -0.2) });
            await h.up();
            const c = await counts(page);
            if (c.on !== 1 || c.off !== 1) wrong.push(`step ${p.step} at ${p.x.toFixed(1)},${p.y.toFixed(1)}: ${c.on} on, ${c.off} off`);
          }
          expect(wrong).toEqual([]);

          // From the middle of one key to the middle of its neighbour, a pixel at a time, with a
          // tremble back and forth over the edge between them: each note plays once.
          // (Worked out in the drawing's own coordinates: full screen on an upright phone is turned.)
          const [a, b] = await page.evaluate(() => {
            const kb = document.querySelector('tuning-keyboard')!;
            const m = kb.querySelector<SVGGraphicsElement>('.key polygon')!.getScreenCTM()!;
            const keys = [...kb.querySelectorAll<SVGGraphicsElement>('.key:not(.black) polygon')].map((k) => {
              const r = k.getBBox();
              return { x: r.x + r.width / 2, y: r.y + r.height * (kb.classList.contains('kb-piano') ? 0.85 : 0.5) };
            });
            const a = keys[2];
            const b = keys.filter((k) => Math.abs(k.y - a.y) < 1 && k.x > a.x).sort((p, q) => p.x - q.x)[0];
            return [a, b].map((p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }));
          });
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const on = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len });
          await clear(page);
          await h.down(a);
          for (let d = 1; d <= len; d++) {
            await h.move(on(d));
            if (Math.abs(d - len / 2) < 5) await h.move(on(d - 1.6));
          }
          await h.up();
          expect(await counts(page)).toEqual({ on: 2, off: 2 });
        });
  });

test.describe('key edges near the buttons', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625 });
  for (const [shape, url] of Object.entries(PAGES))
    test(`${shape}: a finger on the top edge of the keys plays them, not the Full screen button above`, async ({ page }) => {
      await page.goto(url);
      await settled(page);
      const cdp = await page.context().newCDPSession(page);
      for (const dy of [1, 3, 5]) {
        const p = await page.evaluate((dy) => {
          const f = document.querySelector('[data-fs]')!.getBoundingClientRect();
          return { x: f.left + f.width / 2, y: document.querySelector('tuning-keyboard svg')!.getBoundingClientRect().top + dy };
        }, dy);
        await page.evaluate(() => document.addEventListener('touchstart', (e) => ((window as any).__hit = !!(e.target as Element).closest('tuning-keyboard')), { capture: true, once: true }));
        // A finger, not a point: about 15 px around its middle.
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, radiusX: 15, radiusY: 15 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        expect(await page.evaluate(() => (window as any).__hit), `${dy}px down`).toBe(true);
      }
      await expect(page.locator('kb-shell.is-fs')).toHaveCount(0);
    });
});
