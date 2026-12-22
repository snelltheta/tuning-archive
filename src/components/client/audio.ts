// The site's synth: a triangle wave plus a quieter sine an octave up, low-pass at 3 kHz,
// 10 ms attack, 80 ms release, up to 10 voices. One AudioContext, made on the first tap.
// The release is short and a new note cuts any fading tail to 15 ms: a tail left ringing
// under the next note beats against it (two notes a few cents apart warble).
// Scales and chords are put on the audio clock all at once, not started by page timers:
// a busy page (or a slow phone) used to delay notes and leave gaps of silence.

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
  /** Sounding as far as the page knows: set when its note-on event fires, cleared at note-off. */
  held: boolean;
  releasing: boolean;
  endsAt: number;
  /** The release ramp, if one is set: from relFrom at relAt down to zero at endsAt. */
  relAt: number;
  relFrom: number;
}

export interface NoteEventDetail {
  on: boolean;
  key: string;
  freq: number;
}

/** A note to play at a set time, in ms from the start of the run. */
export interface Planned {
  key: string;
  freq: number;
  on: number;
  off: number;
}

/** How far ahead of now a played run starts, in seconds, so the first notes are not late. */
const LOOKAHEAD = 0.06;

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
      // A limiter after the volume: ten notes held at once can add up past full scale, which
      // would clip. Below about -3 dB it does nothing, so normal playing sounds the same.
      const limit = this.ctx.createDynamicsCompressor();
      limit.threshold.value = -3;
      limit.knee.value = 0;
      limit.ratio.value = 20;
      limit.attack.value = 0.002;
      limit.release.value = 0.1;
      this.master.connect(limit).connect(this.ctx.destination);
    }
    // Safari reports 'interrupted' after a phone call or another app took the sound.
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') void this.ctx.resume();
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
    return this.voices.filter((v) => v.held).length;
  }

  private emit(on: boolean, key: string, freq: number) {
    window.dispatchEvent(new CustomEvent<NoteEventDetail>('ta-note', { detail: { on, key, freq } }));
  }

  /** Build one voice's nodes, starting at time t on the audio clock. */
  private voice(key: string, freq: number, t: number): Voice {
    const ctx = this.ctx!;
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
    const v: Voice = { key, freq, oscs: [o1, o2], env, started: t, held: false, releasing: false, endsAt: Infinity, relAt: Infinity, relFrom: PEAK };
    o1.onended = () => {
      env.disconnect();
      this.voices = this.voices.filter((x) => x !== v);
    };
    this.voices.push(v);
    return v;
  }

  /** Live notes (keys, fingers, MIDI): they start now and stop when let go. */
  noteOn(key: string, freq: number) {
    const ctx = this.ensure();
    this.noteOff(key);
    // Cut tails still fading out, so the last note does not ring under this one.
    for (const v of this.voices) if (v.releasing && v.endsAt > ctx.currentTime + CUT) this.kill(v, CUT);
    const held = this.voices.filter((v) => v.held);
    // Voice stealing: the oldest held note goes when all ten are in use.
    if (held.length >= MAX_VOICES) {
      const victim = held[0];
      const victimKey = victim.key;
      this.kill(victim, 0.005);
      this.emit(false, victimKey, victim.freq);
    }
    const v = this.voice(key, freq, ctx.currentTime);
    v.held = true;
    this.emit(true, key, freq);
  }

  noteOff(key: string) {
    const v = this.voices.find((x) => x.key === key && x.held);
    if (v) {
      this.kill(v, RELEASE);
      this.emit(false, key, v.freq);
    }
  }

  /** Stop everything: sounding notes fade out, notes not yet started never sound. */
  allOff() {
    // Tell play buttons showing "Stop" that playback is over.
    window.dispatchEvent(new Event('ta-stop'));
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of [...this.voices]) {
      if (v.started > now) {
        // Planned but not started: silence it now; it still runs to its stop time, unheard.
        v.env.disconnect();
        this.voices = this.voices.filter((x) => x !== v);
        if (v.held) this.emit(false, v.key, v.freq);
      } else if (v.held) this.noteOff(v.key);
      else if (!v.releasing) this.kill(v, RELEASE);
    }
  }

  private kill(v: Voice, release: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    if (v.held || !v.releasing) v.key = `${v.key}#released${t}`;
    v.held = false;
    v.releasing = true;
    // Start the fade from where the envelope is now, worked out from its own ramps. Reading
    // env.gain.value is wrong here: until the audio thread has run, it still says 1 (the
    // default), not the 0.12 peak, so a note let go straight after it started faded out
    // from about eight times too loud.
    const from = envAt(v, t);
    v.relAt = t;
    v.relFrom = from;
    v.endsAt = t + release;
    v.env.gain.cancelScheduledValues(t);
    v.env.gain.setValueAtTime(from, t);
    v.env.gain.linearRampToValueAtTime(0, t + release);
    for (const o of v.oscs) {
      try {
        o.stop(t + release + 0.02);
      } catch {
        /* an older browser refuses a second stop; the envelope is already at zero */
      }
    }
  }

  /** Put a whole run of notes on the audio clock at once. The audio thread then plays them
   *  on time even if the page is busy; timers only move the lights and MIDI. */
  private run(notes: Planned[], cues: { at: number; f: () => void }[] = []) {
    const ctx = this.ensure();
    // Read the clock once: it can move on while this runs, and timers for notes that start
    // together must get equal delays so their events fire in order.
    const now = ctx.currentTime;
    const base = now + LOOKAHEAD;
    const ons = notes.map((n) => n.on).sort((a, b) => a - b);
    for (const n of notes) {
      const t0 = base + n.on / 1000;
      const t1 = base + n.off / 1000;
      // The release ends by the next note's start (plus the 15 ms cut), so tails never ring
      // under the next note.
      const next = ons.find((o) => o >= n.off);
      const release = next === undefined ? RELEASE : Math.min(RELEASE, (next - n.off) / 1000 + CUT);
      const v = this.voice(n.key, n.freq, t0);
      v.relAt = Math.max(t0 + ATTACK, t1);
      v.endsAt = v.relAt + release;
      v.env.gain.setValueAtTime(PEAK, v.relAt);
      v.env.gain.linearRampToValueAtTime(0, v.endsAt);
      for (const o of v.oscs) o.stop(Math.max(t0 + ATTACK, t1) + release + 0.02);
      const ms = (t: number) => Math.max(0, (t - now) * 1000);
      this.timers.push(
        window.setTimeout(() => {
          if (!this.voices.includes(v) || v.releasing) return;
          v.held = true;
          this.emit(true, v.key, v.freq);
        }, ms(t0)),
      );
      this.timers.push(
        window.setTimeout(() => {
          if (!v.held) return;
          v.held = false;
          v.releasing = true;
          this.emit(false, v.key, v.freq);
        }, ms(t1)),
      );
    }
    for (const c of cues) this.timers.push(window.setTimeout(c.f, Math.max(0, (base + c.at / 1000 - now) * 1000)));
  }

  /** Play notes one after another (a scale), together (a chord), or one at a time and
   *  then together (a broken chord). Returns how long it takes in ms. */
  play(freqs: number[], mode: PlayMode, prefix = 'play') {
    this.ensure();
    this.allOff();
    const notes: Planned[] = [];
    const len = plan(freqs, mode, prefix, 0, notes);
    this.run(notes);
    return len;
  }

  /** Play groups one after another with a pause between (for "compare with 12-note").
   *  onGroup(i) runs as each group starts, and onGroup(-1) when the last one ends. */
  sequence(groups: { freqs: number[]; mode: PlayMode }[], onGroup?: (i: number) => void) {
    this.ensure();
    this.allOff();
    const notes: Planned[] = [];
    const cues: { at: number; f: () => void }[] = [];
    let t = 0;
    groups.forEach((g, gi) => {
      if (onGroup) cues.push({ at: t, f: () => onGroup(gi) });
      t += plan(g.freqs, g.mode, `seq${gi}`, t, notes) + GROUP_GAP;
    });
    if (onGroup) cues.push({ at: t - GROUP_GAP, f: () => onGroup(-1) });
    this.run(notes, cues);
    return t - GROUP_GAP;
  }
}

