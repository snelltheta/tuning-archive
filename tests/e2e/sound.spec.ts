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

test('each chord has two matching buttons: its own tuning and 12-note, each playing only its chord at once', async ({ page }) => {
  await page.goto('/edo/31/');
  await expect(page.locator('tuning-player button')).toHaveCount(1); // Play only
  const row = page.locator('li').filter({ has: page.locator('a[href="/chords/major-triad/"]') }).filter({ has: page.locator('[data-play-notes]') });
  const [own, twelve] = [row.locator('button').nth(0), row.locator('button').nth(1)];
  await expect(row.locator('button')).toHaveCount(2);
  await expect(own).toHaveAccessibleName('Play Major triad in 31 EDO');
  await expect(twelve).toHaveAccessibleName('Play Major triad in 12-note');
  // Note how many notes are held each time one starts.
  await page.evaluate(() => {
    (window as any).__held = [];
    window.addEventListener('ta-note', (e: any) => e.detail.on && (window as any).__held.push((window as any).__taSynth.activeVoices));
  });
  for (const [btn, label, want] of [[own, '▶ 31 EDO', [263, 329, 393]], [twelve, '▶ 12-note', [263, 331, 394]]] as const) {
    await page.evaluate(() => ((window as any).__notes = []) && ((window as any).__held = []));
    await expect(btn).toHaveText(label);
    const w = (await btn.boundingBox())!.width;
    await btn.click();
    await expect(btn).toHaveText('■ Stop');
    expect(Math.abs((await btn.boundingBox())!.width - w)).toBeLessThan(0.5); // nothing moves
    await expect(btn).toHaveText(label, { timeout: 4000 }); // back by itself at the end
    await page.waitForTimeout(900); // and no second chord follows
    const ons = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).map((n: any) => Math.round(n.freq)));
    expect(ons).toEqual(want);
    expect(await page.evaluate(() => (window as any).__held)).toEqual([1, 2, 3]); // all together
    // Stop partway.
    await btn.click();
    await btn.click();
    await expect(btn).toHaveText(label);
    expect(await page.evaluate(() => (window as any).__taSynth.voices.filter((v: any) => !v.releasing).length)).toBe(0);
  }
  // Pressing one while the other plays switches straight over.
  await own.click();
  await twelve.click();
  await expect(own).toHaveText('▶ 31 EDO');
  await expect(twelve).toHaveText('■ Stop');
});

test('every chord a tuning lists has the 12-note button, except on 12 EDO; long names stay short', async ({ page }) => {
  await page.goto('/edo/31/');
  const own = page.locator('li [data-play-label="play_chord"]');
  expect(await own.count()).toBeGreaterThan(3);
  expect(await page.locator('li [data-play-label="compare"]').count()).toBe(await own.count());
  await page.goto('/edo/12/');
  await expect(page.locator('[data-play-label="compare"]')).toHaveCount(0); // 12 EDO is the 12-note version
  await expect(page.locator('li [data-play-label="play_chord"]').first()).toHaveText('▶');
  await page.goto('/historical/werckmeister-3/');
  await expect(page.locator('li [data-play-label="play_chord"]').first()).toHaveText('▶ This tuning');
});

