// Review state: which intros Steve has approved or flagged, kept in data/review.json.
//
// That file is the only record of review progress. The review page (/review/) saves to it
// through the Worker (worker/index.ts), which commits it to GitHub, so a push or redeploy
// can't lose it. The build only reads it, and nothing in the pipeline ever writes it.
//
// Each approval stores a fingerprint of the intro it approved: the text plus its citations.
// If the intro changes later (a fact fix, a regeneration), the fingerprint no longer matches
// and that page alone goes back to unreviewed, with state "changed". The record stays, so
// the note and the date it was approved aren't lost, and the review page says what happened.
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export type ReviewStatus = 'approved' | 'flagged';

export interface ReviewRecord {
  status: ReviewStatus;
  /** Fingerprint of the intro as it was when this decision was made. */
  hash: string;
  /** ISO time of the decision. */
  at: string;
  note?: string;
}

export interface ReviewFile {
  version: 1;
  pages: Record<string, ReviewRecord>;
}

/** What the build makes of a page's record: "changed" means approved, then edited. */
export type ReviewState = 'approved' | 'flagged' | 'changed' | 'unreviewed';

export interface PageReview {
  state: ReviewState;
  /** The intro's current fingerprint. */
  hash: string;
  at?: string;
  note?: string;
  /** The intro has changed since the decision was made (for a flag: maybe fixed). */
  edited?: boolean;
}

export const REVIEW_FILE = 'data/review.json';

/** Fingerprint of an intro: its text (whitespace-normalised) and its citation sources. */
export function introHash(body: string, cite: unknown): string {
  const text = body.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
  const sources = cite && typeof cite === 'object' ? JSON.stringify(sortKeys(cite)) : '';
  return createHash('sha256').update(text).update('\u0000').update(sources).digest('hex').slice(0, 16);
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

const ID = /^[a-z0-9][a-z0-9/-]{0,80}$/;

/** Checks the file's shape. Throws with a message naming the bad entry. */
export function parseReviewFile(text: string, where = REVIEW_FILE): ReviewFile {
  const d = JSON.parse(text) as ReviewFile;
  if (!d || d.version !== 1 || typeof d.pages !== 'object' || Array.isArray(d.pages)) throw new Error(`${where}: expected { "version": 1, "pages": { … } }`);
  for (const [id, r] of Object.entries(d.pages)) {
    if (!ID.test(id)) throw new Error(`${where}: bad page id "${id}"`);
    if (r.status !== 'approved' && r.status !== 'flagged') throw new Error(`${where}: ${id} has status "${r.status}"`);
    if (typeof r.hash !== 'string' || typeof r.at !== 'string') throw new Error(`${where}: ${id} needs hash and at`);
    if (r.note !== undefined && typeof r.note !== 'string') throw new Error(`${where}: ${id} note must be text`);
  }
  return d;
}

export function loadReviewFile(root: string): ReviewFile {
  const p = join(root, REVIEW_FILE);
  if (!existsSync(p)) return { version: 1, pages: {} };
  return parseReviewFile(readFileSync(p, 'utf8'));
}

export function pageReview(rec: ReviewRecord | undefined, hash: string): PageReview {
  if (!rec) return { state: 'unreviewed', hash };
  const edited = rec.hash !== hash;
  const base = { hash, at: rec.at, ...(rec.note ? { note: rec.note } : {}), ...(edited ? { edited } : {}) };
  if (rec.status === 'flagged') return { state: 'flagged', ...base };
  return { state: edited ? 'changed' : 'approved', ...base };
}
