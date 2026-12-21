// Checks on the built site. Run after `npm run build` (skipped when dist/ is missing).
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { listPages, clickDepths, pageLinks } from '../pipeline/dist';

const DIST = new URL('../dist', import.meta.url).pathname;
const built = existsSync(`${DIST}/index.html`);
const pages = built ? listPages(DIST) : [];

describe.skipIf(!built)('built site', () => {
  it('has every expected page', () => {
    expect(pages.length).toBeGreaterThanOrEqual(215);
    for (const p of ['/', '/edo/5/', '/edo/72/', '/edo/31/mosh/', '/chords/major-triad/', '/learn/edo/', '/historical/werckmeister-3/', '/world/slendro/', '/search/', '/compare/', '/keyboard/', '/scales/tree/'])
      expect(pages.some((x) => x.path === p), p).toBe(true);
  });

  it('reaches every page from home in 4 clicks or fewer', () => {
    const d = clickDepths(pages);
    const far = pages.filter((p) => !d.has(p.path) || d.get(p.path)! > 4).map((p) => p.path);
    expect(far).toEqual([]);
  });

  it('has no broken internal page links', () => {
    const known = new Set(pages.map((p) => p.path));
    const broken: string[] = [];
    for (const p of pages) for (const l of pageLinks(p.html)) if (!known.has(l)) broken.push(`${p.path} -> ${l}`);
    expect(broken).toEqual([]);
  });

  it('gives every page one h1, lang="en" and a canonical URL', () => {
    for (const p of pages) {
      expect((p.html.match(/<h1[\s>]/g) ?? []).length, p.path).toBe(1);
      expect(p.html, p.path).toMatch(/<html lang="en"/);
      expect(p.html, p.path).toContain(`<link rel="canonical" href="https://tuningarchive.com${p.path}"`);
    }
  });

  it('keeps link lists to 12 items', () => {
    for (const p of pages)
      for (const m of p.html.matchAll(/<ul class="links[^"]*"[^>]*>([\s\S]*?)<\/ul>/g))
        expect((m[1].match(/<a\s/g) ?? []).length, p.path).toBeLessThanOrEqual(12);
  });

  it('writes notation into the HTML for featured EDO scales and 12-note tunings', () => {
    const withSvg = (path: string) => /<div class="notation"[^>]*><svg/.test(pages.find((p) => p.path === path)!.html);
    expect(withSvg('/edo/31/major/')).toBe(true);
    expect(withSvg('/historical/werckmeister-3/')).toBe(true);
  });
});
