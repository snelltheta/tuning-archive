// <pitch-circle>: switches between the pitch and chain views, lights the dot of every note
// that sounds (any keyboard, Play button or demo), and plays like a keyboard: hold a finger on
// the ring to sound the nearest note, drag to move between notes, several fingers at once.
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
      // The sounding notes' names, large in the middle of the circle.
      const svg0 = this.querySelector('svg.pc-svg');
      const names = [...on].slice(0, 3).map((st) => svg0?.querySelector<SVGGElement>(`.pc-note[data-step="${st}"]`)?.dataset.name ?? String(st));
      const text = names.join(' ');
      // Large in the middle, smaller when several long names would run past the ring.
      const size = Math.min(26, 150 / Math.max(1, [...text].length * 0.62));
      for (const c of this.querySelectorAll<SVGTextElement>('.pc-callout')) {
        c.textContent = text;
        c.style.fontSize = `${size.toFixed(1)}px`;
      }
    };
    window.addEventListener('ta-note', (e) => {
      const d = (e as CustomEvent<NoteEventDetail>).detail;
      if (d.on) {
        const s = stepOf(d.freq);
        if (s >= 0) this.held.set(d.key, s);
      } else this.held.delete(d.key);
      paint();
    });
    // The circle plays only once "Play the circle" is on, so a page scroll that starts on it
    // scrolls as usual. While on, the whole drawing is for playing: no scrolling from it.
    // "Play the circle" sits in the middle of the circle; while playing it hides (the middle shows
    // the sounding note) and "Done playing" appears in the button row above, out of a finger's way.
    for (const b of this.querySelectorAll<HTMLButtonElement>('[data-pc-start]')) {
      b.disabled = false;
      b.addEventListener('click', () => this.setPlaying(true));
    }
    this.querySelector('[data-pc-done]')?.addEventListener('click', () => this.setPlaying(false));
    // Leaving the circle (scrolled well out of view) turns playing off again.
    new IntersectionObserver((es) => es.forEach((x) => !x.isIntersecting && this.setPlaying(false))).observe(this);
    // Play it like a keyboard: a finger on the ring sounds the nearest note for as long as it
    // stays down, and dragging moves it from note to note, snapping to the nearest. Several
    // fingers play several notes. A touch that starts in the middle or outside the ring is left
    // alone, so the page still scrolls from there.
    this.addEventListener('touchstart', (e) => this.touch(e, 'start'), { passive: false });
    this.addEventListener('touchmove', (e) => this.touch(e, 'move'), { passive: false });
    this.addEventListener('touchend', (e) => this.touch(e, 'end'), { passive: false });
    this.addEventListener('touchcancel', (e) => this.touch(e, 'end'), { passive: false });
    this.addEventListener('pointerdown', (e) => e.pointerType !== 'touch' && this.down(e));
    this.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.addEventListener(t, (e) => (e as PointerEvent).pointerType !== 'touch' && this.up(e as PointerEvent));
    // The same safety nets as the keyboard against a stuck note: let go of everything when the
    // page loses focus or is hidden, or the view switches, and drop fingers the browser no longer
    // lists as down.
    const all = () => this.releaseAll();
    window.addEventListener('blur', all);
    window.addEventListener('pagehide', all);
    document.addEventListener('visibilitychange', () => document.hidden && all());
    for (const b of buttons) b.addEventListener('click', all);
    for (const t of ['touchstart', 'touchend', 'touchcancel'] as const)
      document.addEventListener(t, (e) => this.dropLostTouches(e), { capture: true, passive: true });
  }

  playing = false;

  setPlaying(on: boolean) {
    this.playing = on;
    this.classList.toggle('is-playing', on);
    for (const b of this.querySelectorAll<HTMLElement>('[data-pc-start]')) b.hidden = on;
    const done = this.querySelector<HTMLElement>('[data-pc-done]');
    if (done) done.hidden = !on;
    if (!on) this.releaseAll();
  }

  /** Finger or pointer id -> the note it holds and the drawing it started on. */
  private fingers = new Map<string, { g: SVGGElement; svg: SVGSVGElement }>();

  private on(id: string, g: SVGGElement, svg: SVGSVGElement) {
    this.fingers.set(id, { g, svg });
    synth().noteOn(`pc-${id}`, Number(g.dataset.freq));
  }

  private off(id: string) {
    if (!this.fingers.delete(id)) return;
    synth().noteOff(`pc-${id}`);
  }

  /** Move a held finger: a new note only when it reaches a different one. */
  private slide(id: string, x: number, y: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    const g = this.nearest(f.svg, x, y, false);
    if (g && g !== f.g) this.on(id, g, f.svg);
  }

  private touch(e: TouchEvent, phase: 'start' | 'move' | 'end') {
    let handled = false;
    for (const t of Array.from(e.changedTouches)) {
      const id = `t${t.identifier}`;
      if (phase === 'end') {
        if (this.fingers.has(id)) {
          this.off(id);
          handled = true;
        }
      } else if (phase === 'move') {
        if (this.fingers.has(id)) {
          this.slide(id, t.clientX, t.clientY);
          handled = true;
        }
      } else {
        if (!this.playing) continue;
        const svg = (t.target as Element).closest?.<SVGSVGElement>('svg.pc-svg');
        const g = svg && this.nearest(svg, t.clientX, t.clientY, false);
        if (svg && g) {
          this.on(id, g, svg);
          handled = true;
        }
      }
    }
    // A finger on the ring keeps the page from scrolling or zooming while it plays.
    if (handled && e.cancelable) e.preventDefault();
  }

  private down(e: PointerEvent) {
    if (e.button > 0 || !this.playing) return;
    const svg = (e.target as Element).closest<SVGSVGElement>('svg.pc-svg');
    const g = svg && this.nearest(svg, e.clientX, e.clientY, false);
    if (!svg || !g) return;
    e.preventDefault();
    try {
      this.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer may already be gone */
    }
    this.on(`p${e.pointerId}`, g, svg);
  }

  private move(e: PointerEvent) {
    this.slide(`p${e.pointerId}`, e.clientX, e.clientY);
  }

  private up(e: PointerEvent) {
    this.off(`p${e.pointerId}`);
  }

  releaseAll() {
    for (const id of [...this.fingers.keys()]) this.off(id);
  }

  disconnectedCallback() {
    this.releaseAll();
  }

  private dropLostTouches(e: TouchEvent) {
    if (!this.fingers.size) return;
    const down = new Set(Array.from(e.touches, (t) => `t${t.identifier}`));
    const changed = new Set(Array.from(e.changedTouches, (t) => `t${t.identifier}`));
    for (const id of [...this.fingers.keys()]) {
      if (!id.startsWith('t') || down.has(id)) continue;
      if (changed.has(id) && e.type !== 'touchstart' && this.contains(e.target as Node)) continue;
      this.off(id);
    }
  }

  /** The note nearest a point by angle around the ring. When starting a note (onRing), the
   *  point must be on the ring band; a finger already holding a note snaps from anywhere. */
  private nearest(svg: SVGSVGElement, x: number, y: number, onRing: boolean): SVGGElement | null {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const pt = new DOMPoint(x, y).matrixTransform(m.inverse());
    const [cx, cy] = [RING.c, RING.c];
    const r = Math.hypot(pt.x - cx, pt.y - cy);
    if (onRing && (r < RING.r - RING.inside || r > RING.r + RING.outside)) return null;
    if (r < 8) return null; // too near the centre to tell a direction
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
