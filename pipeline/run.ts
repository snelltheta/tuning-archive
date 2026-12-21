// The data pipeline: validate data, derive computed facts, write data/derived/.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, ROOT } from './load';
import { derive, FEATURED_EDOS } from './derive';
import { addObservations } from './observations';
import { loadContent } from './content';
import { scaleNotation } from './notation';

const t0 = Date.now();
const raw = loadData();
const derived = derive(raw);
addObservations(derived);
const content = loadContent(derived);

// Staff notation: scales of the featured EDOs, and 12-note tunings that aren't EDOs.
const notation: Record<string, string> = {};
for (const s of derived.scales) {
  const t = derived.tunings.find((x) => x.id === s.tuning)!;
  if (!FEATURED_EDOS.includes(t.size)) continue;
  const names = [...s.intervals.map((x) => x.name), t.steps[0].name];
  const steps = [...s.degrees, t.size];
  const svg = await scaleNotation(names, steps, t.size, t.size === 24);
  if (svg) notation[s.id] = svg;
}
for (const t of derived.tunings.filter((x) => x.notation && x.kind !== 'edo')) {
  const names = [...t.steps.map((s) => s.name), t.steps[0].name];
  const svg = await scaleNotation(names, [...t.cents.keys(), 12].map((i) => i), 12, false);
  if (svg) notation[t.id] = svg;
}

const out = join(ROOT, 'data/derived');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'tunings.json'), JSON.stringify(derived.tunings));
writeFileSync(join(out, 'scales.json'), JSON.stringify(derived.scales));
writeFileSync(join(out, 'chords.json'), JSON.stringify(derived.chords));
writeFileSync(join(out, 'content.json'), JSON.stringify(content));
writeFileSync(join(out, 'notation.json'), JSON.stringify(notation));
writeFileSync(join(out, 'records.json'), JSON.stringify(raw.tunings));
console.log(
  `pipeline: ${derived.tunings.length} tunings, ${derived.scales.length} scales, ${derived.chords.length} chords, ` +
    `${Object.keys(content).length} intros, ${Object.keys(notation).length} staves in ${Date.now() - t0} ms`,
);
