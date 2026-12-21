// Ratios, cents and the fixed list of simple ratios used for "nearest ratio" lookups.

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export interface Ratio {
  n: number;
  d: number;
}

export function parseRatio(s: string): Ratio {
  const m = /^\s*(\d+)\s*(?:\/\s*(\d+))?\s*$/.exec(s);
  if (!m) throw new Error(`Bad ratio: ${s}`);
  const n = Number(m[1]);
  const d = m[2] ? Number(m[2]) : 1;
  if (n <= 0 || d <= 0) throw new Error(`Bad ratio: ${s}`);
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export function ratioToString(r: Ratio): string {
  return `${r.n}/${r.d}`;
}

export function ratioCents(r: Ratio | string): number {
  const q = typeof r === 'string' ? parseRatio(r) : r;
  return 1200 * Math.log2(q.n / q.d);
}

export function oddPart(x: number): number {
  while (x % 2 === 0) x /= 2;
  return x;
}

export function oddLimit(r: Ratio): number {
  return Math.max(oddPart(r.n), oddPart(r.d));
}

export interface SimpleRatio {
  ratio: string;
  cents: number;
  oddLimit: number;
  /** Tenney height n*d, used to break ties toward simpler ratios. */
  height: number;
}

/** Every ratio from 1/1 to 2/1 inclusive whose odd limit is at most `limit`. */
export function oddLimitRatios(limit = 15): SimpleRatio[] {
  const out = new Map<string, SimpleRatio>();
  for (let a = 1; a <= limit; a += 2) {
    for (let b = 1; b <= limit; b += 2) {
      let n = a;
      let d = b;
      // octave-reduce into [1, 2]
      while (n / d < 1) n *= 2;
      while (n / d > 2) d *= 2;
      const g = gcd(n, d);
      n /= g;
      d /= g;
      const r = { n, d };
      const key = ratioToString(r);
      if (!out.has(key)) out.set(key, { ratio: key, cents: ratioCents(r), oddLimit: oddLimit(r), height: n * d });
    }
  }
  out.set('2/1', { ratio: '2/1', cents: 1200, oddLimit: 1, height: 2 });
  return [...out.values()].sort((x, y) => x.cents - y.cents);
}

const RATIOS_15 = oddLimitRatios(15);

export interface NearestRatio {
  ratio: string;
  ratioCents: number;
  /** step cents minus ratio cents */
  error: number;
}

/**
 * The nearest ratio (15-odd-limit, within an octave) to an interval in cents.
 * The interval is first reduced into [0, 1200]. Ties go to the simpler ratio.
 */
export function nearestRatio(cents: number, list: SimpleRatio[] = RATIOS_15): NearestRatio {
  const c = ((cents % 1200) + 1200) % 1200;
  let best: SimpleRatio = list[0];
  let bestErr = Infinity;
  for (const r of list) {
    const e = Math.abs(c - r.cents);
    if (e < bestErr - 1e-9 || (Math.abs(e - bestErr) <= 1e-9 && r.height < best.height)) {
      best = r;
      bestErr = e;
    }
  }
  return { ratio: best.ratio, ratioCents: best.cents, error: c - best.cents };
}

/** Names for the 12 steps of 12-note equal temperament, for "closest 12-note interval". */
export const TWELVE_INTERVAL_NAMES = [
  'unison',
  'minor second',
  'major second',
  'minor third',
  'major third',
  'perfect fourth',
  'tritone',
  'perfect fifth',
  'minor sixth',
  'major sixth',
  'minor seventh',
  'major seventh',
  'octave',
];

export function closest12(cents: number): { semitones: number; name: string; error: number } {
  let c = cents % 1200;
  if (c < 0) c += 1200;
  const semis = Math.round(c / 100);
  return { semitones: semis, name: TWELVE_INTERVAL_NAMES[semis], error: c - semis * 100 };
}
