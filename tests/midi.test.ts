import { describe, it, expect } from 'vitest';
import { freqToMidi, midiToFreq, ChannelPool, bendRangeSetup, CHANNELS } from '../src/music/midi';
import tunings from '../data/derived/tunings.json';

const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('MIDI out', () => {
  it('maps 12 EDO pitches to plain notes with no bend', () => {
    expect(freqToMidi(440)).toEqual({ note: 69, bend: 8192 });
    expect(freqToMidi(261.6256)).toEqual({ note: 60, bend: 8192 });
  });

  for (const id of ['19-edo', '31-edo', 'werckmeister-3']) {
    it(`sends every note of ${id} within 1 cent`, () => {
      const t = (tunings as any[]).find((x) => x.id === id);
      for (const s of t.steps) {
        const { note, bend } = freqToMidi(s.freq);
        expect(Math.abs(cents(midiToFreq(note, bend), s.freq))).toBeLessThan(1);
      }
    });
  }

  it('gives each held note its own channel, never channel 10', () => {
    const pool = new ChannelPool();
    const chans = new Set<number>();
    for (let i = 0; i < 15; i++) {
      const msgs = pool.on(`k${i}`, 300 + i);
      const on = msgs.find((m) => (m[0] & 0xf0) === 0x90)!;
      chans.add(on[0] & 0x0f);
    }
    expect(chans.size).toBe(15);
    expect(chans.has(9)).toBe(false);
    // A 16th note steals the oldest channel: note-off first, then bend and note-on.
    const steal = pool.on('k15', 500);
    expect(steal.map((m) => m[0] & 0xf0)).toEqual([0x80, 0xe0, 0x90]);
    expect(pool.off('k15')[0][0] & 0xf0).toBe(0x80);
  });

  it('sets the pitch-bend range to 2 semitones with RPN 0', () => {
    expect(bendRangeSetup(3).slice(0, 3)).toEqual([[0xb3, 101, 0], [0xb3, 100, 0], [0xb3, 6, 2]]);
    expect(CHANNELS).not.toContain(9);
  });
});
