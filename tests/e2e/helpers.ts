import type { Page } from '@playwright/test';

/** Count AudioContexts, record notes and events, and give the page a fake iPhone audioSession. */
export async function instrument(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.__audioContexts = 0;
    w.__notes = [];
    w.__events = [];
    const Orig = window.AudioContext;
    w.AudioContext = class extends Orig {
      constructor(...a: any[]) {
        super(...a);
        w.__audioContexts++;
      }
    };
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true });
    window.addEventListener('ta-note', (e: any) => w.__notes.push(e.detail));
    window.addEventListener('ta-event', (e: any) => w.__events.push(e.detail));
  });
}

/** Press a key with a given pointer id (pen input, so several can be down at once). Fingers: see touchDrag. */
export async function pointer(page: Page, type: 'pointerdown' | 'pointermove' | 'pointerup', pointerId: number, step: number | null, at?: { x: number; y: number }) {
  await page.evaluate(
    ({ type, pointerId, step, at }) => {
      const kb = document.querySelector('tuning-keyboard')!;
      let x = at?.x ?? 0;
      let y = at?.y ?? 0;
      if (step !== null) {
        const key = kb.querySelector(`[data-step="${step}"] polygon`)!;
        const r = key.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
      kb.dispatchEvent(new PointerEvent(type, { pointerId, clientX: x, clientY: y, bubbles: true, pointerType: 'pen', isPrimary: pointerId === 1 }));
    },
    { type, pointerId, step, at },
  );
}

/** Real touch input through the browser (needs a context with hasTouch): one finger lands on the
 *  first key, glides over the others in small moves, then lifts. Keys are given by step. */
export async function touchDrag(page: Page, steps: number[]) {
  const pts = await page.evaluate((steps) => {
    const kb = document.querySelector('tuning-keyboard')!;
    kb.scrollIntoView({ block: 'center' });
    return steps.map((s) => {
      const r = kb.querySelector(`[data-step="${s}"] polygon`)!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
  }, steps);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (let i = 1; i < pts.length; i++)
    for (let k = 1; k <= 4; k++) {
      const x = pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * k) / 4;
      const y = pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * k) / 4;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
