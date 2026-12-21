// Applying review decisions to data/review.json. Shared by the Worker and the tests.
// A decision only ever touches its own page, so other pages' approvals and notes are kept
// whatever order decisions arrive in.

export interface Decision {
  id: string;
  /** approved / flagged sets the record; clear removes it (back to not reviewed). */
  status: 'approved' | 'flagged' | 'clear';
  /** Fingerprint of the intro the reviewer was looking at. */
  hash: string;
  at: string;
  note?: string;
}

export interface Record_ {
  status: 'approved' | 'flagged';
  hash: string;
  at: string;
  note?: string;
}

export interface ReviewFile {
  version: 1;
  pages: Record<string, Record_>;
}

const ID = /^[a-z0-9][a-z0-9/-]{0,80}$/;
const HASH = /^[0-9a-f]{16}$/;
const MAX_NOTE = 2000;

/** Checks a request body. Returns the decisions, or a reason it was refused. */
export function validate(body: unknown): Decision[] | string {
  const list = (body as { decisions?: unknown })?.decisions;
  if (!Array.isArray(list) || list.length === 0) return 'expected { decisions: [...] }';
  if (list.length > 500) return 'too many decisions in one request';
  const out: Decision[] = [];
  for (const d of list as Record<string, unknown>[]) {
    if (!d || typeof d.id !== 'string' || !ID.test(d.id)) return 'bad page id';
    if (d.status !== 'approved' && d.status !== 'flagged' && d.status !== 'clear') return `bad status for ${d.id}`;
    if (typeof d.hash !== 'string' || !HASH.test(d.hash)) return `bad hash for ${d.id}`;
    if (typeof d.at !== 'string' || Number.isNaN(Date.parse(d.at))) return `bad time for ${d.id}`;
    if (d.note !== undefined && (typeof d.note !== 'string' || d.note.length > MAX_NOTE)) return `note for ${d.id} too long`;
    out.push({ id: d.id, status: d.status, hash: d.hash, at: new Date(d.at).toISOString(), ...(d.note?.toString().trim() ? { note: d.note.toString().trim() } : {}) });
  }
  return out;
}

/** Applies decisions in time order. An older decision never overwrites a newer one. */
export function applyDecisions(file: ReviewFile, decisions: Decision[]): ReviewFile {
  const pages = { ...file.pages };
  for (const d of [...decisions].sort((a, b) => a.at.localeCompare(b.at))) {
    const cur = pages[d.id];
    if (cur && cur.at > d.at) continue;
    if (d.status === 'clear') delete pages[d.id];
    else pages[d.id] = { status: d.status, hash: d.hash, at: d.at, ...(d.note ? { note: d.note } : {}) };
  }
  const sorted = Object.fromEntries(Object.keys(pages).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((k) => [k, pages[k]]));
  return { version: 1, pages: sorted };
}

/** The file as committed: one page per line, so git diffs show one line per decision. */
export function serialise(file: ReviewFile): string {
  const lines = Object.entries(file.pages).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  return `{\n "version": 1,\n "pages": {${lines.length ? `\n${lines.join(',\n')}\n ` : ''}}\n}\n`;
}

export function commitMessage(decisions: Decision[]): string {
  const n = (s: Decision['status']) => decisions.filter((d) => d.status === s).length;
  const parts = [
    n('approved') && `${n('approved')} approved`,
    n('flagged') && `${n('flagged')} flagged`,
    n('clear') && `${n('clear')} cleared`,
  ].filter(Boolean);
  const ids = decisions.map((d) => d.id);
  return `Review: ${parts.join(', ')}\n\n${ids.slice(0, 30).join('\n')}${ids.length > 30 ? `\n…and ${ids.length - 30} more` : ''}\n\nSaved from the review page.`;
}
