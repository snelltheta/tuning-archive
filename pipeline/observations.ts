// Computed observations: plain sentences generated from each page's facts.
// A sentence is only added when its fact holds for this page; generic facts are left out.
import type { Derived, DTuning, DScale, DChord } from '../src/lib/types';
import { hexLayout, edoError } from '../src/music/edo';
import { ratioCents, parseRatio } from '../src/music/ratio';
import { FEATURED_EDOS } from './derive';

const f1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const off = (e: number, what = '') => {
  const a = Math.abs(e);
  if (a < 0.05) return `exactly pure${what}`;
  return `${f1(a)} cents ${e > 0 ? 'sharp' : 'flat'}${what}`;
};
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const primeLimit = (r: string) => {
  const q = parseRatio(r);
  let p = 1;
  for (let x of [q.n, q.d]) {
    for (let k = 2; k <= x; k++) {
      while (x % k === 0) {
        p = Math.max(p, k);
        x /= k;
      }
    }
  }
  return p;
};

const gcdN = (a: number, b: number): number => (b ? gcdN(b, a % b) : a);
const stepLabel = (t: DTuning, i: number) => t.steps[i].name ?? `degree ${i + 1}`;

const NOTABLE = ['neutral-triad', 'harmonic-seventh', 'subminor-triad', 'supermajor-triad', 'otonal-hexad', 'major-triad', 'minor-triad'];

function chordSentence(d: Derived, matched: string[], what: string): string | null {
  if (!matched.length) return `${what} none of the site's ${d.chords.length} chords within their tolerance.`;
  const names = NOTABLE.filter((c) => matched.includes(c)).map((c) => d.chords.find((x) => x.id === c)!.name.toLowerCase());
  const extra = names.length ? `, including the ${list(names.slice(0, 3))}` : '';
  return `${what} ${matched.length} of the site's ${d.chords.length} chords within their tolerance${extra}.`;
}

function fifthFamily(c: number): string | null {
  if (c >= 683 && c < 699.5) return 'Its fifth falls in the meantone range (about 683 to 700 cents), so stacked fifths give sweet major thirds.';
  if (c >= 699.5 && c <= 704.5) return 'Its fifth is within a few cents of pure, so it behaves like Pythagorean tuning: clean fifths, bright major thirds.';
  if (c > 704.5 && c <= 720) return 'Its fifth is wider than pure (the "superpyth" range), which pushes its major thirds up toward 9:7.';
  return null;
}

