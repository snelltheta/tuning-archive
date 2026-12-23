// Pitch circle: every step of a tuning placed around a circle, the scale's notes lit and joined.
// Two views share one drawing function:
//   pitch  - angle = cents above the root, so the octave closes the circle (12-note piano ticks outside)
//   chain  - notes ordered by a generator (the fifth, or a MOS scale's generator), so a MOS scale
//            shows as one unbroken arc; 12-note tunings label each fifth's distance from pure
// Drawn at build time so it shows without scripts; client/circle.ts lights notes as they sound.
import { shortNoteName, nameWidth } from './note-names';
import type { DTuning } from './types';

export interface CircleOptions {
  /** Steps to light (scale degrees); all steps when omitted. */
  lit?: number[];
  view: 'pitch' | 'chain';
  /** Generator in steps for the chain view (must be coprime with the size). */
  generator?: number;
  /** Label each fifth with its distance from pure (12-note tunings, chain view). */
  fifthLabels?: boolean;
  label: string;
}

export const CIRCLE_W = 340;
const W = CIRCLE_W;
const C = W / 2;
export const CIRCLE_R = 118;
const R = CIRCLE_R;
const PURE_FIFTH = 701.955;

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

/** Generator to use for the chain view, or null if the tuning has none that reaches every note. */
export function chainGenerator(t: DTuning, scaleGenerator?: number): number | null {
  const n = t.size;
  if (scaleGenerator && gcd(scaleGenerator, n) === 1) return scaleGenerator;
  if (n === 12 && t.kind !== 'edo') return 7; // named 12-note tunings: C G D A E B F# ...
  if (t.kind === 'edo' && gcd(t.fifth.step, n) === 1) return t.fifth.step;
  return null;
}

