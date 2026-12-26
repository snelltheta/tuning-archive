import { describe, it, expect } from 'vitest';
import { plan, scaleNoteMs, envAt, takeTurns, type Planned } from '../src/components/client/audio';

describe('audio plan', () => {
  it('lays a scale out note after note, each held 90% of its slot', () => {
    const out: Planned[] = [];
    const len = plan([100, 200, 300], 'scale', 'p', 0, out);
    const d = scaleNoteMs(3);
    expect(len).toBe(3 * d);
    expect(out.map((n) => [n.on, n.off])).toEqual([0, 1, 2].map((i) => [i * d, i * d + d * 0.9]));
  });

  it('starts a chord\'s notes together', () => {
    const out: Planned[] = [];
    plan([100, 200, 300], 'chord', 'c', 500, out);
    expect(new Set(out.map((n) => n.on))).toEqual(new Set([500]));
  });
});

describe('envelope level', () => {
  const v = { started: 1, relAt: Infinity, relFrom: 0.12, endsAt: Infinity };
  it('rises over the attack and holds at the peak, never above it', () => {
    expect(envAt(v, 0.5)).toBe(0);
    expect(envAt(v, 1.005)).toBeCloseTo(0.06, 6);
    expect(envAt(v, 2)).toBeCloseTo(0.12, 6);
  });
  it('fades from where it was when let go, even mid-attack', () => {
    const r = { started: 1, relAt: 1.002, relFrom: envAt(v, 1.002), endsAt: 1.082 };
    expect(r.relFrom).toBeLessThan(0.12);
    expect(envAt(r, 1.042)).toBeCloseTo(r.relFrom / 2, 6);
    expect(envAt(r, 1.1)).toBe(0);
  });
});

describe('sharing a run out between voices', () => {
  const scale = (n: number) => {
    const out: Planned[] = [];
    plan(Array.from({ length: n }, (_, i) => 100 + i), 'scale', 'p', 0, out);
    return out;
  };
  it('needs only two voices for a scale of any length', () => {
    for (const n of [5, 12, 31, 72, 145]) expect(takeTurns(scale(n)).length, `${n} notes`).toBe(2);
  });
  it('keeps every note, at its own time and pitch', () => {
    const notes = scale(145);
    const got = takeTurns(notes).flat().sort((a, b) => a.on - b.on);
    expect(got.map((n) => [n.key, n.freq, n.on, n.off])).toEqual(notes.map((n) => [n.key, n.freq, n.on, n.off]));
  });
  it('never starts a note on a voice still fading, and fades by 15 ms into the next note', () => {
    const notes = scale(145);
    for (const line of takeTurns(notes)) line.slice(1).forEach((n, i) => expect(n.on).toBeGreaterThanOrEqual(line[i].off + line[i].release));
    const all = takeTurns(notes).flat().sort((a, b) => a.on - b.on);
    all.slice(1).forEach((n, i) => expect(all[i].off + all[i].release).toBeLessThanOrEqual(n.on + 15.001));
  });
  it('gives each note of a chord its own voice, and a second chord after it the same ones', () => {
    const out: Planned[] = [];
    plan([100, 200, 300], 'chord', 'a', 0, out);
    plan([101, 201, 301], 'chord', 'b', 2200, out);
    expect(takeTurns(out).map((l) => l.length)).toEqual([2, 2, 2]);
  });
});
