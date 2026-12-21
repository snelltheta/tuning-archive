// Small helpers shared by page templates.
import type { DTuning } from './types';

export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Frequency of any step (any octave) of a derived tuning. */
export function keyFreq(t: DTuning, step: number): number {
  const N = t.size;
  const oct = Math.floor(step / N);
  return t.rootHz * Math.pow(2, (oct * t.periodCents + t.cents[mod(step, N)]) / 1200);
}

export function fmtCents(c: number, digits = 1): string {
  return c.toFixed(digits);
}

/** "+3.2" / "−1.9" with a real minus sign. */
export function fmtErr(c: number, digits = 1): string {
  const s = Math.abs(c).toFixed(digits);
  if (Number(s) === 0) return (0).toFixed(digits);
  return (c > 0 ? '+' : '−') + s;
}

export function sharpFlat(c: number, digits = 1): string {
  const s = Math.abs(c).toFixed(digits);
  if (Number(s) === 0) return 'exact';
  return `${s} cents ${c > 0 ? 'sharp' : 'flat'}`;
}

export function plural(n: number, one: string, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

export function round2(x: number) {
  return Math.round(x * 100) / 100;
}
