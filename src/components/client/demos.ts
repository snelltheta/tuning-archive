// Interactive examples on concept pages.
//   <interval-demo data-min data-max data-value data-label data-marks='[[702,"pure fifth"]]'>
//   <chord-demo data-chords='[{"label":"Just major","cents":[0,386.3,702]}]'>
import { synth } from './audio';
import { track, pageContext } from './analytics';

const ROOT = 261.63;
const hz = (c: number) => Math.round(ROOT * 2 ** (c / 1200) * 100) / 100;

class IntervalDemo extends HTMLElement {
  connectedCallback() {
    const min = Number(this.dataset.min ?? 0);
    const max = Number(this.dataset.max ?? 1200);
    const label = this.dataset.label ?? 'Interval';
    const marks: [number, string][] = JSON.parse(this.dataset.marks ?? '[]');
    const id = `d${Math.random().toString(36).slice(2, 8)}`;
    this.innerHTML = `<label for="${id}">${label}: <output>${this.dataset.value}</output> cents</label>
      <input id="${id}" type="range" min="${min}" max="${max}" step="0.1" value="${this.dataset.value}" list="${id}-m">
      <datalist id="${id}-m">${marks.map(([c]) => `<option value="${c}"></option>`).join('')}</datalist>
      <p>${marks.map(([c, n]) => `<button type="button" class="btn btn-small" data-c="${c}">${n} (${c})</button>`).join(' ')}</p>
      <p><button type="button" class="btn btn-play" data-go>▶ Play together</button> <button type="button" class="btn" data-seq>▶ One after the other</button></p>`;
    const input = this.querySelector('input')!;
    const out = this.querySelector('output')!;
    const play = (mode: 'chord' | 'scale') => {
      synth().play([ROOT, hz(Number(input.value))], mode);
      track('play', { ...pageContext(), button: 'demo' });
    };
    input.addEventListener('input', () => (out.textContent = Number(input.value).toFixed(1)));
    input.addEventListener('change', () => play('chord'));
    this.querySelector('[data-go]')!.addEventListener('click', () => play('chord'));
    this.querySelector('[data-seq]')!.addEventListener('click', () => play('scale'));
    this.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) =>
      b.addEventListener('click', () => {
        input.value = b.dataset.c!;
        out.textContent = Number(b.dataset.c).toFixed(1);
        play('chord');
      }),
    );
  }
}

class ChordDemo extends HTMLElement {
  connectedCallback() {
    const chords: { label: string; cents: number[]; arp?: boolean }[] = JSON.parse(this.dataset.chords ?? '[]');
    this.innerHTML = `<p>${chords.map((c, i) => `<button type="button" class="btn" data-i="${i}">▶ ${c.label}</button>`).join(' ')}</p>`;
    this.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) =>
      b.addEventListener('click', () => {
        const c = chords[Number(b.dataset.i)];
        synth().play(c.cents.map(hz), c.arp ? 'scale' : 'chord');
        track('play', { ...pageContext(), button: 'demo' });
      }),
    );
  }
}

if (!customElements.get('interval-demo')) customElements.define('interval-demo', IntervalDemo);
if (!customElements.get('chord-demo')) customElements.define('chord-demo', ChordDemo);
