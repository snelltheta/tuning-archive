import { test, expect } from '@playwright/test';
import { instrument, pointer, touchDrag } from './helpers';

test.beforeEach(async ({ page }) => {
  await instrument(page);
});

test('no sound before the first tap', async ({ page }) => {
  await page.goto('/keyboard/');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__audioContexts)).toBe(0);
  await pointer(page, 'pointerdown', 1, 0);
  expect(await page.evaluate(() => (window as any).__audioContexts)).toBe(1);
  await pointer(page, 'pointerdown', 2, 10);
  expect(await page.evaluate(() => (window as any).__audioContexts)).toBe(1); // one AudioContext only
});

test('iPhone: audio session is set to playback so sound plays with the ring switch off', async ({ page }) => {
  await page.goto('/keyboard/');
  expect(await page.evaluate(() => (navigator as any).audioSession.type)).toBe('auto');
  await pointer(page, 'pointerdown', 1, 0);
  expect(await page.evaluate(() => (navigator as any).audioSession.type)).toBe('playback');
});

test('several fingers sound several notes; lifting releases', async ({ page }) => {
  await page.goto('/keyboard/');
  for (const [id, step] of [[1, 0], [2, 10], [3, 18]] as const) await pointer(page, 'pointerdown', id, step);
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(3);
  const freqs = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => Math.round(n.freq * 100) / 100));
  expect(freqs).toEqual([263.09, 329.01, 393.46]); // C4, E4, G4 in 31 EDO, from the app spec
  await pointer(page, 'pointerup', 2, 10);
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(2);
  await pointer(page, 'pointerup', 1, 0);
  await pointer(page, 'pointerup', 3, 18);
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(0);
});

test('sliding onto another key retriggers', async ({ page }) => {
  await page.goto('/keyboard/');
  await pointer(page, 'pointerdown', 1, 0);
  const box = await page.evaluate(() => {
    const r = document.querySelector('tuning-keyboard [data-step="3"] polygon')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await pointer(page, 'pointermove', 1, null, box);
  const notes = await page.evaluate(() => (window as any).__notes.map((n: any) => `${n.on ? 'on' : 'off'} ${Math.round(n.freq)}`));
  expect(notes).toEqual(['on 263', 'off 263', 'on 281']);
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(1);
});

test('ten voices at most: an eleventh finger steals the oldest', async ({ page }) => {
  await page.goto('/keyboard/');
  for (let i = 0; i < 11; i++) await pointer(page, 'pointerdown', i + 1, i * 2);
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(10);
});

test('the Play button plays the page\'s own notes, up and down', async ({ page }) => {
  await page.goto('/keyboard/');
  const want: number[] = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!));
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction((n) => (window as any).__notes.filter((x: any) => x.on).length >= n, want.length * 2 - 1, { timeout: 15000 });
  const got = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => n.freq));
  expect(got).toEqual([...want, ...want.slice(0, -1).reverse()]);
});

test('computer keys play the keyboard', async ({ page }) => {
  await page.goto('/keyboard/');
  await page.keyboard.down('z');
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(1);
  await page.keyboard.up('z');
  expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(0);
});

test('keyboard tool switches tuning', async ({ page }) => {
  await page.goto('/keyboard/?t=werckmeister-3');
  await expect(page.locator('tuning-keyboard.kb-piano')).toBeVisible();
  await pointer(page, 'pointerdown', 1, 9);
  const f = await page.evaluate(() => (window as any).__notes[0].freq);
  expect(f).toBeCloseTo(440, 1);
});

test('the last note does not ring on under the next one', async ({ page }) => {
  await page.goto('/keyboard/');
  await pointer(page, 'pointerdown', 1, 0);
  await page.waitForTimeout(100);
  await pointer(page, 'pointerup', 1, 0);
  await pointer(page, 'pointerdown', 1, 1); // next key straight away: the old tail is cut to 15 ms
  await page.waitForTimeout(150);
  const voices = await page.evaluate(() => (window as any).__taSynth.voices.map((v: any) => Math.round(v.freq)));
  expect(voices).toEqual([269]); // only the new note (one step of 31 EDO above C4) is still sounding
});

