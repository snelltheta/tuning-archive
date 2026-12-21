// Harmonic error bars, drawn as SVG at build time (and in the compare tool).

export interface HarmonicError {
  h: number;
  error: number;
}

const LABEL: Record<number, string> = { 3: '3rd (fifth)', 5: '5th (major third)', 7: '7th (harmonic seventh)', 11: '11th', 13: '13th' };

export function harmonicChart(errors: HarmonicError[], title: string, maxScale?: number): string {
  const W = 520;
  const rowH = 26;
  const left = 170;
  const mid = left + (W - left - 50) / 2;
  const half = (W - left - 60) / 2;
  const max = maxScale ?? Math.max(20, ...errors.map((e) => Math.ceil(Math.abs(e.error) / 10) * 10));
  const H = errors.length * rowH + 34;
  const parts: string[] = [];
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  parts.push(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`);
  parts.push(`<line x1="${mid}" y1="4" x2="${mid}" y2="${H - 24}" stroke="#888" stroke-width="1"/>`);
  errors.forEach((e, i) => {
    const y = 8 + i * rowH;
    const w = Math.min(half, (Math.abs(e.error) / max) * half);
    const x = e.error >= 0 ? mid : mid - w;
    const color = Math.abs(e.error) <= 5 ? '#2f7d4f' : Math.abs(e.error) <= 15 ? '#a06a00' : '#b23a3a';
    parts.push(`<text x="0" y="${y + 15}">${LABEL[e.h] ?? e.h}</text>`);
    parts.push(`<rect x="${x.toFixed(1)}" y="${y + 3}" width="${Math.max(1, w).toFixed(1)}" height="${rowH - 10}" fill="${color}"/>`);
    const sign = e.error > 0.05 ? '+' : e.error < -0.05 ? '−' : '';
    const tx = e.error >= 0 ? mid + w + 4 : mid - w - 4;
    parts.push(`<text x="${tx.toFixed(1)}" y="${y + 15}" text-anchor="${e.error >= 0 ? 'start' : 'end'}">${sign}${Math.abs(e.error).toFixed(1)}</text>`);
  });
  parts.push(`<text x="${mid - half}" y="${H - 6}" text-anchor="start">${max} cents flat</text>`);
  parts.push(`<text x="${mid}" y="${H - 6}" text-anchor="middle">pure</text>`);
  parts.push(`<text x="${mid + half}" y="${H - 6}" text-anchor="end">${max} cents sharp</text>`);
  parts.push('</svg>');
  return parts.join('');
}

/** One-line reading of the chart. */
export function harmonicReading(errors: HarmonicError[], fifthCents: number): string {
  const e3 = errors.find((e) => e.h === 3)!.error;
  const e5 = errors.find((e) => e.h === 5)!.error;
  const e7 = errors.find((e) => e.h === 7)!.error;
  const side = (e: number) => (Math.abs(e) < 0.05 ? 'pure' : `${Math.abs(e).toFixed(1)} cents ${e > 0 ? 'sharp' : 'flat'}`);
  let family = '';
  if (fifthCents >= 683 && fifthCents < 699.5) family = ', close to meantone';
  else if (fifthCents >= 699.5 && fifthCents <= 704.5) family = ', close to Pythagorean';
  else if (fifthCents > 704.5 && fifthCents <= 720) family = ', in superpyth territory';
  const good = errors.filter((e) => Math.abs(e.error) <= 5).map((e) => e.h);
  return `The fifth is ${side(e3)}${family}; the major third is ${side(e5)} and the 7th harmonic ${side(e7)}.${good.length ? ` Harmonics within 5 cents: ${good.join(', ')}.` : ''}`;
}
