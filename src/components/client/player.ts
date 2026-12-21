// <tuning-player>: the Play bar. Play (scale up and down, or chord), Compare with
// 12-note where it makes sense, and volume. Notes come from data attributes written
// at build time, so the page's own notes are what plays.
import { synth, upAndDown, type PlayMode } from './audio';
import { track, pageContext } from './analytics';

class TuningPlayer extends HTMLElement {
  connectedCallback() {
    const notes: number[] = JSON.parse(this.dataset.notes ?? '[]');
    const mode = (this.dataset.mode ?? 'scale') as 'scale' | 'chord';
    const compare: number[] | null = this.dataset.compare ? JSON.parse(this.dataset.compare) : null;
    // The page's side of Compare: a tuning page compares its major triad, not its whole scale.
    const own: number[] = this.dataset.compareOwn ? JSON.parse(this.dataset.compareOwn) : notes;
    const compareMode = (this.dataset.compareMode ?? mode) as 'scale' | 'chord';
    const play = this.querySelector<HTMLButtonElement>('[data-play]');
    const cmp = this.querySelector<HTMLButtonElement>('[data-compare-btn]');
    const vol = this.querySelector<HTMLInputElement>('[data-volume]');
    const status = this.querySelector<HTMLElement>('[data-status]');
    const say = (s: string) => {
      if (status) status.textContent = s;
    };
    play?.removeAttribute('disabled');
    cmp?.removeAttribute('disabled');
    vol?.removeAttribute('disabled');
    play?.addEventListener('click', () => {
      synth().play(mode === 'chord' ? notes : upAndDown(notes), mode);
      say(mode === 'chord' ? 'Playing the chord' : 'Playing up and down');
      track('play', { ...pageContext(), button: mode === 'chord' ? 'play_chord' : 'play' });
    });
    cmp?.addEventListener('click', () => {
      if (!compare) return;
      // A chord is heard one note at a time and then together, so the difference is easy to follow.
      const m: PlayMode = compareMode === 'chord' ? 'broken' : compareMode;
      const label = this.dataset.compareName ?? 'This tuning';
      synth().sequence(
        [
          { freqs: own, mode: m },
          { freqs: compare, mode: m },
        ],
        (i) => say(i === 0 ? `1 of 2: ${label}` : i === 1 ? '2 of 2: 12-note equal tuning' : ''),
      );
      track('play', { ...pageContext(), button: 'compare' });
    });
    vol?.addEventListener('input', () => synth().setVolume(Number(vol.value)));
    // Other play buttons on the page (modes, chord rows): <button data-play-notes="[...]" data-play-mode="chord">
    if (!document.body.dataset.playButtonsWired) {
      document.body.dataset.playButtonsWired = '1';
      document.addEventListener('click', (e) => {
        const b = (e.target as Element).closest<HTMLElement>('[data-play-notes]');
        if (!b) return;
        const f: number[] = JSON.parse(b.dataset.playNotes!);
        const m = (b.dataset.playMode ?? 'chord') as 'scale' | 'chord';
        synth().play(m === 'scale' ? upAndDown(f) : f, m);
        track('play', { ...pageContext(), button: b.dataset.playLabel ?? (m === 'chord' ? 'play_chord' : 'play') });
      });
    }
  }
}

if (!customElements.get('tuning-player')) customElements.define('tuning-player', TuningPlayer);
