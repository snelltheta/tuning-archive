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
      resetAll();
      const notes = notesNow();
      synth().play(mode === 'chord' ? notes : upAndDown(notes), mode);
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
        resetAll();
        const f: number[] = JSON.parse(b.dataset.playNotes!);
        const m = (b.dataset.playMode ?? 'chord') as 'scale' | 'chord';
        synth().play(m === 'scale' ? upAndDown(f) : f, m);
        track('play', { ...pageContext(), button: b.dataset.playLabel ?? (m === 'chord' ? 'play_chord' : 'play') });
      });
    }
  }
}

/** Play a chord or scale, then its 12-note version. The button itself says which one is sounding. */
function compare(btn: HTMLElement) {
  const a: number[] = JSON.parse(btn.dataset.compareA!);
  const b: number[] = JSON.parse(btn.dataset.compareB!);
  const mode = (btn.dataset.compareMode ?? 'broken') as PlayMode;
  const name = btn.dataset.compareName ?? 'This tuning';
  resetAll();
  btn.dataset.label = btn.textContent ?? '';
  synth().sequence(
    [
      { freqs: a, mode },
      { freqs: b, mode },
    ],
    (i) => {
      if (i === 0) btn.textContent = `1 of 2: ${name}`;
      else if (i === 1) btn.textContent = '2 of 2: 12-note';
      else reset(btn);
    },
  );
  track('play', { ...pageContext(), button: 'compare' });
}

/** Another play stops a comparison: put its button's label back. */
function resetAll() {
  document.querySelectorAll<HTMLElement>('[data-compare-a][data-label]').forEach(reset);
}

function reset(btn: HTMLElement) {
  if (btn.dataset.label === undefined) return;
  btn.textContent = btn.dataset.label;
  delete btn.dataset.label;
}

if (!customElements.get('tuning-player')) customElements.define('tuning-player', TuningPlayer);
