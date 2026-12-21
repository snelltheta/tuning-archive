// The review page's logic. Decisions go into a queue in localStorage the moment they're made,
// then are sent in batches to /api/review, which commits them to data/review.json on GitHub.
// A decision leaves the queue only once the server has confirmed it, so closing the tab,
// losing signal or a failed save never loses one.

interface Cite { n: number; name: string; url: string; for?: string }
interface Page {
  id: string;
  title: string;
  url: string;
  group: string;
  facts: [string, string][];
  sources: { name: string; url: string }[];
  unverified: boolean;
  html: string;
  cites: Cite[];
  words: number;
  hash: string;
  checked: string[];
  unverifiedNotes: string[];
}
interface Rec { status: 'approved' | 'flagged'; hash: string; at: string; note?: string }
interface Decision { id: string; status: 'approved' | 'flagged' | 'clear'; hash: string; at: string; note?: string }
type State = 'approved' | 'flagged' | 'changed' | 'unreviewed';
type Filter = 'todo' | 'flagged' | 'unverified' | 'changed' | 'approved' | 'all';

const LS = { key: 'review-key', queue: 'review-queue', server: 'review-server', offline: 'review-offline', pos: 'review-pos' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const load = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d;
  } catch {
    return d;
  }
};
const save = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function createReviewApp() {
  let pages: Page[] = [];
  let server: Record<string, Rec> = load(LS.server, {});
  let queue: Decision[] = load(LS.queue, []);
  let filter: Filter = 'todo';
  let group = '';
  let currentId: string | null = load<string | null>(LS.pos, null);
  let syncing = false;
  let syncTimer = 0;
  let retry = 0;
  let syncNote = '';

  const key = () => localStorage.getItem(LS.key) ?? '';
  const offline = () => localStorage.getItem(LS.offline) === '1';

  function record(id: string): Rec | undefined {
    for (let i = queue.length - 1; i >= 0; i--) {
      const d = queue[i];
      if (d.id === id) return d.status === 'clear' ? undefined : { status: d.status, hash: d.hash, at: d.at, ...(d.note ? { note: d.note } : {}) };
    }
    return server[id];
  }
  function state(p: Page): State {
    const r = record(p.id);
    if (!r) return 'unreviewed';
    if (r.status === 'flagged') return 'flagged';
    return r.hash === p.hash ? 'approved' : 'changed';
  }
  const isUnverified = (p: Page) => p.unverified || p.unverifiedNotes.length > 0;
  function matches(p: Page, f: Filter): boolean {
    if (group && p.group !== group) return false;
    const s = state(p);
    switch (f) {
      case 'todo': return s === 'unreviewed' || s === 'changed';
      case 'flagged': return s === 'flagged';
      case 'unverified': return isUnverified(p) && s !== 'approved';
      case 'changed': return s === 'changed';
      case 'approved': return s === 'approved';
      default: return true;
    }
  }
  const list = () => pages.filter((p) => matches(p, filter));

  // ---------- decisions ----------
  let lastUndo: (() => void) | null = null;
  function decide(p: Page, status: Decision['status'], note?: string) {
    const prev = record(p.id);
    const d: Decision = { id: p.id, status, hash: p.hash, at: new Date().toISOString(), ...(note?.trim() ? { note: note.trim() } : {}) };
    queue.push(d);
    save(LS.queue, queue);
    lastUndo = () => {
      const at = new Date(Date.now() + 1).toISOString();
      queue.push(prev ? { id: p.id, status: prev.status, hash: prev.hash, at, ...(prev.note ? { note: prev.note } : {}) } : { id: p.id, status: 'clear', hash: p.hash, at });
      save(LS.queue, queue);
      currentId = p.id;
      render();
      scheduleSync();
    };
    scheduleSync();
  }
  function toast(msg: string) {
    const t = $('toast');
    t.querySelector('span')!.textContent = msg;
    t.hidden = false;
    clearTimeout((t as unknown as { _h: number })._h);
    (t as unknown as { _h: number })._h = window.setTimeout(() => (t.hidden = true), 5000);
  }

  // ---------- syncing ----------
  function scheduleSync(delay = queue.length >= 20 ? 0 : 90000) {
    clearTimeout(syncTimer);
    showSync();
    if (offline() || !queue.length) return;
    syncTimer = window.setTimeout(() => void sync(), delay);
  }
  async function api(method: 'GET' | 'POST', body?: unknown, keepalive = false) {
    return fetch('/api/review', {
      method,
      keepalive,
      headers: { Authorization: `Bearer ${key()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
    });
  }
  async function sync(keepalive = false) {
    if (syncing || offline() || !queue.length) return;
    syncing = true;
    const batch = queue.slice();
    syncNote = 'Saving…';
    showSync();
    try {
      const r = await api('POST', { decisions: batch }, keepalive);
      const d = (await r.json().catch(() => ({}))) as { pages?: Record<string, Rec>; message?: string; error?: string };
      if (r.status === 401) return showLogin('The saved key was refused. Type it again.');
      if (!r.ok || !d.pages) throw new Error(d.message ?? `HTTP ${r.status}`);
      server = d.pages;
      save(LS.server, server);
      queue = queue.slice(batch.length);
      save(LS.queue, queue);
      retry = 0;
      syncNote = `Saved ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    } catch (e) {
      retry++;
      syncNote = `Not saved yet (${(e as Error).message}). Retrying…`;
      syncTimer = window.setTimeout(() => void sync(), Math.min(120000, 5000 * 2 ** retry));
    } finally {
      syncing = false;
      showSync();
      render(false);
    }
  }
  function showSync() {
    const el = $('sync');
    if (offline()) el.textContent = `On this phone only · ${queue.length} kept`;
    else if (queue.length && !syncing && !syncNote.startsWith('Not')) el.textContent = `${queue.length} waiting to save`;
    else el.textContent = syncNote;
  }
  async function refresh() {
    if (offline()) return;
    try {
      const r = await api('GET');
      if (r.status === 401) return showLogin('The saved key was refused. Type it again.');
      const d = (await r.json()) as { pages?: Record<string, Rec>; error?: string; message?: string };
      if (r.status === 503) {
        syncNote = 'Saving isn’t set up yet';
        return;
      }
      if (d.pages) {
        server = d.pages;
        save(LS.server, server);
        syncNote = queue.length ? '' : 'Up to date';
      }
    } catch {
      syncNote = 'Offline: decisions kept on this phone';
    } finally {
      showSync();
      render(false);
    }
  }

  // ---------- rendering ----------
  function counts() {
    const c = { approved: 0, flagged: 0, changed: 0, unreviewed: 0 };
    for (const p of pages) if (!group || p.group === group) c[state(p)]++;
    return c;
  }
  function render(scroll = true) {
    const c = counts();
    const total = c.approved + c.flagged + c.changed + c.unreviewed;
    $('count').textContent = `${c.approved} of ${total} approved`;
    const pct = (n: number) => `${total ? (100 * n) / total : 0}%`;
    ($('main').querySelector('.b-ok') as HTMLElement).style.width = pct(c.approved);
    ($('main').querySelector('.b-flag') as HTMLElement).style.width = pct(c.flagged);
    ($('main').querySelector('.b-chg') as HTMLElement).style.width = pct(c.changed);
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
      const f = b.dataset.filter as Filter;
      b.setAttribute('aria-pressed', String(f === filter));
      b.querySelector('b')!.textContent = String(pages.filter((p) => matches(p, f)).length);
    }
    const l = list();
    let p = l.find((x) => x.id === currentId);
    if (!p) {
      // The page left this list (approved, say): move on to the next one after it.
      const all = pages.findIndex((x) => x.id === currentId);
      p = l.find((x) => pages.indexOf(x) > all) ?? l[0];
    }
    currentId = p?.id ?? null;
    if (currentId) save(LS.pos, currentId);
    $('empty').hidden = !!p;
    $('card').hidden = !p;
    for (const id of ['b-ok', 'b-flag', 'b-prev', 'b-next']) ($(id) as HTMLButtonElement).disabled = !p;
    if (!p) {
      $('empty').textContent = filter === 'todo' ? 'Nothing left to review here. 🎉' : 'No pages in this list.';
      return;
    }
    const i = l.indexOf(p);
    ($('b-prev') as HTMLButtonElement).disabled = i <= 0;
    ($('b-next') as HTMLButtonElement).disabled = i >= l.length - 1;
    const s = state(p);
    const r = record(p.id);
    const label = { approved: 'Approved', flagged: 'Flagged', changed: 'Changed since approval', unreviewed: 'Not reviewed' }[s];
    const ok = $('b-ok');
    ok.textContent = s === 'approved' ? '↺ Unapprove' : '✓ Approve';
    const html: string[] = [];
    html.push(`<div class="meta"><span>${esc(p.group)} · ${i + 1} of ${l.length}</span><span class="badge s-${s}">${label}</span>${isUnverified(p) ? '<span class="badge s-flagged">Unverified claims</span>' : ''}</div>`);
    html.push(`<h1>${esc(p.title)}</h1>`);
    html.push(`<a class="open" href="${esc(p.url)}" target="_blank" rel="noopener">Open the page ↗</a> <span class="small">· ${p.words} words · <code>${esc(p.id)}</code></span>`);
    if (s === 'changed') html.push(`<p class="warn"><strong>The intro changed after you approved it on ${day(r?.at)}.</strong> It's back to not reviewed. Read it again and approve it if it's still right.</p>`);
    if (s === 'flagged' && r && r.hash !== p.hash) html.push(`<p class="warn">The intro has been edited since you flagged it on ${day(r.at)}. Check whether the problem is fixed.</p>`);
    if (r?.note) html.push(`<p class="mynote"><strong>Your note${r.status === 'flagged' ? ` (flagged ${day(r.at)})` : ''}:</strong> ${esc(r.note)}</p>`);
    if (s === 'approved') html.push(`<p class="small">Approved on ${day(r?.at)}.</p>`);
    html.push(`<div class="intro">${p.html}</div>`);
    if (p.unverifiedNotes.length || p.unverified)
      html.push(`<h2>Couldn't be verified</h2><ul class="unv">${p.unverifiedNotes.map((n) => `<li>${esc(n)}</li>`).join('')}${p.unverified ? '<li>The data is marked unverified: only one source backs it, and the page says so.</li>' : ''}</ul>`);
    if (p.checked.length) html.push(`<h2>Fact-check</h2><ul>${p.checked.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`);
    if (p.facts.length) html.push(`<h2>Computed facts</h2><dl class="facts">${p.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`);
    if (p.cites.length) html.push(`<h2>Sources cited</h2><ol>${p.cites.map((c) => `<li id="cite-${c.n}"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>${c.for ? ` <span class="small">for ${esc(c.for)}</span>` : ''}</li>`).join('')}</ol>`);
    if (p.sources.length) html.push(`<h2>Other sources</h2><ul>${p.sources.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a></li>`).join('')}</ul>`);
    if (!p.cites.length && !p.sources.length && !p.facts.length) html.push(`<p class="small">No sources or computed facts for this page: check it reads well and is accurate.</p>`);
    const card = $('card');
    card.innerHTML = html.join('');
    for (const a of card.querySelectorAll<HTMLAnchorElement>('.intro a:not([href^="#"])')) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    if (scroll) {
      window.scrollTo({ top: 0 });
      card.focus({ preventScroll: true });
    }
  }

  function current(): Page | undefined {
    return pages.find((p) => p.id === currentId);
  }
  function step(by: number) {
    const l = list();
    const i = l.findIndex((p) => p.id === currentId);
    const n = l[Math.max(0, Math.min(l.length - 1, i + by))];
    if (n) currentId = n.id;
    render();
  }
  function next() {
    const l = list();
    const i = l.findIndex((p) => p.id === currentId);
    return l[i + 1] ?? l[i - 1];
  }

  function approve() {
    const p = current();
    if (!p) return;
    if (state(p) === 'approved') {
      decide(p, 'clear');
      toast(`Approval removed: ${p.title}`);
      render(false);
      return;
    }
    // Keep a flag's note with the approval, so the history of the page isn't lost.
    const after = filter === 'all' || filter === 'approved' ? undefined : next();
    decide(p, 'approved', record(p.id)?.note);
    toast(`Approved: ${p.title}`);
    if (after && after.id !== p.id) currentId = after.id;
    else step(1);
    render();
  }
  function openFlag() {
    const p = current();
    if (!p) return;
    $('flag-title').textContent = p.title;
    ($('note') as HTMLTextAreaElement).value = record(p.id)?.note ?? '';
    ($('flag-sheet') as HTMLDialogElement).showModal();
  }

  function showLogin(msg = '') {
    clearTimeout(syncTimer);
    $('main').hidden = true;
    $('login').hidden = false;
    $('login-msg').textContent = msg;
    ($('key') as HTMLInputElement).focus();
  }
  async function start() {
    $('login').hidden = true;
    $('main').hidden = false;
    if (!pages.length) {
      pages = ((await (await fetch('/review/data.json', { cache: 'no-cache' })).json()) as { pages: Page[] }).pages;
      const groups = [...new Set(pages.map((p) => p.group))];
      $('group').innerHTML += groups.map((g) => `<option>${esc(g)}</option>`).join('');
      $('ids').innerHTML = pages.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('');
    }
    render();
    await refresh();
    scheduleSync(0);
  }

  // ---------- wiring ----------
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const k = ($('key') as HTMLInputElement).value.trim();
    localStorage.setItem(LS.key, k);
    localStorage.removeItem(LS.offline);
    try {
      const r = await api('GET');
      if (r.status === 401) return showLogin('That key is not right.');
      if (r.status === 503) return showLogin('Saving to GitHub isn’t set up yet (see README). You can review without saving for now.');
    } catch {
      /* offline: carry on, decisions queue up */
    }
    void start();
  });
  $('offline').addEventListener('click', () => {
    localStorage.setItem(LS.offline, '1');
    void start();
  });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-filter]'))
    b.addEventListener('click', () => {
      filter = b.dataset.filter as Filter;
      render();
    });
  $('menu-btn').addEventListener('click', () => {
    const m = $('menu');
    m.hidden = !m.hidden;
    $('menu-btn').setAttribute('aria-expanded', String(!m.hidden));
  });
  $('group').addEventListener('change', () => {
    group = ($('group') as HTMLSelectElement).value;
    render();
  });
  $('jump').addEventListener('change', () => {
    const v = ($('jump') as HTMLInputElement).value.trim();
    const p = pages.find((x) => x.id === v) ?? pages.find((x) => x.id.includes(v) || x.title.toLowerCase().includes(v.toLowerCase()));
    if (!p) return;
    filter = 'all';
    group = '';
    ($('group') as HTMLSelectElement).value = '';
    currentId = p.id;
    ($('jump') as HTMLInputElement).value = '';
    $('menu').hidden = true;
    render();
  });
  $('save-now').addEventListener('click', () => {
    localStorage.removeItem(LS.offline);
    void sync();
  });
  $('export').addEventListener('click', () => {
    const all: Record<string, Rec> = { ...server };
    for (const p of pages) {
      const r = record(p.id);
      if (r) all[p.id] = r;
      else delete all[p.id];
    }
    const blob = new Blob([JSON.stringify({ version: 1, pages: all }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `review-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
  $('forget').addEventListener('click', () => {
    if (queue.length && !confirm(`${queue.length} decisions haven't been saved to GitHub yet. They stay on this phone. Forget the key anyway?`)) return;
    localStorage.removeItem(LS.key);
    showLogin();
  });
  $('b-ok').addEventListener('click', approve);
  $('b-flag').addEventListener('click', openFlag);
  $('b-next').addEventListener('click', () => step(1));
  $('b-prev').addEventListener('click', () => step(-1));
  for (const q of document.querySelectorAll<HTMLButtonElement>('[data-q]'))
    q.addEventListener('click', () => {
      const t = $('note') as HTMLTextAreaElement;
      t.value = (t.value ? `${t.value.trimEnd()}\n` : '') + q.dataset.q;
      t.focus();
    });
  $('flag-sheet').addEventListener('close', () => {
    if (($('flag-sheet') as HTMLDialogElement).returnValue !== 'save') return;
    const p = current();
    if (!p) return;
    const after = filter === 'flagged' || filter === 'all' ? undefined : next();
    decide(p, 'flagged', ($('note') as HTMLTextAreaElement).value);
    toast(`Flagged: ${p.title}`);
    if (after) currentId = after.id;
    render();
  });
  $('toast').querySelector('button')!.addEventListener('click', () => {
    $('toast').hidden = true;
    lastUndo?.();
    lastUndo = null;
  });
  document.addEventListener('keydown', (e) => {
    if ($('main').hidden || ($('flag-sheet') as HTMLDialogElement).open) return;
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'a') approve();
    else if (e.key === 'f') {
      e.preventDefault();
      openFlag();
    } else if (e.key === 'ArrowRight' || e.key === 'n') step(1);
    else if (e.key === 'ArrowLeft' || e.key === 'p') step(-1);
  });
  // Leaving or switching apps: send what's waiting straight away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void sync(true);
    else void refresh();
  });
  window.addEventListener('online', () => scheduleSync(0));

  if (key() || offline()) void start();
  else showLogin();
}
