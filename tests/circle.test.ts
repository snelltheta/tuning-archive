// Pitch circle drawing (src/lib/circle-svg.ts), on the pipeline's derived data.
import { describe, it, expect } from 'vitest';
import { circleSvg, chainGenerator } from '../src/lib/circle-svg';
import tunings from '../data/derived/tunings.json';
import scales from '../data/derived/scales.json';
import type { DTuning, DScale } from '../src/lib/types';

const t = (id: string) => (tunings as unknown as DTuning[]).find((x) => x.id === id)!;
const s = (id: string) => (scales as unknown as DScale[]).find((x) => x.id === id)!;
/** Angle of each lit dot, in steps of the circle (chain view). */
function chainPositions(svg: string, n: number): number[] {
  const out: number[] = [];
  for (const m of svg.matchAll(/class="pc-note lit[^"]*"[^>]*><title>[^<]*<\/title><circle cx="([\d.]+)" cy="([\d.]+)"/g)) {
    const deg = (Math.atan2(Number(m[2]) - 170, Number(m[1]) - 170) * 180) / Math.PI + 90;
    out.push(Math.round((((deg % 360) + 360) % 360) / (360 / n)) % n);
  }
  return out.sort((a, b) => a - b);
}

describe('pitch circle', () => {
  it('uses the fifth for EDOs, 7 for named 12-note tunings, and a MOS generator when given', () => {
    expect(chainGenerator(t('31-edo'))).toBe(18);
    expect(chainGenerator(t('werckmeister-3'))).toBe(7);
    expect(chainGenerator(t('31-edo'), 6)).toBe(6);
    expect(chainGenerator(t('24-edo'))).toBeNull(); // 24 EDO's fifth (14 steps) never reaches the quarter tones
  });

  it('draws one dot per step and lights the scale', () => {
    const svg = circleSvg(t('31-edo'), { lit: s('31-edo/major').degrees, view: 'pitch', label: 'x' });
    expect(svg.match(/class="pc-note/g)!.length).toBe(31);
    expect(svg.match(/class="pc-note lit/g)!.length).toBe(7);
    expect(svg).toContain('class="pc-shape"');
  });

  it('shows a MOS scale as one unbroken arc in the chain view', () => {
    for (const [id, gen] of [['31-edo/major', 18], ['31-edo/mothra-11', 6], ['19-edo/negri-9', 2]] as const) {
      const sc = s(id);
      const n = t(sc.tuning).size;
      const pos = chainPositions(circleSvg(t(sc.tuning), { lit: sc.degrees, view: 'chain', generator: gen, label: 'x' }), n);
      // Contiguous around the circle: exactly one gap bigger than one position.
      const gaps = pos.map((p, i) => (pos[(i + 1) % pos.length] - p + n) % n);
      expect(gaps.filter((g) => g !== 1).length, id).toBe(1);
    }
  });

  it('joins a scale\'s notes with lines in both views, but not the full tuning', () => {
    const lit = s('31-edo/major').degrees;
    for (const view of ['pitch', 'chain'] as const) {
      const svg = circleSvg(t('31-edo'), { lit, view, generator: 18, label: 'x' });
      const pts = svg.match(/<polygon class="pc-shape[^"]*" points="([^"]+)"/)![1].split(' ');
      expect(pts.length, view).toBe(7);
      expect(circleSvg(t('31-edo'), { view, generator: 18, label: 'x' })).not.toContain('pc-shape');
    }
  });

  it('labels tempered fifths of 12-note tunings and marks the wolf', () => {
    const w3 = circleSvg(t('werckmeister-3'), { view: 'chain', generator: 7, fifthLabels: true, label: 'x' });
    expect(w3.match(/class="pc-fifth/g)!.length).toBe(4); // four fifths narrowed by 1/4 comma, the rest pure
    expect(w3).not.toContain('pc-wolf');
    const qc = circleSvg(t('quarter-comma-meantone'), { view: 'chain', generator: 7, fifthLabels: true, label: 'x' });
    expect(qc.match(/pc-wolf/g)!.length).toBe(1);
    expect(qc).toContain('+35.7');
  });
});