function edoObservations(d: Derived, t: DTuning): string[] {
  const n = t.size;
  const out: string[] = [];
  const step = 1200 / n;
  out.push(
    step > 100
      ? `Each step is ${f1(step)} cents wide, ${f1(step / 100)} times the size of a 12-note semitone.`
      : step === 100
        ? `Each step is exactly 100 cents, one 12-note semitone.`
        : `Each step is ${f1(step)} cents wide, so about ${f1(100 / step)} steps make a 12-note semitone.`,
  );
  out.push(`The best fifth is ${t.fifth.step} steps (${f1(t.fifth.cents)} cents), ${off(t.fifth.error)} of a pure 3:2 fifth.`);
  out.push(`The best major third is ${t.third.step} steps (${f1(t.third.cents)} cents), ${off(t.third.error)} of a pure 5:4 third.`);
  const e7 = t.harmonics.find((h) => h.h === 7)!.error;
  out.push(
    Math.abs(e7) <= 5
      ? `The 7th harmonic (7:4) is within ${f1(Math.abs(e7))} cents, so harmonic seventh chords sound smooth.`
      : `The 7th harmonic (7:4) is missed by ${f1(Math.abs(e7))} cents.`,
  );
  const e11 = t.harmonics.find((h) => h.h === 11)!.error;
  if (Math.abs(e11) <= 8) out.push(`The 11th harmonic (11:8) is within ${f1(Math.abs(e11))} cents, which few tunings manage.`);
  const e13 = t.harmonics.find((h) => h.h === 13)!.error;
  out.push(`The 13th harmonic (13:8) is ${Math.abs(e13) < 0.05 ? 'hit exactly' : `${f1(Math.abs(e13))} cents ${e13 > 0 ? 'sharp' : 'flat'}`}.`);
  const g = gcdN(n, 12);
  out.push(g === 12 ? 'All 12 piano pitches are among its notes.' : g === 1 ? 'Apart from the root, none of its notes lands on a piano pitch.' : `${g} of its notes per octave land exactly on piano pitches.`);
  const farthest = Math.max(...Array.from({ length: n }, (_, k) => { const c = k * step; return Math.abs(c - Math.round(c / 100) * 100); }));
  if (farthest > 0.05) out.push(`Its note furthest from any piano key is ${f1(farthest)} cents away.`);
  const L = hexLayout(n);
  if (!L.fallback)
    out.push(
      `Stacking its fifth gives a 7-note diatonic scale with whole tones of ${L.wholeTone} steps and semitones of ${L.semitone} ${L.semitone === 1 ? 'step' : 'steps'}, so a sharp raises a note by ${L.wholeTone - L.semitone} ${L.wholeTone - L.semitone === 1 ? 'step' : 'steps'}.`,
    );
  else
    out.push(
      L.semitone <= 0
        ? `Its best fifth is so wide that seven stacked fifths give no real semitone, so the usual major scale doesn't form.`
        : `Its whole tone and semitone come out the same size, so sharps and flats have nothing to add.`,
    );
  const ff = L.fallback ? null : fifthFamily(t.fifth.cents);
  if (ff) out.push(ff);
  const divisors = [];
  for (let k = 5; k < n; k++) if (n % k === 0) divisors.push(k);
  if (divisors.length) out.push(`It contains ${list(divisors.map((k) => `${k} EDO`))} exactly, since ${n} is a multiple of ${list(divisors.map(String))}.`);
  // record setters
  const absF = Math.abs(t.fifth.error);
  const better5 = d.tunings.filter((o) => o.kind === 'edo' && o.size < n && Math.abs(o.fifth.error) <= absF);
  if (n > 5 && better5.length === 0) out.push(`No smaller EDO has a fifth this close to pure.`);
  const absT = Math.abs(t.third.error);
  const better3 = d.tunings.filter((o) => o.kind === 'edo' && o.size < n && Math.abs(o.third.error) <= absT);
  if (n > 5 && better3.length === 0) out.push(`No smaller EDO has a major third this close to pure.`);
  // neighbours
  const prev = t.prev ? d.tunings.find((x) => x.id === t.prev)! : null;
  const next = t.next ? d.tunings.find((x) => x.id === t.next)! : null;
  if (prev && next && absF < Math.abs(prev.fifth.error) && absF < Math.abs(next.fifth.error))
    out.push(`Its fifth is closer to pure than the fifths of ${prev.name} and ${next.name}.`);
  const cs = chordSentence(d, t.chords.map((c) => c.id), 'It plays');
  if (cs) out.push(cs);
  const sizes = [...new Set(t.mos.flatMap((m) => m.scales.map((s) => s.size)))].sort((a, b) => a - b);
  if (t.mos.length) out.push(`${t.mos.length} different generators make MOS scales of 5 to 12 notes here, covering scale sizes ${list(sizes.map(String))}.`);
  return out;
}

const NAMES12 = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

