// Sitemaps: one per family plus a sitemap index, indexed pages only.
// lastmod is the date a page's main content last changed. Hashes and dates live in
// data/lastmod.json; commit it after a local build so dates stay stable between builds.
import { PRIVATE_DIRS } from './dist';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import site from '../src/site.config';

export function sitemapFamily(path: string): string {
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'edo' && parts.length === 3) return 'scales';
  if (parts[0] === 'edo' && parts.length === 2) return 'edo';
  if (['just-intonation', 'historical', 'world', 'chords', 'learn'].includes(parts[0]) && parts.length === 2) return parts[0];
  return 'hubs';
}

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function urlset(entries: { loc: string; lastmod: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((e) => `  <url><loc>${xmlEsc(e.loc)}</loc><lastmod>${e.lastmod}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`;
}

export function sitemapIndex(entries: { loc: string; lastmod: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((e) => `  <sitemap><loc>${xmlEsc(e.loc)}</loc><lastmod>${e.lastmod}</lastmod></sitemap>`)
    .join('\n')}\n</sitemapindex>\n`;
}

/** Hash of the page's main content, so asset names and noindex don't change lastmod. */
export function contentHash(html: string): string {
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html;
  const title = html.match(/<title>[^<]*<\/title>/)?.[0] ?? '';
  return createHash('sha1').update(title + main).digest('hex').slice(0, 16);
}

export function writeSitemaps(dist: string, indexedPaths: string[], root: string, today = new Date().toISOString().slice(0, 10)): number {
  const store = join(root, 'data/lastmod.json');
  const old: Record<string, { hash: string; date: string }> = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : {};
  const next: typeof old = {};
  for (const f of readdirSync(dist)) if (/^sitemap.*\.xml$/.test(f)) unlinkSync(join(dist, f));

  // Hash every page, indexed or not, so a page keeps its date while it waits for review.
  const all: string[] = [];
  const walk = (dir: string, rel: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory() && !['_astro', 'pagefind', 'files', ...PRIVATE_DIRS].includes(f.name)) walk(join(dir, f.name), `${rel}${f.name}/`);
      else if (f.name === 'index.html') all.push(rel);
    }
  };
  walk(dist, '/');
  for (const path of all) {
    const hash = contentHash(readFileSync(join(dist, path, 'index.html'), 'utf8'));
    next[path] = old[path]?.hash === hash ? old[path] : { hash, date: today };
  }
  writeFileSync(store, JSON.stringify(Object.fromEntries(Object.keys(next).sort().map((k) => [k, next[k]])), null, 1) + '\n');

  const groups = new Map<string, { loc: string; lastmod: string }[]>();
  for (const path of [...indexedPaths].sort()) {
    const fam = sitemapFamily(path);
    if (!groups.has(fam)) groups.set(fam, []);
    groups.get(fam)!.push({ loc: `${site.url}${path}`, lastmod: next[path]?.date ?? today });
  }
  const index: { loc: string; lastmod: string }[] = [];
  for (const [fam, entries] of [...groups].sort()) {
    const file = `sitemap-${fam}.xml`;
    writeFileSync(join(dist, file), urlset(entries));
    index.push({ loc: `${site.url}/${file}`, lastmod: entries.map((e) => e.lastmod).sort().at(-1)! });
  }
  writeFileSync(join(dist, 'sitemap-index.xml'), sitemapIndex(index));
  writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap-index.xml\n`);
  return index.length;
}