test('scale pages compare the scale under the intervals table', async ({ page }) => {
  await page.goto('/edo/31/major/');
  const btn = page.locator('[data-compare-a]');
  await btn.click();
  await expect(btn).toHaveText('■ Stop · Major');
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

for (const path of ['/keyboard/', '/edo/72/']) {
  test(`Play puts every note on the audio clock up front, evenly spaced, on just two voices: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForFunction(() => customElements.get('tuning-player'));
    const want: number[] = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!));
    // Press Play and note what goes on the clock before the page does anything else: a page
    // that then stalls, as on a slow phone, can't delay it.
    const got = await page.evaluate(() => {
      const oscs: OscillatorNode[] = [];
      const set: { p: AudioParam; v: number; t: number }[] = [];
      const make = BaseAudioContext.prototype.createOscillator;
      BaseAudioContext.prototype.createOscillator = function () {
        const o = make.call(this);
        oscs.push(o);
        return o;
      };
      const at = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function (v, t) {
        set.push({ p: this, v, t });
        return at.call(this, v, t);
      };
      (document.querySelector('tuning-player button[data-play]') as HTMLButtonElement).click();
      const pitch = new Set(oscs.filter((o) => o.type === 'triangle').map((o) => o.frequency));
      return { oscs: oscs.length, notes: set.filter((x) => pitch.has(x.p)).sort((a, b) => a.t - b.t) };
    });
    // Two oscillators to a voice. A voice per note overloaded phones on long scales.
    expect(got.oscs).toBe(4);
    const n = 2 * want.length - 1; // up and back down
    expect(got.notes.length).toBe(n);
    const step = Math.max(80, Math.min(300, 6000 / n)) / 1000;
    got.notes.forEach((x, i) => {
      expect(Math.abs(x.v - want[Math.min(i, n - 1 - i)])).toBeLessThan(0.01);
      if (i) expect(x.t - got.notes[i - 1].t).toBeCloseTo(step, 4);
    });
  });
}

for (const path of ['/edo/72/', '/edo/31/', '/world/maqam-hijaz/']) {
  test(`the sound of Play, Stop and Play again has no clicks, gaps or overload: ${path}`, async ({ page }) => {
    // Render what the page plays into samples, pausing the audio clock to press the button.
    await page.addInitScript(() => {
      (window as any).AudioContext = function () {
        const c = new OfflineAudioContext(1, 48000 * 14, 48000);
        c.resume = () => Promise.resolve();
        return ((window as any).__ctx = c);
      };
    });
    await page.goto(path);
    await page.waitForFunction(() => customElements.get('tuning-player'));
    const r = await page.evaluate(async () => {
      const press = () => (document.querySelector('tuning-player [data-play]') as HTMLButtonElement).click();
      press();
      const c: OfflineAudioContext = (window as any).__ctx;
      const at = (t: number, f: () => void | Promise<unknown>) =>
        c.suspend(t).then(async () => {
          await f();
          await OfflineAudioContext.prototype.resume.call(c);
        });
      const settle = () => new Promise((r) => setTimeout(r, 400)); // the page's own clearing up after Stop
      at(0.513, () => (press(), press())); // Stop, and Play again at once
      at(0.7, settle);
      at(1.137, press); // Stop
      at(1.3, settle);
      at(1.5, press); // Play to the end
      const d = (await c.startRendering()).getChannelData(0);
      let end = d.length - 1;
      while (end && Math.abs(d[end]) < 1e-4) end--;
      let peak = 0, bend = 0, quiet = 0, run = 0, stopped = 0;
      for (let i = 2; i <= end; i++) {
        peak = Math.max(peak, Math.abs(d[i]));
        bend = Math.max(bend, Math.abs(d[i] - 2 * d[i - 1] + d[i - 2])); // a click is a sudden bend in the wave
        run = Math.abs(d[i]) < 1e-3 ? run + 1 : 0;
        if (i > 1.6 * 48000) quiet = Math.max(quiet, run);
        if (i > 1.25 * 48000 && i < 1.5 * 48000) stopped = Math.max(stopped, Math.abs(d[i]));
      }
      return { peak, bend, quietMs: quiet / 48, stopped, seconds: end / 48000 };
    });
    expect(r.seconds).toBeGreaterThan(5); // it really played
    expect(r.peak).toBeGreaterThan(0.05);
    expect(r.peak).toBeLessThan(0.5);
    expect(r.bend).toBeLessThan(0.006); // the notes' own waves reach 0.003
    expect(r.quietMs).toBeLessThan(30);
    expect(r.stopped).toBeLessThan(1e-4); // silent after Stop
  });
}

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

test.describe('typing keys play the keyboard, by physical position', () => {
  /** Press and release a physical key (by its code), and return the step that sounded, or null. */
  async function stepFor(page: any, code: string) {
    await page.evaluate(() => ((window as any).__notes = []));
    await page.keyboard.down(code);
    await page.keyboard.up(code);
    const f = await page.evaluate(() => (window as any).__notes.find((n: any) => n.on)?.freq ?? null);
    if (f === null) return null;
    return page.evaluate((f: number) => {
      const k = [...document.querySelectorAll('tuning-keyboard .key')].find((k) => Math.abs(Number(k.getAttribute('data-freq')) - f) < 0.01);
      return k ? Number(k.getAttribute('data-step')) : -999;
    }, f);
  }

  test('piano: Z row white keys, S D G H J black keys, Q and the numbers an octave up', async ({ page }) => {
    await page.goto('/historical/werckmeister-3/');
    const got: Record<string, number | null> = {};
    for (const c of ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyF', 'KeyV', 'KeyG', 'KeyM', 'KeyQ', 'Digit2', 'KeyW', 'KeyI', 'Digit1']) got[c] = await stepFor(page, c);
    expect(got).toEqual({ KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyF: null, KeyV: 5, KeyG: 6, KeyM: 11, KeyQ: 12, Digit2: 13, KeyW: 14, KeyI: 24, Digit1: null });
  });

  test('two-row keyboard: Z S X D zigzag up through the notes, then Q 2 W 3 carry on', async ({ page }) => {
    await page.goto('/keyboard/?t=maqam-hijaz');
    await page.waitForFunction(() => location.search.includes('hijaz') && document.querySelector('#kb-host title'));
    const codes = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyF', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'KeyK', 'Comma'];
    const steps = [];
    for (const c of codes) steps.push(await stepFor(page, c));
    expect(steps).toEqual([...Array(15).keys()]); // two octaves of a 7-note scale: every key
    // All four rows play: Q 2 W 3 run the same zigzag from the octave above (step 7 on).
    const high = [];
    for (const c of ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'Digit4', 'KeyR', 'Digit5', 'KeyT']) high.push(await stepFor(page, c));
    expect(high).toEqual([7, 8, 9, 10, 11, 12, 13, 14, null]);
    // The page's sentence matches this keyboard.
    await expect(page.locator('[data-for="steps"]')).toBeVisible();
    await expect(page.locator('[data-for="hex"]')).toBeHidden();
  });

  test('two-row keyboard, long: after Z row and A row, Q 2 W 3 carry on up', async ({ page }) => {
    await page.goto('/keyboard/?t=shruti-22');
    await page.waitForFunction(() => location.search.includes('shruti') && document.querySelector('#kb-host title'));
    const got = [];
    for (const c of ['Slash', 'Quote', 'KeyQ', 'Digit2', 'KeyW', 'Digit3']) got.push(await stepFor(page, c));
    expect(got).toEqual([18, 19, 20, 21, 22, null]); // 22 steps: the octave is the last key
  });

  test('hexagons: neighbouring typing keys play neighbouring hexagons, root on Q', async ({ page }) => {
    await page.goto('/keyboard/');
    const pos = async (code: string) => {
      await page.evaluate(() => ((window as any).__notes = []));
      await page.keyboard.down(code);
      const p = await page.evaluate(() => {
        const k = document.querySelector('#kb-host .key.down') as SVGGElement; // the key held down
        // From the outline's points: a held hexagon is drawn slightly smaller, its points aren't.
        const pts = k.querySelector('polygon')!.getAttribute('points')!.split(' ').map((q) => q.split(',').map(Number));
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 2, step: Number(k.getAttribute('data-step')) };
      });
      await page.keyboard.up(code);
      return p;
    };
    const q = await pos('KeyQ');
    expect(q.step).toBe(0);
    const w = await pos('KeyW');
    expect(Math.abs(w.x - q.x - q.w)).toBeLessThan(3); // right next door
    expect(Math.abs(w.y - q.y)).toBeLessThan(1);
    // As on a real keyboard: A below and to the right of Q, 1 and 2 above-left and above-right.
    const a = await pos('KeyA');
    expect(a.y).toBeGreaterThan(q.y + 10);
    expect(Math.abs(a.x - (q.x + q.w / 2))).toBeLessThan(3);
    const one = await pos('Digit1');
    const two = await pos('Digit2');
    expect(two.y).toBeLessThan(q.y - 10);
    expect(Math.abs(one.x - (q.x - q.w / 2))).toBeLessThan(3);
    expect(Math.abs(two.x - (q.x + q.w / 2))).toBeLessThan(3);
    const z = await pos('KeyZ');
    expect(Math.abs(z.x - (a.x + a.w / 2))).toBeLessThan(3); // Z below-right of A
  });

  test('works on any layout: the key position counts, not the letter; Shift on release leaves nothing on', async ({ page }) => {
    await page.goto('/historical/werckmeister-3/');
    // An AZERTY "A" is the key where QWERTY has Q: it must play what Q plays.
    await page.evaluate(() => ((window as any).__notes = []));
    await page.dispatchEvent('body', 'keydown', { code: 'KeyQ', key: 'a' });
    await page.dispatchEvent('body', 'keyup', { code: 'KeyQ', key: 'a' });
    const azerty = await page.evaluate(() => (window as any).__notes.find((n: any) => n.on)?.freq);
    expect(await stepFor(page, 'KeyQ')).toBe(12);
    const q12 = await page.evaluate(() => Number(document.querySelector('tuning-keyboard .key[data-step="12"]')!.getAttribute('data-freq')));
    expect(Math.abs(azerty - q12)).toBeLessThan(0.01);
    // Press 1... no: press Z, then Shift goes down and Z comes up as "Z": the note must stop.
    await page.keyboard.down('KeyZ');
    await page.keyboard.down('Shift');
    await page.keyboard.up('KeyZ');
    await page.keyboard.up('Shift');
    expect(await page.evaluate(() => (window as any).__taSynth.activeVoices)).toBe(0);
  });

  test('typing in a box, browser shortcuts and Tab keep working', async ({ page }) => {
    await page.goto('/keyboard/');
    await page.evaluate(() => ((window as any).__notes = []));
    await page.locator('#tuning-pick').focus();
    await page.keyboard.press('KeyZ'); // the list has focus: no note
    await page.keyboard.press('Control+KeyC');
    expect(await page.evaluate(() => (window as any).__notes.length)).toBe(0);
    await page.locator('h1').click();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  });

  test('octaves: → and ← move the typing keys, the letters follow, a held note lets go cleanly', async ({ page }) => {
    await page.goto('/keyboard/?t=werckmeister-3');
    await expect(page.locator('#kb-host tuning-keyboard.kb-piano')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => document.querySelector('#kb-host .key[data-step="0"] .kb-hint')?.textContent)).toBe('Z');
    const label = page.locator('[data-oct-label]').first();
    await expect(label).toHaveText('Octave 0');
    // Down an octave: the Q row now plays the bottom octave, and the Z row has nothing below it.
    await page.keyboard.press('ArrowLeft');
    await expect(label).toHaveText('Octave −1');
    expect(await stepFor(page, 'KeyQ')).toBe(0);
    expect(await stepFor(page, 'KeyZ')).toBe(null);
    await expect(page.locator('[data-oct="-1"]').first()).toBeDisabled(); // nothing would land lower
    await page.keyboard.press('ArrowRight');
    await expect(label).toHaveText('Octave 0');
    // Hold Z, move up while it's down: it lets go of the note it started, not the new one.
    await page.evaluate(() => ((window as any).__notes = []));
    await page.keyboard.down('KeyZ');
    await page.keyboard.press('ArrowRight');
    await expect(label).toHaveText('Octave +1');
    await page.keyboard.up('KeyZ');
    const notes = await page.evaluate(() => (window as any).__notes);
    expect(notes.filter((n: any) => n.on).length).toBe(1);
    expect(notes.filter((n: any) => !n.on).map((n: any) => n.key)).toEqual(notes.filter((n: any) => n.on).map((n: any) => n.key));
    expect(await page.evaluate(() => document.querySelectorAll('#kb-host .key.down, #kb-host .key.sounding').length)).toBe(0);
    await expect.poll(() => page.evaluate(() => { const v = (window as any).__taSynth?.activeVoices; return typeof v === 'function' ? v() : v instanceof Map || v instanceof Set ? v.size : Number(v ?? 0); })).toBe(0);
    // Now Z plays the second C, Q the top C, and the letters moved with them.
    expect(await stepFor(page, 'KeyZ')).toBe(12);
    expect(await stepFor(page, 'KeyS')).toBe(13);
    expect(await stepFor(page, 'KeyQ')).toBe(24);
    expect(await stepFor(page, 'KeyW')).toBe(null); // past the top of the keyboard
    await expect.poll(() => page.evaluate(() => document.querySelector('#kb-host .key[data-step="12"] .kb-hint')?.textContent)).toBe('Z');
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="0"] .kb-hint'))).toBeNull();
    await expect(page.locator('[data-oct="1"]').first()).toBeDisabled();
    await page.keyboard.press('ArrowRight'); // no further: stays put
    await expect(label).toHaveText('Octave +1');
    // The − button comes back down.
    await page.locator('[data-oct="-1"]').first().click();
    await expect(label).toHaveText('Octave 0');
    expect(await stepFor(page, 'KeyZ')).toBe(0);
    // A new tuning starts at its home octave.
    await page.keyboard.press('ArrowRight');
    await page.selectOption('#tuning-pick', 'maqam-hijaz');
    await expect(label).toHaveText('Octave 0');
  });

  test('octaves on hexagons and two-row keyboards move by a whole octave of the tuning', async ({ page }) => {
    for (const t of ['31-edo', 'maqam-hijaz']) {
      await page.goto('/keyboard/?t=' + t);
      await page.waitForFunction((n) => document.querySelector(`#kb-host tuning-keyboard svg[data-n="${n}"]`), t === '31-edo' ? 31 : 7);
      const n = await page.evaluate(() => Number(document.querySelector('#kb-host tuning-keyboard svg[data-n]')!.getAttribute('data-n')));
      const codes = ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'Digit2', 'Digit3', 'Digit4'];
      const before = [];
      for (const c of codes) before.push(await stepFor(page, c));
      const up = !(await page.locator('[data-oct="1"]').first().isDisabled());
      await page.keyboard.press(up ? 'ArrowRight' : 'ArrowLeft');
      let landed = 0;
      for (const [i, c] of codes.entries()) {
        const after = await stepFor(page, c);
        if (after === null || before[i] === null) continue;
        landed++;
        expect(after, `${t} ${c}`).toBe((before[i] as number) + (up ? n : -n)); // the same key's note, an octave away
      }
      expect(landed, t).toBeGreaterThan(5);
    }
  });

  test('"Show typing keys" puts letters on the keys, and they follow a new tuning', async ({ page }) => {
    await page.goto('/keyboard/');
    await expect(page.locator('[data-keys-toggle]').first()).toBeVisible();
    await expect(page.locator('[data-keys-toggle]').first()).toHaveAttribute('aria-pressed', 'true'); // on by default here
    await expect.poll(() => page.locator('#kb-host .kb-hint').count()).toBeGreaterThan(30);
    const qHint = await page.evaluate(() => document.querySelector('#kb-host .key[data-step="0"][data-keys] .kb-hint')?.textContent);
    expect(qHint).toBe('Q');
    // Picking another tuning redraws the keys, letters and all.
    await page.selectOption('#tuning-pick', 'werckmeister-3');
    await expect(page.locator('#kb-host tuning-keyboard.kb-piano')).toHaveCount(1); // the piano is drawn
    await expect.poll(() => page.evaluate(() => document.querySelector('#kb-host .key[data-step="1"] .kb-hint')?.textContent)).toBe('S');
    // One letter per key; the second C shows Q (its own octave's row), not the comma.
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="12"] .kb-hint')?.textContent)).toBe('Q');
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="13"] .kb-hint')?.textContent)).toBe('2');
    await page.locator('[data-keys-toggle]').first().click();
    await expect(page.locator('#kb-host .kb-hint')).toHaveCount(0);
  });
});

