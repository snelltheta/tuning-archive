// <tuning-keyboard>: wakes up a keyboard SVG that was rendered at build time.
// Each key carries data-step and data-freq. Pointer events give multi-touch;
// sliding onto a new key retriggers; lifting releases. Computer keys play too.
import { synth } from './audio';
import { track, pageContext } from './analytics';

const KEY_ROWS = ['1234567890-=', 'qwertyuiop[]', 'asdfghjkl;\'', 'zxcvbnm,./'];

class TuningKeyboard extends HTMLElement {
  private pointers = new Map<number, Element>();
  private firstKeySent = false;
  private heldKeys = new Map<string, Element>();

  connectedCallback() {
    // Listeners sit on the element itself, so the keyboard tool can swap the SVG.
    this.addEventListener('pointerdown', (e) => this.down(e));
    this.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.addEventListener(t, (e) => this.up(e as PointerEvent));
    this.addEventListener('contextmenu', (e) => e.preventDefault());
    if (this.hasAttribute('data-computer-keys')) {
      window.addEventListener('keydown', (e) => this.keyDown(e));
      window.addEventListener('keyup', (e) => this.keyUp(e));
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
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const key = this.keyAt(e.clientX, e.clientY);
    if (key === prev) return;
    this.off(String(e.pointerId), prev);
    if (key) {
      this.pointers.set(e.pointerId, key);
      this.on(String(e.pointerId), key, e.pointerType || 'mouse');
    } else this.pointers.delete(e.pointerId);
  }

  private up(e: PointerEvent) {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    this.pointers.delete(e.pointerId);
    this.off(String(e.pointerId), prev);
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
