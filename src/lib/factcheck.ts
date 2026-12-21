// Reads reports/fact-check.md into notes per page, for the review page.
// Table rows: | page id(s) | … | … |. A row's first cell can name several pages:
// "dastgah-shur, -segah" (shared prefix), "53-edo/turkish-rast, ussak" (same folder) or
// "hubs/edo, hubs/scales", and bare numbers for EDOs ("18, 36-edo"). Bullets under an "Unverified" line: "- **id, id:** text".
export interface FactNotes {
  /** What the fact-check changed or confirmed (one line per table row). */
  checked: string[];
  /** Claims no reachable source could confirm. */
  unverified: string[];
}

function expandIds(cell: string): string[] {
  const parts = cell.replace(/\*\*/g, '').replace(/:$/, '').split(/,\s*/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let first = '';
  for (const p of parts) {
    if (!first) {
      first = p;
      out.push(p);
    } else if (p.startsWith('-')) out.push(first.replace(/-[^-/]*$/, '') + p);
    else if (!p.includes('/') && first.includes('/')) out.push(first.slice(0, first.lastIndexOf('/') + 1) + p);
    else out.push(p);
  }
  // Bare numbers are EDOs: "18, 36-edo" and "33, 37, 41" name EDO pages.
  return out.map((id) => (/^\d+$/.test(id) ? `${id}-edo` : id)).filter((id) => /^[a-z0-9][a-z0-9/-]*$/.test(id));
}

const clean = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

export function parseFactCheck(md: string): Record<string, FactNotes> {
  const notes: Record<string, FactNotes> = {};
  const get = (id: string) => (notes[id] ??= { checked: [], unverified: [] });
  let inUnverified = false;
  for (const line of md.split('\n')) {
    if (/^#/.test(line)) inUnverified = false;
    if (/^\*\*Unverified/.test(line)) {
      inUnverified = true;
      continue;
    }
    const row = line.match(/^\|\s*([^|]+?)\s*\|(.+)\|\s*$/);
    if (row && !/^-+$/.test(row[1]) && row[1] !== 'Page') {
      const ids = expandIds(row[1]);
      const cells = row[2].split('|').map(clean).filter((c) => c && c !== 'None.');
      for (const id of ids) get(id).checked.push(cells.join(' — '));
      continue;
    }
    const bullet = inUnverified && line.match(/^-\s+\*\*([^*]+?):?\*\*:?\s*(.+)$/);
    if (bullet) for (const id of expandIds(bullet[1])) get(id).unverified.push(clean(bullet[2]));
    else if (!line.startsWith('-') && line.trim()) inUnverified = inUnverified && line.startsWith('-');
  }
  return notes;
}