test('typing keys stay off on a phone: no "Show typing keys" button', async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });
  const page = await ctx.newPage();
  await page.goto('/keyboard/');
  await expect(page.locator('[data-keys-toggle]').first()).toBeHidden();
  await ctx.close();
});

test.describe('Play turns into Stop while it plays', () => {
  const sounding = (page: any) => page.evaluate(() => (window as any).__taSynth?.voices?.filter((v: any) => !v.releasing).length ?? 0);

  test('the Play bar: Stop stops it partway, Play starts over, and it goes back by itself at the end', async ({ page }) => {
    await page.goto('/edo/12/');
    const btn = page.locator('tuning-player [data-play]');
    const box0 = (await btn.boundingBox())!;
    const vol0 = (await page.locator('tuning-player [data-volume]').boundingBox())!;
    await btn.click();
    await expect(btn).toHaveClass(/is-playing/);
    await expect(btn).toHaveAccessibleName('Stop');
    await expect(btn.locator('.w-stop')).toBeVisible();
    // Nothing moves: the button keeps its size and the volume slider its place.
    const box1 = (await btn.boundingBox())!;
    expect(Math.abs(box1.width - box0.width)).toBeLessThan(0.5);
    expect((await page.locator('tuning-player [data-volume]').boundingBox())!.x).toBeCloseTo(vol0.x, 0);
    await page.waitForTimeout(600);
    const before = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length);
    await btn.click(); // Stop
    await expect(btn).not.toHaveClass(/is-playing/);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length)).toBe(before); // no more notes
    expect(await sounding(page)).toBe(0);
    // Play again starts from the root.
    await page.evaluate(() => ((window as any).__notes = []));
    await btn.click();
    await expect.poll(() => page.evaluate(() => (window as any).__notes.length)).toBeGreaterThan(0);
    const first = await page.evaluate(() => (window as any).__notes[0].freq);
    const root = await page.evaluate(() => JSON.parse((document.querySelector('tuning-player') as HTMLElement).dataset.notes!)[0]);
    expect(Math.abs(first - root)).toBeLessThan(0.01);
    // Left alone, it goes back to Play when the scale ends (12 EDO up and down: about 6 s).
    await expect(btn).not.toHaveClass(/is-playing/, { timeout: 12000 });
    await expect(btn).toHaveAccessibleName(/Play/);
  });

  test('small play buttons and compare buttons stop too, and starting another resets the first', async ({ page }) => {
    await page.goto('/edo/31/major/');
    const mode = page.locator('[data-play-label="play_mode"]').first();
    await mode.click();
    await expect(mode).toHaveText('■');
    await expect(mode).toHaveAccessibleName('Stop');
    const chord = page.locator('[data-play-label="play_chord"]').first();
    await chord.click(); // another button: the first goes back
    await expect(mode).toHaveText('▶');
    await expect(chord).toHaveText('■ Stop');
    await chord.click();
    await expect(chord).toHaveText('▶ 31 EDO');
    const cmp = page.locator('[data-compare-a]').first();
    const label = (await cmp.textContent())!;
    await cmp.click();
    await expect(cmp).toContainText('Stop');
    await expect(cmp).toHaveAccessibleName('Stop');
    await cmp.click();
    await expect(cmp).toHaveText(label);
    await expect(cmp).toHaveAccessibleName(/12-note/);
    expect(await sounding(page)).toBe(0);
    // Stopped during the first scale, nothing more plays.
    const played = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length);
    await page.waitForTimeout(2600);
    expect(await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).length)).toBe(played);
    await expect(cmp).toHaveText(label);
  });

  test('Compare page: Play both turns into Stop, and Stop stops it', async ({ page }) => {
    await page.goto('/compare/');
    const btn = page.locator('tuning-player [data-play]');
    await btn.click();
    await expect(btn).toHaveClass(/is-playing/);
    await expect.poll(() => sounding(page)).toBeGreaterThan(0);
    await btn.click();
    await expect(btn).not.toHaveClass(/is-playing/);
    expect(await sounding(page)).toBe(0);
  });

  test('Keyboard page: picking another tuning while it plays puts the button back to Play', async ({ page }) => {
    await page.goto('/keyboard/');
    const btn = page.locator('tuning-player [data-play]');
    await btn.click();
    await expect(btn).toHaveClass(/is-playing/);
    await page.selectOption('#tuning-pick', 'maqam-hijaz');
    await expect(btn).not.toHaveClass(/is-playing/);
  });
});

