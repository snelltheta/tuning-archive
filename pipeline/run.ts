// The data pipeline: validate data, derive computed facts, write data/derived/.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, ROOT } from './load';
import { derive } from './derive';
import { addObservations } from './observations';
import { loadContent } from './content';

const t0 = Date.now();
const raw = loadData();
const derived = derive(raw);
addObservations(derived);
const content = loadContent(derived);
const out = join(ROOT, 'data/derived');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'tunings.json'), JSON.stringify(derived.tunings));
writeFileSync(join(out, 'scales.json'), JSON.stringify(derived.scales));
writeFileSync(join(out, 'chords.json'), JSON.stringify(derived.chords));
writeFileSync(join(out, 'content.json'), JSON.stringify(content));
console.log(
  `pipeline: ${derived.tunings.length} tunings, ${derived.scales.length} scales, ${derived.chords.length} chords in ${Date.now() - t0} ms`,
);
