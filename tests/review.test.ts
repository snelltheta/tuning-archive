// Review state must survive rebuilds, regenerations and redeploys. These tests pin that:
// the build only reads data/review.json, an approval holds while its intro is unchanged,
// and only the edited page drops back to unreviewed.
import { describe, test, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { introHash, pageReview, parseReviewFile } from '../pipeline/review';
import { loadContent } from '../pipeline/content';
import { applyDecisions, validate, serialise, type ReviewFile } from '../worker/merge';
import { handleReview } from '../worker/index';

const ROOT = new URL('..', import.meta.url).pathname;

describe('intro fingerprint', () => {
  test('ignores trailing spaces and line endings, not words or sources', () => {
    const h = introHash('One two.\n\nThree.', { a: { name: 'A', url: 'https://a' } });
    expect(introHash('One two.  \r\n\r\nThree.\n', { a: { url: 'https://a', name: 'A' } })).toBe(h);
    expect(introHash('One two.\n\nThree!', { a: { name: 'A', url: 'https://a' } })).not.toBe(h);
    expect(introHash('One two.\n\nThree.', { a: { name: 'A', url: 'https://b' } })).not.toBe(h);
  });
  test('states', () => {
    expect(pageReview(undefined, 'h').state).toBe('unreviewed');
    expect(pageReview({ status: 'approved', hash: 'h', at: '2026-01-01' }, 'h').state).toBe('approved');
    expect(pageReview({ status: 'approved', hash: 'old', at: '2026-01-01', note: 'n' }, 'h')).toMatchObject({ state: 'changed', note: 'n', edited: true });
    expect(pageReview({ status: 'flagged', hash: 'old', at: '2026-01-01' }, 'h')).toMatchObject({ state: 'flagged', edited: true });
  });
});

describe('content and review state', () => {
  function site(pages: Record<string, string>, review: ReviewFile) {
    const root = mkdtempSync(join(tmpdir(), 'review-'));
    mkdirSync(join(root, 'content'));
    mkdirSync(join(root, 'data'));
    for (const [id, body] of Object.entries(pages)) writeFileSync(join(root, 'content', `${id}.md`), `---\n---\n${body}\n`);
    writeFileSync(join(root, 'data/review.json'), serialise(review));
    return root;
  }
  test('an approval holds until its own intro changes; other pages keep theirs', () => {
    const a = 'Alpha intro text.';
    const b = 'Beta intro text.';
    const review: ReviewFile = {
      version: 1,
      pages: {
        alpha: { status: 'approved', hash: introHash(a, undefined), at: '2026-12-01T00:00:00.000Z', note: 'fine' },
        beta: { status: 'approved', hash: introHash(b, undefined), at: '2026-12-01T00:00:00.000Z' },
      },
    };
    let c = loadContent(undefined, site({ alpha: a, beta: b }, review));
    expect(c.alpha.reviewed && c.beta.reviewed).toBe(true);
    c = loadContent(undefined, site({ alpha: a + ' Edited.', beta: b }, review));
    expect(c.alpha.reviewed).toBe(false);
    expect(c.alpha.review).toMatchObject({ state: 'changed', note: 'fine' });
    expect(c.beta.reviewed).toBe(true);
  });
  test('front-matter reviewed: is refused, so state has one home', () => {
    const root = site({}, { version: 1, pages: {} });
    writeFileSync(join(root, 'content/x.md'), '---\nreviewed: true\n---\nText.\n');
    expect(() => loadContent(undefined, root)).toThrow(/data\/review\.json/);
  });
});

test('a rebuild keeps existing review state and never writes data/review.json', () => {
  const file = join(ROOT, 'data/review.json');
  const before = readFileSync(file, 'utf8');
  const content = JSON.parse(readFileSync(join(ROOT, 'data/derived/content.json'), 'utf8'));
  const [one, two] = ['31-edo', '12-edo/major'];
  const state = applyDecisions(parseReviewFile(before), [
    { id: one, status: 'approved', hash: content[one].review.hash, at: '2030-01-01T00:00:00.000Z', note: 'kept' },
    { id: two, status: 'approved', hash: '0123456789abcdef', at: '2030-01-01T00:00:00.000Z' },
  ]);
  const text = serialise(state);
  writeFileSync(file, text);
  try {
    execFileSync('npx', ['tsx', 'pipeline/run.ts'], { cwd: ROOT, stdio: 'pipe' });
    expect(readFileSync(file, 'utf8')).toBe(text);
    const after = JSON.parse(readFileSync(join(ROOT, 'data/derived/content.json'), 'utf8'));
    expect(after[one].reviewed).toBe(true);
    expect(after[one].review.note).toBe('kept');
    expect(after[two].review.state).toBe('changed');
    expect(after[two].reviewed).toBe(false);
  } finally {
    writeFileSync(file, before);
    execFileSync('npx', ['tsx', 'pipeline/run.ts'], { cwd: ROOT, stdio: 'pipe' });
  }
}, 120000);

describe('the Worker store', () => {
  const at = (m: number) => new Date(Date.UTC(2026, 11, 1, 0, m)).toISOString();
  test('a decision touches only its page, and an older one never overwrites a newer one', () => {
    const f: ReviewFile = { version: 1, pages: { keep: { status: 'approved', hash: 'a'.repeat(16), at: at(1), note: 'n' } } };
    let n = applyDecisions(f, [{ id: 'x', status: 'flagged', hash: 'b'.repeat(16), at: at(5), note: 'bad' }]);
    expect(n.pages.keep).toEqual(f.pages.keep);
    n = applyDecisions(n, [{ id: 'x', status: 'approved', hash: 'b'.repeat(16), at: at(3) }]);
    expect(n.pages.x.status).toBe('flagged');
    n = applyDecisions(n, [{ id: 'x', status: 'clear', hash: 'b'.repeat(16), at: at(9) }]);
    expect(n.pages.x).toBeUndefined();
    expect(parseReviewFile(serialise(n))).toEqual(n);
  });
  test('validation', () => {
    expect(typeof validate({})).toBe('string');
    expect(typeof validate({ decisions: [{ id: '../x', status: 'approved', hash: 'a'.repeat(16), at: at(1) }] })).toBe('string');
    expect(typeof validate({ decisions: [{ id: 'x', status: 'approved', hash: 'a'.repeat(16), at: at(1), note: 'n'.repeat(3000) }] })).toBe('string');
    expect(validate({ decisions: [{ id: '31-edo', status: 'approved', hash: 'a'.repeat(16), at: at(1) }] })).toHaveLength(1);
  });

  const KEY = 'k'.repeat(32);
  const env = { ASSETS: { fetch: async () => new Response('') }, REVIEW_KEY: KEY, GITHUB_TOKEN: 'gh', REVIEW_BRANCH: 'main' };
  const post = (body: unknown, key = KEY) =>
    new Request('https://x/api/review', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });

  test('refuses without set-up or with the wrong key', async () => {
    expect((await handleReview(post({}), { ...env, GITHUB_TOKEN: undefined })).status).toBe(503);
    expect((await handleReview(post({}), { ...env, REVIEW_KEY: 'short' })).status).toBe(503);
    expect((await handleReview(post({}, 'wrong'.repeat(8)), env)).status).toBe(401);
  });

  test('commits with the file sha, and re-reads and re-merges when GitHub says it changed', async () => {
    let remote: ReviewFile = { version: 1, pages: { other: { status: 'approved', hash: 'c'.repeat(16), at: at(0) } } };
    let sha = 's1';
    let puts = 0;
    const fake = (async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts++;
        const b = JSON.parse(init.body as string);
        if (puts === 1) {
          // Someone else committed first.
          remote = applyDecisions(remote, [{ id: 'late', status: 'flagged', hash: 'd'.repeat(16), at: at(2) }]);
          sha = 's2';
          return new Response('', { status: 409 });
        }
        expect(b.sha).toBe(sha);
        expect(b.branch).toBe('main');
        remote = parseReviewFile(Buffer.from(b.content, 'base64').toString('utf8'));
        return new Response('{}', { status: 200 });
      }
      expect(url).toContain('ref=main');
      return Response.json({ sha, content: Buffer.from(serialise(remote)).toString('base64') });
    }) as typeof fetch;
    const r = await handleReview(post({ decisions: [{ id: '31-edo', status: 'approved', hash: 'a'.repeat(16), at: at(5) }] }), env, fake);
    expect(r.status).toBe(200);
    expect(puts).toBe(2);
    expect(Object.keys(remote.pages).sort()).toEqual(['31-edo', 'late', 'other']);
  });
});
