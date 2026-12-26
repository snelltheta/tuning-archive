import { describe, it, expect } from 'vitest';
import { hexKeyboard, pianoKeyboard, stepKeyboard } from '../src/music/keyboard';
import { hexLayout, hexRows, HEX_GRIDS, MAX_HEX_ROWS } from '../src/music/edo';
import { keyboardSvg, freqOf } from '../src/lib/keyboard-svg';
import { tunings, kbTuning } from '../src/lib/data';

const SQ3 = Math.sqrt(3);

describe('hex keyboards follow the layout rule', () => {
  for (const n of [12, 19, 22, 31, 53, 5, 7]) {
    it(`${n} EDO`, () => {
      const L = hexLayout(n);
      if (n === 5 || n === 7) {
        expect(L.fallback).toBe(true);
        expect([L.right, L.upRight]).toEqual([1, Math.round(n / 6)]);
      } else {
        const f = Math.round(n * Math.log2(1.5));
        expect([L.right, L.upRight, L.upLeft]).toEqual([3 * n - 5 * f, 2 * f - n, 2 * f - n - (3 * n - 5 * f)]);
      }
      const R = 20;
      const g = hexKeyboard(L, HEX_GRIDS.page, R);
      const at = (x: number, y: number) => g.keys.find((k) => Math.abs(k.x - x) < 0.5 && Math.abs(k.y - y) < 0.5);
      let checked = 0;
      for (const k of g.keys) {
        const right = at(k.x + SQ3 * R, k.y);
        const upRight = at(k.x + (SQ3 * R) / 2, k.y - 1.5 * R);
        const upLeft = at(k.x - (SQ3 * R) / 2, k.y - 1.5 * R);
        if (right) expect(right.step - k.step).toBe(L.right);
        if (upRight) expect(upRight.step - k.step).toBe(L.upRight);
        if (upLeft) expect(upLeft.step - k.step).toBe(L.upLeft);
        if (right && upRight && upLeft) checked++;
      }
      expect(checked).toBeGreaterThan(20);
      expect(g.keys.some((k) => k.step === 0)).toBe(true);
    });
  }
});

describe('every note of every EDO has a key', () => {
  const edos = tunings.filter((t) => t.kind === 'edo');
  const stepsIn = (svg: string) => [...svg.matchAll(/data-step="(-?\d+)"/g)].map((m) => Number(m[1]));
  it('from the root to its octave, on tuning pages and on the Keyboard page, in at most 9 rows', () => {
    expect(edos.length).toBe(68);
    for (const t of edos)
      for (const large of [false, true]) {
        const steps = new Set(stepsIn(keyboardSvg(kbTuning(t), { large }).svg));
        const missing = [...Array(t.size + 1).keys()].filter((s) => !steps.has(s));
        expect(missing, `${t.name}${large ? ', Keyboard page' : ''}`).toEqual([]);
        const g = hexRows(hexLayout(t.size), t.size, large ? HEX_GRIDS.large : HEX_GRIDS.page)!;
        expect(g.above + g.below + 1, t.name).toBeLessThanOrEqual(MAX_HEX_ROWS);
        expect(g.cols, t.name).toBe(large ? 16 : 12); // never more columns: keys stay as wide on a phone
      }
  });
  it('72 EDO: one step to the right, a whole tone up-right, and just two outlined Cs, an octave apart', () => {
    const L = hexLayout(72);
    expect([L.right, L.upRight, L.upLeft, L.byStep, L.fallback]).toEqual([1, 12, 11, true, false]);
    const { svg } = keyboardSvg(kbTuning(edos.find((t) => t.size === 72)!));
    expect(stepsIn(svg).filter((s) => s % 72 === 0).sort((a, b) => a - b)).toEqual([0, 72]);
  });
  it('EDOs whose usual layout already reached every note keep it', () => {
    for (const n of [12, 17, 19, 22, 26, 29, 31, 41, 43, 46, 50, 53]) expect(hexLayout(n).byStep, String(n)).toBe(false);
    for (const n of [24, 34, 36, 38, 48, 60, 72]) expect(hexLayout(n).byStep, String(n)).toBe(true);
  });
  it('typing keys: Q, A or Z plays the root, and four rows of hexagons are mapped', () => {
    for (const t of edos)
      for (const large of [false, true]) {
        const { svg } = keyboardSvg(kbTuning(t), { large });
        const at = new Map([...svg.matchAll(/data-step="(-?\d+)"[^>]*data-keys="([^"]+)"/g)].flatMap((m) => m[2].split(' ').map((k) => [k, Number(m[1])] as [string, number])));
        const root = ['1:-1', '2:-0.5', '3:0'].filter((k) => at.get(k) === 0);
        expect(root.length, `${t.name} ${large}`).toBeGreaterThan(0);
        expect(new Set([...at.keys()].map((k) => k[0])).size, t.name).toBe(4);
      }
  });
});

describe('other keyboards', () => {
  it('piano: two octaves plus top C, 7 white and 5 black per octave', () => {
    const g = pianoKeyboard(2);
    expect(g.keys.filter((k) => !k.black).length).toBe(15);
    expect(g.keys.filter((k) => k.black).map((k) => k.step % 12).sort((a, b) => a - b)).toEqual([1, 1, 3, 3, 6, 6, 8, 8, 10, 10]);
  });
  it('step keyboard: one key per step, low to high', () => {
    const g = stepKeyboard(7);
    expect(g.keys.map((k) => k.step)).toEqual([...Array(15).keys()]);
    const big = stepKeyboard(43);
    expect(big.keys.length).toBe(44);
  });
  it('every tuning gets the right keyboard type, and key frequencies are the tuning\'s own', () => {
    for (const t of tunings) {
      const want = t.kind === 'edo' ? 'hex' : t.size === 12 ? 'piano' : 'steps';
      expect(t.keyboard.type, t.id).toBe(want);
      const { svg } = keyboardSvg(kbTuning(t));
      const m = /data-step="0" data-freq="([\d.]+)"/.exec(svg)!;
      expect(Number(m[1])).toBeCloseTo(t.rootHz, 1);
      expect(freqOf(kbTuning(t), t.size)).toBeCloseTo(t.rootHz * 2, 1);
    }
  });
});
