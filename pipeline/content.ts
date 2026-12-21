// Written intros: content/<id>.md with front matter. Steve edits these.
//   reviewed: true   -> a person has read it (gate 3)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import { ROOT } from './load';
import type { Derived } from '../src/lib/types';
import { linkConcepts } from '../src/lib/concepts';

export interface ContentEntry {
  id: string;
  body: string;
  html: string;
  words: number;
  reviewed: boolean;
  draft: boolean;
  file: string;
  data: Record<string, unknown>;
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

export function loadContent(_d?: Derived): Record<string, ContentEntry> {
  const dir = join(ROOT, 'content');
  const out: Record<string, ContentEntry> = {};
  for (const file of walk(dir)) {
    const id = relative(dir, file).replace(/\.md$/, '').split('\\').join('/');
    const { data, content: body } = matter(readFileSync(file, 'utf8'));
    const html = linkConcepts(marked.parse(body.trim(), { async: false }) as string, id);
    out[id] = {
      id,
      body: body.trim(),
      html,
      words: countWords(body),
      reviewed: data.reviewed === true,
      draft: data.reviewed !== true,
      file: relative(ROOT, file),
      data,
    };
  }
  return out;
}
