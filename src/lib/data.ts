// Read the pipeline's derived data. Every page template gets its facts from here.
import tuningsJson from '../../data/derived/tunings.json';
import scalesJson from '../../data/derived/scales.json';
import chordsJson from '../../data/derived/chords.json';
import contentJson from '../../data/derived/content.json';
import type { DTuning, DScale, DChord, Family } from './types';
import type { KeyboardTuning } from './keyboard-svg';

export const tunings = tuningsJson as unknown as DTuning[];
export const scales = scalesJson as unknown as DScale[];
export const chords = chordsJson as unknown as DChord[];

export interface ContentEntry {
  id: string;
  body: string;
  html: string;
  words: number;
  reviewed: boolean;
  draft: boolean;
  file: string;
  data?: Record<string, unknown>;
  /** From data/review.json via pipeline/review.ts. */
  review: { state: 'approved' | 'flagged' | 'changed' | 'unreviewed'; hash: string; at?: string; edited?: boolean };
  cites?: { key: string; n: number; name: string; url: string; for?: string }[];
}
export const content = contentJson as unknown as Record<string, ContentEntry>;

const tById = new Map(tunings.map((t) => [t.id, t]));
const sById = new Map(scales.map((s) => [s.id, s]));
const cById = new Map(chords.map((c) => [c.id, c]));
export const tuning = (id: string) => tById.get(id)!;
export const scale = (id: string) => sById.get(id)!;
export const chord = (id: string) => cById.get(id)!;

export const FAMILY_NAMES: Record<Family | 'chords' | 'learn', string> = {
  edo: 'EDOs',
  'just-intonation': 'Just intonation',
  historical: 'Historical',
  world: 'World',
  chords: 'Chords',
  learn: 'Concepts',
};

export function kbTuning(t: DTuning): KeyboardTuning {
  return { id: t.id, name: t.name, size: t.size, rootHz: t.rootHz, periodCents: t.periodCents, cents: t.cents, names: t.steps.map((s) => s.name), keyboard: t.keyboard };
}
