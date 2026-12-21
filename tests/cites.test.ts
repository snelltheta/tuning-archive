import { describe, it, expect } from 'vitest';
import { applyCites, loadContent } from '../pipeline/content';

describe('citations', () => {
  const data = { cite: { a: { name: 'A', url: 'https://a.example/x' }, b: { name: 'B', url: 'https://b.example/y', for: 'dates' } } };

  it('numbers sources by first use and strips markers from the plain text', () => {
    const r = applyCites('t', 'One.[^b] Two.[^a] Three.[^b]', data);
    expect(r.cites.map((c) => [c.key, c.n])).toEqual([['b', 1], ['a', 2]]);
    expect(r.text).toBe('One. Two. Three.');
    expect(r.marked.match(/<sup class="cite"/g)).toHaveLength(3);
    expect(r.cites[0].for).toBe('dates');
  });

  it('fails on a marker its front matter does not define', () => {
    expect(() => applyCites('t', 'Claim.[^zzz]', data)).toThrow(/does not define/);
  });

  it('every intro on the site cites only https sources it defines', () => {
    // loadContent throws on any bad citation, so loading all content is the check.
    const all = loadContent();
    const cited = Object.values(all).filter((e) => e.cites.length > 0);
    expect(cited.length).toBeGreaterThan(80);
    for (const e of cited) for (const c of e.cites) expect(c.url).toMatch(/^https:\/\//);
  });
});