test('no compare in the Play bar; each chord in the list compares with its 12-note version', async ({ page }) => {
  await page.goto('/edo/31/');
  await expect(page.locator('tuning-player button')).toHaveCount(1); // Play only
  const btn = page.getByRole('button', { name: 'Compare Major triad in 31 EDO with 12-note' });
  const label = await btn.textContent();
  // Note how many notes are held each time one starts.
  await page.evaluate(() => {
    (window as any).__held = [];
    window.addEventListener('ta-note', (e: any) => e.detail.on && (window as any).__held.push((window as any).__taSynth.activeVoices));
  });
  await btn.click();
  await expect(btn).toHaveText('1 of 2: 31 EDO');
  await expect(btn).toHaveText('2 of 2: 12-note', { timeout: 4000 });
  await expect(btn).toHaveText(label!, { timeout: 6000 });
  const ons = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => Math.round(n.freq)));
  expect(ons).toEqual([263, 329, 393, 263, 329, 393, 263, 331, 394, 263, 331, 394]);
  // Each chord one note at a time (one held), then together (up to three held).
  expect(await page.evaluate(() => (window as any).__held)).toEqual([1, 1, 1, 1, 2, 3, 1, 1, 1, 1, 2, 3]);
});

test('every chord a tuning lists can be compared, not just the major triad', async ({ page }) => {
  await page.goto('/edo/31/');
  const rows = page.locator('li:has(button[data-play-notes][aria-label^="Play "])');
  expect(await rows.count()).toBeGreaterThan(3);
  expect(await page.locator('li button[data-compare-a]').count()).toBe(await rows.count());
  await page.goto('/edo/12/');
  await expect(page.locator('button[data-compare-a]')).toHaveCount(0); // 12 EDO is the 12-note version
});

test('scale pages compare the scale under the intervals table', async ({ page }) => {
  await page.goto('/edo/31/major/');
  const btn = page.locator('button[data-compare-mode="scale"]');
  await btn.click();
  await expect(btn).toHaveText('1 of 2: Major');
  // Playing something else puts the label back.
  await page.locator('tuning-player button[data-play]').click();
  await expect(btn).toHaveText('▶ Scale, then its nearest 12-note version');
});

test.describe('touch screens', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

  test('dragging a finger across the keys plays every key it reaches, not just the first two', async ({ page }) => {
    await page.goto('/keyboard/');
    const steps = [0, 1, 2, 3, 4, 5, 6, 7];
    await touchDrag(page, steps);
    const want = await page.evaluate((steps) => steps.map((s) => Math.round(Number(document.querySelector(`tuning-keyboard [data-step="${s}"]`)!.getAttribute('data-freq')))), steps);
    const ons: number[] = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => Math.round(n.freq)));
    // Every key the finger lands on sounds, in order (keys crossed on the way may sound too).
    let i = 0;
    for (const f of ons) if (f === want[i]) i++;
    expect(i).toBe(want.length);
    expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(0); // lifting releases
  });

  test('the first key sends input=touch', async ({ page }) => {
    await page.goto('/keyboard/');
    await touchDrag(page, [0]);
    expect(await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length)).toBe(1);
  });
});

