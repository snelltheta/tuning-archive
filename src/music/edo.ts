// EDO-specific math: best fifth, harmonic errors, keyboard layout and note names.
import { ratioCents } from './ratio';
import { bestFifthSteps } from './tuning';

export { bestFifthSteps };

export function patentStep(n: number, ratio: string): number {
  return Math.round((n * ratioCents(ratio)) / 1200);
}

/** Error in cents of the nearest step to a ratio (positive = sharp). */
export function edoError(n: number, ratio: string): number {
  const c = ratioCents(ratio);
  return (Math.round((n * c) / 1200) * 1200) / n - c;
}

export interface HexLayout {
  /** steps added by one key to the right */
  right: number;
  /** steps added by one key up-right */
  upRight: number;
  /** steps added by one key up-left */
  upLeft: number;
  fallback: boolean;
  fifth: number;
  wholeTone: number;
  semitone: number;
}

/**
 * The hex layout of the 31 EDO app generalised to any EDO n:
 * f = best fifth, w = 2f - n, s = 3n - 5f. Right = s, up-right = w, up-left = w - s.
 * If s or w - s is 0 or less, right = 1 and up-right = round(n / 6).
 */
export function hexLayout(n: number): HexLayout {
  const f = bestFifthSteps(n);
  const w = 2 * f - n;
  const s = 3 * n - 5 * f;
  if (s <= 0 || w - s <= 0) {
    const ur = Math.max(1, Math.round(n / 6));
    return { right: 1, upRight: ur, upLeft: ur - 1, fallback: true, fifth: f, wholeTone: w, semitone: s };
  }
  return { right: s, upRight: w, upLeft: w - s, fallback: false, fifth: f, wholeTone: w, semitone: s };
}

/** Step of hex (q, r) in axial coordinates; r grows downward, so up-right is (1, -1). */
export function hexStep(layout: HexLayout, q: number, r: number): number {
  // (1,0) -> right, (1,-1) -> upRight, (0,-1) -> upLeft
  return layout.right * q - layout.upLeft * r;
}

const NAMES_31 = [
  'C', 'C‡', 'C#', 'Db', 'Dd', 'D', 'D‡', 'D#', 'Eb', 'Ed', 'E', 'E‡', 'Fd', 'F', 'F‡', 'F#',
  'Gb', 'Gd', 'G', 'G‡', 'G#', 'Ab', 'Ad', 'A', 'A‡', 'A#', 'Bb', 'Bd', 'B', 'B‡', 'Cd',
];
const NAMES_12 = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export interface NoteSpelling {
  letter: string;
  /** sharps (+) or flats (-) */
  accidentals: number;
  /** ups (+) or downs (-) */
  ups: number;
}

/**
 * Note names for an EDO, one per step class, or null when the EDO has no
 * usable diatonic naming (layout fallback). 12 and 31 EDO use fixed tables
 * (31 matches the app spec); others use sharps/flats plus ups (^) and downs (v).
 */
export function edoSpellings(n: number): NoteSpelling[] | null {
  const L = hexLayout(n);
  if (L.fallback) return null;
  const w = L.wholeTone;
  const s = L.semitone;
  const chroma = w - s;
  const naturals = [0, w, 2 * w, 2 * w + s, 3 * w + s, 4 * w + s, 5 * w + s];
  const out: NoteSpelling[] = [];
  for (let k = 0; k < n; k++) {
    let best: NoteSpelling | null = null;
    let bestCost = Infinity;
    for (let li = 0; li < 7; li++) {
      for (let a = -2; a <= 2; a++) {
        const base = naturals[li] + a * chroma;
        let u = k - base;
        // reduce u modulo n to the nearest representative
        u = ((((u + Math.floor(n / 2)) % n) + n) % n) - Math.floor(n / 2);
        if (Math.abs(u) > 3) continue;
        const wraps = base < 0 || base >= n; // e.g. B# for a step just above C
        // cost: no double accidentals, no octave-wrapping spellings, fewest ups/downs,
        // then fewest accidentals, prefer sharps, prefer downs on sharps
        const cost =
          (Math.abs(a) > 1 ? 1000 : 0) + (wraps ? 150 : 0) + Math.abs(u) * 100 + Math.abs(a) * 10 + (a < 0 ? 1 : 0) + (u < 0 ? 0.5 : 0);
        if (cost < bestCost) {
          bestCost = cost;
          best = { letter: LETTERS[li], accidentals: a, ups: u };
        }
      }
    }
    if (!best) return null;
    out.push(best);
  }
  return out;
}

export function spellingToString(sp: NoteSpelling): string {
  const ups = sp.ups > 0 ? '^'.repeat(sp.ups) : 'v'.repeat(-sp.ups);
  const acc = sp.accidentals > 0 ? '#'.repeat(sp.accidentals) : 'b'.repeat(-sp.accidentals);
  return ups + sp.letter + acc;
}

export function edoNoteNames(n: number): string[] | null {
  if (n === 31) return NAMES_31;
  if (n === 12) return NAMES_12;
  const sp = edoSpellings(n);
  return sp ? sp.map(spellingToString) : null;
}

/** Name with octave number, C4 = step 0. */
export function edoNoteName(n: number, step: number): string | null {
  const names = edoNoteNames(n);
  if (!names) return null;
  const cls = ((step % n) + n) % n;
  const oct = 4 + Math.floor(step / n);
  return names[cls] + oct;
}

/** Errors of the 3rd, 5th, 7th, 11th and 13th harmonics (octave-reduced) in an EDO. */
export function harmonicErrors(n: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (const h of [3, 5, 7, 11, 13]) out[h] = edoError(n, `${h}/1`);
  return out;
}
