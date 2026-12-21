// Chord matcher: a chord is defined once by target ratios, then matched in every tuning.
import { ratioCents } from './ratio';
import { mod } from './scales';

export interface ChordRecord {
  id: string;
  name: string;
  aka?: string[];
  ratios: string[];
  tolerance_cents: number;
  /** 12-note version, in semitones from the root. */
  semitones: number[];
  summary?: string;
  sources?: { name: string; url: string }[];
  status?: 'unverified' | 'verified';
}

export interface ChordMatch {
  /** Root step index (0 for EDOs). */
  root: number;
  /** Absolute step indexes (may exceed one period) for each chord tone. */
  steps: number[];
  /** Error of each tone in cents (tuning minus just). */
  errors: number[];
  maxError: number;
}

/**
 * A chord is in a tuning when every interval from the root has a step within
 * its tolerance. Every step is tried as root; the best root wins.
 */
export function matchChord(
  chordRatios: string[],
  tolerance: number,
  cents: number[],
  period: number,
  equal: boolean,
): ChordMatch | null {
  const N = cents.length;
  const targets = chordRatios.map((r) => ratioCents(r));
  const at = (i: number) => Math.floor(i / N) * period + cents[mod(i, N)];
  let best: ChordMatch | null = null;
  const roots = equal ? [0] : [...Array(N).keys()];
  for (const r of roots) {
    const base = at(r);
    const steps: number[] = [];
    const errors: number[] = [];
    for (const t of targets) {
      // search steps near the target
      const guess = r + Math.round((t / period) * N);
      let bestJ = guess;
      let bestE = Infinity;
      for (let j = guess - N; j <= guess + N; j++) {
        const e = at(j) - base - t;
        if (Math.abs(e) < Math.abs(bestE) - 1e-9) {
          bestE = e;
          bestJ = j;
        }
      }
      steps.push(bestJ);
      errors.push(bestE);
    }
    const maxError = Math.max(...errors.map(Math.abs));
    if (maxError <= tolerance + 1e-9 && (!best || maxError < best.maxError - 1e-9)) {
      best = { root: r, steps, errors, maxError };
    }
  }
  return best;
}

/** Root degrees of a scale (mod n) on which every chord step is also a scale degree. */
export function chordRootsInScale(chordSteps: number[], degrees: number[], n: number): number[] {
  const set = new Set(degrees);
  const rel = chordSteps.map((s) => s - chordSteps[0]);
  return degrees.filter((d) => rel.every((x) => set.has(mod(d + x, n))));
}
