// Runs after `astro build` on the finished HTML in dist/:
//   - fails the build if a page is more than 4 clicks from home
//   - runs the six quality gates, marks failing pages noindex
//   - writes reports/quality.md and reports/quality.json
//   - writes the sitemaps and robots.txt (indexed pages only)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listPages, clickDepths } from './dist';
import { pageFacts, evaluate, addNoindex, qualityReport, type PageType, type IntroInfo } from './gates';
import { writeSitemaps } from './sitemap';
import { writeShareImages } from './share';
import { seoProblems, visibleWords } from './seo';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const pages = listPages(DIST); // leaves out the private review page (see PRIVATE_DIRS)
if (!pages.length) throw new Error('postbuild: dist/ is empty; run astro build first');

// Click depth
const depth = clickDepths(pages);
const far = pages.filter((p) => !depth.has(p.path) || depth.get(p.path)! > 4);
if (far.length) {
  console.error(`postbuild: ${far.length} page(s) more than 4 clicks from home:\n  ${far.map((p) => p.path).join('\n  ')}`);
  process.exit(1);
}

// Gates
const content = read('data/derived/content.json') as Record<string, { body: string; words: number; reviewed: boolean }>;
const intros: Record<string, IntroInfo> = Object.fromEntries(Object.entries(content).map(([k, v]) => [k, { body: v.body, words: v.words, reviewed: v.reviewed }]));
const unv = new Set<string>();
for (const [file, type] of [['tunings', 'tuning'], ['scales', 'scale'], ['chords', 'chord']] as const)
  for (const r of read(`data/derived/${file}.json`) as { id: string; unverified?: boolean }[]) if (r.unverified) unv.add(`${type}|${r.id}`);

const facts = pages.map(pageFacts).filter((f) => f !== null);
const results = evaluate(facts, intros, (id, type: PageType) => unv.has(`${type}|${id}`));
const byPath = new Map(results.map((r) => [r.path, r]));

for (const p of pages) {
  const r = byPath.get(p.path);
  if (!r) continue;
  // Re-running postbuild on the same dist must also lift noindex from pages that now pass.
  const html = r.indexed ? p.html.replace('<meta name="robots" content="noindex">', '') : addNoindex(p.html);
  if (html !== p.html) {
    writeFileSync(p.file, html);
    p.html = html;
  }
}

mkdirSync(join(ROOT, 'reports'), { recursive: true });
writeFileSync(join(ROOT, 'reports/quality.md'), qualityReport(results));
writeFileSync(join(ROOT, 'reports/quality.json'), JSON.stringify(results, null, 1));

// Pages with no gates (none today) count as indexed unless they carry noindex already.
const indexed = pages.filter((p) => {
  const r = byPath.get(p.path);
  return r ? r.indexed : !/<meta name="robots" content="noindex"/.test(p.html);
});
const sm = writeSitemaps(DIST, indexed.map((p) => p.path), ROOT);

const share = writeShareImages(pages, DIST, ROOT);
const seo = seoProblems(pages.filter((p) => p.path !== '/404/'), DIST);
if (seo.length) {
  console.error(`postbuild: ${seo.length} SEO problem(s):\n  ${seo.map((x) => `${x.path}: ${x.problem}`).join('\n  ')}`);
  process.exit(1);
}
const failing = results.filter((r) => !r.indexed).length;
console.log(`postbuild: ${pages.length} pages, max depth ${Math.max(...depth.values())}, ${results.length - failing} indexed, ${failing} noindex (see reports/quality.md), ${sm} sitemaps, share images ${share.drawn} drawn + ${share.cached} cached`);
