// <tuning-keyboard>: wakes up a keyboard SVG that was rendered at build time.
// Each key carries data-step and data-freq. Fingers use touch events, which stay with the
// finger for the whole drag (iOS Safari can cancel a touch's pointer events mid-glide);
// mouse and pen use pointer events. Sliding onto a new key retriggers; lifting releases.
// Computer keys play too. Notes played by buttons (Play, chord rows, the pitch circle) light
// their key as they sound, so a scale played up and down can be watched.
import { synth, type NoteEventDetail } from './audio';
import { track, pageContext } from './analytics';
import { setupMidiIn, type MidiInDetail } from './midi-in';

// Typing keys by physical position (KeyboardEvent.code), so the shape holds on any layout
// (AZERTY, QWERTZ, Dvorak...). Each row: its codes, and the place of its first key in key
// widths, with each row half a key left of the one below. The SVG gives each on-screen key
// the places that play it (data-keys, see lib/keyboard-svg.ts).
const digits = [...'1234567890'].map((d) => `Digit${d}`);
const letters = (s: string) => [...s].map((c) => `Key${c}`);
const TYPING_ROWS: [string[], number][] = [
  [['Backquote', ...digits, 'Minus', 'Equal'], -2.5],
  [[...letters('QWERTYUIOP'), 'BracketLeft', 'BracketRight'], -1],
  [[...letters('ASDFGHJKL'), 'Semicolon', 'Quote'], -0.5],
  [['IntlBackslash', ...letters('ZXCVBNM'), 'Comma', 'Period', 'Slash'], -1],
];
const PLACE = new Map<string, string>();
TYPING_ROWS.forEach(([codes, start], t) => codes.forEach((c, i) => PLACE.set(c, `${t}:${String(start + i)}`)));
/** What each key shows on a US keyboard, used when the browser can't say (see hints). */
const US: Record<string, string> = { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", IntlBackslash: '\\', Comma: ',', Period: '.', Slash: '/' };
const usLabel = (code: string) => US[code] ?? code.replace(/^(Key|Digit)/, '');
let layoutMap: Promise<Map<string, string> | null> | null = null;
const HINTS_KEY = 'ta-typing-keys';

class TuningKeyboard extends HTMLElement {
  /** Mouse or pen buttons held down, and the key under each (null over a gap between keys). */
  private pointers = new Map<number, Element | null>();
  private firstKeySent = false;
  /** The keyboard the typing keys play: the last one played by hand, else the first on the page. */
  static active: TuningKeyboard | null = null;
  private heldKeys = new Map<string, Element>();

  connectedCallback() {
    // Listeners sit on the element itself, so the keyboard tool can swap the SVG.
    // Touch: non-passive so preventDefault stops scrolling, zooming and callouts taking the gesture.
    this.addEventListener('touchstart', (e) => this.touch(e, 'start'), { passive: false });
    this.addEventListener('touchmove', (e) => this.touch(e, 'move'), { passive: false });
    this.addEventListener('touchend', (e) => this.touch(e, 'end'), { passive: false });
    this.addEventListener('touchcancel', (e) => this.touch(e, 'end'), { passive: false });
    this.addEventListener('pointerdown', (e) => e.pointerType !== 'touch' && this.down(e));
    this.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.addEventListener(t, (e) => (e as PointerEvent).pointerType !== 'touch' && this.up(e as PointerEvent));
    this.addEventListener('contextmenu', (e) => e.preventDefault());
    // Safety nets against a stuck note: a lift the browser never reports (a system swipe, a
    // notification, switching apps, the keys being redrawn under the finger) would leave it on.
    // Let go of everything when the page loses focus or is hidden, or the keys are redrawn,
    // and on any touch anywhere, let go of fingers the browser no longer lists as down.
    this.releaseAll = this.releaseAll.bind(this);
    window.addEventListener('blur', this.releaseAll);
    window.addEventListener('pagehide', this.releaseAll);
    document.addEventListener('visibilitychange', () => document.hidden && this.releaseAll());
    for (const t of ['touchstart', 'touchend', 'touchcancel'] as const)
      document.addEventListener(t, (e) => this.dropLostTouches(e), { capture: true, passive: true });
    // Does nothing itself, but marks the keyboard as something to tap. Without it, Chrome on
    // Android hands a finger at the top edge of the keys to the nearest button above them.
    this.addEventListener('click', () => {});
    this.addTouchAreas();
    new MutationObserver(() => {
      this.releaseAll();
      this.addTouchAreas();
      this.shift = 0; // a new keyboard starts at its home octave
      this.map = null;
      this.showShift();
      void this.drawHints(); // a redrawn keyboard gets its letters back
    }).observe(this, { childList: true });
    const mine = () => (TuningKeyboard.active = this);
    this.addEventListener('pointerdown', mine);
    this.addEventListener('touchstart', mine, { passive: true });
    // "Show typing keys": only where there's a mouse, so phones don't get the button.
    const toggle = this.closest('kb-shell')?.querySelector<HTMLButtonElement>('[data-keys-toggle]');
    if (toggle && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      toggle.hidden = false;
      const saved = localStorage.getItem(HINTS_KEY);
      const set = (on: boolean) => {
        this.classList.toggle('show-keys', on);
        toggle.setAttribute('aria-pressed', String(on));
        void this.drawHints();
      };
      set(saved === null ? this.classList.contains('kb-large') : saved === '1');
      toggle.addEventListener('click', () => {
        const on = !this.classList.contains('show-keys');
        localStorage.setItem(HINTS_KEY, on ? '1' : '0');
        mine();
        set(on);
      });
    }
    // Octave buttons for the typing keys, beside "Show typing keys" (computers only too).
    const oct = this.closest('kb-shell')?.querySelector<HTMLElement>('[data-oct-box]');
    if (oct && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      oct.hidden = false;
      for (const b of oct.querySelectorAll<HTMLButtonElement>('[data-oct]'))
        b.addEventListener('click', () => {
          mine();
          this.moveOctave(Number(b.dataset.oct));
        });
      this.showShift();
    }
    const midiBox = this.closest('kb-shell')?.querySelector<HTMLElement>('[data-midi-in]');
    if (midiBox) {
      setupMidiIn(midiBox);
      midiBox.querySelector('button')!.addEventListener('click', mine);
    }
    window.addEventListener('ta-midi', (e) => this.midi((e as CustomEvent<MidiInDetail>).detail));
    window.addEventListener('ta-note', (e) => this.showNote((e as CustomEvent<NoteEventDetail>).detail));
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keyUp(e));
  }

  /** Keys lit by playback, by note key. */
  private shown = new Map<string, Element>();
  private lastShown: Element | null = null;

  /** Light the key for a note this keyboard didn't play itself. A hex keyboard shows a pitch
   *  more than once: prefer a key of the page's scale, then the one nearest the last lit key,
   *  so a scale moves across the keyboard in one line. */
  private showNote(d: NoteEventDetail) {
    if (d.key.startsWith('kb-')) return;
    if (!d.on) {
      const k = this.shown.get(d.key);
      if (k) {
        this.shown.delete(d.key);
        this.dim(k);
      }
      return;
    }
    let cands = [...this.querySelectorAll('[data-freq]')].filter((k) => Math.abs(1200 * Math.log2(Number(k.getAttribute('data-freq')) / d.freq)) < 0.5);
    if (!cands.length) return;
    const lit = cands.filter((k) => k.classList.contains('lit'));
    if (lit.length) cands = lit;
    let key = cands[0];
    if (cands.length > 1 && this.lastShown?.isConnected) {
      const c = (el: Element) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      };
      const [x0, y0] = c(this.lastShown);
      const dist = (el: Element) => {
        const [x, y] = c(el);
        return (x - x0) ** 2 + (y - y0) ** 2;
      };
      key = cands.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    }
    this.shown.set(d.key, key);
    this.lastShown = key;
    key.classList.add('sounding');
    this.dimNow();
  }

  private dimming = new Set<Element>();

  /** Put a playback light out as the next key lights, or a moment later if none does, so a scale
   *  needs one redraw a note. Each redraw is of the whole keyboard, and on a phone too many of
   *  them starve the sound. */
  private dim(k: Element) {
    if (!this.dimming.size) window.setTimeout(() => this.dimNow(), 12);
    this.dimming.add(k);
  }

  private dimNow() {
    const lit = [...this.shown.values()];
    for (const k of this.dimming) if (!lit.includes(k)) k.classList.remove('sounding');
    this.dimming.clear();
  }

  disconnectedCallback() {
    this.releaseAll();
  }

  /** Let go of every key this keyboard holds: fingers, mouse or pen, and computer keys. */
  releaseAll() {
    for (const [id, k] of this.touches) this.off(`t${id}`, k);
    for (const [id, k] of this.pointers) if (k) this.off(String(id), k);
    for (const [code, k] of this.heldKeys) this.off(`key-${code}`, k);
    for (const note of [...this.midiHeld.keys()]) this.midiOff(note);
    this.touches.clear();
    this.pointers.clear();
    this.heldKeys.clear();
    this.sustained.clear();
  }

  /** MIDI notes sounding, by note number: the on-screen key lit for it, if there is one. */
  private midiHeld = new Map<number, Element | null>();
  private sustain = false;
  private sustained = new Set<number>();

  /** MIDI in: middle C (note 60) plays the tuning's root, and each MIDI key up or down is one
   *  step of the tuning. Notes past the drawn keys still sound, worked out from the same step
   *  an octave nearer. */
  private midi(d: MidiInDetail) {
    const a = TuningKeyboard.active?.isConnected ? TuningKeyboard.active : document.querySelector('tuning-keyboard');
    if (a !== this) return;
    if (d.type === 'alloff') {
      this.sustain = false;
      for (const note of [...this.midiHeld.keys()]) this.midiOff(note);
      this.sustained.clear();
      return;
    }
    if (d.type === 'sustain') {
      this.sustain = (d.value ?? 0) >= 64;
      if (!this.sustain) for (const note of [...this.sustained]) this.midiOff(note);
      if (!this.sustain) this.sustained.clear();
      return;
    }
    const note = d.note!;
    if (d.type === 'off') {
      if (this.sustain && this.midiHeld.has(note)) this.sustained.add(note);
      else this.midiOff(note);
      return;
    }
    if (this.midiHeld.has(note)) this.midiOff(note);
    this.sustained.delete(note);
    const step = note - 60;
    const keys = [...this.querySelectorAll<SVGGElement>('.key')];
    const key = keys.find((k) => Number(k.dataset.step) === step) ?? null;
    let freq = key ? Number(key.getAttribute('data-freq')) : NaN;
    if (!key) {
      const n = Number(this.querySelector('svg[data-n]')?.getAttribute('data-n')) || 12;
      const same = keys.filter((k) => (((Number(k.dataset.step) - step) % n) + n) % n === 0).sort((p, q) => Math.abs(Number(p.dataset.step) - step) - Math.abs(Number(q.dataset.step) - step))[0];
      if (!same) return;
      freq = Number(same.getAttribute('data-freq')) * 2 ** ((step - Number(same.dataset.step)) / n);
      if (freq < 16 || freq > 12000) return;
    }
    synth().noteOn(`kb-midi-${note}`, freq);
    key?.classList.add('down');
    this.midiHeld.set(note, key);
    if (!this.firstKeySent) {
      this.firstKeySent = true;
      track('key', { ...pageContext(), input: 'midi' });
    }
  }

  private midiOff(note: number) {
    if (!this.midiHeld.has(note)) return;
    const key = this.midiHeld.get(note);
    this.midiHeld.delete(note);
    synth().noteOff(`kb-midi-${note}`);
    key?.classList.remove('down');
  }

  /** A touch event lists every finger on the screen; any finger we hold that isn't listed has
   *  lifted without us hearing, so let it go. */
  private dropLostTouches(e: TouchEvent) {
    if (!this.touches.size) return;
    const down = new Set(Array.from(e.touches, (t) => t.identifier));
    for (const [id, k] of [...this.touches]) {
      if (down.has(id)) continue;
      // On touchend the lifted finger is in changedTouches, which our own handler deals with.
      if (Array.from(e.changedTouches).some((t) => t.identifier === id) && e.type !== 'touchstart' && this.contains(e.target as Node)) continue;
      this.touches.delete(id);
      this.off(`t${id}`, k);
    }
  }

  /** Give each key an unseen touch area in its full, unpressed shape. A pressed key is drawn
   *  smaller; if touches went by that shape, a finger at the edge would lose the key as it
   *  shrank, let go, and press it again as it grew back, over and over. */
  private addTouchAreas() {
    for (const k of this.querySelectorAll('.key')) {
      if (k.querySelector('.kb-hit')) continue;
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('class', 'kb-hit');
      hit.setAttribute('d', `M${k.querySelector('polygon')!.getAttribute('points')}z`);
      k.appendChild(hit);
    }
  }

  private hit(x: number, y: number): Element | null {
    const k = document.elementFromPoint(x, y)?.closest('[data-freq]');
    return k && this.contains(k) ? k : null;
  }

  /** The key at a point. A finger or mouse already holding a key (`held`) keeps it until it's
   *  a few pixels past the edge, so a tremble right on the line doesn't flutter between notes. */
  private keyAt(x: number, y: number, held: Element | null = null): Element | null {
    const key = this.hit(x, y);
    if (!held?.isConnected || key === held) return key;
    const box = held.querySelector('.kb-hit')!.getBoundingClientRect();
    const m = Math.min(4, Math.min(box.width, box.height) * 0.12);
    const d = m * Math.SQRT1_2;
    const near = [[m, 0], [-m, 0], [0, m], [0, -m], [d, d], [d, -d], [-d, d], [-d, -d]];
    return near.some(([dx, dy]) => this.hit(x + dx, y + dy) === held) ? held : key;
  }

  private on(id: string, key: Element, input: string) {
    synth().noteOn(`kb-${id}`, Number(key.getAttribute('data-freq')));
    key.classList.add('down');
    if (!this.firstKeySent) {
      this.firstKeySent = true;
      track('key', { ...pageContext(), input });
    }
  }

  private off(id: string, key: Element) {
    synth().noteOff(`kb-${id}`);
    key.classList.remove('down');
  }

  /** Each finger (touch identifier) holds one key; moving onto another key retriggers. */
  private touches = new Map<number, Element>();

  private touch(e: TouchEvent, phase: 'start' | 'move' | 'end') {
    let handled = false;
    for (const t of Array.from(e.changedTouches)) {
      const id = `t${t.identifier}`;
      const prev = this.touches.get(t.identifier);
      if (phase === 'end') {
        if (prev) {
          this.touches.delete(t.identifier);
          this.off(id, prev);
          handled = true;
        }
        continue;
      }
      const key = this.keyAt(t.clientX, t.clientY, prev);
      if (phase === 'start' && !key) continue;
      handled = true;
      if (key === prev) continue;
      if (prev) this.off(id, prev);
      if (key) {
        this.touches.set(t.identifier, key);
        this.on(id, key, 'touch');
      } else this.touches.delete(t.identifier);
    }
    // Keep the browser from scrolling or zooming once a finger is on the keys.
    if (handled && e.cancelable) e.preventDefault();
  }

  private down(e: PointerEvent) {
    const key = this.keyAt(e.clientX, e.clientY);
    if (!key) return;
    e.preventDefault();
    try {
      this.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer may already be gone */
    }
    this.pointers.set(e.pointerId, key);
    this.on(String(e.pointerId), key, e.pointerType || 'mouse');
  }

  private move(e: PointerEvent) {
    // Still held while crossing a gap between keys (hex keyboards have them): the next key
    // reached plays. Forgetting the button there was why a mouse drag stopped after a note or two.
    if (!this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId) ?? null;
    const key = this.keyAt(e.clientX, e.clientY, prev);
    if (key === prev) return;
    if (prev) this.off(String(e.pointerId), prev);
    this.pointers.set(e.pointerId, key);
    if (key) this.on(String(e.pointerId), key, e.pointerType || 'mouse');
  }

  private up(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (prev) this.off(String(e.pointerId), prev);
  }

  /** Typing keys go to this keyboard: no modifier, not typing in a box, and it's the one listening. */
  private computerKeyAllowed(e: KeyboardEvent): boolean {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false;
    const a = TuningKeyboard.active?.isConnected ? TuningKeyboard.active : document.querySelector('tuning-keyboard');
    return a === this;
  }

  private computerKey(e: KeyboardEvent): Element | null {
    if (!this.computerKeyAllowed(e)) return null;
    const place = PLACE.get(e.code);
    if (!place) return null;
    return this.targets().get(place) ?? null;
  }

  /** Octaves the typing keys are moved by (periods, for tunings that don't repeat at 2/1). */
  private shift = 0;
  private map: Map<string, Element> | null = null;

  /** Which on-screen key each typing-key place plays now: its home key, moved by `shift`
   *  periods to the key with that step nearest the home key. */
  private targets(shift = this.shift): Map<string, Element> {
    if (shift === this.shift && this.map) return this.map;
    const m = new Map<string, Element>();
    const n = Number(this.querySelector('svg[data-n]')?.getAttribute('data-n')) || 12;
    const keys = [...this.querySelectorAll<SVGGElement>('.key')];
    const centre = new Map<Element, { x: number; y: number }>();
    const at = (k: SVGGElement) => {
      let c = centre.get(k);
      if (!c) {
        const b = k.querySelector('polygon')!.getBBox();
        c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        centre.set(k, c);
      }
      return c;
    };
    for (const home of this.querySelectorAll<SVGGElement>('[data-keys]')) {
      let target: Element | undefined = home;
      if (shift) {
        const want = Number(home.dataset.step) + shift * n;
        const h = at(home);
        target = keys.filter((k) => Number(k.dataset.step) === want).sort((a, b) => Math.hypot(at(a).x - h.x, at(a).y - h.y) - Math.hypot(at(b).x - h.x, at(b).y - h.y))[0];
      }
      if (!target) continue;
      for (const place of home.dataset.keys!.split(' ')) if (!m.has(place)) m.set(place, target);
    }
    if (shift === this.shift) this.map = m;
    return m;
  }

  /** A move is allowed while at least half the typing keys' notes would still land on a key, or
   *  when a few land and some are notes the typing keys don't reach at home. (On big EDOs an
   *  octave is most of the keyboard, so fewer than half can land.) */
  private canShift(shift: number): boolean {
    const home = new Set(this.targets(0).values());
    const there = new Set(this.targets(shift).values());
    if (there.size >= Math.ceil(home.size / 2)) return true;
    const step = (k: Element) => k.getAttribute('data-step');
    const known = new Set([...home].map(step));
    return there.size >= 5 && [...there].some((k) => !known.has(step(k)));
  }

  /** Move the typing keys up or down an octave (the tuning's period). */
  moveOctave(by: number) {
    const next = this.shift + by;
    if (!this.canShift(next)) return this.showShift(true);
    this.shift = next;
    this.map = null;
    this.showShift();
    void this.drawHints();
  }

  private showShift(refused = false) {
    const box = this.closest('kb-shell')?.querySelector<HTMLElement>('[data-oct-box]');
    const out = box?.querySelector('[data-oct-label]');
    if (!out) return;
    out.textContent = `Octave ${this.shift > 0 ? '+' : this.shift < 0 ? '−' : ''}${Math.abs(this.shift) || 0}`;
    box!.classList.toggle('refused', refused);
    if (refused) setTimeout(() => box!.classList.remove('refused'), 400);
    for (const b of box!.querySelectorAll<HTMLButtonElement>('[data-oct]')) b.disabled = !this.canShift(this.shift + Number(b.dataset.oct));
  }

  private keyDown(e: KeyboardEvent) {
    if (this.heldKeys.has(e.code)) {
      if (e.repeat) e.preventDefault(); // a held key repeating: no typing, no scrolling
      return;
    }
    if (e.repeat) return;
    // ← and → move the typing keys down and up an octave (a held note keeps sounding until
    // its key comes up: it remembers which on-screen key it pressed).
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.shiftKey && this.computerKeyAllowed(e)) {
      e.preventDefault();
      this.moveOctave(e.code === 'ArrowRight' ? 1 : -1);
      return;
    }
    const key = this.computerKey(e);
    if (!key) return;
    e.preventDefault();
    this.heldKeys.set(e.code, key);
    this.on(`key-${e.code}`, key, 'keyboard');
  }

  // Let go by physical key, so Shift or a layout's dead keys changing the character between
  // press and release can't leave a note on.
  private keyUp(e: KeyboardEvent) {
    const key = this.heldKeys.get(e.code);
    if (!key) return;
    this.heldKeys.delete(e.code);
    this.off(`key-${e.code}`, key);
  }

  /** Letters on the keys, for "Show typing keys". The browser's layout map gives the user's own
   *  letters where it can (Chrome, Edge); elsewhere the US letters stand in. */
  async drawHints() {
    const nav = navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } };
    layoutMap ??= nav.keyboard?.getLayoutMap ? nav.keyboard.getLayoutMap().catch(() => null) : Promise.resolve(null);
    const map = await layoutMap;
    // Clear and draw only after the wait, so overlapping calls can't add letters twice or
    // after the button was turned off.
    for (const h of this.querySelectorAll('.kb-hint')) h.remove();
    if (!this.classList.contains('show-keys')) return;
    const byPlace = new Map<string, string>();
    // No letter for the key left of Z: only ISO keyboards have it (it still plays there).
    for (const [code, place] of PLACE) if (code !== 'IntlBackslash' && !byPlace.has(place)) byPlace.set(place, (map?.get(code) ?? usLabel(code)).toUpperCase());
    const NS = 'http://www.w3.org/2000/svg';
    // One letter per key: where two typing keys play the same key, the upper row's.
    const best = new Map<SVGGElement, string>();
    for (const [place, el] of this.targets()) {
      const label = byPlace.get(place);
      const prev = best.get(el as SVGGElement);
      if (label && (!prev || Number(place.split(':')[0]) < Number(prev.split('|')[0]))) best.set(el as SVGGElement, `${place.split(':')[0]}|${label}`);
    }
    for (const [g, v] of best) {
      const labels = [v.split('|')[1]];
      const box = g.querySelector('polygon')!.getBBox();
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('class', 'kb-hint');
      t.setAttribute('x', String(box.x + box.width / 2));
      // Below the name on hexes and steps; above it on piano keys, whose names sit low.
      const at = this.classList.contains('kb-piano') ? (g.querySelector('polygon')!.getBBox().height < 100 ? 0.4 : 0.7) : this.classList.contains('kb-hex') ? 0.8 : 0.9;
      t.setAttribute('y', String(box.y + box.height * at));
      t.setAttribute('font-size', String(Math.min(9, box.width * 0.3)));
      t.setAttribute('aria-hidden', 'true');
      t.textContent = labels.join(' ');
      g.appendChild(t);
    }
  }
}

if (!customElements.get('tuning-keyboard')) customElements.define('tuning-keyboard', TuningKeyboard);
