// <pitch-circle>: switches between the pitch and chain views, lights the dot of every note
// that sounds (any keyboard, Play button or demo), and plays a note when its dot is tapped.
import { synth } from './audio';
import type { NoteEventDetail } from './audio';
import { CIRCLE_W, CIRCLE_R } from '../../lib/circle-svg';

/** The ring's centre and radius in the drawing's units (see lib/circle-svg.ts), and how far in
 *  and out of it a tap still counts: about a finger's width either side on a phone. */
const RING = { c: CIRCLE_W / 2, r: CIRCLE_R, inside: 48, outside: 40 };

class PitchCircle extends HTMLElement {
  private held = new Map<string, number>(); // note key -> step

  connectedCallback() {
    const root = Number(this.dataset.root);
    const period = Number(this.dataset.period);
    const cents: number[] = JSON.parse(this.dataset.cents ?? '[]');
    const buttons = [...this.querySelectorAll<HTMLButtonElement>('[data-view]')];
    for (const b of buttons) {
      b.disabled = false;
      b.addEventListener('click', () => {
        for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
        for (const p of this.querySelectorAll<HTMLElement>('[data-pane]')) p.hidden = p.dataset.pane !== b.dataset.view;
      });
    }
    // Which step a frequency belongs to: nearest step by cents above the root, within the period.
    const stepOf = (freq: number) => {
      let c = 1200 * Math.log2(freq / root);
      c = ((c % period) + period) % period;
      let best = 0;
      let bestD = Infinity;
      cents.forEach((x, i) => {
        const d = Math.min(Math.abs(x - c), Math.abs(x + period - c), Math.abs(x - period - c));
        if (d < bestD) [best, bestD] = [i, d];
      });
      return bestD <= 20 ? best : -1;
    };
    const paint = () => {
      const on = new Set(this.held.values());
      for (const g of this.querySelectorAll<SVGGElement>('.pc-note')) g.classList.toggle('sounding', on.has(Number(g.dataset.step)));
    };
    window.addEventListener('ta-note', (e) => {
      const d = (e as CustomEvent<NoteEventDetail>).detail;
      if (d.on) {
        const s = stepOf(d.freq);
        if (s >= 0) this.held.set(d.key, s);
      } else this.held.delete(d.key);
      paint();
    });
    // A tap anywhere on the ring plays the nearest note, not only a tap right on its dot:
    // the dots are a few pixels across on a phone. Taps in the middle or far outside do nothing.
    this.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const g = this.nearest(e);
      if (!g) return;
      synth().play([Number(g.dataset.freq)], 'scale', 'pc');
    });
  }

  /** The note nearest a tap by angle around the ring, or null when the tap is off the ring. */
  private nearest(e: PointerEvent): SVGGElement | null {
    const svg = (e.target as Element).closest<SVGSVGElement>('svg.pc-svg');
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const [cx, cy] = [RING.c, RING.c];
    const r = Math.hypot(pt.x - cx, pt.y - cy);
    if (r < RING.r - RING.inside || r > RING.r + RING.outside) return null;
    const a = Math.atan2(pt.y - cy, pt.x - cx);
    let best: SVGGElement | null = null;
    let bestD = Infinity;
    for (const g of svg.querySelectorAll<SVGGElement>('.pc-note')) {
      const c = g.querySelector('circle')!;
      const b = Math.atan2(Number(c.getAttribute('cy')) - cy, Number(c.getAttribute('cx')) - cx);
      let d = Math.abs(a - b);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < bestD) [best, bestD] = [g, d];
    }
    return best;
  }
}

if (!customElements.get('pitch-circle')) customElements.define('pitch-circle', PitchCircle);
