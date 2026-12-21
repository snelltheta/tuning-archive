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

/** Press a key with a given pointer id, like a finger. */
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
      kb.dispatchEvent(new PointerEvent(type, { pointerId, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: pointerId === 1 }));
    },
    { type, pointerId, step, at },
  );
}