function otherTuningObservations(d: Derived, t: DTuning): string[] {
  const out: string[] = [];
  const N = t.size;
  const steps = t.cents.map((c, i) => (i + 1 < N ? t.cents[i + 1] : t.periodCents) - c);
  out.push(`It has ${N} notes per octave, with steps from ${f1(Math.min(...steps))} to ${f1(Math.max(...steps))} cents wide.`);
  out.push(`From its root, the nearest fifth is ${f1(t.fifth.cents)} cents (${off(t.fifth.error)}) and the nearest major third is ${f1(t.third.cents)} cents (${off(t.third.error)}).`);
  if (N === 12) {
    const name = (i: number) => t.steps[i].name ?? NAMES12[i];
    const fifths = t.cents.map((c, i) => {
      const j = (i + 7) % 12;
      const up = t.cents[j] + (j < i ? 1200 : 0) - c;
      return { i, j, c: up, e: up - ratioCents('3/2') };
    });
    const pure = fifths.filter((f) => Math.abs(f.e) < 0.5).length;
    if (pure > 0 && pure < 12) {
      // Walk the circle from C and name the run of tempered fifths.
      const circle = Array.from({ length: 12 }, (_, k) => fifths[(k * 7) % 12]);
      const temp = circle.map((f) => Math.abs(f.e) >= 0.5);
      const startK = temp.findIndex((x, k) => x && !temp[(k + 11) % 12]);
      let len = 0;
      while (len < 12 && temp[(startK + len) % 12]) len++;
      if (len === 12 - pure) out.push(`Its tempered fifths form one unbroken run, from ${name(circle[startK].i)} up to ${name(circle[(startK + len - 1) % 12].j)}.`);
      else out.push(`Its tempered fifths are split into separate runs around the circle; the first starts on ${name(circle[startK].i)}.`);
    }
    const worst = [...fifths].sort((a, b) => Math.abs(b.e) - Math.abs(a.e))[0];
    out.push(pure === 12 ? 'All twelve of its fifths are pure.' : pure === 0 ? 'None of its twelve fifths is pure: every one is tempered.' : `${pure} of its twelve fifths are pure; the other ${12 - pure} are tempered.`);
    if (Math.abs(worst.e) > 15) out.push(`Its worst fifth, ${name(worst.i)} to ${name(worst.j)}, is ${f1(worst.c)} cents: a "wolf" ${f1(Math.abs(worst.e))} cents from pure.`);
    else out.push(`Even its worst fifth, ${name(worst.i)} to ${name(worst.j)}, is only ${f1(Math.abs(worst.e))} cents from pure, so every key is usable.`);
    const thirds = t.cents.map((c, i) => {
      const j = (i + 4) % 12;
      return { i, j, c: t.cents[j] + (j < i ? 1200 : 0) - c };
    });
    const best = [...thirds].sort((a, b) => Math.abs(a.c - 386.31) - Math.abs(b.c - 386.31))[0];
    const widest = [...thirds].sort((a, b) => b.c - a.c)[0];
    const t3 = (i: number) => thirds[i].c;
    out.push(`Its major thirds on C, F and G, the main chords of C major, are ${f1(t3(0))}, ${f1(t3(5))} and ${f1(t3(7))} cents.`);
    out.push(`Its major thirds range from ${f1(Math.min(...thirds.map((x) => x.c)))} to ${f1(widest.c)} cents; the sweetest is ${name(best.i)} to ${name(best.j)}.`);
  }
  if (t.steps.every((s) => s.ratio)) {
    const p = Math.max(...t.steps.map((s) => primeLimit(s.ratio!)));
    const big = Math.max(...t.steps.flatMap((s) => s.ratio!.split('/').map(Number)));
    out.push(`All its notes are whole-number ratios using primes up to ${p}; the largest number in them is ${big}.`);
  } else {
    const near = t.steps.filter((s) => s.nearest && Math.abs(s.nearest.error) <= 5).length;
    out.push(`${near} of its ${N} notes are within 5 cents of a simple ratio.`);
  }
  const edo = t.similar.map((s) => d.tunings.find((x) => x.id === s.id)!).find((x) => x.kind === 'edo');
  if (edo) out.push(`The EDO nearest to it by fifth and major third is ${edo.name}.`);
  const twins = d.tunings.filter((o) => o !== t && o.size === N && o.cents.every((c, i) => Math.abs(c - t.cents[i]) < 0.01));
  if (twins.length) out.push(`${list(twins.map((o) => o.name))} ${twins.length === 1 ? 'has' : 'have'} exactly the same notes, filed under ${list([...new Set(twins.map((o) => o.family.replace('-', ' ')))])}.`);
  // The other tuning with the same number of notes that is closest note for note.
  const rivals = d.tunings
    .filter((o) => o !== t && o.kind !== 'edo' && o.size === N && !twins.includes(o))
    .map((o) => {
      const diffs = o.cents.map((c, i) => Math.abs(c - t.cents[i]));
      return { o, diffs, changed: diffs.filter((x) => x > 1).length, max: Math.max(...diffs) };
    })
    .sort((a, b) => a.changed - b.changed || a.max - b.max);
  const twin = rivals[0];
  if (twin && twin.changed <= Math.ceil(N / 2)) {
    if (twin.changed === 1) {
      const k = twin.diffs.findIndex((x) => x > 1);
      out.push(`Note for note, the closest other ${N}-note tuning on the site is ${twin.o.name}: only its note ${stepLabel(t, k)} differs, by ${f1(twin.max)} cents.`);
    } else out.push(`Note for note, the closest other ${N}-note tuning on the site is ${twin.o.name}, with ${twin.changed} notes differing by up to ${f1(twin.max)} cents.`);
  }
  const top = t.similar[0] && d.tunings.find((x) => x.id === t.similar[0].id);
  if (top && top !== edo) out.push(`The tuning on this site most like it, by fifth and major third, is ${top.name}.`);
  const dev = t.cents.map((c, i) => ({ i, e: c - Math.round(c / 100) * 100 }));
  const far = [...dev].sort((a, b) => Math.abs(b.e) - Math.abs(a.e))[0];
  if (Math.abs(far.e) >= 0.05) out.push(`Its note furthest from the piano is ${stepLabel(t, far.i)}, ${f1(Math.abs(far.e))} cents ${far.e > 0 ? 'above' : 'below'} the nearest piano key.`);
  const between = dev.filter((x) => Math.abs(x.e) > 25).length;
  out.push(between ? `${between} of its ${N} notes ${between === 1 ? "sits" : "sit"} more than 25 cents from any piano key, in the cracks between them.` : `All its notes are within 25 cents of a piano key.`);
  const maxStep = Math.max(...steps);
  const wides = steps.map((x, i) => (maxStep - x < 0.05 ? i : -1)).filter((i) => i >= 0);
  const span = (i: number) => `${stepLabel(t, i)} to ${i + 1 < N ? stepLabel(t, i + 1) : 'the octave'}`;
  out.push(wides.length === 1 ? `Its widest step, ${f1(maxStep)} cents, runs from ${span(wides[0])}.` : `Its widest step, ${f1(maxStep)} cents, appears ${wides.length} times: ${list(wides.map(span))}.`);
  if (N <= 12) out.push(`Its steps, from the root up, are ${list(steps.map(f1))} cents.`);
  const minStep = Math.min(...steps);
  const smalls = steps.map((x, i) => (x - minStep < 0.05 ? i : -1)).filter((i) => i >= 0);
  if (minStep < maxStep - 0.05)
    out.push(smalls.length === 1 ? `Its smallest step, ${f1(minStep)} cents, runs from ${span(smalls[0])}.` : `Its smallest step, ${f1(minStep)} cents, appears ${smalls.length} times: ${list(smalls.map(span))}.`);
  // Which named 12-note scale its notes round to, if any (counting modes).
  const semis = [...new Set(t.cents.map((c) => Math.round(c / 100) % 12))];
  if (t.size !== 12 && semis.length === N) {
    const set = new Set(semis);
    const piano = d.scales.filter((o) => o.tuning === '12-edo' && o.degrees.length === N);
    const exact = piano.find((o) => o.degrees.every((x) => set.has(x)));
    const mode = exact ? null : piano.find((o) => o.degrees.some((r) => o.degrees.every((x) => set.has((x - r + 12) % 12))));
    if (exact) out.push(`Rounded to the nearest piano keys, its notes match ${exact.name} in 12 EDO.`);
    else if (mode) out.push(`Rounded to the nearest piano keys, its notes match a mode of ${mode.name} in 12 EDO.`);
  }
  const cs = chordSentence(d, t.chords.map((c) => c.id), 'It plays');
  if (cs) out.push(cs);
  const versions = d.scales.filter((s) => s.approximates === t.id);
  if (versions.length) out.push(`Its nearest versions in equal tunings are on the ${list(versions.map((s) => d.tunings.find((x) => x.id === s.tuning)!.name))} scale pages.`);
  for (const v of versions) {
    const vt = d.tunings.find((x) => x.id === v.tuning)!;
    const diff = Math.max(...v.degrees.map((k, i) => Math.abs((k * 1200) / vt.size - t.cents[i])));
    out.push(`Rounding it to ${vt.name} moves its notes by up to ${f1(diff)} cents.`);
  }
  return out;
}

