// One function draws every keyboard, at build time and in the keyboard tool's picker.
import { shortNoteName } from './note-names';
import { hexKeyboard, pianoKeyboard, stepKeyboard } from '../music/keyboard';
import { hexRows, HEX_GRIDS } from '../music/edo';

export interface KeyboardTuning {
  id: string;
  name: string;
  size: number;
  rootHz: number;
  periodCents: number;
  cents: number[];
  names: (string | null)[];
  keyboard: { type: 'hex'; right: number; upRight: number; upLeft: number; fallback: boolean } | { type: 'piano' } | { type: 'steps' };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function freqOf(t: KeyboardTuning, step: number): number {
  const N = t.size;
  const oct = Math.floor(step / N);
  return t.rootHz * Math.pow(2, (oct * t.periodCents + t.cents[mod(step, N)]) / 1200);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function keyboardSvg(t: KeyboardTuning, opts: { lit?: number[]; ring?: number[]; large?: boolean; label?: string } = {}): { svg: string; shape: string } {
  const N = t.size;
  const usual = opts.large ? HEX_GRIDS.large : HEX_GRIDS.page;
  const grid = (t.keyboard.type === 'hex' && hexRows(t.keyboard, N, usual)) || usual;
  const geo =
    t.keyboard.type === 'hex'
      ? hexKeyboard(t.keyboard, grid)
      : t.keyboard.type === 'piano'
        ? pianoKeyboard(2)
        : stepKeyboard(N);
  const litSet = new Set(opts.lit ?? [...Array(N).keys()]);
  const ringSet = new Set(opts.ring ?? []);
  const keys = [...geo.keys].sort((a, b) => Number(!!a.black) - Number(!!b.black));
  const nameOf = (s: number) => t.names[mod(s, N)] ?? String(mod(s, N));
  const hue = (s: number) => Math.round((360 * mod(s, N)) / N);
  const maxRow = Math.max(...geo.keys.map((x) => x.row));
  // Typing keys for each on-screen key, by physical position (see client/keyboard.ts): "t:u",
  // t the typing row (0 numbers, 1 QWERTY, 2 ASDF, 3 ZXCV) and u its place along the row in
  // key widths, each row half a key left of the one below (Z is 0, A -0.5, Q -1, 1 -1.5).
  const HEX_W = Math.sqrt(3) * 20;
  const rootRow = grid.above;
  const root = geo.keys.find((k) => k.step === 0 && k.row === rootRow) ?? geo.keys[0];
  // The hex row the Z row plays: the bottom one, but never more than two below the root's, so
  // the typing keys start near the root and go up from there.
  const zRow = Math.min(maxRow, rootRow + 2);
  const half = (u: number) => String(Math.round(u * 2) / 2);
  const typing = (k: (typeof keys)[number]): string[] => {
    if (geo.shape === 'hex') {
      // Four rows of hexes are the four typing rows, root on the first letter key of its row;
      // neighbouring typing keys are neighbouring hexes.
      const t = 3 - (zRow - k.row);
      const t0 = 3 - (zRow - root.row);
      if (t < 0 || t > 3) return [];
      return [`${t}:${half((k.x - root.x) / HEX_W + (t0 - 3) / 2)}`];
    }
    if (geo.shape === 'piano') {
      // Tracker layout: Z row white keys from the low C, S D G H J the black keys between;
      // Q row white keys from the next C, 2 3 5 6 7 the black keys.
      const lowRows = k.black ? `2:${k.col + 0.5}` : `3:${k.col}`;
      const highRows = k.black ? `0:${half(k.col - 7.5)}` : `1:${k.col - 8}`;
      return k.col >= 7 ? [highRows, lowRows] : [lowRows]; // upper rows from the second C up
    }
    // Two-row steps: the zigzag runs Z S X D C F... from the root. Q 2 W 3 E... run the same
    // zigzag from the second octave on a small tuning (two octaves drawn), so all four typing
    // rows play; on a long one (one octave drawn) they carry on where the Z and A rows end.
    const s = k.step;
    const lowRows = s % 2 === 0 ? `3:${s / 2}` : `2:${(s - 1) / 2 + 0.5}`;
    const j = s - (N <= 12 ? N : 20);
    if (j < 0) return [lowRows];
    const highRows = j % 2 === 0 ? `1:${j / 2 - 1}` : `0:${half((j - 1) / 2 - 0.5)}`;
    return [highRows, lowRows];
  };
  const fontSize = geo.shape === 'hex' ? (N > 41 ? 7.5 : 9.5) : 10;
  const label = opts.label ?? `Keyboard for ${t.name}${opts.lit ? `, with ${litSet.size} notes lit` : ''}`;
  const parts: string[] = [];
  parts.push(`<svg viewBox="0 0 ${geo.width} ${geo.height}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet" data-n="${N}">`);
  for (const k of keys) {
    const isLit = litSet.has(mod(k.step, N));
    const fill =
      geo.shape === 'piano'
        ? k.black
          ? isLit
            ? `hsl(${hue(k.step)} 45% 28%)`
            : '#333'
          : isLit
            ? `hsl(${hue(k.step)} 55% 88%)`
            : '#d8d8d8'
        : isLit
          ? `hsl(${hue(k.step)} 45% 32%)`
          : '#2b2b2b';
    // Pressed colour, set explicitly: a CSS filter on an SVG shape is drawn over its
    // bounding box on some phones, which shows as a rectangle around the hexagon.
    const downFill =
      geo.shape === 'piano'
        ? k.black
          ? isLit
            ? `hsl(${hue(k.step)} 60% 45%)`
            : '#5a5a5a'
          : isLit
            ? `hsl(${hue(k.step)} 70% 72%)`
            : '#ffffff'
        : isLit
          ? `hsl(${hue(k.step)} 62% 54%)`
          : '#575757';
    const textFill = geo.shape === 'piano' && !k.black ? '#111' : isLit ? '#fff' : '#a3a3a3';
    const cls = ['key', k.black ? 'black' : '', isLit ? 'lit' : '', ringSet.has(k.step) ? 'ring' : '', mod(k.step, N) === 0 ? 'root' : ''].filter(Boolean).join(' ');
    const ty = typing(k);
    const rowAttrs = ty.length ? ` data-keys="${ty.join(' ')}"` : '';
    parts.push(`<g class="${cls}" data-step="${k.step}" data-freq="${freqOf(t, k.step).toFixed(3)}"${rowAttrs}>`);
    parts.push(`<polygon points="${k.points}" style="--f:${fill};--fd:${downFill}"/>`);
    if (!(geo.shape === 'piano' && k.black && !isLit)) {
      const y = geo.shape === 'piano' ? (k.black ? k.y + 22 : k.y + 42) : k.y + fontSize / 3;
      parts.push(`<title>${esc(nameOf(k.step))}</title>`);
      parts.push(keyLabel(nameOf(k.step), k.x, y, keyWidth(k.points) - (geo.shape === 'hex' ? 3 : 4), fontSize, textFill));
    }
    parts.push('</g>');
  }
  parts.push('</svg>');
  return { svg: parts.join(''), shape: geo.shape };
}

/** Width of a key from its polygon points. */
function keyWidth(points: string): number {
  const xs = points.split(' ').map((p) => Number(p.split(',')[0]));
  return Math.max(...xs) - Math.min(...xs);
}

/** Rough text width in SVG units: system sans-serif glyphs average a little over half the size. */
const textWidth = (s: string, size: number) => [...s].length * size * 0.62;

/** A note name drawn to fit its key: "half-flat" written as ½♭ (the full name is in the
 *  key's title), a two-word name on two lines, and the size cut until it fits. */
export function keyLabel(name: string, x: number, y: number, room: number, size: number, fill: string): string {
  const short = shortNoteName(name);
  const r = (v: number) => Math.round(v * 10) / 10;
  const attrs = (fs: number) => `x="${x}" font-size="${r(fs)}" fill="${fill}" text-anchor="middle"`;
  const fit = (lines: string[]) => Math.min(size, ...lines.map((l) => (size * room) / Math.max(textWidth(l, size), 1)));
  const words = short.split(' ');
  if (textWidth(short, size) <= room || words.length < 2) {
    return `<text ${attrs(fit([short]))} y="${r(y)}">${esc(short)}</text>`;
  }
  const lines = [words[0], words.slice(1).join(' ')];
  const fs = fit(lines);
  return `<text ${attrs(fs)} y="${r(y - fs * 0.55)}"><tspan x="${x}">${esc(lines[0])}</tspan><tspan x="${x}" dy="${r(fs * 1.1)}">${esc(lines[1])}</tspan></text>`;
}
