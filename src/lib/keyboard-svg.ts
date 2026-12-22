// One function draws every keyboard, at build time and in the keyboard tool's picker.
import { hexKeyboard, pianoKeyboard, stepKeyboard } from '../music/keyboard';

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
  const large = !!opts.large;
  const geo =
    t.keyboard.type === 'hex'
      ? hexKeyboard(t.keyboard, large ? 16 : 12, large ? 4 : 3, large ? 2 : 1)
      : t.keyboard.type === 'piano'
        ? pianoKeyboard(2)
        : stepKeyboard(N);
  const litSet = new Set(opts.lit ?? [...Array(N).keys()]);
  const ringSet = new Set(opts.ring ?? []);
  const keys = [...geo.keys].sort((a, b) => Number(!!a.black) - Number(!!b.black));
  const nameOf = (s: number) => t.names[mod(s, N)] ?? String(mod(s, N));
  const hue = (s: number) => Math.round((360 * mod(s, N)) / N);
  const maxRow = Math.max(...geo.keys.map((x) => x.row));
  const kbRow = (k: (typeof keys)[number]) => {
    if (geo.shape === 'hex') return maxRow - k.row <= 3 ? 3 - (maxRow - k.row) : -1;
    return k.row === 1 ? 3 : 2;
  };
  const fontSize = geo.shape === 'hex' ? (N > 41 ? 7.5 : 9.5) : 10;
  const label = opts.label ?? `Keyboard for ${t.name}${opts.lit ? `, with ${litSet.size} notes lit` : ''}`;
  const parts: string[] = [];
  parts.push(`<svg viewBox="0 0 ${geo.width} ${geo.height}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">`);
  for (const k of keys) {
    const isLit = litSet.has(mod(k.step, N));
    const row = kbRow(k);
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
    const cls = ['key', isLit ? 'lit' : '', ringSet.has(k.step) ? 'ring' : '', mod(k.step, N) === 0 ? 'root' : ''].filter(Boolean).join(' ');
    const rowAttrs = row >= 0 ? ` data-kbrow="${row}" data-kbcol="${k.col}"` : '';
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
  const short = name.replace(/ half-flat$/, '½♭').replace(/ half-sharp$/, '½♯');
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
