// Load every data file and check it against its JSON schema.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import type { TuningRecord } from '../src/music/tuning';
import type { ChordRecord } from '../src/music/chords';

export const ROOT = new URL('..', import.meta.url).pathname;
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const schema = (name: string) => read(`pipeline/schemas/${name}.schema.json`);

export interface ScaleRecord {
  id: string;
  tuning: string;
  name: string;
  aka?: string[];
  degrees: number[];
  generator?: { steps: number; from: number; to: number };
  approximates?: string;
  related?: string[];
  status?: 'unverified' | 'verified';
  sources?: { name: string; url: string }[];
}

export interface MosSpec {
  tuning: string;
  steps: number;
  name: string;
  /** Only these MOS sizes get pages; all sizes when absent. */
  sizes?: number[];
}

export interface RawData {
  tunings: TuningRecord[];
  scales: ScaleRecord[];
  mos: MosSpec[];
  chords: ChordRecord[];
  sources: { id: string; name: string; url: string; licence: string; use: string }[];
}

export class ValidationError extends Error {}

export function loadData(): RawData {
  const ajv = new Ajv({ allErrors: true });
  const check = (name: string, file: string, data: unknown) => {
    const v = ajv.getSchema(name) ?? (ajv.addSchema(schema(name), name), ajv.getSchema(name)!);
    if (!v(data)) throw new ValidationError(`${file} fails the ${name} schema: ${ajv.errorsText(v.errors)}`);
  };

  const tunings: TuningRecord[] = [];
  for (const f of readdirSync(join(ROOT, 'data/tunings')).filter((f) => f.endsWith('.json')).sort()) {
    const d = read(`data/tunings/${f}`);
    check('tuning', `data/tunings/${f}`, d);
    tunings.push(...d);
  }
  const scales: ScaleRecord[] = [];
  let mos: MosSpec[] = [];
  for (const f of readdirSync(join(ROOT, 'data/scales')).filter((f) => f.endsWith('.json')).sort()) {
    const d = read(`data/scales/${f}`);
    if (f === 'mos.json') {
      check('mos', `data/scales/${f}`, d);
      mos = d;
    } else {
      check('scale', `data/scales/${f}`, d);
      scales.push(...d);
    }
  }
  const chords = read('data/chords.json');
  check('chord', 'data/chords.json', chords);
  const sources = read('data/sources.json');
  check('sources', 'data/sources.json', sources);

  // Cross-record checks the schemas can't express.
  const ids = new Set<string>();
  for (const r of [...tunings, ...scales, ...chords]) {
    if (ids.has(r.id)) throw new ValidationError(`Duplicate id ${r.id}`);
    ids.add(r.id);
  }
  const tuningIds = new Set(tunings.map((t) => t.id));
  for (const s of [...scales, ...mos]) {
    if (!tuningIds.has(s.tuning)) throw new ValidationError(`${'id' in s ? s.id : 'MOS spec'} names unknown tuning ${s.tuning}`);
  }
  for (const s of scales) {
    const t = tunings.find((x) => x.id === s.tuning)!;
    const n = t.divisions ?? (t.cents ?? t.ratios)!.length;
    if (s.degrees[0] !== 0) throw new ValidationError(`${s.id}: degrees must start at 0`);
    for (let i = 1; i < s.degrees.length; i++) {
      if (s.degrees[i] <= s.degrees[i - 1] || s.degrees[i] >= n) throw new ValidationError(`${s.id}: degrees must rise and stay below ${n}`);
    }
    if (!s.id.startsWith(`${s.tuning}/`)) throw new ValidationError(`${s.id}: id must start with its tuning id`);
  }
  for (const t of tunings) {
    const list = t.cents ?? t.ratios;
    if (t.noteNames && list && t.noteNames.length !== list.length) throw new ValidationError(`${t.id}: noteNames length`);
    if (t.cents) for (let i = 1; i < t.cents.length; i++) if (t.cents[i] <= t.cents[i - 1]) throw new ValidationError(`${t.id}: cents must rise`);
  }
  return { tunings, scales, mos, chords, sources };
}