test('buttons show no rectangle when tapped on a phone, and Tab gets a ring that follows their shape', async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });
  const page = await ctx.newPage();
  await page.goto('/edo/31/major/');
  const styles = await page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => getComputedStyle(b).webkitTapHighlightColor),
  );
  expect(styles.length).toBeGreaterThan(5);
  expect(new Set(styles)).toEqual(new Set(['rgba(0, 0, 0, 0)']));
  const play = page.locator('tuning-player [data-play]');
  await play.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await play.evaluate((e) => [document.activeElement === e, getComputedStyle(e).outlineStyle, getComputedStyle(e).borderRadius])).toEqual([true, 'solid', '999px']);
  await ctx.close();
});

test('pitch circle names fit: clear of the ring and dots, inside the drawing, not overlapping — every page, both views', async ({ page }) => {
  test.setTimeout(240_000);
  const fs = await import('node:fs');
  const path = await import('node:path');
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name === 'index.html' && fs.readFileSync(f, 'utf8').includes('<pitch-circle')) files.push(f); } };
  walk('dist');
  expect(files.length).toBeGreaterThan(50);
  const bad: string[] = [];
  for (const f of files) {
    const url = '/' + path.relative('dist', path.dirname(f)).split(path.sep).join('/') + '/';
    await page.goto(url.replace('//', '/'));
    bad.push(...(await page.evaluate((url) => {
      const out: string[] = [];
      for (const pane of document.querySelectorAll<HTMLElement>('pitch-circle .pc-pane')) {
        pane.hidden = false;
        const svg = pane.querySelector('svg')!;
        const ring = svg.querySelector('.pc-ring')!;
        const C = Number(ring.getAttribute('cx')), R = Number(ring.getAttribute('r'));
        const W = svg.viewBox.baseVal.width;
        const dots = [...svg.querySelectorAll('.pc-note.lit circle')].map((c) => ({ x: +c.getAttribute('cx')!, y: +c.getAttribute('cy')!, r: +c.getAttribute('r')! }));
        const hitsCircle = (b: DOMRect, x: number, y: number, r: number) => {
          const nx = Math.max(b.x, Math.min(x, b.x + b.width)), ny = Math.max(b.y, Math.min(y, b.y + b.height));
          return Math.hypot(nx - x, ny - y) < r;
        };
        const crossesRing = (b: DOMRect) => {
          const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => Math.hypot(x - C, y - C));
          const nx = Math.max(b.x, Math.min(C, b.x + b.width)), ny = Math.max(b.y, Math.min(C, b.y + b.height));
          const near = Math.hypot(nx - C, ny - C);
          return near < R - 1 === false ? Math.min(...corners) < R + 1 && near < R + 1 : Math.max(...corners) > R - 1;
        };
        const labels = [...svg.querySelectorAll<SVGTextElement>('.pc-note text:not(.pc-tiny)')];
        const boxes: { b: DOMRect; t: string }[] = [];
        for (const t of labels) {
          const g = t.closest('g')!;
          for (const big of [false, true]) {
            g.classList.toggle('sounding', big);
            const b = t.getBBox();
            const name = `${url} ${pane.dataset.pane} "${t.textContent}"${big ? ' (pressed)' : ''}`;
            if (b.x < 0 || b.y < 0 || b.x + b.width > W || b.y + b.height > W) out.push(`${name}: outside the drawing`);
            if (crossesRing(b)) out.push(`${name}: crosses the ring`);
            if (dots.some((d) => hitsCircle(b, d.x, d.y, d.r))) out.push(`${name}: covers a dot`);
            if (!big) boxes.push({ b, t: t.textContent! });
          }
          g.classList.remove('sounding');
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].b, c = boxes[j].b;
          if (a.x < c.x + c.width - 0.5 && c.x < a.x + a.width - 0.5 && a.y < c.y + c.height - 0.5 && c.y < a.y + a.height - 0.5) out.push(`${url} ${pane.dataset.pane}: "${boxes[i].t}" overlaps "${boxes[j].t}"`);
        }
      }
      return out;
    }, url)));
  }
  expect(bad.slice(0, 40)).toEqual([]);
});

