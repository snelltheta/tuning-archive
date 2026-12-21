// The MIDI switch: sends every note the page plays to a MIDI output, one channel per note.
import { ChannelPool, bendRangeSetup, CHANNELS } from '../../music/midi';
import { track, pageContext } from './analytics';

type Out = { id: string; name: string; send(data: number[]): void };

export function setupMidi(box: HTMLElement) {
  const nav = navigator as Navigator & { requestMIDIAccess?: (o?: object) => Promise<{ outputs: Map<string, Out> }> };
  if (!nav.requestMIDIAccess) return; // stays hidden where Web MIDI isn't available (e.g. Safari)
  box.hidden = false;
  const sw = box.querySelector<HTMLInputElement>('[data-midi-switch]')!;
  const sel = box.querySelector<HTMLSelectElement>('[data-midi-out]')!;
  const status = box.querySelector<HTMLElement>('[data-midi-status]')!;
  let outputs = new Map<string, Out>();
  let out: Out | null = null;
  const pool = new ChannelPool();
  const send = (msgs: number[][]) => msgs.forEach((m) => out?.send(m));
  const choose = () => {
    if (out) send(pool.allOff());
    out = outputs.get(sel.value) ?? null;
    if (out) CHANNELS.forEach((ch) => send(bendRangeSetup(ch)));
  };

  sw.addEventListener('change', async () => {
    if (!sw.checked) {
      send(pool.allOff());
      out = null;
      status.textContent = 'Off';
      return;
    }
    try {
      const access = await nav.requestMIDIAccess!();
      outputs = new Map([...access.outputs.values()].map((o) => [o.id, o]));
      sel.innerHTML = [...outputs.values()].map((o) => `<option value="${o.id}">${o.name.replace(/</g, '&lt;')}</option>`).join('');
      if (!outputs.size) {
        status.textContent = 'No MIDI outputs found.';
        sw.checked = false;
        return;
      }
      choose();
      status.textContent = `Sending to ${out!.name}`;
      track('midi_on', { page: pageContext().page });
    } catch {
      status.textContent = 'MIDI access was not allowed.';
      sw.checked = false;
    }
  });
  sel.addEventListener('change', choose);
  window.addEventListener('ta-note', (e) => {
    if (!out) return;
    const d = (e as CustomEvent<{ on: boolean; key: string; freq: number }>).detail;
    send(d.on ? pool.on(d.key, d.freq) : pool.off(d.key));
  });
}

document.querySelectorAll<HTMLElement>('[data-midi-box]').forEach(setupMidi);
