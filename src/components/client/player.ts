// <tuning-player>: the Play bar. Play (scale up and down, or chord) and volume. It also wires
// every other play button on the page, and the CompareButtons (this, then 12-note).
// Notes come from data attributes written at build time, so the page's own notes are what plays.
import { synth, upAndDown, type PlayMode } from './audio';
import { track, pageContext } from './analytics';

class TuningPlayer extends HTMLElement {
  connectedCallback() {
    // Read the notes on each press: the Keyboard page swaps them when another tuning is picked.
    const notesNow = (): number[] => JSON.parse(this.dataset.notes ?? '[]');
    const mode = (this.dataset.mode ?? 'scale') as 'scale' | 'chord';
    const play = this.querySelector<HTMLButtonElement>('[data-play]');
    const vol = this.querySelector<HTMLInputElement>('[data-volume]');
    const status = this.querySelector<HTMLElement>('[data-status]');
    const say = (s: string) => {
      if (status) status.textContent = s;
    };
    play?.removeAttribute('disabled');
    vol?.removeAttribute('disabled');
    play?.addEventListener('click', () => {
      if (play.classList.contains('is-playing')) return synth().allOff(); // Stop
      resetAll();
      const notes = notesNow();
      showStop(play, synth().play(mode === 'chord' ? notes : upAndDown(notes), mode));
      say(mode === 'chord' ? 'Playing the chord' : 'Playing up and down');
      track('play', { ...pageContext(), button: mode === 'chord' ? 'play_chord' : 'play' });
    });
    vol?.addEventListener('input', () => synth().setVolume(Number(vol.value)));
    // Other play buttons on the page (modes, chord rows): <button data-play-notes="[...]" data-play-mode="chord">
    if (!document.body.dataset.playButtonsWired) {
      document.body.dataset.playButtonsWired = '1';
      document.addEventListener('click', (e) => {
        const c = (e.target as Element).closest<HTMLElement>('[data-compare-a]');
        if (c) return compare(c);
        const b = (e.target as Element).closest<HTMLElement>('[data-play-notes]');
        if (!b) return;
        if (b.classList.contains('is-playing')) return synth().allOff(); // Stop
        resetAll();
        const f: number[] = JSON.parse(b.dataset.playNotes!);
        const m = (b.dataset.playMode ?? 'chord') as 'scale' | 'chord';
        showStop(b, synth().play(m === 'scale' ? upAndDown(f) : f, m));
        track('play', { ...pageContext(), button: b.dataset.playLabel ?? (m === 'chord' ? 'play_chord' : 'play') });
      });
    }
  }
}

/** Play a chord or scale, then its 12-note version. The button itself says which one is sounding. */
function compare(btn: HTMLElement) {
  if (btn.dataset.label !== undefined) return synth().allOff(); // pressed while playing: Stop
  const a: number[] = JSON.parse(btn.dataset.compareA!);
  const b: number[] = JSON.parse(btn.dataset.compareB!);
  const mode = (btn.dataset.compareMode ?? 'broken') as PlayMode;
  const name = btn.dataset.compareName ?? 'This tuning';
  resetAll();
  const label = btn.textContent ?? '';
  synth().sequence(
    [
      { freqs: a, mode },
      { freqs: b, mode },
    ],
    (i) => {
      if (i === 0) btn.textContent = `■ Stop · 1 of 2: ${name}`;
      else if (i === 1) btn.textContent = '■ Stop · 2 of 2: 12-note';
      else reset(btn);
    },
  );
  btn.dataset.label = label; // after starting: the start's own stop signal resets labels
  track('play', { ...pageContext(), button: 'compare' });
}

/** Another play stops a comparison: put its button's label back. */
/** While a button's notes play it reads Stop, and pressing it stops them; it goes back when
 *  they end, when anything else stops playback (ta-stop), or another button starts. Its width
 *  is held so nothing beside it moves. */
let playing: { btn: HTMLElement; html: string; aria: string | null; timer: number } | null = null;

function showStop(btn: HTMLElement, ms: number) {
  clearStop();
  const html = btn.innerHTML;
  const aria = btn.getAttribute('aria-label');
  btn.style.minWidth = `${btn.getBoundingClientRect().width}px`;
  btn.classList.add('is-playing');
  if (!btn.matches('[data-play].btn-play')) {
    // Small buttons: "▶ Hear it" becomes "■ Stop"; an icon-only ▶ becomes ■.
    btn.textContent = btn.textContent!.trim() === '▶' ? '■' : '■ Stop';
    btn.style.justifyContent = 'center';
  }
  btn.setAttribute('aria-label', 'Stop');
  playing = { btn, html, aria, timer: window.setTimeout(clearStop, ms + 150) };
}

function clearStop() {
  if (!playing) return;
  const { btn, html, aria, timer } = playing;
  playing = null;
  clearTimeout(timer);
  btn.classList.remove('is-playing');
  if (!btn.matches('[data-play].btn-play')) btn.innerHTML = html;
  if (aria === null) btn.removeAttribute('aria-label');
  else btn.setAttribute('aria-label', aria);
  btn.style.minWidth = '';
  btn.style.justifyContent = '';
}

window.addEventListener('ta-stop', () => {
  clearStop();
  resetAll();
});

function resetAll() {
  document.querySelectorAll<HTMLElement>('[data-compare-a][data-label]').forEach(reset);
}

function reset(btn: HTMLElement) {
  if (btn.dataset.label === undefined) return;
  btn.textContent = btn.dataset.label;
  delete btn.dataset.label;
}

if (!customElements.get('tuning-player')) customElements.define('tuning-player', TuningPlayer);
