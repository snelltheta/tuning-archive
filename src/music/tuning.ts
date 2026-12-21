// Any tuning, from EDO divisions, cents or ratios. All pitch math on the site goes through here.
import { parseRatio, ratioCents } from './ratio';

export type TuningKind = 'edo' | 'edt' | 'ji' | 'temperament' | 'world' | 'archive';

export interface Source {
  name: string;
  url: string;
}

export interface TuningRecord {
  id: string;
  kind: TuningKind;
  name: string;
  aka?: string[];
  period: { ratio: string };
  divisions?: number;
  cents?: number[];
  ratios?: string[];
  /** Optional frequency of step 0 in Hz. */
  rootHz?: number;
  /** Optional: name of step 0 (e.g. "D" for maqam Bayati). Default C. */
  rootName?: string;
  /** Optional note names, one per step, for tunings with their own naming. */
  noteNames?: string[];
  sources: Source[];
  status?: 'unverified' | 'verified';
  /** Free-form short tagline written by us (one plain sentence). */
  summary?: string;
  related?: string[];
  /** Historical temperaments: how the fifths are tempered, which rebuilds `cents`. */
  fifths?: { from: string; tempering: { fifth: string; comma: string; fraction: string }[] };
}

export const A4 = 440;
export const MIDDLE_C_12 = A4 * Math.pow(2, -9 / 12);

export function periodCents(t: TuningRecord): number {
  return ratioCents(t.period.ratio);
}

/** Cents of every step within one period, starting with 0. */
export function stepCents(t: TuningRecord): number[] {
  const p = periodCents(t);
  if (t.kind === 'edo' || t.kind === 'edt') {
    const n = t.divisions!;
    return Array.from({ length: n }, (_, k) => (k * p) / n);
  }
  if (t.cents) return [...t.cents];
  if (t.ratios) return t.ratios.map((r) => ratioCents(r));
  throw new Error(`Tuning ${t.id} has no steps`);
}

export function size(t: TuningRecord): number {
  if (t.divisions) return t.divisions;
  return (t.cents ?? t.ratios)!.length;
}

export function isEqual(t: TuningRecord): boolean {
  return (t.kind === 'edo' || t.kind === 'edt') && !!t.divisions;
}

export function bestFifthSteps(n: number): number {
  return Math.round(n * Math.log2(3 / 2));
}

/** Frequency of step 0. A4 = 440 Hz; middle C is the root unless the data says otherwise. */
export function rootHz(t: TuningRecord): number {
  if (t.rootHz) return t.rootHz;
  if (t.kind === 'edo') {
    // Root is C4 placed so that A (three fifths up, octave-reduced) is exactly 440 Hz,
    // which matches the 31 EDO app (C4 = 263.09 Hz) and 12 EDO (C4 = 261.63 Hz).
    const n = t.divisions!;
    const aStep = (((3 * bestFifthSteps(n)) % n) + n) % n;
    return A4 / Math.pow(2, aStep / n);
  }
  const cents = stepCents(t);
  const m = t.rootName ? /^([A-G])(#|b)?(?: (half-flat|koron))?$/.exec(t.rootName) : null;
  if (m && m[1] + (m[2] ?? '') !== 'C') {
    // Tonic named in 12-note terms (e.g. D, E half-flat): place it at its usual pitch.
    const pc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const semis = pc[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) - (m[3] ? 0.5 : 0);
    return MIDDLE_C_12 * Math.pow(2, semis / 12);
  }
  if (cents.length === 12 && (t.rootName ?? 'C') === 'C') {
    // 12-note tunings: the tuning's own A is 440 Hz.
    return A4 / Math.pow(2, cents[9] / 1200);
  }
  return MIDDLE_C_12;
}

/** Cents of any (possibly negative or > period) step index, relative to step 0. */
export function stepToCents(t: TuningRecord, step: number, cents = stepCents(t), period = periodCents(t)): number {
  const n = cents.length;
  const oct = Math.floor(step / n);
  const k = step - oct * n;
  return oct * period + cents[k];
}

export function stepFreq(t: TuningRecord, step: number): number {
  return rootHz(t) * Math.pow(2, stepToCents(t, step) / 1200);
}

/** Rebuild a historical temperament's 12 cents from its tempered fifths. */
export function centsFromFifths(spec: NonNullable<TuningRecord['fifths']>): number[] {
  const order = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#', 'F'];
  const pc: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const pure = ratioCents('3/2');
  const fifthSize = new Map<string, number>(); // keyed by lower note of the fifth
  for (const name of order) fifthSize.set(name, pure);
  for (const t of spec.tempering) {
    const [a, b] = t.fraction.split('/').map(Number);
    fifthSize.set(t.fifth, pure - (ratioCents(t.comma) * a) / b);
  }
  // Walk the circle of fifths from `from` (the lowest note of the chain) through 11 fifths.
  const start = order.indexOf(spec.from);
  const pos = new Map<string, number>();
  let c = 0;
  for (let i = 0; i < 12; i++) {
    const name = order[(start + i) % 12];
    pos.set(name, c);
    c += fifthSize.get(name)!;
  }
  const cRel = pos.get('C')!;
  const out = new Array(12).fill(0);
  for (const [name, v] of pos) {
    let x = (v - cRel) % 1200;
    if (x < 0) x += 1200;
    out[pc[name]] = x;
  }
  return out;
}

export function ratiosOf(t: TuningRecord): (string | null)[] {
  if (t.ratios) return t.ratios.map((r) => {
    const q = parseRatio(r);
    return `${q.n}/${q.d}`;
  });
  return stepCents(t).map(() => null);
}
