// The site's synth: a triangle wave plus a quieter sine an octave up, low-pass at 3 kHz,
// 10 ms attack, 80 ms release, up to 10 voices. One AudioContext, made on the first tap.
// The release is short and a new note cuts any fading tail to 15 ms: a tail left ringing
// under the next note beats against it (two notes a few cents apart warble).
// Scales and chords are put on the audio clock all at once, not started by page timers:
// a busy page (or a slow phone) used to delay notes and leave gaps of silence.
// Their notes take turns on a few reusable voices ("lines"), two for any scale. A voice per
// note put hundreds of parts in the audio engine for a long scale, and phones dropped out.
// They also have an AudioContext of their own with a bigger buffer. A key pressed by hand must
// sound at once, so it gets the smallest buffer, which runs dry if the page is busy for 10 ms.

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
  /** Part of a played run, so it shares its nodes with other notes: Stop is the only way to end it. */
  planned?: boolean;
}

/** A played run: its reusable voices all go through one gain, which is what Stop fades. */
interface Run {
  out: GainNode;
  oscs: OscillatorNode[];
  /** When its first note starts. */
  from: number;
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

/** How far ahead of now a played run starts, in seconds, so the first notes are not late. The
 *  audio thread fills a whole buffer at a time, so the buffer's length goes on top. */
const LOOKAHEAD = 0.06;
/** How far ahead of now the fade starts when a run is stopped, on top of the buffer. */
const STOP_AHEAD = 0.02;
/** The buffer asked for when playing scales and chords, in seconds. */
const PLAY_BUFFER = 0.04;

class Synth {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** The same again for played runs, with a bigger buffer. */
  private runCtx: AudioContext | null = null;
  private runMaster: GainNode | null = null;
  /** Notes sounding now: live ones, and the run's current ones. */
  private voices: Voice[] = [];
  private playing: Run | null = null;
  private volume = 0.8;
  private timers: number[] = [];

  /** Create the AudioContext for keys played by hand. Call only from a user gesture. */
  ensure(): AudioContext {
    if (!this.ctx) [this.ctx, this.master] = this.open();
    wake(this.ctx);
    return this.ctx;
  }

  private ensureRun(): AudioContext {
    if (!this.runCtx) [this.runCtx, this.runMaster] = this.open({ latencyHint: PLAY_BUFFER });
    wake(this.runCtx);
    return this.runCtx;
  }

