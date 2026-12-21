// Citations across the texts on one page (an intro, and a name note on scale pages).
// Each text numbers its own citations; on the page they are renumbered by source URL,
// so the same source cited in two texts gets one number and one entry.
import { content } from './data';

export interface PageCite { n: number; name: string; url: string; for?: string }

export function pageCites(ids: string[]): { list: PageCite[]; html: (id: string, html: string) => string } {
  const list: PageCite[] = [];
  const byUrl = new Map<string, number>();
  const local = new Map<string, Map<string, number>>();
  for (const id of ids) {
    const m = new Map<string, number>();
    for (const c of content[id]?.cites ?? []) {
      let n = byUrl.get(c.url);
      if (!n) {
        n = list.length + 1;
        byUrl.set(c.url, n);
        list.push({ n, name: c.name, url: c.url, ...(c.for ? { for: c.for } : {}) });
      }
      m.set(c.key, n);
    }
    local.set(id, m);
  }
  const html = (id: string, h: string) =>
    h.replace(/<sup class="cite" data-cite="([a-z0-9-]+)"><a href="#cite-\d+">\d+<\/a><\/sup>/g, (_s, key: string) => {
      const n = local.get(id)?.get(key);
      return n ? `<sup class="cite"><a href="#cite-${n}" aria-label="Source ${n}">${n}</a></sup>` : '';
    });
  return { list, html };
}
