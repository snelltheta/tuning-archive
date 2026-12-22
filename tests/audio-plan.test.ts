import { describe, it, expect } from 'vitest';
import { plan, scaleNoteMs, envAt, type Planned } from '../src/components/client/audio';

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

  it('plays a broken chord one note at a time, then together', () => {
    const out: Planned[] = [];
    const len = plan([100, 200, 300], 'broken', 'b', 0, out);
    expect(out.map((n) => n.on)).toEqual([0, 380, 760, 1290, 1290, 1290]);
    expect(len).toBe(1290 + 1500);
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