  private open(options?: AudioContextOptions): [AudioContext, GainNode] {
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
    const ctx = new AC(options);
    const master = ctx.createGain();
    master.gain.value = this.volume;
    // A limiter after the volume: ten notes held at once can add up past full scale, which
    // would clip. Below about -3 dB it does nothing, so normal playing sounds the same.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.002;
    limit.release.value = 0.1;
    master.connect(limit).connect(ctx.destination);
    return [ctx, master];
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
    if (this.runMaster && this.runCtx) this.runMaster.gain.setTargetAtTime(v, this.runCtx.currentTime, 0.02);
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

  /** The nodes of one voice. The octave's pitch is set along with the note's, so the two stay
   *  in step when a line changes note. */
  private nodes(ctx: AudioContext, to: AudioNode): { oscs: OscillatorNode[]; env: GainNode } {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3000;
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    const g2 = ctx.createGain();
    g2.gain.value = 0.3;
    o1.connect(filter);
    o2.connect(g2).connect(filter);
    filter.connect(env).connect(to);
    return { oscs: [o1, o2], env };
  }

  /** Build one live voice, starting at time t on the audio clock. */
  private voice(key: string, freq: number, t: number): Voice {
    const { oscs, env } = this.nodes(this.ctx!, this.master!);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(PEAK, t + ATTACK);
    oscs.forEach((o, i) => {
      o.frequency.value = freq * (i + 1);
      o.start(t);
    });
    const v: Voice = { key, freq, oscs, env, started: t, held: false, releasing: false, endsAt: Infinity, relAt: Infinity, relFrom: PEAK };
    oscs[0].onended = () => {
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
    const held = this.voices.filter((v) => v.held && !v.planned);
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
    this.stopRun();
    const planned = this.voices.filter((v) => v.planned);
    this.voices = this.voices.filter((v) => !v.planned);
    for (const v of planned) this.emit(false, v.key, v.freq);
    for (const v of [...this.voices]) if (v.held) this.noteOff(v.key);
  }

  /** Fade a played run out. Its voices are left alone until they can't be heard: changing the
   *  schedule of a voice while it sounds can make the browser put out a wrong sample, a tick. */
  private stopRun() {
    const r = this.playing;
    this.playing = null;
    if (!r) return;
    const t = this.runCtx!.currentTime;
    if (t < r.from) return r.out.disconnect(); // nothing has sounded yet
    // Start a moment ahead: the audio thread may already be past t, and would jump to catch up.
    const fade = t + buffer(this.runCtx!) + STOP_AHEAD;
    r.out.gain.setValueAtTime(1, fade);
    r.out.gain.linearRampToValueAtTime(0, fade + RELEASE);
    window.setTimeout(() => {
      r.out.disconnect();
      for (const o of r.oscs) {
        o.onended = null;
        try {
          o.stop();
        } catch {
          /* an older browser refuses a second stop; it's disconnected anyway */
        }
      }
    }, (fade + RELEASE - t) * 1000 + 150);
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
   *  on time even if the page is busy; timers only move the lights and MIDI. Returns how long
   *  from now the first note is heard, in ms. */
  private run(notes: Planned[], cues: { at: number; f: () => void }[] = []): number {
    const ctx = this.ensureRun();
    // Read the clock once: it can move on while this runs, and timers for notes that start
    // together must get equal delays so their events fire in order.
    const now = ctx.currentTime;
    const base = now + buffer(ctx) + LOOKAHEAD;
    // The lights wait for the sound to get through the buffer, and no longer: the browser's own
    // figure for the whole way to the speaker (outputLatency) can't be relied on, and following it
    // put the lights half a second late on a phone.
    const ms = (t: number) => Math.max(0, (t - now + buffer(ctx)) * 1000);
    const out = ctx.createGain();
    out.connect(this.runMaster!);
    const run: Run = { out, oscs: [], from: base };
    for (const turns of takeTurns(notes)) {
      const { oscs, env } = this.nodes(ctx, out);
      env.gain.value = 0;
      for (const { key, freq, on, off, release } of turns) {
        const started = base + on / 1000;
        const relAt = base + off / 1000;
        const endsAt = relAt + release / 1000;
        // The pitch changes at the start of the note, where the last one has faded to nothing.
        oscs.forEach((o, i) => o.frequency.setValueAtTime(freq * (i + 1), started));
        env.gain.setValueAtTime(0, started);
        env.gain.linearRampToValueAtTime(PEAK, started + ATTACK);
        env.gain.setValueAtTime(PEAK, relAt);
        env.gain.linearRampToValueAtTime(0, endsAt);
        const v: Voice = { key, freq, oscs, env, started, held: true, releasing: false, relAt, relFrom: PEAK, endsAt, planned: true };
        this.timers.push(
          window.setTimeout(() => {
            this.voices.push(v);
            this.emit(true, key, freq);
          }, ms(started)),
          window.setTimeout(() => {
            this.voices = this.voices.filter((x) => x !== v);
            this.emit(false, key, freq);
          }, ms(relAt)),
        );
      }
      const last = turns[turns.length - 1];
      for (const o of oscs) {
        o.start(base + turns[0].on / 1000);
        o.stop(base + (last.off + last.release) / 1000 + 0.02);
      }
      run.oscs.push(...oscs);
    }
    // Clear up when the last voice ends by itself.
    let left = run.oscs.length;
    for (const o of run.oscs)
      o.onended = () => {
        if (--left) return;
        out.disconnect();
        if (this.playing === run) this.playing = null;
      };
    this.playing = run;
    for (const c of cues) this.timers.push(window.setTimeout(c.f, ms(base + c.at / 1000)));
    return ms(base);
  }

  /** Play notes one after another (a scale) or together (a chord).
   *  Returns how long until it ends, in ms. */
  play(freqs: number[], mode: PlayMode, prefix = 'play') {
    this.allOff();
    const notes: Planned[] = [];
    const len = plan(freqs, mode, prefix, 0, notes);
    return this.run(notes) + len;
  }

  /** Play groups one after another with a pause between (for "compare with 12-note").
   *  onGroup(i) runs as each group starts, and onGroup(-1) when the last one ends. */
  sequence(groups: { freqs: number[]; mode: PlayMode }[], onGroup?: (i: number) => void) {
    this.allOff();
    const notes: Planned[] = [];
    const cues: { at: number; f: () => void }[] = [];
    let t = 0;
    groups.forEach((g, gi) => {
      if (onGroup) cues.push({ at: t, f: () => onGroup(gi) });
      t += plan(g.freqs, g.mode, `seq${gi}`, t, notes) + GROUP_GAP;
    });
    if (onGroup) cues.push({ at: t - GROUP_GAP, f: () => onGroup(-1) });
    return this.run(notes, cues) + t - GROUP_GAP;
  }
}

/** Safari reports 'interrupted' after a phone call or another app took the sound. */
function wake(ctx: AudioContext) {
  const state = ctx.state as string;
  if (state === 'suspended' || state === 'interrupted') void ctx.resume();
}

/** How much sound the browser makes at a time, in seconds. */
const buffer = (ctx: AudioContext) => ctx.baseLatency || 0;

/** The envelope's level at time t, from its attack and release ramps. */
export function envAt(v: Pick<Voice, 'started' | 'relAt' | 'relFrom' | 'endsAt'>, t: number): number {
  if (t <= v.started) return 0;
  if (t < v.relAt) return PEAK * Math.min(1, (t - v.started) / ATTACK);
  if (t >= v.endsAt) return 0;
  return v.relFrom * (1 - (t - v.relAt) / (v.endsAt - v.relAt));
}

/** Share a run's notes out between as few lines as it takes for none to start on a line before
 *  the note ahead of it there has faded: two for a scale of any length, one per note for a chord.
 *  Each note's release (ms) ends by the next note's start, plus the 15 ms cut, so tails never
 *  ring under the next note. */
export function takeTurns(notes: Planned[]): (Planned & { release: number })[][] {
  const sorted = [...notes].sort((a, b) => a.on - b.on);
  const lines: (Planned & { release: number })[][] = [];
  sorted.forEach((n) => {
    const off = Math.max(n.on + ATTACK * 1000, n.off);
    const next = sorted.find((o) => o.on >= n.off);
    const release = Math.min(RELEASE * 1000, next ? next.on - n.off + CUT * 1000 : Infinity);
    const free = lines.find((l) => l[l.length - 1].off + l[l.length - 1].release <= n.on);
    const note = { ...n, off, release };
    if (free) free.push(note);
    else lines.push([note]);
  });
  return lines;
}

/** Lay out a scale or chord as timed notes starting at `at` ms. Returns its length. */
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
  return notesAt(scaleNoteMs(freqs.length));
}

export type PlayMode = 'scale' | 'chord';
const CHORD_MS = 1500;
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
