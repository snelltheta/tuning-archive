// <pitch-circle>: switches between the pitch and chain views, lights the dot of every note
// that sounds (any keyboard, Play button or demo), and plays a note when its dot is tapped.
import { synth } from './audio';
import type { NoteEventDetail } from './audio';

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
    this.addEventListener('click', (e) => {
      const g = (e.target as Element).closest<SVGGElement>('.pc-note');
      if (g) synth().play([Number(g.dataset.freq)], 'scale', 'pc');
    });
  }
}

if (!customElements.get('pitch-circle')) customElements.define('pitch-circle', PitchCircle);
