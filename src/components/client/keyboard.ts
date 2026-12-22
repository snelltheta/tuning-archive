// <tuning-keyboard>: wakes up a keyboard SVG that was rendered at build time.
// Each key carries data-step and data-freq. Fingers use touch events, which stay with the
// finger for the whole drag (iOS Safari can cancel a touch's pointer events mid-glide);
// mouse and pen use pointer events. Sliding onto a new key retriggers; lifting releases.
// Computer keys play too. Notes played by buttons (Play, chord rows, the pitch circle) light
// their key as they sound, so a scale played up and down can be watched.
import { synth, type NoteEventDetail } from './audio';
import { track, pageContext } from './analytics';

const KEY_ROWS = ['1234567890-=', 'qwertyuiop[]', 'asdfghjkl;\'', 'zxcvbnm,./'];

class TuningKeyboard extends HTMLElement {
  /** Mouse or pen buttons held down, and the key under each (null over a gap between keys). */
  private pointers = new Map<number, Element | null>();
  private firstKeySent = false;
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
    new MutationObserver(() => this.releaseAll()).observe(this, { childList: true });
    window.addEventListener('ta-note', (e) => this.showNote((e as CustomEvent<NoteEventDetail>).detail));
    if (this.hasAttribute('data-computer-keys')) {
      window.addEventListener('keydown', (e) => this.keyDown(e));
      window.addEventListener('keyup', (e) => this.keyUp(e));
    }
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
        if (![...this.shown.values()].includes(k)) k.classList.remove('sounding');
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
  }

  disconnectedCallback() {
    this.releaseAll();
  }

  /** Let go of every key this keyboard holds: fingers, mouse or pen, and computer keys. */
  releaseAll() {
    for (const [id, k] of this.touches) this.off(`t${id}`, k);
    for (const [id, k] of this.pointers) if (k) this.off(String(id), k);
    for (const [ch, k] of this.heldKeys) this.off(`key-${ch}`, k);
    this.touches.clear();
    this.pointers.clear();
    this.heldKeys.clear();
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

  private keyAt(x: number, y: number): Element | null {
    const el = document.elementFromPoint(x, y);
    const k = el?.closest('[data-freq]');
    return k && this.contains(k) ? k : null;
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
      const key = this.keyAt(t.clientX, t.clientY);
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
    const key = this.keyAt(e.clientX, e.clientY);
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

  private computerKey(e: KeyboardEvent): Element | null {
    if (e.metaKey || e.ctrlKey || e.altKey) return null;
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return null;
    const ch = e.key.toLowerCase();
    const row = KEY_ROWS.findIndex((r) => r.includes(ch));
    if (row < 0) return null;
    const col = KEY_ROWS[row].indexOf(ch);
    return this.querySelector(`[data-kbrow="${row}"][data-kbcol="${col}"]`);
  }

  private keyDown(e: KeyboardEvent) {
    if (e.repeat) return;
    const key = this.computerKey(e);
    if (!key) return;
    e.preventDefault();
    this.heldKeys.set(e.key.toLowerCase(), key);
    this.on(`key-${e.key.toLowerCase()}`, key, 'keyboard');
  }

  private keyUp(e: KeyboardEvent) {
    const key = this.heldKeys.get(e.key.toLowerCase());
    if (!key) return;
    this.heldKeys.delete(e.key.toLowerCase());
    this.off(`key-${e.key.toLowerCase()}`, key);
  }
}

if (!customElements.get('tuning-keyboard')) customElements.define('tuning-keyboard', TuningKeyboard);
