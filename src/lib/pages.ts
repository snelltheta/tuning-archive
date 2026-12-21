// Titles, descriptions, breadcrumbs and one-sentence summaries for every page type.
import type { DTuning, DScale, DChord } from './types';
import { tuning, scale, FAMILY_NAMES } from './data';
import type { Crumb } from './types';

const SUFFIX = ' · Tuning Archive';
export const withSuffix = (t: string) => (t.length + SUFFIX.length <= 60 ? t + SUFFIX : t);
const PLAY = ' Play it free in your browser.';

export function describe(sentence: string): string {
  let s = sentence.trim();
  if (s.length + PLAY.length > 155) {
    // keep under 155 by trimming the sentence at a word boundary
    s = s.slice(0, 155 - PLAY.length - 1).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
  }
  return s + PLAY;
}

export function tuningTitle(t: DTuning): string {
  if (t.kind === 'edo') return withSuffix(`${t.size} EDO (${t.size}-TET): hear and play ${t.size} equal temperament`);
  return withSuffix(`${t.shortName}: hear it, play it, see its notes`);
}

export function scaleTitle(s: DScale): string {
  return withSuffix(`${s.name} in ${tuning(s.tuning).name}: hear it, play it, see its notes`);
}

export function chordTitle(c: DChord): string {
  return withSuffix(`${c.name}: hear it, play it, see its notes`);
}

export function scaleSentence(s: DScale): string {
  const t = tuning(s.tuning);
  const n = s.degrees.length;
  if (s.approximates) return `${s.name} is a ${n}-note maqam scale in ${t.name}, the nearest ${t.name} version of its just-intonation form.`;
  if (s.isMosPage && s.generator)
    return `${s.name} is a ${n}-note ${s.signature} scale in ${t.name}, made by stacking a ${Math.round((s.generator.steps * 1200 * 10) / t.size) / 10}-cent generator.`;
  return `${s.name} in ${t.name} is a ${n}-note scale with steps of ${s.pattern.join(' ')}.`;
}

export function familyCrumb(f: keyof typeof FAMILY_NAMES): Crumb {
  const url = f === 'learn' ? '/learn/' : `/${f}/`;
  return { name: FAMILY_NAMES[f], url };
}

export const HOME: Crumb = { name: 'Home', url: '/' };

export function tuningCrumbs(t: DTuning): Crumb[] {
  return [HOME, familyCrumb(t.family), { name: t.name, url: t.url }];
}

/** Scale pages nest by containment: Meantone[19] › Meantone[12] › Major › Pentatonic. */
export function scaleChain(s: DScale): DScale[] {
  const chain: DScale[] = [];
  let cur: DScale | undefined = s;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.primaryParent ? scale(cur.primaryParent) : undefined;
  }
  return chain;
}

export function scaleCrumbs(s: DScale): Crumb[] {
  return [...tuningCrumbs(tuning(s.tuning)), ...scaleChain(s).map((x) => ({ name: x.name, url: x.url }))];
}

export function fileName(id: string) {
  return id.replace('/', '-');
}