test('pitch circle: a played key lights its dot, the view switches, and tapping a dot plays it', async ({ page }) => {
  await page.goto('/edo/31/major/');
  await pointer(page, 'pointerdown', 1, 10);
  await expect(page.locator('pitch-circle [data-pane="pitch"] .pc-note[data-step="10"]')).toHaveClass(/sounding/);
  await pointer(page, 'pointerup', 1, 10);
  await expect(page.locator('pitch-circle [data-pane="pitch"] .pc-note.sounding')).toHaveCount(0);
  await page.locator('pitch-circle [data-view="chain"]').click();
  await expect(page.locator('pitch-circle [data-pane="chain"]')).toBeVisible();
  await expect(page.locator('pitch-circle [data-pane="pitch"]')).toBeHidden();
  const freq = Number(await page.locator('pitch-circle [data-pane="chain"] .pc-note[data-step="18"]').getAttribute('data-freq'));
  await page.locator('pitch-circle [data-pane="chain"] [data-pc-start]').click(); // turn playing on, from the circle's middle
  await page.locator('pitch-circle [data-pane="chain"] .pc-note[data-step="18"] circle').click();
  await expect.poll(() => page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => n.freq).at(-1))).toBeCloseTo(freq, 1);
});

test('Play puts every note on the audio clock up front, evenly spaced, so a busy page cannot leave gaps', async ({ page }) => {
  await page.goto('/keyboard/');
  const n: number = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!).length);
  // Press Play, read the planned notes at once, then stall the page for half a second as a
  // slow phone might: the notes are already on the audio clock, so the run carries on.
  const starts: number[] = await page.evaluate(() => {
    (document.querySelector('tuning-player button[data-play]') as HTMLButtonElement).click();
    const s = (window as any).__taSynth.voices.map((v: any) => v.started);
    const end = performance.now() + 500;
    while (performance.now() < end);
    return s;
  });
  expect(starts.length).toBe(2 * n - 1);
  const step = Math.max(80, Math.min(300, 6000 / (2 * n - 1))) / 1000;
  for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeCloseTo(step, 4);
});