/** The envelope's level at time t, from its attack and release ramps. */
export function envAt(v: Pick<Voice, 'started' | 'relAt' | 'relFrom' | 'endsAt'>, t: number): number {
  if (t <= v.started) return 0;
  if (t < v.relAt) return PEAK * Math.min(1, (t - v.started) / ATTACK);
  if (t >= v.endsAt) return 0;
  return v.relFrom * (1 - (t - v.relAt) / (v.endsAt - v.relAt));
}

/** Lay out a scale, chord or broken chord as timed notes starting at `at` ms. Returns its length. */
export function plan(freqs: number[], mode: PlayMode, prefix: string, at: number, out: Planned[]): number {
  const chordAt = (ms: number) => {
    freqs.forEach((f, i) => out.push({ key: `${prefix}-c${i}`, freq: f, on: at + ms, off: at + ms + CHORD_MS }));
    return ms + CHORD_MS;
  };
  const notesAt = (dur: number) => {
    freqs.forEach((f, i) => out.push({ key: `${prefix}-${i}`, freq: f, on: at + i * dur, off: at + i * dur + dur * 0.9 }));
    return freqs.length * dur;
  };
  if (mode === 'chord') return chordAt(0);
  if (mode === 'broken') return chordAt(notesAt(BROKEN_NOTE_MS) + 150);
  return notesAt(scaleNoteMs(freqs.length));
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
