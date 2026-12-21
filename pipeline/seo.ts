// Build-time SEO checks on the finished HTML. Problems listed here fail the build.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { BuiltPage } from './dist';

const SITE = 'https://tuningarchive.com';

export function visibleWords(html: string): number {
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/)?.[1] ?? '';
  return main
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .split(/\s+/)
    .filter((w) => /[a-z]{2}/i.test(w)).length;
}

export interface SeoProblem {
  path: string;
  problem: string;
}

export function seoProblems(pages: BuiltPage[], dist: string): SeoProblem[] {
  const out: SeoProblem[] = [];
  const titles = new Map<string, string>();
  const descs = new Map<string, string>();
  for (const p of pages) {
    const bad = (problem: string) => out.push({ path: p.path, problem });
    const title = p.html.match(/<title>([^<]*)<\/title>/)?.[1];
    const desc = p.html.match(/<meta name="description" content="([^"]*)"/)?.[1];
    const plainTitle = title?.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    if (plainTitle && plainTitle.length > 60) bad(`title is ${plainTitle.length} characters (max 60)`);
    if (!title) bad('no <title>');
    else if (titles.has(title)) bad(`title duplicates ${titles.get(title)}`);
    else titles.set(title, p.path);
    if (!desc) bad('no meta description');
    else {
      const plain = desc.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
      if (plain.length > 155) bad(`description is ${plain.length} characters (max 155)`);
      if (descs.has(desc)) bad(`description duplicates ${descs.get(desc)}`);
      else descs.set(desc, p.path);
    }
    if ((p.html.match(/<h1[\s>]/g) ?? []).length !== 1) bad('needs exactly one h1');
    if (!p.html.includes(`<link rel="canonical" href="${SITE}${p.path}"`)) bad('canonical missing or wrong');
    if (!/<html lang="en"/.test(p.html)) bad('lang="en" missing');
    const img = p.html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    if (!img) bad('no og:image');
    else if (img.startsWith(SITE) && !existsSync(join(dist, img.slice(SITE.length)))) bad(`share image ${img} not written`);
    const ld = [...p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    if (p.path !== '/' && !ld.length) bad('no structured data');
    for (const m of ld) {
      let j: any;
      try {
        j = JSON.parse(m[1]);
      } catch {
        bad('structured data is not valid JSON');
        continue;
      }
      for (const problem of breadcrumbProblems(j, p.path)) bad(problem);
    }
  }
  return out;
}

/** Checks a BreadcrumbList against schema.org's required fields. */
export function breadcrumbProblems(j: any, path: string): string[] {
  if (j['@type'] !== 'BreadcrumbList') return [];
  const out: string[] = [];
  if (j['@context'] !== 'https://schema.org') out.push('BreadcrumbList @context must be https://schema.org');
  const items = j.itemListElement;
  if (!Array.isArray(items) || items.length < 1) return [...out, 'BreadcrumbList has no items'];
  items.forEach((it: any, i: number) => {
    if (it['@type'] !== 'ListItem') out.push(`breadcrumb ${i + 1} is not a ListItem`);
    if (it.position !== i + 1) out.push(`breadcrumb ${i + 1} has position ${it.position}`);
    if (typeof it.name !== 'string' || !it.name) out.push(`breadcrumb ${i + 1} has no name`);
    const url = typeof it.item === 'string' ? it.item : it.item?.['@id'];
    if (i < items.length - 1 && !(typeof url === 'string' && url.startsWith(`${SITE}/`))) out.push(`breadcrumb ${i + 1} needs an absolute item URL`);
  });
  const last = items[items.length - 1];
  const lastUrl = typeof last.item === 'string' ? last.item : last.item?.['@id'];
  if (lastUrl && lastUrl !== `${SITE}${path}`) out.push(`last breadcrumb points to ${lastUrl}, not this page`);
  return out;
}
