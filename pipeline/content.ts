// Written intros: content/<id>.md with front matter. Steve edits these.
// Whether a person has read and approved an intro (gate 3) is kept in data/review.json, not
// here: see pipeline/review.ts.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import { ROOT } from './load';
import type { Derived } from '../src/lib/types';
import { linkConcepts } from '../src/lib/concepts';
import { introHash, loadReviewFile, pageReview, type PageReview } from './review';

export interface ContentEntry {
  id: string;
  body: string;
  html: string;
  words: number;
  reviewed: boolean;
  draft: boolean;
  file: string;
  data: Record<string, unknown>;
  /** Numbered citations, in the order they first appear in the text. */
  cites: Cite[];
  /** Review state from data/review.json, checked against the intro's current fingerprint. */
  review: PageReview;
}

export interface Cite {
  key: string;
  n: number;
  name: string;
  url: string;
  /** What the source is cited for, shown after the link. */
  for?: string;
}

const MARK = /\[\^([a-z0-9-]+)\]/g;

/**
 * Citations: front matter `cite: { key: { name, url, for? } }`, and `[^key]` after the
 * claim in the text. Each marker becomes a numbered superscript linking to the list under
 * References. An unknown key fails the build; an unused one is reported.
 */
export function applyCites(id: string, body: string, data: Record<string, unknown>): { text: string; marked: string; cites: Cite[] } {
  const defs = (data.cite ?? {}) as Record<string, { name?: string; url?: string; for?: string }>;
  const cites: Cite[] = [];
  const order = new Map<string, number>();
  const marked = body.replace(MARK, (_m, key: string) => {
    const d = defs[key];
    if (!d || !d.name || !d.url) throw new Error(`content/${id}.md cites [^${key}], which its front matter does not define (cite.${key}.name and .url)`);
    if (!/^https:\/\//.test(d.url)) throw new Error(`content/${id}.md: cite.${key}.url must be https`);
    let n = order.get(key);
    if (!n) {
      n = order.size + 1;
      order.set(key, n);
      cites.push({ key, n, name: d.name, url: d.url, ...(d.for ? { for: d.for } : {}) });
    }
    return `<sup class="cite" data-cite="${key}"><a href="#cite-${n}">${n}</a></sup>`;
  });
  for (const k of Object.keys(defs)) if (!order.has(k)) console.warn(`content/${id}.md defines cite.${k} but never cites it`);
  return { text: body.replace(MARK, ''), marked, cites };
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
  });
}

export function countWords(md: string): number {
  return md
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>[\]()]/g, ' ')
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function loadContent(_d?: Derived, root = ROOT): Record<string, ContentEntry> {
  const dir = join(root, 'content');
  const out: Record<string, ContentEntry> = {};
  const reviews = loadReviewFile(root).pages;
  for (const file of walk(dir)) {
    const id = relative(dir, file).replace(/\.md$/, '').split('\\').join('/');
    const { data, content: body } = matter(readFileSync(file, 'utf8'));
    if ('reviewed' in data)
      throw new Error(`content/${id}.md has "reviewed:" in its front matter. Review state now lives in data/review.json (use the review page, /review/); remove the line.`);
    const review = pageReview(reviews[id], introHash(body, data.cite));
    const c = applyCites(id, body.trim(), data);
    const html = linkConcepts(marked.parse(c.marked, { async: false }) as string, id);
    out[id] = {
      id,
      body: c.text,
      html,
      words: countWords(c.text),
      reviewed: review.state === 'approved',
      draft: review.state !== 'approved',
      file: relative(root, file),
      data,
      cites: c.cites,
      review,
    };
  }
  return out;
}
