// Writes data/tunings/edo.json: one record per EDO from 5 to 72.
// Run with `npx tsx pipeline/generate-edos.ts` when the range or aliases change.
import { writeFileSync } from 'node:fs';

const extraAka: Record<number, string[]> = {
  7: ['Thai 7-tone equal tuning'],
  12: ['12-tone equal temperament', 'standard tuning'],
  24: ['quarter-tone tuning'],
  31: ["Huygens' 31-tone tuning"],
  53: ["Mercator's 53"],
};

const records = [];
for (let n = 5; n <= 72; n++) {
  records.push({
    id: `${n}-edo`,
    kind: 'edo',
    name: `${n} EDO`,
    aka: [`${n}-TET`, `${n} equal temperament`, `${n}-ET`, ...(extraAka[n] ?? [])],
    period: { ratio: '2/1' },
    divisions: n,
    sources: [{ name: 'Xenharmonic Wiki', url: `https://en.xen.wiki/w/${n}edo` }],
  });
}
writeFileSync(new URL('../data/tunings/edo.json', import.meta.url), JSON.stringify(records, null, 1) + '\n');
console.log(`wrote ${records.length} EDO records`);
