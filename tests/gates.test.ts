// M4: the six quality gates, noindex, the report and `reviewed: true`.
import { describe, it, expect } from 'vitest';
import matter from 'gray-matter';
import { existsSync, readFileSync } from 'node:fs';
import { pageFacts, evaluate, similarity, addNoindex, qualityReport, type IntroInfo } from '../pipeline/gates';
import { listPages } from '../pipeline/dist';
import { countWords } from '../pipeline/content';

const WORDS = (n: number, seed: string) => Array.from({ length: n }, (_, i) => `${seed}${i % 7 === 0 ? i : ''}word${i}`).join(' ');

function page(path: string, o: { type?: string; id?: string; notes?: number; obs?: string[]; up?: number; side?: number; down?: number; unv?: boolean; links?: string[]; words?: number } = {}) {
  const type = o.type ?? 'tuning';
  const id = o.id ?? path.split('/').filter(Boolean).join('-');
  const notes = JSON.stringify(Array.from({ length: o.notes ?? 8 }, (_, i) => 261.63 + i * 10));
  const html = `<!DOCTYPE html><html lang="en"><head><title>x</title></head>
<body data-page="${id}" data-family="edo" data-page-type="${type}" data-content-id="${id}">
<main>${'<a href="/" data-link-type="up">Home</a>'.repeat(o.up ?? 1)}
<tuning-player data-notes="${notes.replace(/"/g, '&quot;')}"></tuning-player>
<ul class="obs">${(o.obs ?? ['a1', 'a2', 'a3', 'a4', 'a5'].map((x) => `${id} ${x}`)).map((x) => `<li>${x}</li>`).join('')}</ul>
${(o.links ?? []).map((l) => `<a href="${l}" data-link-type="sideways">n</a>`).join('')}
${'<a href="/x/" data-link-type="sideways">s</a>'.repeat(o.side ?? 3)}${'<a href="/y/" data-link-type="down">d</a>'.repeat(o.down ?? 0)}
${o.unv ? '<span class="unverified">unverified</span>' : ''}<p>${'plenty of words '.repeat(o.words ?? 80)}</p></main></body></html>`;
  return pageFacts({ path, file: '', html })!;
}
const intro = (body: string, reviewed = true): IntroInfo => ({ body, words: countWords(body), reviewed });
const gatesOf = (r: { failed: { gate: number }[] }) => r.failed.map((f) => f.gate);

