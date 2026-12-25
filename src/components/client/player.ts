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
        const f: number[] = JSON.parse(b.dataset.playNotes!);
        const m = (b.dataset.playMode ?? 'chord') as 'scale' | 'chord';
        showStop(b, synth().play(m === 'scale' ? upAndDown(f) : f, m));
        track('play', { ...pageContext(), button: b.dataset.playLabel ?? (m === 'chord' ? 'play_chord' : 'play') });
      });
    }
  }
}

/** Play a chord (all its notes at once) or a scale, then its 12-note version. The button works
 *  as Stop meanwhile, and says which of the two is sounding. */
function compare(btn: HTMLElement) {
  if (btn.classList.contains('is-playing')) return synth().allOff(); // Stop
  const a: number[] = JSON.parse(btn.dataset.compareA!);
  const b: number[] = JSON.parse(btn.dataset.compareB!);
  const mode = (btn.dataset.compareMode ?? 'chord') as PlayMode;
  const labels = [btn.dataset.compareName ?? 'This tuning', '12-note'].map((n) => `■ Stop · ${n}`);
  const ms = synth().sequence(
    [
      { freqs: a, mode },
      { freqs: b, mode },
    ],
    (i) => {
      if (labels[i] && btn.classList.contains('is-playing')) btn.textContent = labels[i];
    },
  );
  showStop(btn, ms, labels);
  track('play', { ...pageContext(), button: 'compare' });
}

/** While a button's notes play it reads Stop, and pressing it stops them; it goes back when
 *  they end, when anything else stops playback (ta-stop), or another button starts. Its width
 *  is held so nothing beside it moves; given several labels, it's wide enough for each. */
let playing: { btn: HTMLElement; html: string; aria: string | null; timer: number } | null = null;

export function showStop(btn: HTMLElement, ms: number, labels: string[] = []) {
  clearStop();
  const html = btn.innerHTML;
  const aria = btn.getAttribute('aria-label');
  btn.style.minWidth = `${btn.getBoundingClientRect().width}px`;
  btn.classList.add('is-playing');
  if (!btn.matches('[data-play].btn-play')) {
    // Small buttons: "▶ Hear it" becomes "■ Stop"; an icon-only ▶ becomes ■.
    btn.textContent = btn.textContent!.trim() === '▶' ? '■' : '■ Stop';
    btn.style.justifyContent = 'center';
    const widths = labels.map((l) => ((btn.textContent = l), btn.getBoundingClientRect().width));
    if (labels.length) {
      btn.style.minWidth = `${Math.max(...widths)}px`;
      btn.textContent = labels[0];
    }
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

window.addEventListener('ta-stop', clearStop);

if (!customElements.get('tuning-player')) customElements.define('tuning-player', TuningPlayer);
