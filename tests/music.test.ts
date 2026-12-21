import { describe, it, expect } from 'vitest';
import { evaluateExpression } from 'sonic-weave';
import { edoNoteName, edoNoteNames, edoError, hexLayout, hexStep } from '../src/music/edo';
import { stepFreq, stepCents, centsFromFifths, type TuningRecord } from '../src/music/tuning';
import { nearestRatio, oddLimitRatios, ratioCents } from '../src/music/ratio';
import { chainDegrees, isMOS, mosSignature, isInside, modeIndex, mosFromGenerator } from '../src/music/scales';
import { matchChord, chordRootsInScale } from '../src/music/chords';
import { writeScl, writeTun, parseScl } from '../src/music/files';

const edo = (n: number): TuningRecord => ({ id: `${n}-edo`, kind: 'edo', name: `${n} EDO`, period: { ratio: '2/1' }, divisions: n, sources: [] });

describe('EDO facts', () => {
  it("12 EDO's fifth is 700.0 cents, error -1.96", () => {
    expect(stepCents(edo(12))[7]).toBeCloseTo(700.0, 6);
    expect(edoError(12, '3/2')).toBeCloseTo(-1.96, 2);
  });
  it("31 EDO's major third is 387.1 cents", () => {
    expect(stepCents(edo(31))[10]).toBeCloseTo(387.1, 1);
  });
  it("53 EDO's fifth is within 0.1 cent of 3/2", () => {
    expect(Math.abs(edoError(53, '3/2'))).toBeLessThan(0.1);
  });
});

describe('31 EDO matches the app spec', () => {
  const app = ['C', 'C‡', 'C#', 'Db', 'Dd', 'D', 'D‡', 'D#', 'Eb', 'Ed', 'E', 'E‡', 'Fd', 'F', 'F‡', 'F#', 'Gb', 'Gd', 'G', 'G‡', 'G#', 'Ab', 'Ad', 'A', 'A‡', 'A#', 'Bb', 'Bd', 'B', 'B‡', 'Cd'];
  it('note names by step class, step 9 is Ed', () => {
    expect(edoNoteNames(31)).toEqual(app);
    expect(edoNoteNames(31)![9]).toBe('Ed');
  });
  it('names with octaves and frequencies (A4 = 440)', () => {
    const t = edo(31);
    const table: [number, string, number][] = [
      [-31, 'C3', 131.55], [0, 'C4', 263.09], [7, 'D#4', 307.67], [9, 'Ed4', 321.74], [10, 'E4', 329.01],
      [11, 'E‡4', 336.45], [18, 'G4', 393.46], [23, 'A4', 440.0], [25, 'A#4', 460.12], [31, 'C5', 526.18],
    ];
    for (const [step, name, hz] of table) {
      expect(edoNoteName(31, step)).toBe(name);
      expect(Math.abs(stepFreq(t, step) - hz)).toBeLessThanOrEqual(0.01);
    }
    expect(edoNoteName(31, -1)).toBe('Cd3');
  });
  it('12 EDO middle C is 261.63 Hz', () => {
    expect(stepFreq(edo(12), 0)).toBeCloseTo(261.626, 2);
  });
});

describe('ratios', () => {
  it('15-odd-limit list contains the usual suspects and nothing complex', () => {
    const list = oddLimitRatios(15).map((r) => r.ratio);
    for (const r of ['1/1', '3/2', '5/4', '7/4', '11/8', '13/8', '15/8', '16/15', '2/1']) expect(list).toContain(r);
    expect(list).not.toContain('17/16');
    expect(list).not.toContain('81/64');
  });
  it('nearest ratio', () => {
    expect(nearestRatio(386.3).ratio).toBe('5/4');
    expect(nearestRatio(968.8).ratio).toBe('7/4');
    expect(nearestRatio(700).ratio).toBe('3/2');
    expect(nearestRatio(700).error).toBeCloseTo(-1.955, 2);
  });
});

describe('historical temperaments from tempered fifths', () => {
  it('Werckmeister III', () => {
    const c = centsFromFifths({
      from: 'C',
      tempering: ['C', 'G', 'D', 'B'].map((f) => ({ fifth: f, comma: '531441/524288', fraction: '1/4' })),
    });
    const expected = [0, 90.2, 192.2, 294.1, 390.2, 498.0, 588.3, 696.1, 792.2, 888.3, 996.1, 1092.2];
    c.forEach((x, i) => expect(x).toBeCloseTo(expected[i], 1));
  });
});

describe('scales', () => {
  it('chains and MOS', () => {
    expect(chainDegrees(31, 18, -1, 5)).toEqual([0, 5, 10, 13, 18, 23, 28]);
    expect(chainDegrees(19, 11, -1, 5)).toEqual([0, 3, 6, 8, 11, 14, 17]);
    expect(mosSignature([0, 2, 4, 5, 7, 9, 11], 12)).toBe('5L 2s');
    expect(isMOS([0, 2, 3, 5, 7, 8, 11], 12)).toBe(false); // harmonic minor
    expect(mosFromGenerator(12, 7).map((m) => m.size)).toEqual([5, 7, 11]);
  });
  it('containment', () => {
    const pent = [0, 5, 10, 18, 23];
    const major = [0, 5, 10, 13, 18, 23, 28];
    const m12 = [0, 2, 5, 8, 10, 13, 15, 18, 20, 23, 26, 28];
    expect(isInside(pent, major)).toBe(true);
    expect(isInside(major, m12)).toBe(true);
    expect(isInside(major, pent)).toBe(false);
    expect(isInside(major, major)).toBe(false);
    expect(modeIndex([0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11], 12)).toBe(5); // Aeolian = 6th mode
  });
});

