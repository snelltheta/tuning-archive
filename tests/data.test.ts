import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { loadData } from '../pipeline/load';
import { derive, expandScales } from '../pipeline/derive';
import { chainDegrees } from '../src/music/scales';
import { ratioCents } from '../src/music/ratio';
import { centsFromFifths } from '../src/music/tuning';

const raw = loadData();
const d = derive(raw);
const T = (id: string) => d.tunings.find((t) => t.id === id)!;
const S = (id: string) => d.scales.find((s) => s.id === id)!;
const C = (id: string) => d.chords.find((c) => c.id === id)!;

describe('data files', () => {
  it('every data file passes its schema', () => {
    expect(raw.tunings.length).toBeGreaterThan(90);
  });
  it('a broken record is rejected by the schema', () => {
    const ajv = new Ajv();
    const v = ajv.compile(JSON.parse(readFileSync('pipeline/schemas/tuning.schema.json', 'utf8')));
    expect(v([{ id: 'x', kind: 'edo', name: 'x', period: { ratio: '2/1' }, sources: [{ name: 'a', url: 'https://a' }] }])).toBe(false); // edo without divisions
    expect(v([{ id: 'Bad Id', kind: 'ji', name: 'x', period: { ratio: '2/1' }, ratios: ['1/1', '3/2'], sources: [] }])).toBe(false);
  });
  it('all EDOs from 5 to 72 exist', () => {
    for (let n = 5; n <= 72; n++) expect(T(`${n}-edo`).size).toBe(n);
    expect(d.tunings.filter((t) => t.kind === 'edo').length).toBe(68);
  });
  it("every scale's degrees rebuild from its generator where one is given", () => {
    const all = expandScales(raw);
    let checked = 0;
    for (const s of all) {
      if (!s.generator) continue;
      const n = raw.tunings.find((t) => t.id === s.tuning)!.divisions!;
      expect(chainDegrees(n, s.generator.steps, s.generator.from, s.generator.to), s.id).toEqual(s.degrees);
      checked++;
    }
    expect(checked).toBeGreaterThan(30);
  });
  it('the nine 31 EDO scales keep their worked-out degrees', () => {
    const want: Record<string, number[]> = {
      pentatonic: [0, 5, 10, 18, 23],
      major: [0, 5, 10, 13, 18, 23, 28],
      'meantone-12': [0, 2, 5, 8, 10, 13, 15, 18, 20, 23, 26, 28],
      'meantone-19': [0, 2, 3, 5, 7, 8, 10, 12, 13, 15, 16, 18, 20, 21, 23, 25, 26, 28, 30],
      mosh: [0, 5, 9, 14, 18, 23, 27],
      'rast-like-neutral': [0, 5, 9, 13, 18, 23, 27],
      'orwell-9': [0, 4, 7, 11, 14, 18, 21, 25, 28],
      'orwell-13': [0, 1, 4, 7, 8, 11, 14, 17, 18, 21, 24, 25, 28],
      'harmonic-8-16': [0, 5, 10, 14, 18, 22, 25, 28],
    };
    for (const [slug, deg] of Object.entries(want)) expect(S(`31-edo/${slug}`).degrees).toEqual(deg);
  });
  it('historical temperament cents rebuild from their tempered fifths', () => {
    for (const t of raw.tunings.filter((t) => t.fifths)) {
      centsFromFifths(t.fifths!).forEach((c, i) => expect(Math.abs(c - t.cents![i]), t.id).toBeLessThan(0.001));
    }
  });
  it('maqam scales in 24 and 53 EDO are the nearest steps to the documented just version', () => {
    for (const s of raw.scales.filter((s) => s.approximates)) {
      const t = raw.tunings.find((x) => x.id === s.approximates)!;
      const n = raw.tunings.find((x) => x.id === s.tuning)!.divisions!;
      const want = t.ratios!.map((r) => Math.round((n * ratioCents(r)) / 1200) % n);
      expect(s.degrees, s.id).toEqual(want);
    }
  });
});

