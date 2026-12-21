// M6: under 100 KB of compressed JavaScript per page (all scripts a page loads, imports followed).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { listPages } from '../pipeline/dist';

const DIST = new URL('../dist', import.meta.url).pathname;
const LIMIT = 100 * 1024;

export function pageScripts(html: string): string[] {
  const seen = new Set<string>();
  const queue = [...html.matchAll(/<script[^>]*\ssrc="(\/_astro\/[^"]+\.js)"/g)].map((m) => m[1]);
  while (queue.length) {
    const s = queue.shift()!;
    if (seen.has(s)) continue;
    seen.add(s);
    const code = readFileSync(join(DIST, s), 'utf8');
    for (const m of code.matchAll(/(?:import|from)\s*\(?\s*["'](\.\/[^"']+\.js)["']/g)) queue.push(`/_astro/${m[1].slice(2)}`);
  }
  return [...seen];
}

describe.skipIf(!existsSync(`${DIST}/index.html`))('script size', () => {
  it('keeps every page under 100 KB of gzipped JavaScript', () => {
    let worst = { path: '', bytes: 0 };
    for (const p of listPages(DIST)) {
      const inline = [...p.html.matchAll(/<script(?![^>]*\ssrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('');
      const bytes = gzipSync(pageScripts(p.html).map((s) => readFileSync(join(DIST, s), 'utf8')).join('') + inline).length;
      if (bytes > worst.bytes) worst = { path: p.path, bytes };
      expect(bytes, p.path).toBeLessThan(LIMIT);
    }
    console.log(`largest page script total: ${worst.path} ${(worst.bytes / 1024).toFixed(1)} KB gzipped`);
  });
});
