// M5: MIDI notes from 19 EDO, 31 EDO and Werckmeister III arrive within 1 cent.
import { test, expect } from '@playwright/test';
import { instrument, pointer } from './helpers';

async function mockMidi(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__midi = [];
    const out = { id: 'o1', name: 'Test synth', send: (d: number[]) => w.__midi.push([...d]) };
    (navigator as any).requestMIDIAccess = async () => ({ outputs: new Map([['o1', out]]) });
  });
}

for (const path of ['/edo/19/', '/edo/31/', '/historical/werckmeister-3/']) {
  test(`MIDI out is within 1 cent: ${path}`, async ({ page }) => {
    await instrument(page);
    await mockMidi(page);
    await page.goto(path);
    const box = page.locator('[data-midi-box]');
    await expect(box).toBeVisible();
    await box.locator('[data-midi-switch]').check();
    await expect(box.locator('[data-midi-status]')).toContainText('Test synth');
    const steps = await page.locator('tuning-keyboard [data-step]').evaluateAll((els) => [...new Set(els.map((e) => Number((e as HTMLElement).dataset.step)))]);
    await page.locator('tuning-keyboard').first().scrollIntoViewIfNeeded();
    for (const s of steps) {
      await pointer(page, 'pointerdown', 1, s);
      await pointer(page, 'pointerup', 1, s);
    }
    const result = await page.evaluate(() => {
      const w = window as any;
      const bends = new Map<number, number>();
      const sent: number[] = [];
      for (const m of w.__midi as number[][]) {
        const ch = m[0] & 0x0f;
        if ((m[0] & 0xf0) === 0xe0) bends.set(ch, m[1] | (m[2] << 7));
        if ((m[0] & 0xf0) === 0x90) sent.push(440 * 2 ** ((m[1] + ((bends.get(ch)! - 8192) / 8192) * 2 - 69) / 12));
      }
      const played = (w.__notes as { on: boolean; freq: number }[]).filter((n) => n.on).map((n) => n.freq);
      return { sent, played };
    });
    expect(result.sent.length).toBe(result.played.length);
    expect(result.sent.length).toBeGreaterThan(10);
    result.sent.forEach((f, i) => expect(Math.abs(1200 * Math.log2(f / result.played[i]))).toBeLessThan(1));
    const events = await page.evaluate(() => (window as any).__events.map((e: any) => e.name));
    expect(events).toContain('midi_on');
  });
}
