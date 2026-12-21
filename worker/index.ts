// The site's Worker. Static files in dist/ are served by Cloudflare before this runs; the
// Worker only answers /api/review, which the review page (/review/) uses to read and save
// review decisions. It saves them by committing data/review.json to GitHub, so review
// progress lives in the repository and survives every push and redeploy.
//
// Secrets (set in Cloudflare: Worker → Settings → Variables and Secrets):
//   REVIEW_KEY    the passphrase Steve types into the review page once per device;
//                 at least 24 characters
//   GITHUB_TOKEN  a fine-grained GitHub token for this repository only, with
//                 "Contents: read and write"
// Plain variables (wrangler.jsonc): REVIEW_REPO, REVIEW_BRANCH.
import { applyDecisions, commitMessage, serialise, validate, type ReviewFile } from './merge';

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  REVIEW_KEY?: string;
  GITHUB_TOKEN?: string;
  REVIEW_REPO?: string;
  REVIEW_BRANCH?: string;
}

const PATH = 'data/review.json';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });

async function sameKey(given: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(expected))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function b64decode(s: string): string {
  const bin = atob(s.replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function b64encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export async function handleReview(req: Request, env: Env, fetcher: typeof fetch = fetch): Promise<Response> {
  if (!env.REVIEW_KEY || env.REVIEW_KEY.length < 24 || !env.GITHUB_TOKEN)
    return json(503, { error: 'not-configured', message: 'The review store is not set up yet: REVIEW_KEY (24+ characters) and GITHUB_TOKEN need adding in Cloudflare.' });
  const auth = req.headers.get('Authorization') ?? '';
  const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!given || !(await sameKey(given, env.REVIEW_KEY))) return json(401, { error: 'bad-key', message: 'That review key is not right.' });

  const repo = env.REVIEW_REPO ?? 'snelltheta/tuning-archive';
  const branch = env.REVIEW_BRANCH ?? 'main';
  const api = `https://api.github.com/repos/${repo}/contents/${PATH}`;
  const gh = (init: RequestInit = {}) =>
    fetcher(init.method === 'PUT' ? api : `${api}?ref=${encodeURIComponent(branch)}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'tuning-archive-review',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });

  async function read(): Promise<{ file: ReviewFile; sha: string | null }> {
    const r = await gh();
    if (r.status === 404) return { file: { version: 1, pages: {} }, sha: null };
    if (!r.ok) throw new Error(`GitHub read failed (${r.status})`);
    const d = (await r.json()) as { content: string; sha: string };
    return { file: JSON.parse(b64decode(d.content)) as ReviewFile, sha: d.sha };
  }

  try {
    if (req.method === 'GET') {
      const { file } = await read();
      return json(200, { pages: file.pages, branch });
    }
    if (req.method !== 'POST') return json(405, { error: 'method' });
    const decisions = validate(await req.json().catch(() => null));
    if (typeof decisions === 'string') return json(400, { error: 'bad-request', message: decisions });
    // Read, merge, write with the file's sha. If someone else committed in between,
    // GitHub refuses the write (409/422) and we read again and re-merge.
    for (let attempt = 0; attempt < 4; attempt++) {
      const { file, sha } = await read();
      const next = applyDecisions(file, decisions);
      const w = await gh({
        method: 'PUT',
        body: JSON.stringify({ message: commitMessage(decisions), content: b64encode(serialise(next)), branch, ...(sha ? { sha } : {}) }),
      });
      if (w.ok) return json(200, { pages: next.pages, saved: decisions.length, branch });
      if (w.status !== 409 && w.status !== 422) throw new Error(`GitHub write failed (${w.status})`);
    }
    return json(409, { error: 'conflict', message: 'GitHub kept changing under us; try again.' });
  } catch (e) {
    return json(502, { error: 'github', message: (e as Error).message });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/review') return handleReview(req, env);
    return env.ASSETS.fetch(req);
  },
};
