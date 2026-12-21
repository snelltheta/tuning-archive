// Concept pages, and linking their terms on first use.

/** Concept terms linked on first use in intros. */
export const CONCEPT_TERMS: [string, RegExp][] = [
  ['edo', /\b(EDOs?|equal divisions? of the octave)\b/],
  ['cents', /\b(cents)\b/],
  ['just-intonation', /\b(just intonation|\d+-limit|harmonic series)\b/i],
  ['temperament', /\b(temperaments?|tempered|meantone)\b/i],
  ['comma', /\b(commas?|temper(?:s|ed|ing)? out)\b/i],
  ['wolf-interval', /\b(wolf(?: fifths?| intervals?)?|wolves)\b/i],
  ['mos-scale', /\b(MOS(?: scales?)?|moment of symmetry)\b/],
  ['generator', /\b(generators?)\b/i],
  ['neutral-third', /\b(neutral thirds?)\b/i],
  ['seventh-harmonic', /\b(7th harmonic|seventh harmonic|septimal|subminor|supermajor)\b/i],
  ['reading-the-keyboard', /\b(hex(?:agonal)? keyboard)\b/i],
];

/** Link the first use of each concept term in text outside tags, links and headings. */
export function linkConcepts(html: string, selfId: string): string {
  // Concepts the text already links (an intro linked once in the pipeline and again on its
  // page) count as used, so each concept is linked only once.
  const used = new Set<string>([...html.matchAll(/href="\/learn\/([a-z0-9-]+)\/"/g)].map((m) => m[1]));
  const parts = html.split(/(<[^>]+>)/);
  let inA = 0;
  let inH = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.startsWith('<')) {
      if (/^<a[\s>]/i.test(p)) inA++;
      else if (/^<\/a>/i.test(p)) inA--;
      else if (/^<h\d/i.test(p)) inH++;
      else if (/^<\/h\d/i.test(p)) inH--;
      continue;
    }
    if (inA || inH) continue;
    let text = p;
    for (const [id, re] of CONCEPT_TERMS) {
      if (used.has(id) || `learn/${id}` === selfId) continue;
      const m = re.exec(text);
      if (m) {
        used.add(id);
        text = text.slice(0, m.index) + `<a href="/learn/${id}/" data-link-type="concept">${m[0]}</a>` + text.slice(m.index + m[0].length);
      }
    }
    parts[i] = text;
  }
  return parts.join('');
}


export const CONCEPTS: { id: string; title: string; examples: string[] }[] = [
  { id: 'edo', title: 'EDO (equal division of the octave)', examples: ['12-edo', '19-edo', '31-edo', '53-edo'] },
  { id: 'cents', title: 'Cents', examples: ['12-edo', '24-edo', '31-edo'] },
  { id: 'just-intonation', title: 'Just intonation', examples: ['ji-5-limit-12', 'ptolemy-intense-diatonic', 'harmonic-series-8-16', 'partch-43'] },
  { id: 'temperament', title: 'Temperament', examples: ['quarter-comma-meantone', 'werckmeister-3', '12-edo', '31-edo'] },
  { id: 'comma', title: 'Comma', examples: ['pythagorean', 'quarter-comma-meantone', '53-edo'] },
  { id: 'mos-scale', title: 'MOS scale', examples: ['12-edo/major', '31-edo/mosh', '22-edo/porcupine-7', '31-edo/orwell-9'] },
  { id: 'generator', title: 'Generator', examples: ['31-edo/meantone-19', '22-edo/porcupine-7', '31-edo/orwell-9', '19-edo/magic-10'] },
  { id: 'wolf-interval', title: 'Wolf interval', examples: ['quarter-comma-meantone', 'pythagorean', 'werckmeister-3', '31-edo/meantone-19'] },
  { id: 'neutral-third', title: 'Neutral third', examples: ['24-edo', 'maqam-rast', '31-edo/rast-like-neutral', '17-edo'] },
  { id: 'seventh-harmonic', title: 'The 7th harmonic', examples: ['harmonic-seventh', '31-edo', '22-edo', 'harmonic-series-8-16'] },
  { id: 'reading-the-keyboard', title: 'How to read the keyboard', examples: ['31-edo', '12-edo', '19-edo', 'werckmeister-3'] },
];
