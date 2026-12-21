// Gate 1: every gated page plays. Clicks Play (or a demo) on each page listed in
// reports/quality.json and checks that a note sounds.
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { instrument } from './helpers';

const REPORT = new URL('../../reports/quality.json', import.meta.url).pathname;
const pages: { path: string; type: string }[] = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')) : [];
const gated = pages.filter((p) => p.type !== 'hub');

test('the quality report lists the gated pages', () => {
  expect(gated.length).toBeGreaterThan(200);
});

// Batches keep the run short while still visiting every page.
const BATCH = 20;
for (let b = 0; b < gated.length; b += BATCH) {
  const batch = gated.slice(b, b + BATCH);
  test(`pages play: ${batch[0].path} … ${batch[batch.length - 1].path}`, async ({ page }) => {
    await instrument(page);
    for (const p of batch) {
      await page.goto(p.path);
      const button = p.type === 'concept' ? page.locator('chord-demo button, interval-demo button[data-go]').first() : page.locator('tuning-player button').first();
      await button.click();
      await expect.poll(() => page.evaluate(() => (window as any).__notes.length), { message: p.path, timeout: 3000 }).toBeGreaterThan(0);
    }
  });
}
