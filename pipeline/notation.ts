// Staff notation drawn with VexFlow 4 at build time (SVG with path glyphs, no fonts needed).
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="o"></div>');
const g = globalThis as unknown as { window: unknown; document: unknown };
g.window ??= dom.window;
g.document ??= dom.window.document;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let VF: any = null;
async function vf() {
  if (!VF) {
    const m = await import('vexflow');
    VF = (m as { default?: unknown }).default ?? m;
  }
  return VF;
}

/** Parse a site note name ("C", "Eb", "^C#", "vD", "E‡", "Bd") into staff parts. */
export function parseName(name: string): { letter: string; acc: string; ups: number } | null {
  const m = /^(\^*|v*)([A-G])(‡|d|#{1,2}|b{1,2})?$/.exec(name);
  if (!m) return null;
  const ups = m[1].startsWith('^') ? m[1].length : -m[1].length;
  let acc = m[3] ?? '';
  if (acc === '‡') acc = '+';
  return { letter: m[2], acc, ups };
}

/**
 * Notes of a scale on a treble staff. `names` are note-name classes per degree and
 * `steps` the absolute steps (to place octaves); `n` is the tuning size.
 * Returns null if any name can't be drawn.
 */
export async function scaleNotation(names: (string | null)[], steps: number[], n: number, quarterTones: boolean): Promise<string | null> {
  const parts = names.map((x) => (x ? parseName(x) : null));
  if (parts.some((p) => !p)) return null;
  const V = await vf();
  const { Renderer, Stave, StaveNote, Formatter, Accidental, Annotation, Voice } = V;
  const div = (g.document as Document).createElement('div');
  const width = Math.max(260, 60 + steps.length * 38);
  const renderer = new Renderer(div, Renderer.Backends.SVG);
  renderer.resize(width, 130);
  const ctx = renderer.getContext();
  const stave = new Stave(5, 10, width - 10);
  stave.addClef('treble').setContext(ctx).draw();
  const notes = parts.map((p, i) => {
    const cls = ((steps[i] % n) + n) % n;
    let oct = 4 + Math.floor(steps[i] / n);
    if (p!.letter === 'C' && cls > n / 2) oct += 1;
    if (p!.letter === 'B' && cls < n / 2) oct -= 1;
    const note = new StaveNote({ keys: [`${p!.letter.toLowerCase()}/${oct}`], duration: 'w' });
    let acc = p!.acc;
    let ups = p!.ups;
    if (quarterTones && ups !== 0) {
      // 24 EDO: ups and downs are quarter tones, which have their own accidentals
      const table: Record<string, string> = { '1:': '+', '1:#': '++', '-1:': 'd', '-1:b': 'db' };
      const q = table[`${ups}:${acc}`];
      if (q) {
        acc = q;
        ups = 0;
      }
    }
    if (acc) note.addModifier(new Accidental(acc), 0);
    if (ups !== 0) {
      const a = new Annotation(ups > 0 ? '↑'.repeat(ups) : '↓'.repeat(-ups));
      a.setVerticalJustification(Annotation.VerticalJustify.TOP);
      note.addModifier(a, 0);
    }
    return note;
  });
  const voice = new Voice({ num_beats: notes.length * 4, beat_value: 4 });
  voice.addTickables(notes);
  new Formatter().joinVoices([voice]).format([voice], width - 70);
  voice.draw(ctx, stave);
  const svg = div.innerHTML
    .replace(/ id="vf-auto\d+"/g, '')
    .replace('<svg ', '<svg role="img" aria-label="Staff notation: ' + names.join(' ') + '" ');
  return svg;
}