describe('derived: containment', () => {
  it('31 EDO: Pentatonic › Major › Meantone[12] › Meantone[19]', () => {
    expect(S('31-edo/pentatonic').parents).toContain('31-edo/major');
    expect(S('31-edo/pentatonic').primaryParent).toBe('31-edo/major');
    expect(S('31-edo/major').primaryParent).toBe('31-edo/meantone-12');
    expect(S('31-edo/meantone-12').primaryParent).toBe('31-edo/meantone-19');
    expect(S('31-edo/meantone-19').primaryParent).toBeNull();
    expect(S('31-edo/meantone-19').children).toContain('31-edo/meantone-12');
    // direct parents only: Pentatonic is not listed directly under Meantone[12]
    expect(S('31-edo/pentatonic').parents).not.toContain('31-edo/meantone-12');
  });
  it('Orwell[9] sits inside Orwell[13]', () => {
    expect(S('31-edo/orwell-9').parents).toEqual(['31-edo/orwell-13']);
  });
  it('MOS from generators merge into named scales they are modes of', () => {
    expect(S('31-edo/major').aka).toContain('Meantone[7]');
    expect(S('31-edo/major').aka).toContain('5L 2s');
    expect(S('31-edo/mosh').aka).toContain('3L 4s');
    expect(d.scales.find((s) => s.id === '31-edo/meantone-7')).toBeUndefined();
    expect(S('22-edo/porcupine-7').signature).toBe('1L 6s');
  });
  it('modes are named for diatonic scales', () => {
    expect(S('12-edo/major').modes[5].name).toBe('Aeolian (natural minor)');
    expect(S('12-edo/major').modes[5].degrees).toEqual([0, 2, 3, 5, 7, 8, 10]);
  });
  it('same scale elsewhere: Major in 12, 19, 31 and 53 EDO; Rast in 24, 53 and just intonation', () => {
    const maj = S('31-edo/major').sameElsewhere.map((x) => x.id);
    for (const id of ['12-edo/major', '19-edo/major', '53-edo/major']) expect(maj).toContain(id);
    const rast = S('24-edo/rast').sameElsewhere.map((x) => x.id);
    expect(rast).toContain('53-edo/rast');
    expect(rast).toContain('maqam-rast');
  });
});

describe('derived: chord matches', () => {
  it('harmonic seventh matches 31 EDO, 22 EDO and just intonation, but not 12 EDO', () => {
    const m = C('harmonic-seventh').matches.map((x) => x.tuning);
    for (const id of ['31-edo', '22-edo', 'ji-7-limit-12', 'harmonic-series-8-16']) expect(m).toContain(id);
    expect(m).not.toContain('12-edo');
  });
  it('matches are sorted by error', () => {
    const errs = C('major-triad').matches.map((x) => x.maxError);
    expect([...errs].sort((a, b) => a - b)).toEqual(errs);
  });
  it('neutral triad is in 24 EDO but not 12 EDO', () => {
    expect(T('24-edo').chords.some((c) => c.id === 'neutral-triad')).toBe(true);
    expect(T('12-edo').chords.some((c) => c.id === 'neutral-triad')).toBe(false);
  });
  it('chords in a scale: major triad is in 12 EDO Major on degrees C, F and G', () => {
    expect(S('12-edo/major').chords.find((c) => c.id === 'major-triad')!.roots).toEqual([0, 5, 7]);
  });
});

describe('derived: similar tunings', () => {
  it('31 EDO is close to quarter-comma meantone', () => {
    expect(T('31-edo').similar.map((s) => s.id)).toContain('quarter-comma-meantone');
    expect(T('31-edo').similar.length).toBe(5);
  });
  it('the list is sorted by distance and never contains itself', () => {
    for (const t of d.tunings) {
      expect(t.similar.map((s) => s.id)).not.toContain(t.id);
      const ds = t.similar.map((s) => s.distance);
      expect([...ds].sort((a, b) => a - b)).toEqual(ds);
    }
  });
  it('neighbouring EDOs', () => {
    expect(T('31-edo').prev).toBe('30-edo');
    expect(T('31-edo').next).toBe('32-edo');
    expect(T('5-edo').prev).toBeNull();
    expect(T('72-edo').next).toBeNull();
  });
});
