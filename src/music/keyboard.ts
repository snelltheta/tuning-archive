// Keyboard geometry, computed at build time so keyboards render with scripts off.
import { hexStep, type HexLayout } from './edo';

export interface Key {
  step: number;
  /** centre x, y in the SVG's units */
  x: number;
  y: number;
  /** polygon or rect points */
  points: string;
  black?: boolean;
  /** column and row, for computer-keyboard mapping */
  col: number;
  row: number;
}

export interface KeyboardGeometry {
  keys: Key[];
  width: number;
  height: number;
  shape: 'hex' | 'piano' | 'steps';
}

const SQ3 = Math.sqrt(3);

/**
 * Pointy-top hexes in axial coordinates (q, r); r grows downward, so (1, -1) is up-right.
 * Step 0 sits in the second row from the bottom, one column in from the left.
 */
export function hexKeyboard(layout: Pick<HexLayout, 'right' | 'upLeft'>, cols = 12, rowsAbove = 3, rowsBelow = 1, R = 20): KeyboardGeometry {
  const keys: Key[] = [];
  for (let r = -rowsAbove; r <= rowsBelow; r++) {
    const qMin = Math.ceil(-1 - r / 2);
    const qMax = Math.floor(cols - 1 - r / 2);
    for (let q = qMin; q <= qMax; q++) {
      const x = SQ3 * R * (q + r / 2);
      const y = 1.5 * R * r;
      keys.push({ step: hexStep(layout as HexLayout, q, r), x, y, points: '', col: q - qMin, row: r + rowsAbove });
    }
  }
  const minX = Math.min(...keys.map((k) => k.x)) - (SQ3 * R) / 2;
  const minY = Math.min(...keys.map((k) => k.y)) - R;
  const maxX = Math.max(...keys.map((k) => k.x)) + (SQ3 * R) / 2;
  const maxY = Math.max(...keys.map((k) => k.y)) + R;
  for (const k of keys) {
    k.x = round(k.x - minX);
    k.y = round(k.y - minY);
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 90);
      // 1px gap between keys
      pts.push(`${round(k.x + (R - 1) * Math.cos(a))},${round(k.y + (R - 1) * Math.sin(a))}`);
    }
    k.points = pts.join(' ');
  }
  return { keys, width: round(maxX - minX), height: round(maxY - minY), shape: 'hex' };
}

/** Piano-style keyboard for 12-note tunings that aren't EDOs: two octaves from step 0. */
export function pianoKeyboard(octaves = 2, W = 30, H = 120): KeyboardGeometry {
  const white = [0, 2, 4, 5, 7, 9, 11];
  const blackAfter: Record<number, number> = { 0: 1, 2: 3, 5: 6, 7: 8, 9: 10 };
  const keys: Key[] = [];
  let col = 0;
  for (let o = 0; o < octaves; o++) {
    for (const w of white) {
      const x = col * W;
      keys.push({ step: o * 12 + w, x: x + W / 2, y: H / 2, points: `${x + 0.5},0 ${x + W - 0.5},0 ${x + W - 0.5},${H} ${x + 0.5},${H}`, col, row: 1 });
      col++;
    }
  }
  // top C
  keys.push({ step: octaves * 12, x: col * W + W / 2, y: H / 2, points: `${col * W + 0.5},0 ${col * W + W - 0.5},0 ${col * W + W - 0.5},${H} ${col * W + 0.5},${H}`, col, row: 1 });
  const whites = keys.length;
  for (let o = 0; o < octaves; o++) {
    for (const [w, b] of Object.entries(blackAfter)) {
      const wi = o * 7 + white.indexOf(Number(w));
      const x = (wi + 1) * W - W * 0.3;
      const bw = W * 0.6;
      const bh = H * 0.6;
      keys.push({ step: o * 12 + b, x: x + bw / 2, y: bh / 2, points: `${round(x)},0 ${round(x + bw)},0 ${round(x + bw)},${bh} ${round(x)},${bh}`, black: true, col: wi, row: 0 });
    }
  }
  return { keys, width: whites * W, height: H, shape: 'piano' };
}

/**
 * Two-row step keyboard: one key per step, low to high, alternating between the
 * lower and upper row like a staggered piano. Two periods for small tunings, one for large.
 */
export function stepKeyboard(n: number, W = 34, H = 56): KeyboardGeometry {
  const periods = n <= 12 ? 2 : 1;
  const total = n * periods + 1;
  const keys: Key[] = [];
  for (let s = 0; s < total; s++) {
    const row = s % 2 === 0 ? 1 : 0;
    const x = (s / 2) * W;
    const y = row * H;
    keys.push({ step: s, x: x + W / 2, y: y + H / 2, points: `${round(x + 1)},${y + 1} ${round(x + W - 1)},${y + 1} ${round(x + W - 1)},${y + H - 1} ${round(x + 1)},${y + H - 1}`, col: Math.floor(s / 2), row });
  }
  return { keys, width: round(((total - 1) / 2) * W + W), height: 2 * H, shape: 'steps' };
}

function round(x: number) {
  return Math.round(x * 10) / 10;
}