function thirdQuality(c: number): string {
  if (c < 250) return '';
  if (c < 290) return 'a subminor third';
  if (c < 330) return 'a minor third';
  if (c < 370) return 'a neutral third, between minor and major';
  if (c < 410) return 'a major third';
  if (c < 450) return 'a supermajor third';
  return '';
}

function scaleObservations(d: Derived, s: DScale): string[] {
  const t = d.tunings.find((x) => x.id === s.tuning)!;
  const out: string[] = [];
  const N = s.degrees.length;
  const sizes = [...new Set(s.pattern)].sort((a, b) => b - a);
  out.push(`It has ${N} notes, with steps of ${s.pattern.join(' ')} in ${t.name}.`);
  if (s.signature)
    out.push(`Its steps come in two sizes, ${sizes[0]} and ${sizes[1]} (${f1((sizes[0] * 1200) / t.size)} and ${f1((sizes[1] * 1200) / t.size)} cents), arranged as a ${s.signature} MOS pattern.`);
  if (s.signature) {
    const r = sizes[0] / sizes[1];
    out.push(`Its large step is ${Number.isInteger(r) ? r : r.toFixed(2).replace(/0$/, '')} times its small step${r >= 3 ? ', so the scale sounds clustered' : r <= 1.5 ? ', so its steps sound nearly even' : ''}.`);
  }
  else out.push(`Its steps come in ${sizes.length} sizes, from ${f1((sizes[sizes.length - 1] * 1200) / t.size)} to ${f1((sizes[0] * 1200) / t.size)} cents, so it is not a MOS scale.`);
  const nearJ = s.intervals.filter((x) => x.degree > 1 && x.nearest && Math.abs(x.nearest.error) <= 5).map((x) => x.nearest!.ratio);
  out.push(nearJ.length ? `Above the root, ${nearJ.length} of its notes ${nearJ.length === 1 ? 'is' : 'are'} within 5 cents of a simple ratio: ${list(nearJ)}.` : `Above the root, none of its notes is within 5 cents of a simple ratio.`);
  const worst = [...s.intervals].sort((a, b) => Math.abs(b.closest12.error) - Math.abs(a.closest12.error))[0];
  if (Math.abs(worst.closest12.error) < 0.5) out.push(`Every note matches 12-note equal tuning exactly.`);
  else out.push(`Its biggest difference from the closest 12-note notes is ${f1(Math.abs(worst.closest12.error))} cents, on degree ${worst.degree} (a ${worst.closest12.name} ${worst.closest12.error > 0 ? 'raised' : 'lowered'}).`);
  const multiples = d.tunings.filter((x) => x.kind === 'edo' && x.size > t.size && x.size % t.size === 0).map((x) => `${x.size}`);
  if (multiples.length) out.push(`Every note of it also exists in ${list(multiples)} EDO, which contain ${t.name}.`);
  const avg = s.intervals.filter((x) => x.nearest).reduce((a, x) => a + Math.abs(x.nearest!.error), 0) / Math.max(1, s.intervals.filter((x) => x.nearest).length);
  out.push(`On average its notes sit ${f1(avg)} cents from the nearest simple ratio.`);
  const fifth = s.intervals.find((x) => Math.abs(x.cents - 702) < 30);
  out.push(fifth ? `Its fifth above the root is ${f1(fifth.cents)} cents (${off(fifth.cents - ratioCents('3/2'))}).` : `It has no fifth above its root, which gives it an unsettled sound.`);
  if (s.approximates) {
    const src = d.tunings.find((x) => x.id === s.approximates)!;
    const diff = Math.max(...s.intervals.map((x, i) => Math.abs(x.cents - src.cents[i])));
    out.push(`It stays within ${f1(diff)} cents of the just version of ${src.name}.`);
  }
  const third = s.intervals.find((x) => x.cents >= 250 && x.cents < 450);
  if (third && thirdQuality(third.cents)) out.push(`Its first third above the root is ${f1(third.cents)} cents: ${thirdQuality(third.cents)}.`);
  const cs = chordSentence(d, s.chords.map((c) => c.id), 'It contains');
  if (cs) out.push(cs);
  if (s.generator) out.push(`It can be built by stacking ${s.generator.steps} steps (${f1((s.generator.steps * 1200) / t.size)} cents) ${N - 1} times and folding the notes into one octave.`);
  const parentNames = s.parents.map((p) => d.scales.find((x) => x.id === p)!.name);
  if (parentNames.length) out.push(`Every note of it is also in ${list(parentNames)}.`);
  const biggest = s.children.map((p) => d.scales.find((x) => x.id === p)!).sort((a, b) => b.degrees.length - a.degrees.length)[0];
  if (biggest && biggest.degrees.length === N - 1) {
    const added = s.degrees.find((x) => !biggest.degrees.includes(x))!;
    const iv = s.intervals.find((x) => x.step === added)!;
    out.push(`Compared with ${biggest.name}, it adds one note: step ${added}${iv.name ? ` (${iv.name})` : ''}, ${f1(iv.cents)} cents above the root.`);
  }
  const childNames = s.children.map((p) => d.scales.find((x) => x.id === p)!.name);
  if (childNames.length) out.push(`${list(childNames)} ${childNames.length === 1 ? 'sits' : 'sit'} inside it.`);
  // How much of it a piano can play, how many of its notes carry a fifth, and its commonest interval.
  const cOf = s.intervals.map((x) => x.cents);
  if (t.size !== 12) {
    const nearPiano = cOf.filter((c) => Math.abs(c - Math.round(c / 100) * 100) <= 15).length;
    out.push(`${nearPiano} of its ${N} notes ${nearPiano === 1 ? 'is' : 'are'} within 15 cents of a 12-note pitch above the root.`);
  }
  const withFifth = cOf.filter((c) => cOf.some((o) => Math.abs((((o - c) % 1200) + 1200) % 1200 - ratioCents('3/2')) <= 15)).length;
  out.push(withFifth ? `${withFifth} of its ${N} notes ${withFifth === 1 ? 'has' : 'have'} a fifth (within 15 cents of 3:2) above ${withFifth === 1 ? 'it' : 'them'} inside the scale.` : `None of its notes has a fifth within 15 cents of 3:2 above it inside the scale.`);
  const counts = new Map<number, number>();
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) counts.set(s.degrees[j] - s.degrees[i], (counts.get(s.degrees[j] - s.degrees[i]) ?? 0) + 1);
  const [common, times] = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [0, 0];
  if (times > 1) out.push(`The interval it holds most often between two of its notes is ${common} step${common === 1 ? '' : 's'} (${f1((common * 1200) / t.size)} cents), ${times} times.`);
  // Scales elsewhere with exactly the same notes, or the same notes from another starting point.
  const cents = s.intervals.map((x) => Math.round(x.cents * 100));
  const twins: string[] = [];
  const modesOf: string[] = [];
  for (const o of d.scales) {
    if (o === s || o.degrees.length !== N) continue;
    const ot = d.tunings.find((x) => x.id === o.tuning)!;
    const oc = o.intervals.map((x) => Math.round(x.cents * 100));
    const label = `${o.name} in ${ot.name}`;
    if (oc.every((c, i) => c === cents[i])) twins.push(label);
    else if (o.tuning === s.tuning || ot.size % t.size === 0 || t.size % ot.size === 0) {
      const set = new Set(cents.map((c) => c % 120000));
      for (let r = 1; r < N; r++) {
        const rot = oc.map((c) => (((c - oc[r]) % 120000) + 120000) % 120000);
        if (rot.every((c) => set.has(c))) {
          modesOf.push(label);
          break;
        }
      }
    }
  }
  if (twins.length) out.push(`${list(twins)} ${twins.length === 1 ? 'has' : 'have'} exactly the same notes.`);
  if (modesOf.length) out.push(`It uses the same notes as ${list(modesOf.slice(0, 3))}, starting from a different note.`);
  const elsewhere = s.sameElsewhere.filter((x) => x.type === 'scale').length;
  if (elsewhere) {
    const where = s.sameElsewhere.filter((x) => x.type === 'scale').map((x) => d.tunings.find((y) => y.id === d.scales.find((z) => z.id === x.id)!.tuning)!.name);
    out.push(`The same ${s.sameElsewhere[0].reason === 'name' ? 'name or step pattern' : 'step pattern'} appears in ${list([...new Set(where)])}.`);
  }
  return out;
}