test.describe('MIDI keyboard in', () => {
  /** A stand-in for the browser's MIDI access: one input, which the test can play. */
  const fakeMidi = () => {
    const listeners: ((e: { data: Uint8Array }) => void)[] = [];
    const input = { id: 'fake', name: 'Test Keys', addEventListener: (_t: string, f: any) => listeners.push(f), removeEventListener() {} };
    (window as any).__midiAsked = 0;
    (navigator as any).requestMIDIAccess = async () => {
      (window as any).__midiAsked++;
      return { inputs: new Map([['fake', input]]), addEventListener() {} };
    };
    (window as any).__midiSend = (...bytes: number[]) => listeners.forEach((f) => f({ data: new Uint8Array(bytes) }));
  };
  const send = (page: any, ...bytes: number[]) => page.evaluate((b: number[]) => (window as any).__midiSend(...b), bytes);
  const voices = (page: any) => page.evaluate(() => { const v = (window as any).__taSynth?.activeVoices; return typeof v === 'function' ? v() : v instanceof Map || v instanceof Set ? v.size : Number(v ?? 0); });

  test('asks only when turned on; middle C plays the root, each key one step; lights keys; sustain pedal; off stops', async ({ page }) => {
    await page.addInitScript(fakeMidi);
    await page.goto('/keyboard/?t=31-edo');
    await page.waitForFunction(() => document.querySelector('#kb-host tuning-keyboard svg[data-n="31"]'));
    const btn = page.locator('#kb-host [data-midi-in] button');
    await expect(btn).toBeVisible();
    expect(await page.evaluate(() => (window as any).__midiAsked)).toBe(0); // nothing asked until pressed
    await send(page, 0x90, 60, 100);
    expect(await voices(page)).toBe(0); // and nothing plays while it's off
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#kb-host [data-midi-in-status]')).toHaveText(/Test Keys/);
    await page.evaluate(() => ((window as any).__notes = []));
    const freqOf = (step: number) => page.evaluate((s: number) => Number(document.querySelector(`#kb-host .key[data-step="${s}"]`)!.getAttribute('data-freq')), step);
    // 60 → step 0, 61 → step 1, 65 → step 5 (consecutive steps of 31 EDO, not 12-note semitones).
    for (const [note, step] of [[60, 0], [61, 1], [65, 5]]) {
      await send(page, 0x90, note, 90);
      const n = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).at(-1));
      expect(n.freq).toBeCloseTo(await freqOf(step), 3);
      expect(await page.evaluate((s: number) => document.querySelector(`#kb-host .key[data-step="${s}"]`)!.classList.contains('down'), step)).toBe(true);
    }
    // Note off, and note on at velocity 0, both let go.
    await send(page, 0x80, 60, 0);
    await send(page, 0x90, 61, 0);
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="0"]')!.classList.contains('down'))).toBe(false);
    // Sustain pedal holds 65 after its key comes up, until the pedal lifts.
    await send(page, 0xb0, 64, 127);
    await send(page, 0x80, 65, 0);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="5"]')!.classList.contains('down'))).toBe(true);
    await send(page, 0xb0, 64, 0);
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="5"]')!.classList.contains('down'))).toBe(false);
    await expect.poll(() => voices(page)).toBe(0);
    // Far past the drawn keys it still sounds: two octaves of 31 above the top key's step, an exact octave relation.
    await send(page, 0x90, 60 + 62, 100);
    const far = await page.evaluate(() => (window as any).__notes.filter((n: any) => n.on).at(-1).freq);
    expect(far / (await freqOf(0))).toBeCloseTo(4, 3);
    // Turning it off stops what's held and ignores later notes.
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => voices(page)).toBe(0);
    await send(page, 0x90, 60, 100);
    expect(await voices(page)).toBe(0);
  });

  test('a 12-note piano plays like a piano; a new tuning lets go of held notes', async ({ page }) => {
    await page.addInitScript(fakeMidi);
    await page.goto('/keyboard/?t=werckmeister-3');
    await expect(page.locator('#kb-host tuning-keyboard.kb-piano')).toHaveCount(1);
    await page.locator('#kb-host [data-midi-in] button').click();
    await send(page, 0x90, 64, 100); // E above middle C
    expect(await page.evaluate(() => document.querySelector('#kb-host .key[data-step="4"]')!.classList.contains('down'))).toBe(true);
    await page.selectOption('#tuning-pick', 'maqam-hijaz');
    await expect.poll(() => voices(page)).toBe(0);
  });

  test('where the browser has no MIDI, the button says so plainly', async ({ page }) => {
    await page.addInitScript(() => delete (Navigator.prototype as any).requestMIDIAccess);
    await page.goto('/edo/31/');
    const box = page.locator('[data-midi-in]').first();
    await box.locator('button').click();
    await expect(box.locator('[data-midi-in-status]')).toHaveText(/can't use a MIDI keyboard/);
    await expect(box.locator('button')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('big EDOs: every note has a key', () => {
  for (const [name, use] of Object.entries({ 'phone upright': { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true }, desktop: { viewport: { width: 1280, height: 800 } } }))
    test.describe(name, () => {
      test.use(use);
      test('72 EDO: Play lights one key for each note, all the way up', async ({ page }) => {
        await page.goto('/edo/72/');
        await page.evaluate(() => {
          (window as any).__lit = [];
          window.addEventListener('ta-note', (e: any) => {
            if (!e.detail.on) return;
            const f = e.detail.freq;
            queueMicrotask(() => {
              const on = [...document.querySelectorAll('tuning-keyboard .key.sounding')];
              (window as any).__lit.push(on.filter((k) => Math.abs(Number(k.getAttribute('data-freq')) / f - 1) < 0.0002).map((k) => Number(k.getAttribute('data-step'))));
            });
          });
        });
        await page.locator('tuning-player [data-play]').click();
        await expect.poll(() => page.evaluate(() => (window as any).__lit.length), { timeout: 15000 }).toBeGreaterThan(80);
        await page.locator('tuning-player [data-play]').click();
        const lit: number[][] = await page.evaluate(() => (window as any).__lit);
        expect(lit.slice(0, 73)).toEqual([...Array(73).keys()].map((s) => [s])); // steps 0 to 72, each on its own key
        expect(lit.slice(73, 80)).toEqual([71, 70, 69, 68, 67, 66, 65].map((s) => [s])); // and back down
        // Keys are no narrower than 31 EDO's, and the keyboard still fits across the screen.
        const width = () => page.evaluate(() => [document.querySelector('tuning-keyboard .key polygon')!.getBoundingClientRect().width, document.documentElement.scrollWidth - innerWidth]);
        const [w72, over] = await width();
        expect(over).toBeLessThanOrEqual(0);
        if (name === 'phone upright') {
          await page.goto('/edo/31/');
          expect(w72).toBeCloseTo((await width())[0], 0);
        }
      });
    });

  test('72 EDO: a MIDI keyboard and the typing keys play the keys drawn', async ({ page }) => {
    await page.goto('/keyboard/?t=72-edo');
    await page.waitForFunction(() => document.querySelector('#kb-host tuning-keyboard svg[data-n="72"]'));
    const stepOf = (f: number) => page.evaluate((f) => Number([...document.querySelectorAll('#kb-host .key')].find((k) => Math.abs(Number(k.getAttribute('data-freq')) / f - 1) < 0.0002)?.getAttribute('data-step') ?? NaN), f);
    const press = async (code: string) => {
      await page.evaluate(() => ((window as any).__notes = []));
      await page.keyboard.press(code);
      return stepOf(await page.evaluate(() => (window as any).__notes.find((n: any) => n.on)?.freq ?? 0));
    };
    // One step to the right along a typing row; from the row below, a whole tone up-right.
    const root = await page.evaluate(() => document.querySelector('#kb-host .key[data-step="0"] .kb-hint')?.textContent);
    expect(['Q', 'A', 'Z']).toContain(root);
    const row = { Q: ['KeyQ', 'KeyW', 'KeyE'], A: ['KeyA', 'KeyS', 'KeyD'], Z: ['KeyZ', 'KeyX', 'KeyC'] }[root as 'Q' | 'A' | 'Z'];
    expect([await press(row[0]), await press(row[1]), await press(row[2])]).toEqual([0, 1, 2]);
    // → moves the typing keys up an octave, letters too: the root's key now plays the top C.
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#kb-host [data-oct-label]')).toHaveText('Octave +1');
    expect(await press(row[0])).toBe(72);
    await expect.poll(() => page.evaluate(() => document.querySelector('#kb-host .key[data-step="72"] .kb-hint')?.textContent)).toBe(root);
    await page.keyboard.press('ArrowLeft');
    expect(await press(row[0])).toBe(0);
    // MIDI: middle C and the keys after it, one step each, all lit on screen.
    for (const [note, step] of [[60, 0], [61, 1], [77, 17], [127, 67]]) {
      const down = await page.evaluate(([note, step]) => {
        const send = (type: string) => window.dispatchEvent(new CustomEvent('ta-midi', { detail: { type, note } }));
        send('on');
        const is = document.querySelector(`#kb-host .key[data-step="${step}"]`)?.classList.contains('down');
        send('off');
        return is;
      }, [note, step]);
      expect(down, `MIDI ${note}`).toBe(true);
    }
  });
});

test('Keyboard page: the typing keys can move an octave on every tuning drawn with more than one', async ({ page }) => {
  await page.goto('/keyboard/');
  await page.waitForFunction(() => document.querySelector('#kb-host .kb-hit'));
  const ids = await page.evaluate(() => [...document.querySelectorAll('#tuning-pick option')].map((o) => (o as HTMLOptionElement).value));
  expect(ids.length).toBeGreaterThan(100);
  const stuck: string[] = [];
  for (const id of ids) {
    await page.evaluate(() => document.querySelector('#kb-host tuning-keyboard svg')!.setAttribute('data-old', ''));
    await page.evaluate((id) => {
      const s = document.querySelector<HTMLSelectElement>('#tuning-pick')!;
      s.value = id;
      s.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
    await page.waitForFunction(() => document.querySelector('#kb-host tuning-keyboard svg:not([data-old]) .kb-hit'));
    if (await page.evaluate(() => [...document.querySelectorAll('#kb-host [data-oct]')].every((b) => (b as HTMLButtonElement).disabled))) stuck.push(id);
  }
  // These two show a single octave, all of it under the typing keys already.
  expect(stuck.sort()).toEqual(['partch-43', 'shruti-22']);
});

test('Play has its own roomy audio buffer, keys played by hand keep the quick one, and a scale redraws the keyboard once a note', async ({ page }) => {
  await page.addInitScript(() => {
    const A = window.AudioContext;
    (window as any).__hints = [];
    (window as any).AudioContext = class extends A {
      constructor(o?: AudioContextOptions) {
        super(o);
        (window as any).__hints.push(o?.latencyHint ?? 'default');
      }
    };
  });
  await page.goto('/edo/72/');
  await page.waitForFunction(() => document.querySelector('tuning-keyboard .kb-hit') && customElements.get('tuning-player'));
  await page.evaluate(() => {
    // Frames in which a key's look changed.
    const w = window as any;
    w.__draws = 0;
    let due = false;
    new MutationObserver(() => {
      if (due) return;
      due = true;
      requestAnimationFrame(() => ((due = false), w.__draws++));
    }).observe(document.querySelector('tuning-keyboard svg')!, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.locator('tuning-player [data-play]').click();
  await page.waitForFunction(() => (window as any).__notes.filter((n: any) => n.on).length >= 20);
  const r = await page.evaluate(() => ({ draws: (window as any).__draws, notes: (window as any).__notes.filter((n: any) => n.on).length }));
  expect(r.draws).toBeLessThan(r.notes * 1.5);
  // Nothing on the keys fades: every frame of a fade is another redraw.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('tuning-keyboard .key polygon')!).transitionDuration)).toBe('0s');
  await page.locator('tuning-player [data-play]').click(); // Stop
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('tuning-keyboard .key.sounding').length)).toBe(0);
  await pointer(page, 'pointerdown', 1, 0);
  await pointer(page, 'pointerup', 1, 0);
  expect(await page.evaluate(() => (window as any).__hints)).toEqual([0.04, 'default']);
});

for (const says of [0, 0.2, 1.2]) {
  test(`the first light comes with the first note, even if the browser says sound takes ${says} s to come out`, async ({ page }) => {
    await page.addInitScript((says) => {
      Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => says });
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (t = 0) {
        // When this note is due, on the page's clock.
        ((window as any).__due ??= []).push(performance.now() + (t - this.context.currentTime) * 1000);
        return start.call(this, t);
      };
    }, says);
    await page.goto('/edo/72/');
    await page.waitForFunction(() => document.querySelector('tuning-keyboard .kb-hit') && customElements.get('tuning-player'));
    const play = page.locator('tuning-player [data-play]');
    await play.click(); // the first Play on a page also starts the audio engine
    await page.waitForTimeout(600);
    await play.click();
    await page.waitForTimeout(300);
    const late = await page.evaluate(async () => {
      const w = window as any;
      w.__due = [];
      const lit = new Promise<number>((r) => window.addEventListener('ta-note', () => r(performance.now()), { once: true }));
      (document.querySelector('tuning-player [data-play]') as HTMLButtonElement).click();
      return (await lit) - Math.min(...w.__due);
    });
    expect(late).toBeGreaterThan(-60);
    expect(late).toBeLessThan(150);
  });
}
