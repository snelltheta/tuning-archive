// MIDI in: a connected MIDI keyboard plays the page's keyboards. Access is asked for only when
// someone presses a "MIDI keyboard" button; every input is listened to, including ones plugged
// in later. Notes go out as window 'ta-midi' events, and the keyboard last played picks them up.

export interface MidiInDetail {
  type: 'on' | 'off' | 'sustain' | 'alloff';
  note?: number;
  value?: number;
}

type Input = { id: string; name: string; addEventListener(t: 'midimessage', f: (e: { data: Uint8Array }) => void): void; removeEventListener(t: 'midimessage', f: (e: { data: Uint8Array }) => void): void };
type Access = { inputs: Map<string, Input>; addEventListener(t: 'statechange', f: () => void): void };

let access: Access | null = null;
let on = false;
let status = '';
const listening = new Set<Input>();

const emit = (d: MidiInDetail) => window.dispatchEvent(new CustomEvent<MidiInDetail>('ta-midi', { detail: d }));

/** One MIDI message in. Any channel. Note on at velocity 0 counts as note off. */
export function handleMessage(data: ArrayLike<number>) {
  if (!on || data.length < 2) return;
  const kind = data[0] & 0xf0;
  const a = data[1], b = data[2] ?? 0;
  if (kind === 0x90 && b > 0) emit({ type: 'on', note: a, value: b });
  else if (kind === 0x80 || kind === 0x90) emit({ type: 'off', note: a });
  else if (kind === 0xb0 && a === 64) emit({ type: 'sustain', value: b });
  else if (kind === 0xb0 && (a === 120 || a === 123)) emit({ type: 'alloff' });
}
const onMessage = (e: { data: Uint8Array }) => handleMessage(e.data);

function attach() {
  if (!access) return;
  for (const input of access.inputs.values()) {
    if (listening.has(input)) continue;
    input.addEventListener('midimessage', onMessage);
    listening.add(input);
  }
}

function names(): string[] {
  return access ? [...access.inputs.values()].map((i) => i.name) : [];
}

function setStatus() {
  const n = names();
  status = !on ? status : n.length ? `Playing from ${n.join(', ')}` : 'On, but no MIDI keyboard found. Plug one in and it will start working.';
  for (const box of document.querySelectorAll<HTMLElement>('[data-midi-in]')) {
    const b = box.querySelector<HTMLButtonElement>('button')!;
    b.setAttribute('aria-pressed', String(on));
    box.querySelector('[data-midi-in-status]')!.textContent = status;
  }
}

async function toggle() {
  if (on) {
    on = false;
    status = '';
    emit({ type: 'alloff' });
    return setStatus();
  }
  const nav = navigator as unknown as { requestMIDIAccess?: () => Promise<Access> };
  if (!nav.requestMIDIAccess) {
    status = "This browser can't use a MIDI keyboard. Chrome, Edge, Firefox and Chrome on Android can.";
    return setStatus();
  }
  try {
    if (!access) {
      const got = await nav.requestMIDIAccess();
      access = got;
      got.addEventListener('statechange', () => {
        attach();
        setStatus();
      });
    }
    attach();
    on = true;
    setStatus();
  } catch {
    status = 'MIDI access was not allowed. You can allow it in the browser’s site settings.';
    setStatus();
  }
}

export function setupMidiIn(box: HTMLElement) {
  box.hidden = false;
  box.querySelector('button')!.addEventListener('click', () => void toggle());
  setStatus();
}
