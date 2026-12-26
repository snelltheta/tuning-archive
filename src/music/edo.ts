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
  /** true when right was made one step so that every note has a key */
  byStep: boolean;
  fifth: number;
  wholeTone: number;
  semitone: number;
}

/**
 * The hex layout of the 31 EDO app generalised to any EDO n:
 * f = best fifth, w = 2f - n, s = 3n - 5f. Right = s, up-right = w, up-left = w - s.
 * If s or w - s is 0 or less, right = 1 and up-right = round(n / 6).
 *
 * Every note must have a key. If s and w - s share a factor, the moves only ever reach the
 * multiples of it (in 72 EDO, 6 and 12 reach every sixth note). And on some big EDOs the grid
 * would need more than MAX_HEX_ROWS rows. Then right = 1, and up-right stays a whole tone.
 */
export function hexLayout(n: number): HexLayout {
  const L = diatonicLayout(n);
  if (gcd(L.right, L.upLeft) === 1 && hexRows(L, n, HEX_GRIDS.page) && hexRows(L, n, HEX_GRIDS.large)) return L;
  return { ...L, right: 1, upLeft: L.upRight - 1, byStep: true };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function diatonicLayout(n: number): HexLayout {
  const f = bestFifthSteps(n);
  const w = 2 * f - n;
  const s = 3 * n - 5 * f;
  if (s <= 0 || w - s <= 0) {
    const ur = Math.max(1, Math.round(n / 6));
    return { right: 1, upRight: ur, upLeft: ur - 1, fallback: true, byStep: false, fifth: f, wholeTone: w, semitone: s };
  }
  return { right: s, upRight: w, upLeft: w - s, fallback: false, byStep: false, fifth: f, wholeTone: w, semitone: s };
}

/** Step of hex (q, r) in axial coordinates; r grows downward, so up-right is (1, -1). */
export function hexStep(layout: Pick<HexLayout, 'right' | 'upLeft'>, q: number, r: number): number {
  // (1,0) -> right, (1,-1) -> upRight, (0,-1) -> upLeft
  return layout.right * q - layout.upLeft * r;
}

export interface HexGrid {
  cols: number;
  /** rows above and below the one with step 0 */
  above: number;
  below: number;
}
/** The usual grids: on tuning and scale pages, and on the Keyboard page. */
export const HEX_GRIDS = { page: { cols: 12, above: 3, below: 1 }, large: { cols: 16, above: 4, below: 2 } } satisfies Record<string, HexGrid>;
export const MAX_HEX_ROWS = 9; // 53 EDO keeps its usual layout with 9

/** The places (q, r) of a grid, row by row from the top, with each row's first q. */
export function hexCells(g: HexGrid): { q: number; r: number; first: number }[] {
  const out: { q: number; r: number; first: number }[] = [];
  for (let r = -g.above; r <= g.below; r++) {
    const first = Math.ceil(-1 - r / 2);
    for (let q = first; q <= Math.floor(g.cols - 1 - r / 2); q++) out.push({ q, r, first });
  }
  return out;
}

/** The grid with the rows it needs to show every step from the root to its octave: the usual one
 *  if that does, else the fewest rows that do, moved as little as possible. Null if none does. */
export function hexRows(L: Pick<HexLayout, 'right' | 'upLeft'>, n: number, usual: HexGrid): HexGrid | null {
  const shows = (g: HexGrid) => {
    const steps = new Set(hexCells(g).map((c) => hexStep(L, c.q, c.r)));
    for (let s = 0; s <= n; s++) if (!steps.has(s)) return false;
    return true;
  };
  if (shows(usual)) return usual;
  for (let rows = usual.above + usual.below + 1; rows <= MAX_HEX_ROWS; rows++) {
    const grids = [...Array(rows).keys()].map((below) => ({ cols: usual.cols, above: rows - 1 - below, below }));
    const best = grids.filter(shows).sort((a, b) => Math.abs(a.below - usual.below) - Math.abs(b.below - usual.below))[0];
    if (best) return best;
  }
  return null;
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
