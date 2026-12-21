// Link previews: every page's share image and preview tags.
import { test, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { listPages } from '../pipeline/dist';
import { shareSvg, pageShareParts } from '../pipeline/share';

const DIST = join(new URL('..', import.meta.url).pathname, 'dist');
const pages = listPages(DIST).filter((p) => p.path !== '/404/');

test('share images draw keys in their real colours, not black', () => {
  const p = pages.find((x) => x.path === '/edo/31/')!;
  const { name, sentence, keyboard } = pageShareParts(p);
  const svg = shareSvg(name, sentence, keyboard);
  expect(svg).not.toMatch(/--f:/);
  expect((svg.match(/<polygon[^>]*fill="hsl\(/g) ?? []).length).toBeGreaterThan(30);
});

test('every page has full link-preview tags pointing at an image that exists', () => {
  for (const p of pages) {
    for (const tag of ['og:title', 'og:description', 'og:url', 'og:image', 'og:site_name'])
      expect(p.html, `${p.path} ${tag}`).toMatch(new RegExp(`<meta property="${tag}" content="[^"]+"`));
    for (const tag of ['twitter:card', 'twitter:title', 'twitter:image', 'theme-color'])
      expect(p.html, `${p.path} ${tag}`).toMatch(new RegExp(`<meta name="${tag}" content="[^"]+"`));
    const img = p.html.match(/<meta property="og:image" content="https:\/\/[^/]+(\/share\/[^"]+\.png)"/)?.[1];
    expect(img, p.path).toBeTruthy();
    expect(existsSync(join(DIST, img!)), `${p.path} ${img}`).toBe(true);
  }
});