describe('chords', () => {
  const c31 = stepCents(edo(31));
  it('harmonic seventh in 31 EDO is 0 10 18 25', () => {
    const m = matchChord(['1/1', '5/4', '3/2', '7/4'], 15, c31, 1200, true)!;
    expect(m.steps).toEqual([0, 10, 18, 25]);
    expect(m.maxError).toBeLessThan(6);
  });
  it('harmonic seventh is not in 12 EDO (7/4 is 31 cents off)', () => {
    expect(matchChord(['1/1', '5/4', '3/2', '7/4'], 15, stepCents(edo(12)), 1200, true)).toBeNull();
  });
  it('major triad in 12 EDO is 0 4 7 with error 13.69', () => {
    const m = matchChord(['1/1', '5/4', '3/2'], 15, stepCents(edo(12)), 1200, true)!;
    expect(m.steps).toEqual([0, 4, 7]);
    expect(m.maxError).toBeCloseTo(13.69, 2);
  });
  it('chord in a non-equal tuning tries every root', () => {
    // Pythagorean-style tuning: no pure major third from C, but 'Db F Ab' approximates 5/4 well (diminished fourth)
    const pyth = [0, 90.22, 203.91, 294.13, 407.82, 498.04, 588.27, 701.96, 792.18, 905.87, 996.09, 1109.78];
    const m = matchChord(['1/1', '5/4', '3/2'], 3, pyth, 1200, false)!;
    expect(m).not.toBeNull();
    expect(m.root).not.toBe(0);
  });
  it('chord roots in a scale', () => {
    expect(chordRootsInScale([0, 10, 18], [0, 5, 10, 13, 18, 23, 28], 31)).toEqual([0, 13, 18]);
  });
});

describe('.scl and .tun files', () => {
  const samples: TuningRecord[] = [
    edo(12),
    edo(31),
    { id: 'ji-5-limit-12', kind: 'ji', name: '5-limit JI', period: { ratio: '2/1' }, ratios: ['1/1', '16/15', '9/8', '6/5', '5/4', '4/3', '45/32', '3/2', '8/5', '5/3', '9/5', '15/8'], sources: [] },
    { id: 'werckmeister-3', kind: 'temperament', name: 'Werckmeister III', period: { ratio: '2/1' }, cents: [0, 90.225, 192.18, 294.135, 390.225, 498.045, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18], sources: [] },
    { id: 'slendro', kind: 'world', name: 'Slendro', period: { ratio: '2/1' }, cents: [0, 231, 474, 717, 955], sources: [] },
  ];
  for (const t of samples) {
    it(`${t.id}.scl parses the way Scale Workshop parses it`, () => {
      const text = writeScl(t);
      // Scale Workshop's Scala importer: skip ! comments, line 1 = name, line 2 = count,
      // then each pitch line is evaluated as SonicWeave.
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => !l.startsWith('!'));
      expect(lines[0].length).toBeGreaterThan(0);
      const count = parseInt(lines[1], 10);
      const pitches = lines.slice(2).filter((l) => l.length);
      expect(pitches.length).toBe(count);
      const cents = pitches.map((p) => (evaluateExpression(p) as any).totalCents() as number);
      const expected = [...stepCents(t).slice(1), 1200];
      cents.forEach((c, i) => expect(c).toBeCloseTo(expected[i], 4));
      expect(parseScl(text).cents.length).toBe(count);
    });
  }
  it('.tun maps MIDI 60 to the root and 69 to A4=440 in 12 EDO', () => {
    const text = writeTun(edo(12));
    expect(text).toContain('[Exact Tuning]');
    const exact = text.split('[Exact Tuning]')[1];
    const get = (k: number) => parseFloat(new RegExp(`note ${k}=([\\d.]+)`).exec(exact)![1]);
    expect(get(60)).toBeCloseTo(6000, 3);
    expect(get(69)).toBeCloseTo(6900, 3);
  });
  it('ratio cents', () => {
    expect(ratioCents('3/2')).toBeCloseTo(701.955, 3);
  });
});

describe('keyboard layout rule', () => {
  it('31 EDO: right 3, up-right 5, up-left 2 and the app test vectors', () => {
    const L = hexLayout(31);
    expect([L.right, L.upRight, L.upLeft]).toEqual([3, 5, 2]);
    const vectors: [number, number, number][] = [[0, 0, 0], [1, 0, 3], [1, -1, 5], [0, -1, 2], [1, 1, 1], [2, -2, 10], [4, -3, 18], [9, -2, 31]];
    for (const [q, r, s] of vectors) expect(hexStep(L, q, r)).toBe(s);
  });
  it('12 EDO: 1, 2, 1', () => {
    const L = hexLayout(12);
    expect([L.right, L.upRight, L.upLeft]).toEqual([1, 2, 1]);
  });
  it('19, 22 and 53 EDO follow f, w = 2f - n, s = 3n - 5f', () => {
    for (const n of [19, 22, 53]) {
      const f = Math.round(n * Math.log2(1.5));
      const w = 2 * f - n;
      const s = 3 * n - 5 * f;
      const L = hexLayout(n);
      expect(L.fallback).toBe(false);
      expect([L.right, L.upRight, L.upLeft]).toEqual([s, w, w - s]);
    }
  });
  it('5 and 7 EDO use the fallback (right 1, up-right round(n/6))', () => {
    for (const n of [5, 7]) {
      const L = hexLayout(n);
      expect(L.fallback).toBe(true);
      expect(L.right).toBe(1);
      expect(L.upRight).toBe(Math.round(n / 6));
    }
  });
});
