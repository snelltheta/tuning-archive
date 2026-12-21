// The site's synth: a triangle wave plus a quieter sine an octave up, low-pass at 3 kHz,
// 10 ms attack, 80 ms release, up to 10 voices. One AudioContext, made on the first tap.
// The release is short and a new note cuts any fading tail to 15 ms: a tail left ringing
// under the next note beats against it (two notes a few cents apart warble).

const MAX_VOICES = 10;
const ATTACK = 0.01;
const RELEASE = 0.08;
const CUT = 0.015;
const PEAK = 0.12;

interface Voice {
  key: string;
  freq: number;
  oscs: OscillatorNode[];
  env: GainNode;
  started: number;
  releasing: boolean;
  endsAt: number;
}

export interface NoteEventDetail {
  on: boolean;
  key: string;
  freq: number;
}

class Synth {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: Voice[] = [];
  private volume = 0.8;
  private timers: number[] = [];

  /** Create the AudioContext. Call only from a user gesture. */
  ensure(): AudioContext {
    if (!this.ctx) {
      // iPhone: play through the ring/silent switch where the API exists.
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) {
        try {
          nav.audioSession.type = 'playback';
        } catch {
          /* ignore */
        }
      }
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  getVolume() {
    return this.volume;
  }

  get activeVoices() {
    return this.voices.filter((v) => !v.releasing).length;
  }

  noteOn(key: string, freq: number) {
    const ctx = this.ensure();
    this.noteOff(key);
    // Cut tails still fading out, so the last note does not ring under this one.
    for (const v of this.voices) if (v.releasing && v.endsAt > ctx.currentTime + CUT) this.kill(v, CUT);
    const held = this.voices.filter((v) => !v.releasing);
    // Voice stealing: the oldest held note goes when all ten are in use.
    if (held.length >= MAX_VOICES) {
      const victim = held[0];
      const victimKey = victim.key;
      this.kill(victim, 0.005);
      window.dispatchEvent(new CustomEvent<NoteEventDetail>('ta-note', { detail: { on: false, key: victimKey, freq: victim.freq } }));
    }
    const t = ctx.currentTime;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(PEAK, t + ATTACK);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3000;
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.3;
    o1.connect(filter);
    o2.connect(g2).connect(filter);
    filter.connect(env).connect(this.master!);
    o1.start(t);
    o2.start(t);
    this.voices.push({ key, freq, oscs: [o1, o2], env, started: t, releasing: false, endsAt: Infinity });
    window.dispatchEvent(new CustomEvent<NoteEventDetail>('ta-note', { detail: { on: true, key, freq } }));
  }

  noteOff(key: string) {
    const v = this.voices.find((x) => x.key === key && !x.releasing);
    if (v) {
      this.kill(v, RELEASE);
      window.dispatchEvent(new CustomEvent<NoteEventDetail>('ta-note', { detail: { on: false, key, freq: v.freq } }));
    }
  }

  allOff() {
    for (const v of [...this.voices]) if (!v.releasing) this.noteOff(v.key);
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
  }

  private kill(v: Voice, release: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    if (!v.releasing) v.key = `${v.key}#released${t}`;
    v.releasing = true;
    v.endsAt = t + release;
    v.env.gain.cancelScheduledValues(t);
    v.env.gain.setValueAtTime(v.env.gain.value, t);
    v.env.gain.linearRampToValueAtTime(0, t + release);
    for (const o of v.oscs) o.stop(t + release + 0.02);
    v.oscs[0].onended = () => {
      v.env.disconnect();
      this.voices = this.voices.filter((x) => x !== v);
    };
  }

  /** Play notes one after another (a scale), together (a chord), or one at a time and
   *  then together (a broken chord). Returns how long it takes in ms. */
  play(freqs: number[], mode: PlayMode, prefix = 'play') {
    this.ensure();
    this.allOff();
    return this.schedule(freqs, mode, prefix, 0);
  }

  /** Play groups one after another with a pause between (for "compare with 12-note").
   *  onGroup(i) runs as each group starts, and onGroup(-1) when the last one ends. */
  sequence(groups: { freqs: number[]; mode: PlayMode }[], onGroup?: (i: number) => void) {
    this.ensure();
    this.allOff();
    let t = 0;
    groups.forEach((g, gi) => {
      if (onGroup) this.timers.push(window.setTimeout(() => onGroup(gi), t));
      t += this.schedule(g.freqs, g.mode, `seq${gi}`, t) + GROUP_GAP;
    });
    if (onGroup) this.timers.push(window.setTimeout(() => onGroup(-1), t - GROUP_GAP));
    return t - GROUP_GAP;
  }

  private schedule(freqs: number[], mode: PlayMode, prefix: string, at: number): number {
    const later = (ms: number, f: () => void) => {
      if (at + ms === 0) f(); // start right away, inside the tap, as before
      else this.timers.push(window.setTimeout(f, at + ms));
    };
    const chordAt = (ms: number) => {
      later(ms, () => freqs.forEach((f, i) => this.noteOn(`${prefix}-c${i}`, f)));
      later(ms + CHORD_MS, () => freqs.forEach((_, i) => this.noteOff(`${prefix}-c${i}`)));
      return ms + CHORD_MS;
    };
    const notesAt = (dur: number) => {
      freqs.forEach((f, i) => {
        later(i * dur, () => this.noteOn(`${prefix}-${i}`, f));
        later(i * dur + dur * 0.9, () => this.noteOff(`${prefix}-${i}`));
      });
      return freqs.length * dur;
    };
    if (mode === 'chord') return chordAt(0);
    if (mode === 'broken') return chordAt(notesAt(BROKEN_NOTE_MS) + 150);
    return notesAt(scaleNoteMs(freqs.length));
  }
}

export type PlayMode = 'scale' | 'chord' | 'broken';
const CHORD_MS = 1500;
const BROKEN_NOTE_MS = 380;
const GROUP_GAP = 700;
/** Each scale note lasts 6 s ÷ number of notes, kept between 80 and 300 ms. */
export const scaleNoteMs = (n: number) => Math.max(80, Math.min(300, 6000 / n));

declare global {
  interface Window {
    __taSynth?: Synth;
  }
}

/** One shared synth per page. */
export function synth(): Synth {
  if (!window.__taSynth) window.__taSynth = new Synth();
  return window.__taSynth;
}

/** Scale played up and back down. */
export function upAndDown(freqs: number[]): number[] {
  return [...freqs, ...freqs.slice(0, -1).reverse()];
}