function modInverse(g: number, n: number): number {
  for (let x = 1; x < n; x++) if ((g * x) % n === 1) return x;
  return 1;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const f2 = (x: number) => Math.round(x * 100) / 100;

export function circleSvg(t: DTuning, o: CircleOptions): string {
  const n = t.size;
  const period = t.periodCents;
  const all = !o.lit;
  const lit = new Set(o.lit ?? t.steps.map((s) => s.i));
  const inv = o.view === 'chain' && o.generator ? modInverse(o.generator, n) : 0;
  // Angle in degrees from the top, clockwise.
  const angle = (step: number) => (o.view === 'chain' ? (((step * inv) % n) * 360) / n : (t.cents[step] / period) * 360);
  const at = (deg: number, r: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return { x: f2(C + r * Math.cos(a)), y: f2(C + r * Math.sin(a)) };
  };
  const parts: string[] = [];
  parts.push(`<circle class="pc-ring" cx="${C}" cy="${C}" r="${R}" />`);

  // 12-note piano positions, for comparison (pitch view, octave-repeating tunings only).
  if (o.view === 'pitch' && Math.abs(period - 1200) < 0.01) {
    for (let k = 0; k < 12; k++) {
      const a = at(k * 30, R + 9);
      const b = at(k * 30, R + 17);
      parts.push(`<line class="pc-piano" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" />`);
    }
  }

  // Chain view: lit notes that are neighbours in the chain are joined by a thick arc, so a MOS
  // scale reads as one unbroken stretch of the circle.
  if (o.view === 'chain' && !all) {
    for (const s of lit) {
      const next = (s + (o.generator ?? 0)) % n;
      if (!lit.has(next)) continue;
      const a = at(angle(s), R);
      const b = at(angle(next), R);
      parts.push(`<path class="pc-arc" d="M${a.x} ${a.y} A${R} ${R} 0 0 1 ${b.x} ${b.y}" />`);
    }
  }
  // A scale's notes joined by lines in pitch order, in both views: in the pitch view a polygon,
  // in the chain view a star (the scale's path through the circle of fifths). The full tuning
  // gets no lines: the ring itself is its path.
  if (!all && lit.size >= 3 && lit.size < n) {
    const order = [...lit].sort((p, q) => t.cents[p] - t.cents[q]);
    const pts = order.map((s) => { const q = at(angle(s), R); return `${q.x},${q.y}`; }).join(' ');
    parts.push(`<polygon class="pc-shape${o.view === 'chain' ? ' pc-star' : ''}" points="${pts}" />`);
    // Pitch view: each side of the shape shows how many steps it spans, between its corners.
    if (o.view === 'pitch' && lit.size <= 16) {
      order.forEach((a, i) => {
        const b = order[(i + 1) % order.length];
        const steps = (b - a + n) % n;
        const pa = at(angle(a), R);
        const pb = at(angle(b), R);
        const mx = (pa.x + pb.x) / 2 - C;
        const my = (pa.y + pb.y) / 2 - C;
        const len = Math.hypot(mx, my) || 1;
        const k = Math.max(0, len - 13) / len; // just inside the side
        parts.push(`<text class="pc-edge" x="${f2(C + mx * k)}" y="${f2(C + my * k)}">${steps}</text>`);
      });
    }
  }

  // Fifth labels for 12-note tunings: distance of each fifth from pure, between neighbours on the circle.
  if (o.view === 'chain' && o.fifthLabels && n === 12) {
    for (let k = 0; k < 12; k++) {
      const lo = (k * 7) % 12;
      const hi = ((k + 1) * 7) % 12;
      let size = t.cents[hi] - t.cents[lo];
      if (size < 0) size += 1200;
      const err = size - PURE_FIFTH;
      const p = at(((k + 0.5) * 360) / 12, R + 22);
      if (Math.abs(err) < 0.05) continue; // pure fifths stay unlabelled
      const txt = `${err > 0 ? '+' : '−'}${Math.abs(err).toFixed(1)}`;
      parts.push(`<text class="pc-fifth${Math.abs(err) > 15 ? ' pc-wolf' : ''}" x="${p.x}" y="${p.y}">${txt}</text>`);
    }
  }

  // Notes: small for unlit steps, larger for lit ones; names when they fit.
  // Names: always for up to 31 steps (smaller type past 24), otherwise only for a small lit scale.
  const showNames = n <= 31 || (!all && lit.size <= 16);
  const small = all && n > 24;
  // Name positions for lit notes, worked out together so neighbours don't collide: each name
  // sits by its own width and direction clear of the ring and its dot (sized for the enlarged,
  // sounding look), and steps one row further in (or out) if it would hit the one before it.
  const labelAt = new Map<number, { x: number; y: number }>();
  if (showNames) {
    const BIG = 15;
    const size = small ? 8.5 : 11;
    const outside = o.view === 'chain' && !o.fifthLabels;
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const order = t.steps.filter((s) => lit.has(s.i)).sort((a, b) => angle(a.i) - angle(b.i));
    for (const s of order) {
      const name = shortNoteName(s.name ?? String(s.i));
      const dot = n > 41 ? 5 : 7;
      const a = (angle(s.i) * Math.PI) / 180;
      const reach = (fs: number) => (Math.abs(Math.sin(a)) * nameWidth(name, fs, true)) / 2 + (Math.abs(Math.cos(a)) * fs * 1.25) / 2;
      const w = nameWidth(name, size), h = size * 1.25;
      // Candidate spots: the usual side of the ring, a row further each time, then the other side.
      const spots: number[] = [];
      for (const side of outside ? [1, -1] : [-1]) for (let level = 0; level < 4; level++) spots.push(side > 0 ? R + dot + 4 + reach(BIG) + level * (h + 1) : R - dot - 4 - reach(BIG) - level * (h + 1));
      let best: { x: number; y: number } | null = null;
      for (const rr of spots) {
        const q = at(angle(s.i), rr);
        const box = { x0: q.x - w / 2, x1: q.x + w / 2, y0: q.y - h / 2, y1: q.y + h / 2 };
        const inDrawing = box.x0 >= 1 && box.y0 >= 1 && box.x1 <= W - 1 && box.y1 <= W - 1;
        if (inDrawing && !placed.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) {
          best = q;
          placed.push(box);
          break;
        }
      }
      if (!best) {
        best = at(angle(s.i), spots[0]);
        placed.push({ x0: best.x - w / 2, x1: best.x + w / 2, y0: best.y - h / 2, y1: best.y + h / 2 });
      }
      labelAt.set(s.i, best!);
    }
  }
  for (const s of t.steps) {
    const on = lit.has(s.i);
    const p = at(angle(s.i), R);
    const r = on ? (n > 41 ? 5 : 7) : n > 41 ? 1.6 : 2.6;
    const full = s.name ?? String(s.i);
    const name = shortNoteName(full);
    parts.push(
      `<g class="pc-note${on ? ' lit' : ''}${s.i === 0 ? ' root' : ''}" data-step="${s.i}" data-freq="${s.freq}" data-name="${esc(name)}"><title>${esc(full)} · ${s.cents.toFixed(1)} cents</title><circle cx="${p.x}" cy="${p.y}" r="${r}" />` +
        (on && showNames
          ? (() => { const q = labelAt.get(s.i)!; return `<text x="${q.x}" y="${q.y}"${small ? ' class="pc-small"' : ''}>${esc(name)}</text>`; })()
          : !showNames || (all && n > 31)
            ? // Crowded circles: every note still gets a tiny name, staggered in two rings
              // when very crowded; a sounding note's name grows (see site.css).
              (() => { const q = at(angle(s.i), R - (n > 53 && s.i % 2 ? 21 : 12)); return `<text class="pc-tiny" x="${q.x}" y="${q.y}">${esc(name)}</text>`; })()
            : '') +
        `</g>`,
    );
  }
  // The note or notes sounding, large in the middle where a finger doesn't cover them.
  parts.push(`<text class="pc-callout" x="${C}" y="${C}" aria-hidden="true"></text>`);
  return `<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="${esc(o.label)}" class="pc-svg">${parts.join('')}</svg>`;
}
