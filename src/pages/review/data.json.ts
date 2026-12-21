// Everything the review page shows, one entry per written intro: the intro as the site shows
// it, the computed facts it should agree with, its sources and the fact-check notes.
// Review decisions are not in here: the page loads those through the Worker (/api/review),
// so notes never go into the public build.
import { readFileSync } from 'node:fs';
import { content, tunings, scales, chords } from '../../lib/data';
import { pageCites } from '../../lib/cites';
import { parseFactCheck } from '../../lib/factcheck';

const tById = new Map(tunings.map((t) => [t.id, t]));
const sById = new Map(scales.map((s) => [s.id, s]));
const cById = new Map(chords.map((c) => [c.id, c]));
const notes = parseFactCheck(readFileSync(new URL('../../../reports/fact-check.md', import.meta.url), 'utf8'));

const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(1)}`;
const HUBS: Record<string, string> = { home: '/', tree: '/scales/tree/', 'just-intonation': '/just-intonation/' };

type Group = 'EDOs' | 'Historical' | 'Just intonation' | 'World' | 'Scales' | 'Chords' | 'Learn' | 'Hubs' | 'Names';
const ORDER: Group[] = ['EDOs', 'Historical', 'Just intonation', 'World', 'Scales', 'Chords', 'Learn', 'Names', 'Hubs'];

function describe(id: string) {
  const t = tById.get(id);
  if (t) {
    const facts: [string, string][] = [
      ['Summary', t.summary],
      ['Notes', `${t.size} per ${t.periodCents === 1200 ? 'octave' : `${t.periodCents} ¢ period`}`],
      ['Cents', t.cents.map((c) => Math.round(c * 10) / 10).join(', ')],
    ];
    if (t.fifth) facts.push(['Best fifth', `${t.fifth.cents} ¢ (step ${t.fifth.step}, ${signed(t.fifth.error)} from 3/2)`]);
    if (t.third) facts.push(['Major third', `${t.third.cents} ¢ (step ${t.third.step}, ${signed(t.third.error)} from 5/4)`]);
    if (t.harmonics?.length) facts.push(['Harmonics', t.harmonics.map((h) => `${h.h}: ${signed(h.error)}`).join(' · ')]);
    const group: Group = t.kind === 'edo' ? 'EDOs' : t.family === 'historical' ? 'Historical' : t.family === 'just-intonation' ? 'Just intonation' : 'World';
    return { title: t.name, url: t.url, group, facts, sources: t.sources ?? [], unverified: !!t.unverified };
  }
  const s = sById.get(id);
  if (s) {
    const tn = tById.get(s.tuning)!;
    const facts: [string, string][] = [
      ['In', tn.name],
      ['Steps', s.pattern.join(' ')],
      ['Cents', s.intervals.map((i) => Math.round(i.cents * 10) / 10).join(', ')],
      ['Notes', s.intervals.map((i) => i.name).join(' ')],
    ];
    if (s.signature) facts.push(['MOS', s.signature]);
    if (s.generator) facts.push(['Generator', `${s.generator.steps} steps`]);
    return { title: `${s.name} (${tn.name})`, url: s.url, group: 'Scales' as Group, facts, sources: s.sources ?? [], unverified: !!s.unverified };
  }
  const c = cById.get(id);
  if (c) {
    const facts: [string, string][] = [
      ['Summary', c.summary],
      ['Ratios', c.ratios.join(' : ')],
      ['Cents', c.cents.join(', ')],
      ['12-note version', c.semitones.join(' ') + ' semitones'],
      ['Found in', `${new Set(c.matches.map((m) => m.tuning)).size} tunings`],
    ];
    return { title: c.name, url: c.url, group: 'Chords' as Group, facts, sources: c.sources ?? [], unverified: !!c.unverified };
  }
  const [dir, name] = id.split('/');
  if (dir === 'learn') return { title: `Learn: ${name.replace(/-/g, ' ')}`, url: `/learn/${name}/`, group: 'Learn' as Group, facts: [], sources: [], unverified: false };
  if (dir === 'hubs') return { title: `Hub: ${name.replace(/-/g, ' ')}`, url: HUBS[name] ?? `/${name}/`, group: 'Hubs' as Group, facts: [], sources: [], unverified: false };
  if (dir === 'names') {
    const first = scales.find((s) => s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').startsWith(name));
    return { title: `Name note: ${name}`, url: first?.url ?? '/scales/', group: 'Names' as Group, facts: [['Shown on', 'every scale page of this family']] as [string, string][], sources: [], unverified: false };
  }
  return { title: id, url: '/', group: 'Hubs' as Group, facts: [], sources: [], unverified: false };
}

export function GET() {
  const pages = Object.values(content).map((e) => {
    const d = describe(e.id);
    const cites = pageCites([e.id]);
    const cited = new Set(cites.list.map((c) => c.url));
    const n = notes[e.id] ?? { checked: [], unverified: [] };
    return {
      id: e.id,
      ...d,
      sources: d.sources.filter((s) => !cited.has(s.url)),
      html: cites.html(e.id, e.html),
      cites: cites.list,
      words: e.words,
      hash: e.review.hash,
      checked: n.checked,
      unverifiedNotes: n.unverified,
    };
  });
  pages.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  return new Response(JSON.stringify({ built: new Date().toISOString(), pages }), { headers: { 'Content-Type': 'application/json' } });
}
