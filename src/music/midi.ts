// MIDI out for any tuning: each sounding note gets its own channel, tuned with pitch bend.
// Pitch-bend range is set to ±2 semitones on every channel with RPN 0.

export const BEND_RANGE = 2; // semitones
export const CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]; // skip channel 10 (index 9), drums

export function freqToMidi(freq: number): { note: number; bend: number } {
  const exact = 69 + 12 * Math.log2(freq / 440);
  const note = Math.max(0, Math.min(127, Math.round(exact)));
  const bend = Math.max(0, Math.min(16383, Math.round(8192 + ((exact - note) / BEND_RANGE) * 8192)));
  return { note, bend };
}

export function midiToFreq(note: number, bend: number): number {
  return 440 * 2 ** ((note + ((bend - 8192) / 8192) * BEND_RANGE - 69) / 12);
}

export const pitchBend = (ch: number, bend: number) => [0xe0 | ch, bend & 0x7f, (bend >> 7) & 0x7f];
export const noteOn = (ch: number, note: number, vel = 100) => [0x90 | ch, note, vel];
export const noteOff = (ch: number, note: number) => [0x80 | ch, note, 0];
/** RPN 0 (pitch-bend sensitivity) = BEND_RANGE semitones, then RPN null. */
export const bendRangeSetup = (ch: number) => [
  [0xb0 | ch, 101, 0],
  [0xb0 | ch, 100, 0],
  [0xb0 | ch, 6, BEND_RANGE],
  [0xb0 | ch, 38, 0],
  [0xb0 | ch, 101, 127],
  [0xb0 | ch, 100, 127],
];

/** Hands out channels to held notes; the least recently used free channel first. */
export class ChannelPool {
  private free = [...CHANNELS];
  private held = new Map<string, { ch: number; note: number }>();
  on(key: string, freq: number): number[][] {
    const out: number[][] = [];
    if (this.held.has(key)) out.push(...this.off(key));
    let ch = this.free.shift();
    if (ch === undefined) {
      // All 15 busy: steal the oldest held note.
      const [oldKey] = this.held.keys();
      out.push(...this.off(oldKey));
      ch = this.free.shift()!;
    }
    const { note, bend } = freqToMidi(freq);
    this.held.set(key, { ch, note });
    out.push(pitchBend(ch, bend), noteOn(ch, note));
    return out;
  }
  off(key: string): number[][] {
    const h = this.held.get(key);
    if (!h) return [];
    this.held.delete(key);
    this.free.push(h.ch);
    return [noteOff(h.ch, h.note)];
  }
  allOff(): number[][] {
    return [...this.held.keys()].flatMap((k) => this.off(k));
  }
}
