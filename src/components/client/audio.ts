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

  /** Play notes one after another (a scale) or together (a chord). */
  play(freqs: number[], mode: 'scale' | 'chord', prefix = 'play') {
    this.ensure();
    this.allOff();
    if (mode === 'chord') {
      freqs.forEach((f, i) => this.noteOn(`${prefix}-${i}`, f));
      this.timers.push(window.setTimeout(() => freqs.forEach((_, i) => this.noteOff(`${prefix}-${i}`)), 1500));
      return 1500;
    }
    const dur = Math.max(80, Math.min(300, 6000 / freqs.length));
    freqs.forEach((f, i) => {
      this.timers.push(
        window.setTimeout(() => {
          this.noteOn(`${prefix}-${i}`, f);
          this.timers.push(window.setTimeout(() => this.noteOff(`${prefix}-${i}`), dur * 0.9));
        }, i * dur),
      );
    });
    return freqs.length * dur;
  }

  /** Play one group, then another after it (for "compare with 12-note"). */
  sequence(groups: { freqs: number[]; mode: 'scale' | 'chord' }[]) {
    this.ensure();
    this.allOff();
    let t = 0;
    groups.forEach((g, gi) => {
      this.timers.push(
        window.setTimeout(() => {
          if (g.mode === 'chord') {
            g.freqs.forEach((f, i) => this.noteOn(`seq${gi}-${i}`, f));
            this.timers.push(window.setTimeout(() => g.freqs.forEach((_, i) => this.noteOff(`seq${gi}-${i}`)), 1500));
          } else {
            const dur = Math.max(80, Math.min(300, 6000 / g.freqs.length));
            g.freqs.forEach((f, i) =>
              this.timers.push(
                window.setTimeout(() => {
                  this.noteOn(`seq${gi}-${i}`, f);
                  this.timers.push(window.setTimeout(() => this.noteOff(`seq${gi}-${i}`), dur * 0.9));
                }, i * dur),
              ),
            );
          }
        }, t),
      );
      t += (g.mode === 'chord' ? 1500 : g.freqs.length * Math.max(80, Math.min(300, 6000 / g.freqs.length))) + 300;
    });
  }
}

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
