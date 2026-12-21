// M5: titles and descriptions unique, structured data valid, sitemaps and robots.txt.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { seoProblems, breadcrumbProblems } from '../pipeline/seo';
import { urlset, sitemapIndex, sitemapFamily, contentHash } from '../pipeline/sitemap';
import { listPages } from '../pipeline/dist';
import { tuningTitle, withSuffix, describe as describeText } from '../src/lib/pages';

const S = 'https://tuningarchive.com';
const crumbs = (path: string) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${S}/` },
    { '@type': 'ListItem', position: 2, name: 'Page', item: `${S}${path}` },
  ],
});
const html = (path: string, title: string, desc: string) =>
  `<html lang="en"><head><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${S}${path}"><script type="application/ld+json">${JSON.stringify(crumbs(path))}</script></head><body><h1>x</h1></body></html>`;

describe('SEO checks', () => {
  it('builds titles and descriptions to the spec', () => {
    expect(withSuffix('31 EDO (31-TET): hear and play 31 equal temperament')).toBe('31 EDO (31-TET): hear and play 31 equal temperament');
    expect(withSuffix('Mosh in 31 EDO: hear it, play it')).toBe('Mosh in 31 EDO: hear it, play it · Tuning Archive');
    expect(describeText('A short sentence.')).toBe('A short sentence. Play it free in your browser.');
    expect(describeText('x'.repeat(200)).length).toBeLessThanOrEqual(155);
    expect(tuningTitle).toBeTypeOf('function');
  });

  it('flags duplicate titles and descriptions, and bad structured data', () => {
    const pages = [
      { path: '/a/', file: '', html: html('/a/', 'Same', 'One') },
      { path: '/b/', file: '', html: html('/b/', 'Same', 'One') },
    ];
    const p = seoProblems(pages, '/nonexistent').map((x) => `${x.path} ${x.problem}`);
    expect(p).toContain('/b/ title duplicates /a/');
    expect(p).toContain('/b/ description duplicates /a/');
  });

  it('validates BreadcrumbList structured data', () => {
    expect(breadcrumbProblems(crumbs('/a/'), '/a/')).toEqual([]);
    const bad = crumbs('/a/');
    bad.itemListElement[1].position = 5;
    (bad.itemListElement[0] as any).item = '/';
    expect(breadcrumbProblems(bad, '/a/')).toEqual(['breadcrumb 1 needs an absolute item URL', 'breadcrumb 2 has position 5']);
    expect(breadcrumbProblems(crumbs('/b/'), '/a/')).toEqual([`last breadcrumb points to ${S}/b/, not this page`]);
  });

  it('writes sitemaps by family', () => {
    expect(sitemapFamily('/edo/31/')).toBe('edo');
    expect(sitemapFamily('/edo/31/mosh/')).toBe('scales');
    expect(sitemapFamily('/world/slendro/')).toBe('world');
    expect(sitemapFamily('/chords/')).toBe('hubs');
    expect(urlset([{ loc: `${S}/a/`, lastmod: '2026-01-01' }])).toContain('<url><loc>https://tuningarchive.com/a/</loc><lastmod>2026-01-01</lastmod></url>');
    expect(sitemapIndex([{ loc: `${S}/sitemap-edo.xml`, lastmod: '2026-01-01' }])).toContain('<sitemapindex');
    // lastmod ignores noindex and asset names, follows the main content.
    const a = '<head><meta name="robots" content="noindex"><script src="/_astro/a1.js"></script></head><main>Hi</main>';
    expect(contentHash(a)).toBe(contentHash(a.replace('<meta name="robots" content="noindex">', '').replace('a1', 'b2')));
    expect(contentHash(a)).not.toBe(contentHash(a.replace('Hi', 'Hello')));
  });
});

const DIST = new URL('../dist', import.meta.url).pathname;
describe.skipIf(!existsSync(`${DIST}/sitemap-index.xml`))('built site SEO', () => {
  const pages = listPages(DIST);
  it('has no SEO problems', () => {
    expect(seoProblems(pages.filter((p) => p.path !== '/404/'), DIST)).toEqual([]);
  });
  it('writes robots.txt naming the sitemap index, and a 404 page with search', () => {
    expect(readFileSync(`${DIST}/robots.txt`, 'utf8')).toContain(`Sitemap: ${S}/sitemap-index.xml`);
    const nf = readFileSync(`${DIST}/404.html`, 'utf8');
    expect(nf).toContain('noindex');
    expect(nf).toMatch(/<form[^>]*action="\/search\/"/);
  });
});
