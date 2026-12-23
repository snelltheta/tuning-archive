// <kb-shell>: the full-screen button on every keyboard.
// Where the browser lets a page element go full screen (Android Chrome, desktop browsers), the
// keyboard takes the whole screen and asks for landscape. iPhone Safari only lets videos go full
// screen, so there the keyboard fills the window instead, with the page locked behind it and a
// hint to turn the phone sideways. Either way the screen is kept awake while it is open, and
// the button, Escape or the browser's own back gesture closes it.

type WakeLock = { release(): Promise<void> };
type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };

let open: KbShell | null = null;

class KbShell extends HTMLElement {
  private btn!: HTMLButtonElement;
  private wake: WakeLock | null = null;
  private native = false;
  /** Goes up on every open and close, so an open still waiting on the browser can tell it was
   *  closed in the meantime and must not finish. */
  private gen = 0;
  /** Where the keyboard sat in the window before full screen, to put it back afterwards. */
  private topBefore = 0;

  connectedCallback() {
    this.btn = this.querySelector('[data-fs]') as HTMLButtonElement;
    if (!this.btn) return;
    this.btn.hidden = false;
    // On a short sideways screen the Full screen button moves up beside Play (site.css), but only
    // when a Play bar is right above the keyboard; elsewhere it would sit on top of text.
    let e: Element = this;
    let prev = e.previousElementSibling;
    while (!prev || prev.tagName === 'SCRIPT') {
      if (prev) prev = prev.previousElementSibling;
      else if (e.parentElement && e.parentElement.id === 'kb-host') (e = e.parentElement), (prev = e.previousElementSibling);
      else break;
    }
    this.classList.toggle('after-player', !!prev?.matches('tuning-player, .kb-tool-top'));
    this.btn.addEventListener('click', () => (this.classList.contains('is-fs') ? this.close() : void this.open()));
    document.addEventListener('fullscreenchange', () => {
      // Leaving native full screen by the system gesture or Escape: tidy up our side too.
      if (this.native && document.fullscreenElement !== this) this.close();
      // Full screen with the keyboard closed (an open that lost a race): leave it.
      else if (document.fullscreenElement === this && !this.classList.contains('is-fs')) void document.exitFullscreen().catch(() => {});
    });
    // Block page scroll and pull-to-refresh from the margins around the keys while open.
    this.addEventListener('touchmove', (e) => this.classList.contains('is-fs') && e.cancelable && e.preventDefault(), { passive: false });
  }

  private async open() {
    if (open && open !== this) open.close();
    open = this;
    const gen = ++this.gen;
    const stale = () => gen !== this.gen;
    this.topBefore = this.getBoundingClientRect().top;
    this.classList.add('is-fs');
    document.documentElement.classList.add('kb-fs-open');
    this.btn.setAttribute('aria-label', 'Close full screen');
    window.addEventListener('keydown', this.onKey);
    let native = false;
    if (this.requestFullscreen && document.fullscreenEnabled !== false) {
      try {
        await this.requestFullscreen({ navigationUI: 'hide' });
        native = true;
      } catch {
        native = false; // fall back to filling the window
      }
    }
    // Closed while the browser was going full screen: undo it and stop.
    if (stale()) {
      if (native && document.fullscreenElement === this) void document.exitFullscreen().catch(() => {});
      return;
    }
    this.native = native;
    this.classList.toggle('is-pseudo', !native);
    if (native) {
      // Turning the phone sideways takes a moment; the keyboard may be closed before it ends.
      await (screen.orientation as LockableOrientation)?.lock?.('landscape').catch(() => {});
      if (stale()) return;
    }
    try {
      const wake = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<WakeLock> } }).wakeLock?.request('screen') ?? null;
      if (stale()) void wake?.release().catch(() => {});
      else this.wake = wake;
    } catch {
      this.wake = null;
    }
  }

  close() {
    if (!this.classList.contains('is-fs')) return;
    this.gen++;
    this.classList.remove('is-fs', 'is-pseudo');
    document.documentElement.classList.remove('kb-fs-open');
    this.btn.setAttribute('aria-label', 'Full screen keyboard');
    window.removeEventListener('keydown', this.onKey);
    if (this.native) {
      this.native = false;
      try {
        (screen.orientation as LockableOrientation)?.unlock?.();
      } catch {
        /* not locked */
      }
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    }
    void this.wake?.release().catch(() => {});
    this.wake = null;
    if (open === this) open = null;
    this.btn.focus({ preventScroll: true });
    this.settle();
  }

  /** After full screen the phone turns back upright, and the page is laid out again over the
   *  next moments. Once it has settled, redraw the keys and put the keyboard back where it was. */
  private settle() {
    let timer = 0;
    const done = () => {
      window.removeEventListener('resize', later);
      if (this.classList.contains('is-fs')) return;
      this.classList.remove('is-pseudo');
      const svg = this.querySelector<SVGElement>('tuning-keyboard svg');
      if (svg) {
        svg.style.display = 'none';
        void svg.getBoundingClientRect();
        svg.style.display = '';
      }
      window.scrollBy(0, this.getBoundingClientRect().top - this.topBefore);
    };
    const later = () => {
      clearTimeout(timer);
      timer = window.setTimeout(done, 250);
    };
    window.addEventListener('resize', later);
    later();
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.close();
  };
}

if (!customElements.get('kb-shell')) customElements.define('kb-shell', KbShell);
