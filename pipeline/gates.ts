// The six quality gates. A page that fails any gate that applies to it is
// marked noindex and left out of the sitemap; reports/quality.md lists why.
//
//   1 plays      the page has something to play (Play bar or demos); tests/e2e/plays.spec.ts
//                clicks it on every gated page and checks a note sounds
//   2 observes   at least 5 computed observations that its neighbours (pages of the same type
//                and family that it links to) don't repeat word for word
//   3 written    a written intro of at least 80 words in content/<id>.md, approved on the review page (data/review.json),
//                and at least 150 visible words on the page
//   4 original   the intro is not over 80% similar to another page's intro of the same type
//   5 connects   a way up, plus at least 3 sideways links (and down links where they exist)
//   6 labelled   if the page's data is unverified, the page says so
import { pageLinks, type BuiltPage } from './dist';
import { visibleWords } from './seo';

export type PageType = 'tuning' | 'scale' | 'chord' | 'concept' | 'hub';
export const GATE_NAMES = ['', 'plays', 'observes', 'written', 'original', 'connects', 'labelled'] as const;

export const APPLIES: Record<PageType, number[]> = {
  tuning: [1, 2, 3, 4, 5, 6],
  scale: [1, 2, 3, 4, 5, 6],
  chord: [1, 2, 3, 4, 5, 6],
  concept: [1, 3, 4, 5],
  hub: [3, 5],
};

export interface IntroInfo {
  body: string;
  words: number;
  reviewed: boolean;
}

export interface PageFacts {
  path: string;
  pageId: string;
  type: PageType;
  family: string;
  contentId: string;
  playNotes: number; // notes in the Play bar
  demos: number; // interactive demos (concept pages)
  observations: string[];
  upLinks: number;
  downLinks: number;
  sidewaysLinks: number;
  unverifiedLabels: number;
  hasNoindex: boolean;
  links: string[];
  words: number;
}

export interface GateResult {
  path: string;
  pageId: string;
  type: PageType;
  failed: { gate: number; why: string }[];
  indexed: boolean;
}

const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;
const decode = (s: string) =>
  s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function pageFacts(p: BuiltPage): PageFacts | null {
  const body = p.html.match(/<body([^>]*)>/)?.[1] ?? '';
  const get = (a: string) => body.match(new RegExp(`${a}="([^"]*)"`))?.[1] ?? '';
  const type = get('data-page-type') as PageType;
  if (!APPLIES[type]) return null;
  const notesAttr = p.html.match(/<tuning-player[^>]*\sdata-notes="([^"]*)"/)?.[1];
  let playNotes = 0;
  try {
    playNotes = notesAttr ? (JSON.parse(decode(notesAttr)) as number[]).filter((x) => Number.isFinite(x) && x > 0).length : 0;
  } catch {
    playNotes = 0;
  }
  const obsList = p.html.match(/<ul class="obs">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const observations = [...obsList.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim());
  return {
    path: p.path,
    pageId: get('data-page'),
    type,
    family: get('data-family'),
    contentId: get('data-content-id'),
    playNotes,
    demos: count(p.html, /<(interval|chord)-demo\b/g),
    observations,
    upLinks: count(p.html, /data-link-type="up"/g),
    downLinks: count(p.html, /data-link-type="down"/g),
    sidewaysLinks: count(p.html, /data-link-type="(sideways|chord|concept)"/g),
    unverifiedLabels: count(p.html, /class="unverified"/g),
    hasNoindex: /<meta name="robots" content="noindex"/.test(p.html),
    links: pageLinks(p.html),
    words: visibleWords(p.html),
  };
}

