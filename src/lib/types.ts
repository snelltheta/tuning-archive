// Shapes of the derived data the pipeline writes to data/derived/ and the site reads.
import type { Source, TuningKind } from '../music/tuning';

export type Family = 'edo' | 'just-intonation' | 'historical' | 'world';

export interface DStep {
  i: number;
  cents: number;
  name: string | null;
  freq: number;
  /** exact ratio when the tuning is defined by ratios */
  ratio: string | null;
  nearest: { ratio: string; error: number } | null;
}

export interface DChordMatch {
  id: string;
  root: number;
  steps: number[];
  errors: number[];
  maxError: number;
  freqs: number[];
}

export interface DTuning {
  id: string;
  kind: TuningKind;
  family: Family;
  url: string;
  name: string;
  shortName: string;
  aka: string[];
  summary: string;
  size: number;
  periodCents: number;
  periodRatio: string;
  rootHz: number;
  rootName: string;
  cents: number[];
  steps: DStep[];
  fifth: { step: number; cents: number; error: number };
  third: { step: number; cents: number; error: number };
  harmonics: { h: number; error: number }[];
  keyboard: { type: 'hex'; right: number; upRight: number; upLeft: number; fallback: boolean } | { type: 'piano' } | { type: 'steps' };
  prev: string | null;
  next: string | null;
  similar: { id: string; distance: number }[];
  mos: { generator: number; cents: number; scales: { size: number; signature: string }[] }[];
  chords: DChordMatch[];
  scales: string[];
  notation: boolean;
  sources: Source[];
  unverified: boolean;
  related: string[];
  /** ids of tunings in another family that this one is listed under too (e.g. 7 EDO under World) */
  alsoIn: Family[];
  observations: string[];
}

export interface DScale {
  id: string;
  slug: string;
  tuning: string;
  url: string;
  name: string;
  aka: string[];
  degrees: number[];
  pattern: number[];
  signature: string | null;
  generator: { steps: number; from: number; to: number } | null;
  isMosPage: boolean;
  approximates: string | null;
  intervals: {
    degree: number;
    step: number;
    name: string | null;
    cents: number;
    freq: number;
    nearest: { ratio: string; error: number } | null;
    closest12: { name: string; semitones: number; error: number };
  }[];
  parents: string[];
  children: string[];
  primaryParent: string | null;
  modes: { index: number; degrees: number[]; name: string | null; freqs: number[] }[];
  chords: { id: string; roots: number[]; steps: number[] }[];
  sameElsewhere: { id: string; type: 'scale' | 'tuning'; reason: 'pattern' | 'name' }[];
  related: string[];
  sources: Source[];
  unverified: boolean;
  observations: string[];
}

export interface DChord {
  id: string;
  url: string;
  name: string;
  aka: string[];
  summary: string;
  ratios: string[];
  cents: number[];
  semitones: number[];
  tolerance: number;
  justFreqs: number[];
  twelveFreqs: number[];
  matches: (DChordMatch & { tuning: string })[];
  scales: { id: string; roots: number[] }[];
  sources: Source[];
  unverified: boolean;
  observations: string[];
}

export interface Derived {
  tunings: DTuning[];
  scales: DScale[];
  chords: DChord[];
}

export interface Crumb {
  name: string;
  url: string;
}
