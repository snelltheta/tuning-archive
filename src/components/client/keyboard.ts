// <tuning-keyboard>: wakes up a keyboard SVG that was rendered at build time.
// Each key carries data-step and data-freq. Fingers use touch events, which stay with the
// finger for the whole drag (iOS Safari can cancel a touch's pointer events mid-glide);
// mouse and pen use pointer events. Sliding onto a new key retriggers; lifting releases.
// Computer keys play too. Notes played by buttons (Play, chord rows, the pitch circle) light
// their key as they sound, so a scale played up and down can be watched.
import { synth, type NoteEventDetail } from './audio';
import { track, pageContext } from './analytics';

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
    new MutationObserver(() => {
      this.releaseAll();
      void this.drawHints(); // a redrawn keyboard gets its letters back
      this.fitKeys();
    }).observe(this, { childList: true });
    // Upright phones: big enough keys, with a slider to move along the keyboard (see fitKeys).
    this.fitKeys = this.fitKeys.bind(this);
    window.addEventListener('resize', this.fitKeys);
    const shell = this.closest('kb-shell');
    if (shell) new MutationObserver(this.fitKeys).observe(shell, { attributes: true, attributeFilter: ['class'] });
    requestAnimationFrame(this.fitKeys);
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
    for (const [code, k] of this.heldKeys) this.off(`key-${code}`, k);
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
    const a = TuningKeyboard.active?.isConnected ? TuningKeyboard.active : document.querySelector('tuning-keyboard');
    if (a !== this) return null;
    const place = PLACE.get(e.code);
    if (!place) return null;
    return [...this.querySelectorAll('[data-keys]')].find((k) => k.getAttribute('data-keys')!.split(' ').includes(place)) ?? null;
  }

  private keyDown(e: KeyboardEvent) {
    if (this.heldKeys.has(e.code)) {
      if (e.repeat) e.preventDefault(); // a held key repeating: no typing, no scrolling
      return;
    }
    if (e.repeat) return;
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

  private pan: HTMLElement | null = null;

  /** On a narrow upright screen (outside full screen), draw the keys at least MIN_KEY px across,
   *  wider than the screen if need be, with a slider below to move along them. Every note stays
   *  reachable; fingers on the keys still play rather than scroll. */
  fitKeys() {
    const svg = this.querySelector('svg');
    if (!svg) return;
    const MIN_KEY = 36;
    const narrow = window.innerWidth <= 600 && window.innerHeight > window.innerWidth && !this.closest('.is-fs');
    svg.style.width = '';
    svg.style.maxHeight = '';
    this.classList.remove('is-panned');
    if (narrow) {
      const vb = svg.viewBox.baseVal;
      let minKey = Infinity;
      for (const poly of svg.querySelectorAll('polygon')) minKey = Math.min(minKey, (poly as SVGGraphicsElement).getBBox().width);
      const need = (vb.width * MIN_KEY) / minKey;
      const room = this.clientWidth - 6;
      if (minKey < Infinity && need > room + 1) {
        svg.style.width = `${Math.ceil(need)}px`;
        svg.style.maxHeight = 'none';
        this.classList.add('is-panned');
      }
    }
    const panned = this.classList.contains('is-panned');
    if (panned && !this.pan) {
      const wrap = document.createElement('div');
      wrap.className = 'kb-pan';
      wrap.innerHTML = '<span aria-hidden="true">◀</span><input type="range" min="0" max="1000" value="0" aria-label="Move along the keyboard"><span aria-hidden="true">▶</span>';
      const input = wrap.querySelector('input')!;
      input.addEventListener('input', () => {
        this.scrollLeft = ((this.scrollWidth - this.clientWidth) * Number(input.value)) / 1000;
      });
      this.after(wrap);
      this.pan = wrap;
    }
    if (this.pan) {
      this.pan.hidden = !panned;
      const input = this.pan.querySelector('input')!;
      if (!panned) this.scrollLeft = 0;
      else this.scrollLeft = ((this.scrollWidth - this.clientWidth) * Number(input.value)) / 1000;
    }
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
    for (const g of this.querySelectorAll<SVGGElement>('[data-keys]')) {
      // One letter per key: the first listed (the upper rows, where a key has two).
      const labels = g.getAttribute('data-keys')!.split(' ').map((p) => byPlace.get(p)).filter(Boolean).slice(0, 1);
      if (!labels.length) continue;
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
