// Share images (1200x630 PNG) for every page, drawn at build time from the built HTML:
// the page's keyboard with its notes lit, its name and its one-sentence summary.
// Cached in .cache/share by content hash, so unchanged pages are not redrawn.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import type { BuiltPage } from './dist';

const W = 1200;
const H = 630;
const HERE = new URL('.', import.meta.url).pathname;
const FONTS = [join(HERE, 'fonts/Inter-Regular.otf'), join(HERE, 'fonts/Inter-Bold.otf')];

export const shareSlug = (path: string) => path.split('/').filter(Boolean).join('-') || 'home';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) =>
  s.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

/** Greedy word wrap by an average character width. */
export function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
  }
  return lines;
}

export function shareSvg(name: string, sentence: string, keyboard: string | null): string {
  const titleSize = name.length > 34 ? 48 : name.length > 22 ? 60 : 72;
  const title = wrap(name, Math.floor(1050 / (titleSize * 0.55)), 2);
  const tagY = 135 + title.length * titleSize * 1.1;
  const tag = wrap(sentence, 64, keyboard ? 2 : 4);
  let kb = '';
  if (keyboard) {
    const vb = keyboard.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number) ?? [0, 0, 100, 40];
    const top = tagY + tag.length * 40 + 10;
    const boxH = H - top - 40;
    const boxW = W - 120;
    // Keys carry their colours as CSS variables (--f, --fd) for the page's pressed-key styling;
    // the renderer has no stylesheet, so turn each into a plain fill or every key draws black.
    const inner = keyboard
      .replace(/^<svg[^>]*>/, '')
      .replace(/<\/svg>\s*$/, '')
      .replace(/style="--f:([^;"]+);--fd:[^"]*"/g, 'fill="$1"');
    kb = `<rect x="60" y="${top}" width="${boxW}" height="${boxH}" rx="16" fill="#161616"/>
<svg x="72" y="${top + 12}" width="${boxW - 24}" height="${boxH - 24}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#faf8f4"/>
<rect width="${W}" height="10" fill="#6b3fa0"/>
<text x="60" y="70" font-family="Inter" font-weight="700" font-size="28" fill="#6b3fa0">Tuning Archive</text>
${title.map((l, i) => `<text x="60" y="${95 + titleSize + i * titleSize * 1.1}" font-family="Inter" font-weight="700" font-size="${titleSize}" fill="#1a1a1a">${esc(l)}</text>`).join('\n')}
${tag.map((l, i) => `<text x="60" y="${tagY + 20 + i * 40}" font-family="Inter" font-size="30" fill="#444">${esc(l)}</text>`).join('\n')}
${kb}
</svg>`;
}

export function pageShareParts(p: BuiltPage) {
  const name = unesc(p.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? 'Tuning Archive');
  const sentence = unesc(p.html.match(/<p class="lede"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? p.html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  const keyboard = p.html.match(/<tuning-keyboard[^>]*>(<svg[\s\S]*?<\/svg>)/)?.[1] ?? null;
  return { name, sentence, keyboard };
}

/** Writes dist/share/<slug>.png for each page; returns how many were drawn (not cached). */
export function writeShareImages(pages: BuiltPage[], dist: string, root: string): { drawn: number; cached: number } {
  const cache = join(root, '.cache/share');
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(dist, 'share'), { recursive: true });
  let drawn = 0;
  let cached = 0;
  const render = (svg: string, out: string) => {
    const key = createHash('sha1').update(svg).digest('hex').slice(0, 20);
    const hit = join(cache, `${key}.png`);
    if (existsSync(hit)) cached++;
    else {
      const png = new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'width', value: W } }).render().asPng();
      writeFileSync(hit, png);
      drawn++;
    }
    copyFileSync(hit, out);
  };
  for (const p of pages) {
    const { name, sentence, keyboard } = pageShareParts(p);
    render(shareSvg(name, sentence, keyboard), join(dist, 'share', `${shareSlug(p.path)}.png`));
  }
  render(shareSvg('Tuning Archive', 'Hear and play every tuning, scale and chord, free in your browser.', null), join(dist, 'share', 'default.png'));
  return { drawn, cached };
}

export const readHtml = (f: string) => readFileSync(f, 'utf8');