function chordObservations(d: Derived, c: DChord): string[] {
  const out: string[] = [];
  const total = d.tunings.length;
  out.push(`It matches ${c.matches.length} of the site's ${total} tunings with every note within ${c.tolerance} cents.`);
  const edoMatches = c.matches.filter((m) => m.tuning.endsWith('-edo')).map((m) => ({ m, n: Number(m.tuning.split('-')[0]) }));
  const smallest = [...edoMatches].sort((a, b) => a.n - b.n)[0];
  if (smallest) out.push(`The smallest EDO that plays it is ${smallest.n} EDO, with a worst error of ${f1(smallest.m.maxError)} cents.`);
  const under32 = edoMatches.filter((x) => x.n <= 31).sort((a, b) => a.m.maxError - b.m.maxError)[0];
  if (under32) out.push(`Among EDOs up to 31 notes, ${under32.n} EDO plays it most accurately (worst error ${f1(under32.m.maxError)} cents).`);
  const e12 = c.cents.map((x, i) => c.semitones[i] * 100 - x);
  const w12 = e12.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
  out.push(
    Math.abs(w12) <= c.tolerance
      ? `12-note equal tuning plays it with its worst note ${f1(Math.abs(w12))} cents off.`
      : `In 12-note equal tuning its worst note is ${f1(Math.abs(w12))} cents off, too far to count as a match.`,
  );
  const feat = FEATURED_EDOS.filter((n) => edoMatches.some((x) => x.n === n));
  out.push(feat.length ? `Of the featured EDOs, it fits in ${list(feat.map((n) => `${n}`))} EDO.` : `None of the featured EDOs plays it within ${c.tolerance} cents.`);
  out.push(`It spans ${f1(c.cents[c.cents.length - 1])} cents from its lowest to its highest note.`);
  const primes = Math.max(...c.ratios.map(primeLimit));
  out.push(`Its notes are ${list(c.ratios)} above the root, using primes up to ${primes}.`);
  if (c.scales.length) out.push(`It appears in ${c.scales.length} scale${c.scales.length === 1 ? '' : 's'} on this site.`);
  return out;
}

export function addObservations(d: Derived) {
  for (const t of d.tunings) t.observations = t.kind === 'edo' ? edoObservations(d, t) : otherTuningObservations(d, t);
  for (const s of d.scales) s.observations = scaleObservations(d, s);
  for (const c of d.chords) c.observations = chordObservations(d, c);
}

/** Observations that differ from every neighbour's (gate 2 counts these). */
export function distinctObservations(own: string[], neighbours: string[][]): string[] {
  return own.filter((o) => neighbours.every((n) => !n.includes(o)));
}

export { edoError };
