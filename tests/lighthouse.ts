// M6: Lighthouse (mobile) on a 30-page sample. Needs a built dist/.
// Targets: performance 90+, accessibility 95+. Writes reports/lighthouse.md.
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const PORT = 4330;
const SAMPLE = [
  '/', '/edo/', '/edo/5/', '/edo/12/', '/edo/19/', '/edo/22/', '/edo/31/', '/edo/53/', '/edo/72/',
  '/edo/12/major/', '/edo/31/mosh/', '/edo/24/hijaz/', '/edo/53/rast/', '/edo/22/porcupine-7/', '/edo/41/magic-7/',
  '/historical/', '/historical/werckmeister-3/', '/historical/quarter-comma-meantone/',
  '/just-intonation/partch-43/', '/just-intonation/harmonic-series-8-16/',
  '/world/', '/world/slendro/', '/world/maqam-rast/', '/world/shruti-22/',
  '/chords/', '/chords/harmonic-seventh/', '/learn/cents/', '/learn/reading-the-keyboard/',
  '/scales/tree/', '/keyboard/',
];

const CHROME = process.env.CHROME_PATH ?? ['/opt/pw-browsers/chromium/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'].find(existsSync);

const server = spawn('node', ['tests/serve.mjs', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ['--headless=new', '--no-sandbox'] });
const rows: { path: string; perf: number; a11y: number; seo: number; bp: number }[] = [];
try {
  for (const path of SAMPLE) {
    const r = await lighthouse(`http://localhost:${PORT}${path}`, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'seo', 'best-practices'] });
    const c = r!.lhr.categories;
    const row = { path, perf: Math.round(c.performance.score! * 100), a11y: Math.round(c.accessibility.score! * 100), seo: Math.round(c.seo.score! * 100), bp: Math.round(c['best-practices'].score! * 100) };
    rows.push(row);
    const fails = Object.values(r!.lhr.audits).filter((a) => a.score !== null && a.score < 0.9 && (a.scoreDisplayMode === 'binary' || a.scoreDisplayMode === 'numeric')).map((a) => a.id);
    console.log(path, row.perf, row.a11y, row.seo, row.bp, fails.slice(0, 8).join(' '));
  }
} finally {
  await chrome.kill();
  server.kill();
}
const bad = rows.filter((r) => r.perf < 90 || r.a11y < 95);
mkdirSync('reports', { recursive: true });
writeFileSync(
  'reports/lighthouse.md',
  [
    '# Lighthouse (mobile)',
    '',
    `${rows.length} pages. Targets: performance 90+, accessibility 95+. ${bad.length ? `${bad.length} below target.` : 'All on target.'}`,
    'SEO scores are lower on draft pages because they are noindex until reviewed.',
    '',
    '| Page | Performance | Accessibility | SEO | Best practices |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...rows.map((r) => `| ${r.path} | ${r.perf} | ${r.a11y} | ${r.seo} | ${r.bp} |`),
    '',
  ].join('\n'),
);
process.exit(bad.length ? 1 : 0);