describe('quality gates', () => {
  const good = { a: intro(WORDS(120, 'a')), b: intro(WORDS(120, 'b')) };
  const none = () => false;

  it('passes a page that meets every gate', () => {
    const r = evaluate([page('/edo/a/', { id: 'a' }), page('/edo/b/', { id: 'b' })], good, none);
    expect(r.map(gatesOf)).toEqual([[], []]);
    expect(r.every((x) => x.indexed)).toBe(true);
  });

  it('gate 1: fails with nothing to play', () => {
    const [r] = evaluate([page('/edo/a/', { id: 'a', notes: 0 })], good, none);
    expect(gatesOf(r)).toContain(1);
  });

  it('gate 2: needs 5 observations that linked neighbours of its type do not repeat', () => {
    const shared = ['s1', 's2', 's3', 'own1', 'own2'];
    const a = page('/edo/a/', { id: 'a', obs: shared, links: ['/edo/b/'] });
    const b = page('/edo/b/', { id: 'b', obs: ['s1', 's2', 's3', 'x', 'y'] });
    const r = evaluate([a, b], good, none);
    expect(gatesOf(r[0])).toEqual([2]);
    expect(r[0].failed[0].why).toMatch(/^2 distinct/);
    // Not linked, so not neighbours: no penalty.
    expect(gatesOf(evaluate([page('/edo/a/', { id: 'a', obs: shared }), b], good, none)[0])).toEqual([]);
  });

  it('gate 3: needs an intro of 80 words that has been approved', () => {
    const f = [page('/edo/a/', { id: 'a' })];
    expect(evaluate(f, {}, none)[0].failed[0].why).toMatch(/no intro/);
    expect(evaluate(f, { a: intro(WORDS(60, 'a')) }, none)[0].failed[0].why).toMatch(/60 words/);
    expect(evaluate(f, { a: intro(WORDS(120, 'a'), false) }, none)[0].failed[0].why).toMatch(/not approved/);
    expect(evaluate(f, { a: intro(WORDS(120, 'a'), true) }, none)[0].indexed).toBe(true);
  });

  it('gate 3: needs 150 visible words on the page', () => {
    const r = evaluate([page('/edo/a/', { id: 'a', words: 10 })], good, none)[0];
    expect(r.failed.map((f) => f.why).join()).toMatch(/page shows \d+ words/);
  });

  it('gate 3: `reviewed: true` front matter is what flips it', () => {
    const draft = matter('---\nreviewed: false\n---\n\nText.');
    const done = matter('---\nreviewed: true\n---\n\nText.');
    expect(draft.data.reviewed === true).toBe(false);
    expect(done.data.reviewed === true).toBe(true);
  });

  it('gate 4: fails an intro over 80% similar to another of its type', () => {
    const base = WORDS(150, 'a');
    const near = base.replace('aword1 ', 'other ');
    expect(similarity(base, near)).toBeGreaterThan(0.8);
    const r = evaluate([page('/edo/a/', { id: 'a' }), page('/edo/b/', { id: 'b' })], { a: intro(base), b: intro(near) }, none);
    expect(gatesOf(r[0])).toEqual([4]);
    // Different types don't compete.
    const r2 = evaluate([page('/edo/a/', { id: 'a' }), page('/chords/b/', { id: 'b', type: 'chord' })], { a: intro(base), b: intro(near) }, none);
    expect(r2.map(gatesOf)).toEqual([[], []]);
  });

  it('gate 5: needs a way up and 3 sideways links', () => {
    expect(gatesOf(evaluate([page('/edo/a/', { id: 'a', up: 0 })], good, none)[0])).toEqual([5]);
    expect(evaluate([page('/edo/a/', { id: 'a', side: 2 })], good, none)[0].failed[0].why).toMatch(/2 sideways/);
    // Hubs need a way up plus any link down or sideways.
    const hub = page('/hub/', { id: 'a', type: 'hub', side: 0, down: 1, obs: [] });
    expect(evaluate([hub], good, none)[0].indexed).toBe(true);
  });

  it('gate 6: unverified data must be labelled', () => {
    const unv = (id: string) => id === 'a';
    expect(gatesOf(evaluate([page('/edo/a/', { id: 'a' })], good, unv)[0])).toEqual([6]);
    expect(evaluate([page('/edo/a/', { id: 'a', unv: true })], good, unv)[0].indexed).toBe(true);
  });

  it('applies only gates 1, 3, 4, 5 to concepts and 3, 5 to hubs', () => {
    const c = page('/learn/a/', { id: 'a', type: 'concept', obs: [] });
    expect(evaluate([c], good, () => true)[0].indexed).toBe(true);
    const h = page('/h/', { id: 'a', type: 'hub', notes: 0, obs: [], side: 1 });
    expect(evaluate([h], good, () => true)[0].indexed).toBe(true);
  });

  it('adds noindex once, and writes a report', () => {
    const html = '<html><head><title>x</title></head></html>';
    const once = addNoindex(html);
    expect(once).toContain('<meta name="robots" content="noindex">');
    expect(addNoindex(once)).toBe(once);
    const r = evaluate([page('/edo/a/', { id: 'a', notes: 0 })], good, none);
    const md = qualityReport(r, '2026-01-01');
    expect(md).toContain('| /edo/a/ | tuning | 1 plays: nothing to play |');
    expect(md).toContain('| 1 plays | 1 |');
  });
});

// The real build: pages that fail carry noindex and stay out of the sitemap.
const DIST = new URL('../dist', import.meta.url).pathname;
const REPORT = new URL('../reports/quality.json', import.meta.url).pathname;
describe.skipIf(!existsSync(`${DIST}/sitemap-index.xml`) || !existsSync(REPORT))('built site gates', () => {
  const results: { path: string; indexed: boolean }[] = JSON.parse(readFileSync(REPORT, 'utf8'));
  const pages = new Map(listPages(DIST).map((p) => [p.path, p.html]));
  const sitemaps = [...readFileSync(`${DIST}/sitemap-index.xml`, 'utf8').matchAll(/<loc>https:\/\/tuningarchive\.com\/([^<]+)<\/loc>/g)]
    .map((m) => readFileSync(`${DIST}/${m[1]}`, 'utf8'))
    .join('');
  it('marks every failing page noindex and only those', () => {
    for (const r of results) expect(/<meta name="robots" content="noindex"/.test(pages.get(r.path)!), r.path).toBe(!r.indexed);
  });
  it('lists only indexed pages in the sitemaps', () => {
    for (const r of results) expect(sitemaps.includes(`<loc>https://tuningarchive.com${r.path}</loc>`), r.path).toBe(r.indexed);
  });
  it('writes the report', () => {
    expect(readFileSync(new URL('../reports/quality.md', import.meta.url), 'utf8')).toMatch(/^# Quality report/);
  });
});