/** Word 3-gram Jaccard similarity of two texts, 0..1. */
export function similarity(a: string, b: string): number {
  const grams = (s: string) => {
    const w = s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    const g = new Set<string>();
    for (let i = 0; i + 2 < w.length; i++) g.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
    return g;
  };
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

export const NEAR_COPY = 0.8;
export const MIN_INTRO_WORDS = 80;
export const MIN_OBSERVATIONS = 5;
export const MIN_SIDEWAYS = 3;
export const MIN_PAGE_WORDS = 150;

export function evaluate(
  facts: PageFacts[],
  intros: Record<string, IntroInfo>,
  unverified: (pageId: string, type: PageType) => boolean,
): GateResult[] {
  const byPath = new Map(facts.map((f) => [f.path, f]));

  return facts.map((f) => {
    const failed: { gate: number; why: string }[] = [];
    const fail = (gate: number, why: string) => APPLIES[f.type].includes(gate) && failed.push({ gate, why });
    const intro = intros[f.contentId];

    // 1 plays
    if (f.type === 'concept' ? f.demos < 1 && f.playNotes < 2 : f.playNotes < 2) fail(1, 'nothing to play');

    // 2 observations
    // Observations repeated word for word on a neighbour (a linked page of the same type) don't count.
    const near = new Set(f.links.map((l) => byPath.get(l)).filter((g) => g && g !== f && g.type === f.type && g.family === f.family).flatMap((g) => g!.observations));
    const distinct = new Set(f.observations.filter((o) => !near.has(o)));
    if (distinct.size < MIN_OBSERVATIONS) fail(2, `${distinct.size} distinct observations (needs ${MIN_OBSERVATIONS})`);

    // 3 written intro
    if (!intro) fail(3, `no intro (content/${f.contentId}.md)`);
    else if (intro.words < MIN_INTRO_WORDS) fail(3, `intro has ${intro.words} words (needs ${MIN_INTRO_WORDS})`);
    else if (!intro.reviewed) fail(3, 'intro not approved yet (review page, /review/)');
    if (f.words < MIN_PAGE_WORDS) fail(3, `page shows ${f.words} words (needs ${MIN_PAGE_WORDS})`);

    // 4 near copy
    if (intro) {
      let worst = { id: '', s: 0 };
      for (const g of facts) {
        if (g === f || g.type !== f.type) continue;
        const other = intros[g.contentId];
        if (!other) continue;
        const s = similarity(intro.body, other.body);
        if (s > worst.s) worst = { id: g.contentId, s };
      }
      if (worst.s > NEAR_COPY) fail(4, `intro ${Math.round(worst.s * 100)}% similar to ${worst.id}`);
    }

    // 5 connects
    const isHome = f.path === '/';
    if (!isHome && f.upLinks < 1) fail(5, 'no way up');
    if (f.type === 'hub') {
      if (f.downLinks + f.sidewaysLinks < 1) fail(5, 'no links down or sideways');
    } else if (f.sidewaysLinks < MIN_SIDEWAYS) fail(5, `${f.sidewaysLinks} sideways links (needs ${MIN_SIDEWAYS})`);

    // 6 unverified facts labelled
    if (unverified(f.pageId, f.type) && f.unverifiedLabels < 1) fail(6, 'unverified data not labelled');

    return { path: f.path, pageId: f.pageId, type: f.type, failed, indexed: failed.length === 0 };
  });
}

export function addNoindex(html: string): string {
  if (/<meta name="robots" content="noindex"/.test(html)) return html;
  return html.replace(/<head>/, '<head><meta name="robots" content="noindex">');
}

export function qualityReport(results: GateResult[], date = new Date().toISOString().slice(0, 10)): string {
  const fails = results.filter((r) => !r.indexed);
  const byGate = new Map<number, number>();
  for (const r of fails) for (const g of new Set(r.failed.map((f) => f.gate))) byGate.set(g, (byGate.get(g) ?? 0) + 1);
  const lines = [
    '# Quality report',
    '',
    `Built ${date}. ${results.length} pages checked: ${results.length - fails.length} indexed, ${fails.length} marked noindex and left out of the sitemap.`,
    '',
    '## Failures by gate',
    '',
    '| Gate | Pages failing |',
    '| --- | ---: |',
    ...[1, 2, 3, 4, 5, 6].map((g) => `| ${g} ${GATE_NAMES[g]} | ${byGate.get(g) ?? 0} |`),
    '',
    'Gate 3 fails until a person reads the intro and approves it on the review page (/review/), which records it in data/review.json. Editing an approved intro sends that page back for review.',
    '',
    '## Pages marked noindex',
    '',
    '| Page | Type | Why |',
    '| --- | --- | --- |',
    ...fails.map((r) => `| ${r.path} | ${r.type} | ${r.failed.map((f) => `${f.gate} ${GATE_NAMES[f.gate]}: ${f.why}`).join('; ')} |`),
    '',
  ];
  return lines.join('\n');
}
