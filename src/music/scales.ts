// Scales as subsets of a tuning's steps: MOS finder, modes, containment.

export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Degrees made by stacking a generator from `from` to `to` (inclusive), reduced and sorted. */
export function chainDegrees(n: number, g: number, from: number, to: number): number[] {
  const set = new Set<number>();
  for (let k = from; k <= to; k++) set.add(mod(k * g, n));
  return [...set].sort((a, b) => a - b);
}

export function stepPattern(degrees: number[], n: number): number[] {
  return degrees.map((d, i) => (i + 1 < degrees.length ? degrees[i + 1] : n) - d);
}

/** Interval sizes spanning k scale steps, from every degree. */
function kStepSizes(degrees: number[], n: number, k: number): Set<number> {
  const N = degrees.length;
  const out = new Set<number>();
  for (let i = 0; i < N; i++) {
    const j = i + k;
    const top = degrees[j % N] + Math.floor(j / N) * n;
    out.add(top - degrees[i]);
  }
  return out;
}

/** A MOS has exactly two step sizes and at most two sizes for every k-step interval. */
export function isMOS(degrees: number[], n: number): boolean {
  const N = degrees.length;
  if (N < 2) return false;
  if (kStepSizes(degrees, n, 1).size !== 2) return false;
  for (let k = 2; k < N; k++) if (kStepSizes(degrees, n, k).size > 2) return false;
  return true;
}

/** "5L 2s" for a MOS, or null. */
export function mosSignature(degrees: number[], n: number): string | null {
  if (!isMOS(degrees, n)) return null;
  const steps = stepPattern(degrees, n);
  const L = Math.max(...steps);
  const nL = steps.filter((x) => x === L).length;
  return `${nL}L ${steps.length - nL}s`;
}

/** Rotate a scale so that degree index i becomes the root. */
export function rotate(degrees: number[], n: number, i: number): number[] {
  const r = degrees[i];
  return degrees.map((d) => mod(d - r, n)).sort((a, b) => a - b);
}

export function sameDegrees(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Index of the rotation of `b` that equals `a`, or -1. */
export function modeIndex(a: number[], b: number[], n: number): number {
  if (a.length !== b.length) return -1;
  for (let i = 0; i < b.length; i++) if (sameDegrees(rotate(b, n, i), a)) return i;
  return -1;
}

/** A is inside B: every degree of A is in B (same root), and A is smaller. */
export function isInside(a: number[], b: number[]): boolean {
  if (a.length >= b.length) return false;
  const set = new Set(b);
  return a.every((d) => set.has(d));
}

export interface MosResult {
  size: number;
  degrees: number[];
  signature: string;
  generator: { steps: number; from: number; to: number };
}

/** Every MOS of the given sizes from a generator, as the chain 0..N-1 (generator going up). */
export function mosFromGenerator(n: number, g: number, sizes: number[] = [5, 6, 7, 8, 9, 10, 11, 12]): MosResult[] {
  const out: MosResult[] = [];
  for (const N of sizes) {
    if (N >= n) continue;
    const degrees = chainDegrees(n, g, 0, N - 1);
    if (degrees.length !== N) continue;
    const sig = mosSignature(degrees, n);
    if (!sig) continue;
    out.push({ size: N, degrees, signature: sig, generator: { steps: g, from: 0, to: N - 1 } });
  }
  return out;
}

/** Find a generator chain that rebuilds the degrees, if any (from in [-N, 0]). */
export function findGenerator(degrees: number[], n: number, gens: number[]): { steps: number; from: number; to: number } | null {
  const N = degrees.length;
  for (const g of gens) {
    for (let from = -(N - 1); from <= 0; from++) {
      const d = chainDegrees(n, g, from, from + N - 1);
      if (sameDegrees(d, degrees)) return { steps: g, from, to: from + N - 1 };
    }
  }
  return null;
}

const DIATONIC_MODES = ['Ionian (major)', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian (natural minor)', 'Locrian'];
const PENTATONIC_MODES = ['Major pentatonic', 'Suspended (Egyptian)', 'Blues minor (Man Gong)', 'Blues major (Ritusen)', 'Minor pentatonic'];

/** Familiar names for modes of the diatonic and pentatonic patterns. */
export function modeName(degrees: number[], n: number): string | null {
  const steps = stepPattern(degrees, n);
  const L = Math.max(...steps);
  const s = Math.min(...steps);
  if (L === s) return null;
  const pat = steps.map((x) => (x === L ? 'L' : 's')).join('');
  const sizes = new Set(steps);
  if (sizes.size !== 2) return null;
  if (degrees.length === 7) {
    const ion = 'LLsLLLs';
    for (let i = 0; i < 7; i++) if (ion.slice(i) + ion.slice(0, i) === pat) return DIATONIC_MODES[i];
  }
  if (degrees.length === 5) {
    const maj = 'ssLsL';
    for (let i = 0; i < 5; i++) if (maj.slice(i) + maj.slice(0, i) === pat) return PENTATONIC_MODES[i];
  }
  return null;
}