for (const path of ['/edo/31/', '/edo/31/major/', '/keyboard/', '/', '/edo/', '/historical/', '/historical/werckmeister-3/']) {
  test(`Play lights each note on the keyboard as it sounds: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForFunction(() => customElements.get('tuning-keyboard') && customElements.get('tuning-player'));
    const want: number[] = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!));
    await page.evaluate(() => {
      (window as any).__lit = [];
      window.addEventListener('ta-note', (e: any) => {
        if (!e.detail.on) return;
        // after the keyboard's own listener has run
        queueMicrotask(() => {
          const k = document.querySelectorAll('tuning-keyboard .key.sounding');
          (window as any).__lit.push([...k].map((x) => Number(x.getAttribute('data-freq'))));
        });
      });
    });
    await page.locator('tuning-player button[data-play]').click();
    await page.waitForFunction(() => (window as any).__lit.length >= 4);
    const lit: number[][] = await page.evaluate(() => (window as any).__lit.slice(0, 4));
    // One key lit per note, the note that is sounding.
    expect(lit.map((k) => k.length)).toEqual([1, 1, 1, 1]);
    lit.forEach(([f], i) => expect(Math.abs(1200 * Math.log2(f / want[i]))).toBeLessThan(0.5));
  });
}

test.describe('pitch circle on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('nothing plays until Play the circle is on; then a tap near a dot, not right on it, plays that note', async ({ page }) => {
    await page.goto('/edo/31/major/');
    const svg = page.locator('pitch-circle [data-pane="pitch"] svg');
    await svg.scrollIntoViewIfNeeded();
    // A point 20 drawing units inside the ring, in line with step 18's dot (a finger's miss).
    const { x, y, cx, cy, freq } = await page.evaluate(() => {
      const s = document.querySelector('pitch-circle [data-pane="pitch"] svg') as SVGSVGElement;
      const g = s.querySelector('.pc-note[data-step="18"]')!;
      const c = g.querySelector('circle')!;
      const px = Number(c.getAttribute('cx')), py = Number(c.getAttribute('cy'));
      const k = (118 - 20) / 118;
      const m = s.getScreenCTM()!;
      const p = new DOMPoint(170 + (px - 170) * k, 170 + (py - 170) * k).matrixTransform(m);
      const mid = new DOMPoint(170, 170).matrixTransform(m);
      return { x: p.x, y: p.y, cx: mid.x, cy: mid.y, freq: Number(g.getAttribute('data-freq')) };
    });
    // Before "Play the circle" is on, a tap plays nothing (so a scroll starting here scrolls).
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => (window as any).__notes.length)).toBe(0);
    await expect(page.locator('pitch-circle [data-pc-done]')).toBeHidden();
    // The button sits in the very middle of the circle.
    const btn = page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]');
    const bb = (await btn.boundingBox())!;
    expect(Math.abs(bb.x + bb.width / 2 - cx)).toBeLessThan(2);
    expect(Math.abs(bb.y + bb.height / 2 - cy)).toBeLessThan(2);
    await btn.tap();
    await expect(btn).toBeHidden(); // out of the way while playing
    await expect(page.locator('pitch-circle [data-pc-done]')).toBeVisible();
    await page.touchscreen.tap(cx, cy); // the very centre has no direction: nothing
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => (window as any).__notes.length)).toBe(0);
    await page.touchscreen.tap(x, y);
    await expect.poll(() => page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => n.freq).at(-1))).toBeCloseTo(freq, 1);
  });
});

test('very quick notes never come out louder than a held note', async ({ page }) => {
  await page.goto('/keyboard/');
  await pointer(page, 'pointerdown', 1, 0); // makes the AudioContext
  await pointer(page, 'pointerup', 1, 0);
  const peaks = await page.evaluate(async () => {
    const s = (window as any).__taSynth;
    const ctx: AudioContext = s.ctx;
    await ctx.resume();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    s.master.connect(an);
    const buf = new Float32Array(an.fftSize);
    let peak = 0;
    const watch = () => {
      an.getFloatTimeDomainData(buf);
      for (const x of buf) peak = Math.max(peak, Math.abs(x));
    };
    const id = setInterval(watch, 10);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // One held note: the normal loudness.
    s.noteOn('t-held', 263);
    await wait(300);
    s.noteOff('t-held');
    await wait(200);
    const held = peak;
    peak = 0;
    // Fast taps: each note let go straight away, and the next one pressed at once.
    for (let i = 0; i < 40; i++) {
      s.noteOn(`t-${i % 3}`, 263 * 2 ** ((i % 7) / 31));
      if (i % 2) s.noteOff(`t-${i % 3}`);
      await wait(i % 3 === 0 ? 0 : 8);
      s.noteOff(`t-${i % 3}`);
    }
    await wait(300);
    clearInterval(id);
    return { held, fast: peak };
  });
  expect(peaks.held).toBeGreaterThan(0.01); // the browser really rendered sound
  expect(peaks.fast).toBeLessThan(peaks.held * 1.6);
});

test('the first tap, while the audio engine is still starting, is not loud', async ({ page }) => {
  await page.goto('/keyboard/');
  await pointer(page, 'pointerdown', 1, 0); // makes the AudioContext
  await pointer(page, 'pointerup', 1, 0);
  const r = await page.evaluate(async () => {
    const s = (window as any).__taSynth;
    const ctx: AudioContext = s.ctx;
    const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
    await wait(300);
    // Put the engine back to how a phone has it on the first tap: not yet running.
    await ctx.suspend();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    s.master.connect(an);
    const buf = new Float32Array(an.fftSize);
    let peak = 0;
    const id = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      for (const x of buf) peak = Math.max(peak, Math.abs(x));
    }, 5);
    // A quick tap and a slide onto the next key, all before the engine is running.
    s.noteOn('t-a', 263);
    s.noteOn('t-b', 269);
    s.noteOff('t-a');
    s.noteOff('t-b');
    s.noteOn('t-c', 275);
    await ctx.resume();
    await wait(300);
    s.noteOff('t-c');
    await wait(200);
    clearInterval(id);
    return peak;
  });
  expect(r).toBeGreaterThan(0.01);
  expect(r).toBeLessThan(0.2); // a held note peaks at about 0.12
});

test.describe('no stuck notes', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

  /** Put one finger down on a key and keep it there. */
  async function fingerDown(page: any) {
    const p = await page.evaluate(() => {
      const kb = document.querySelector('tuning-keyboard')!;
      kb.scrollIntoView({ block: 'center' });
      const r = kb.querySelector('[data-step="3"] polygon')!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(1);
    return cdp;
  }
  const voices = (page: any) => page.evaluate(() => (window as any).__taSynth.activeVoices);

  test('switching away from the page lets go of a held key', async ({ page }) => {
    await page.goto('/keyboard/');
    await fingerDown(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await voices(page)).toBe(0);
  });

  test('a lift the browser never reported is let go at the next touch', async ({ page }) => {
    await page.goto('/keyboard/');
    await fingerDown(page);
    // Another finger lands somewhere else, and the browser lists no other finger as down.
    await page.evaluate(() => {
      const t = new Touch({ identifier: 99, target: document.body, clientX: 5, clientY: 5 });
      document.body.dispatchEvent(new TouchEvent('touchstart', { touches: [t], changedTouches: [t], bubbles: true }));
    });
    expect(await voices(page)).toBe(0);
  });

  test('a held key is let go when the keys are redrawn under the finger', async ({ page }) => {
    await page.goto('/keyboard/');
    await fingerDown(page);
    await page.selectOption('select', { index: 3 }).catch(async () => {
      await page.evaluate(() => (document.querySelector('tuning-keyboard')!.innerHTML = document.querySelector('tuning-keyboard')!.innerHTML));
    });
    await expect.poll(() => voices(page)).toBe(0);
  });

  test('a normal lift still releases, and a second finger is not let go by the first', async ({ page }) => {
    await page.goto('/keyboard/');
    const cdp = await fingerDown(page);
    const q = await page.evaluate(() => {
      const r = document.querySelector('tuning-keyboard [data-step="10"] polygon')!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const p = await page.evaluate(() => {
      const r = document.querySelector('tuning-keyboard [data-step="3"] polygon')!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, id: 0 }, { ...q, id: 1 }] });
    expect(await voices(page)).toBe(2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...q, id: 1 }] });
    expect(await voices(page)).toBe(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await voices(page)).toBe(0);
  });
});

test.describe('pitch circle plays like a keyboard on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

  /** Screen point on the pitch view's ring at a step's angle, `dr` drawing units off the ring. */
  async function ringPoint(page: any, step: number, dr = 0) {
    return page.evaluate(({ step, dr }: { step: number; dr: number }) => {
      const s = document.querySelector('pitch-circle [data-pane="pitch"] svg') as SVGSVGElement;
      const c = s.querySelector(`.pc-note[data-step="${step}"] circle`)!;
      const px = Number(c.getAttribute('cx')) - 170, py = Number(c.getAttribute('cy')) - 170;
      const k = (Math.hypot(px, py) + dr) / Math.hypot(px, py);
      const p = new DOMPoint(170 + px * k, 170 + py * k).matrixTransform(s.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, { step, dr });
  }
  const voices = (page: any) => page.evaluate(() => (window as any).__taSynth?.activeVoices ?? 0);
  const ons = (page: any) => page.evaluate(() => (window as any).__notes.filter((n: any) => n.on && n.key.startsWith('pc-')).map((n: any) => Math.round(n.freq)));
  const freqOf = (page: any, step: number) => page.evaluate((s: number) => Math.round(Number(document.querySelector(`pitch-circle [data-pane="pitch"] .pc-note[data-step="${s}"]`)!.getAttribute('data-freq'))), step);

  test('holding sustains, dragging moves note to note, two fingers play two notes, lifting stops', async ({ page }) => {
    await page.goto('/edo/31/major/');
    await page.locator('pitch-circle [data-pane="pitch"] svg').scrollIntoViewIfNeeded();
    await page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]').tap();
    const cdp = await page.context().newCDPSession(page);
    const a = await ringPoint(page, 0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 0 }] });
    await page.waitForTimeout(400);
    expect(await voices(page)).toBe(1); // still sounding while held
    // Drag along the ring to step 3, a little inside it: each step on the way sounds in turn.
    for (const s of [1, 2, 3]) {
      const p = await ringPoint(page, s, -10);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p, id: 0 }] });
    }
    expect(await ons(page)).toEqual([await freqOf(page, 0), await freqOf(page, 1), await freqOf(page, 2), await freqOf(page, 3)]);
    expect(await voices(page)).toBe(1);
    // A second finger on step 18.
    const b = await ringPoint(page, 18, 15);
    const a3 = await ringPoint(page, 3, -10);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a3, id: 0 }, { ...b, id: 1 }] });
    expect(await voices(page)).toBe(2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...a3, id: 0 }] });
    expect(await voices(page)).toBe(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await voices(page)).toBe(0);
  });

  /** Put a finger down at p and report whether the page kept the touch (no scrolling) and
   *  what the browser may do with touches there. */
  async function fingerAt(page: any, p: { x: number; y: number }) {
    await page.evaluate(() => {
      (window as any).__claimed = null;
      document.addEventListener('touchstart', (e) => ((window as any).__claimed = e.defaultPrevented), { once: true });
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    const r = await page.evaluate(() => ({ claimed: (window as any).__claimed, touchAction: getComputedStyle(document.querySelector('pitch-circle [data-pane="pitch"] svg')!).touchAction }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return r;
  }

  test('with Play the circle off, a finger on the ring plays nothing and leaves scrolling to the page', async ({ page }) => {
    await page.goto('/edo/31/major/');
    await page.locator('pitch-circle [data-pane="pitch"] svg').scrollIntoViewIfNeeded();
    const r = await fingerAt(page, await ringPoint(page, 10));
    expect(r).toEqual({ claimed: false, touchAction: 'auto' });
    expect(await voices(page)).toBe(0);
    expect((await ons(page)).length).toBe(0);
  });

  test('with Play the circle on, the circle keeps the finger: it plays, and the page cannot scroll from it', async ({ page }) => {
    await page.goto('/edo/31/major/');
    await page.locator('pitch-circle [data-pane="pitch"] svg').scrollIntoViewIfNeeded();
    await page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]').tap();
    await expect(page.locator('pitch-circle')).toHaveClass(/is-playing/);
    // Anywhere on the drawing counts while playing, even well inside the ring.
    const r = await fingerAt(page, await ringPoint(page, 10, -60));
    expect(r).toEqual({ claimed: true, touchAction: 'none' });
    expect((await ons(page)).length).toBe(1);
    await page.locator('pitch-circle [data-pc-done]').tap();
    await expect(page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]')).toBeVisible();
    expect((await fingerAt(page, await ringPoint(page, 10))).touchAction).toBe('auto');
  });

  test('a sounding note shows its name large in the middle', async ({ page }) => {
    await page.goto('/edo/72/');
    await page.locator('pitch-circle [data-pane="pitch"] svg').scrollIntoViewIfNeeded();
    expect(await page.locator('pitch-circle [data-pane="pitch"] .pc-tiny').count()).toBe(72); // every note named, if tiny
    await page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]').tap();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await ringPoint(page, 5)] });
    const name = await page.evaluate(() => document.querySelector('pitch-circle [data-pane="pitch"] .pc-note[data-step="5"] title')!.textContent!.split(' · ')[0]);
    await expect(page.locator('pitch-circle [data-pane="pitch"] .pc-callout')).toHaveText(name);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('pitch-circle [data-pane="pitch"] .pc-callout')).toHaveText('');
  });

  test('switching away lets go of a held note', async ({ page }) => {
    await page.goto('/edo/31/major/');
    await page.locator('pitch-circle [data-pane="pitch"] svg').scrollIntoViewIfNeeded();
    await page.locator('pitch-circle [data-pane="pitch"] [data-pc-start]').tap();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await ringPoint(page, 10)] });
    expect(await voices(page)).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await voices(page)).toBe(0);
  });
});

for (const path of ['/edo/31/', '/historical/werckmeister-3/', '/world/maqam-rast/']) {
  test(`a mouse dragged across the keys plays every key it reaches, gaps and all: ${path}`, async ({ page }) => {
    await page.goto(path);
    const steps = [0, 1, 2, 3, 4];
    const { pts, want } = await page.evaluate((steps) => {
      const kb = document.querySelector('tuning-keyboard')!;
      kb.scrollIntoView({ block: 'center' });
      const keys = steps.map((s) => kb.querySelector(`[data-step="${s}"]`)!);
      return {
        pts: keys.map((k) => { const r = k.querySelector('polygon')!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }),
        want: keys.map((k) => Math.round(Number(k.getAttribute('data-freq')))),
      };
    }, steps);
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 8 });
    await page.mouse.up();
    const ons: number[] = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => Math.round(n.freq)));
    let i = 0;
    for (const f of ons) if (f === want[i]) i++;
    expect(i).toBe(want.length); // every key reached sounded, in order
    expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(0);
  });
}

test('every note name fits inside its key, on every tuning', async ({ page }) => {
  await page.goto('/keyboard/');
  const ids: string[] = await page.evaluate(() => [...document.querySelectorAll<HTMLOptionElement>('#tuning-pick option')].map((o) => o.value));
  expect(ids.length).toBeGreaterThan(80);
  const bad: string[] = [];
  for (const id of ids) {
    await page.selectOption('#tuning-pick', id);
    await page.waitForFunction((id) => location.search === `?t=${id}`, id);
    bad.push(
      ...(await page.evaluate((id) => {
        const out: string[] = [];
        for (const g of document.querySelectorAll<SVGGElement>('#kb-host .key')) {
          const t = g.querySelector('text');
          if (!t) continue;
          const k = g.querySelector('polygon')!.getBBox();
          const b = t.getBBox();
          if (b.x < k.x - 0.5 || b.x + b.width > k.x + k.width + 0.5 || b.y < k.y - 0.5 || b.y + b.height > k.y + k.height + 0.5) out.push(`${id}: ${g.querySelector('title')?.textContent}`);
        }
        return out;
      }, id)),
    );
  }
  expect(bad).toEqual([]);
});

test('Play on the Keyboard page plays the tuning picked, and picking another stops the old one', async ({ page }) => {
  await page.goto('/keyboard/');
  const first = async () => {
    await expect.poll(() => page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length)).toBeGreaterThan(0);
    return page.evaluate(() => (window as any).__notes.find((n: any) => n.on).freq as number);
  };
  for (const id of ['maqam-hijaz', 'werckmeister-3', '19-edo']) {
    await page.selectOption('#tuning-pick', id);
    await page.waitForFunction((id) => location.search === `?t=${id}`, id);
    const want = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!)[0]);
    const rootKey = await page.evaluate(() => Number(document.querySelector('#kb-host .key[data-step="0"]')!.getAttribute('data-freq')));
    expect(Math.abs(want - rootKey)).toBeLessThan(0.02); // the Play notes are this tuning's
    await page.evaluate(() => ((window as any).__notes = []));
    await page.locator('tuning-player [data-play]').click();
    expect(Math.abs((await first()) - want)).toBeLessThan(0.02);
  }
  // Picking another tuning mid-play stops it.
  await page.selectOption('#tuning-pick', 'maqam-hijaz');
  await expect.poll(() => page.evaluate(() => (window as any).__taSynth.activeVoices + (window as any).__taSynth.timers.length)).toBe(0);
});
