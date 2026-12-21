// Reads the built site in dist/ for checks that need final HTML:
// click depth from home, gates, sitemaps.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface BuiltPage {
  path: string; // URL path with trailing slash, e.g. /edo/31/
  file: string;
  html: string;
}

/** Private tools in dist/ that aren't site pages: unlinked, noindex, outside every check. */
export const PRIVATE_DIRS = ['review'];

export function listPages(dist: string): BuiltPage[] {
  const out: BuiltPage[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        if (f === 'pagefind' || f === '_astro' || f === 'files' || (dir === dist && PRIVATE_DIRS.includes(f))) continue;
        walk(p);
      } else if (f === 'index.html') {
        const rel = relative(dist, dir).split('\\').join('/');
        out.push({ path: rel ? `/${rel}/` : '/', file: p, html: readFileSync(p, 'utf8') });
      }
    }
  };
  if (existsSync(dist)) walk(dist);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** Internal page links (plain <a href>), normalised to paths with a trailing slash. */
export function pageLinks(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*\shref="([^"#]*)(?:#[^"]*)?"/g)) {
    let href = m[1].replace(/&amp;/g, '&');
    if (!href) continue;
    if (/^https?:\/\/tuningarchive\.com/.test(href)) href = href.replace(/^https?:\/\/tuningarchive\.com/, '');
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    href = href.split('?')[0];
    if (/\.[a-z0-9]+$/i.test(href)) continue; // files, not pages
    if (!href.endsWith('/')) href += '/';
    out.add(href);
  }
  return [...out];
}

/** Breadth-first click depth from home over plain links. */
export function clickDepths(pages: BuiltPage[], start = '/'): Map<string, number> {
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const depth = new Map<string, number>([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift()!;
    const page = byPath.get(cur);
    if (!page) continue;
    for (const to of pageLinks(page.html)) {
      if (!depth.has(to) && byPath.has(to)) {
        depth.set(to, depth.get(cur)! + 1);
        queue.push(to);
      }
    }
  }
  return depth;
}

export const attr = (html: string, re: RegExp) => html.match(re)?.[1];
