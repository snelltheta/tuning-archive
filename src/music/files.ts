// .scl (Scala) and .tun (AnaMark) writers.
import { parseRatio } from './ratio';
import { type TuningRecord, stepCents, stepFreq } from './tuning';

function fmtCents(c: number): string {
  const s = c.toFixed(5);
  return s.includes('.') ? s : s + '.0';
}

/** Scala file for a whole tuning, or for a subset of its steps (a scale). */
export function writeScl(t: TuningRecord, opts: { name?: string; description?: string; degrees?: number[] } = {}): string {
  const all = stepCents(t);
  const degrees = opts.degrees ?? all.map((_, i) => i);
  const fileName = opts.name ?? t.id;
  const lines: string[] = [];
  lines.push(`! ${fileName}.scl`);
  lines.push('!');
  lines.push(opts.description ?? `${t.name} (tuningarchive.com)`);
  lines.push(` ${degrees.length}`);
  lines.push('!');
  const ratios = t.ratios;
  for (const d of degrees.slice(1)) {
    if (ratios) {
      const r = parseRatio(ratios[d]);
      lines.push(` ${r.n}/${r.d}`);
    } else {
      lines.push(` ${fmtCents(all[d])}`);
    }
  }
  const p = parseRatio(t.period.ratio);
  lines.push(` ${p.n}/${p.d}`);
  return lines.join('\n') + '\n';
}

const MIDI0 = 440 * Math.pow(2, -69 / 12); // 8.1757989156 Hz

/**
 * AnaMark .tun (v1 with [Exact Tuning]). MIDI note 60 is step 0 of the tuning
 * at the site's root frequency; other notes follow the tuning (or scale) up and down.
 */
export function writeTun(t: TuningRecord, opts: { name?: string; degrees?: number[] } = {}): string {
  const all = stepCents(t);
  const degrees = opts.degrees ?? all.map((_, i) => i);
  const N = degrees.length;
  const lines: string[] = [];
  lines.push(`; ${opts.name ?? t.name} - tuningarchive.com`);
  lines.push('; MIDI note 60 = step 0');
  lines.push('[Tuning]');
  const exact: string[] = [];
  for (let k = 0; k < 128; k++) {
    const i = k - 60;
    const oct = Math.floor(i / N);
    const deg = degrees[i - oct * N];
    const step = deg + oct * all.length;
    const f = stepFreq(t, step);
    const cents = 1200 * Math.log2(f / MIDI0);
    lines.push(`note ${k}=${Math.round(cents)}`);
    exact.push(`note ${k}=${cents.toFixed(6)}`);
  }
  lines.push('');
  lines.push('[Exact Tuning]');
  lines.push(`basefreq=${MIDI0.toFixed(10)}`);
  lines.push(...exact);
  return lines.join('\r\n') + '\r\n';
}

/** Parse an .scl file into cents (for tests and round-trips). */
export function parseScl(text: string): { description: string; cents: number[] } {
  const lines = text.split(/\r?\n/).filter((l) => !l.startsWith('!'));
  const description = lines[0].trim();
  const count = parseInt(lines[1].trim(), 10);
  const cents: number[] = [];
  for (let i = 0; i < count; i++) {
    const tok = lines[2 + i].trim().split(/\s+/)[0];
    if (tok.includes('.')) cents.push(parseFloat(tok));
    else {
      const r = parseRatio(tok);
      cents.push(1200 * Math.log2(r.n / r.d));
    }
  }
  return { description, cents };
}
