// Compute everything a page shows that isn't typed into data/: steps, errors, MOS,
// containment, chord matches, similar tunings and links.
import type { RawData, ScaleRecord } from './load';
import type { Derived, DTuning, DScale, DChord, Family } from '../src/lib/types';
import { type TuningRecord, stepCents, periodCents, rootHz, stepFreq, isEqual, MIDDLE_C_12 } from '../src/music/tuning';
import { nearestRatio, ratioCents, closest12, parseRatio, gcd } from '../src/music/ratio';
import { hexLayout, edoNoteNames, edoError } from '../src/music/edo';
import { chainDegrees, mosFromGenerator, mosSignature, modeIndex, isInside, rotate, stepPattern, modeName, findGenerator } from '../src/music/scales';
import { matchChord, chordRootsInScale } from '../src/music/chords';

export const FEATURED_EDOS = [12, 17, 19, 22, 24, 31, 41, 53];
const NEAREST_SHOWN = 15; // cents

export function familyOf(t: TuningRecord): Family {
  switch (t.kind) {
    case 'edo':
      return 'edo';
    case 'ji':
      return 'just-intonation';
    case 'temperament':
      return 'historical';
    default:
      return 'world';
  }
}

export function tuningUrl(t: TuningRecord): string {
  if (t.kind === 'edo') return `/edo/${t.divisions}/`;
  return `/${familyOf(t)}/${t.id}/`;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Best step (from the root) for a ratio, in any tuning. */
function bestStepFor(cents: number[], period: number, ratio: string) {
  const target = ratioCents(ratio);
  const N = cents.length;
  let best = { step: 0, cents: 0, error: Infinity };
  for (let j = 0; j <= 2 * N; j++) {
    const c = Math.floor(j / N) * period + cents[j % N];
    const e = c - target;
    if (Math.abs(e) < Math.abs(best.error)) best = { step: j, cents: c, error: e };
  }
  // report octave-reduced cents
  return { step: best.step % N, cents: r2(best.cents % period), error: r2(best.error) };
}

function normName(s: string) {
  return s
    .toLowerCase()
    .replace(/^maqam |^dastgah /, '')
    .replace(/\s*\(.*\)$/, '')
    .trim();
}

/** Expand MOS generator specs into scale records, merging with named scales they are modes of. */
export function expandScales(raw: RawData): ScaleRecord[] {
  const scales: ScaleRecord[] = raw.scales.map((s) => ({ ...s, aka: [...(s.aka ?? [])] }));
  const tuning = (id: string) => raw.tunings.find((t) => t.id === id)!;
  for (const spec of raw.mos) {
    const n = tuning(spec.tuning).divisions!;
    for (const m of mosFromGenerator(n, spec.steps, spec.sizes)) {
      if (m.size >= n - 1) continue; // the whole tuning minus one note is not worth a page
      if (spec.sizes && !spec.sizes.includes(m.size)) continue; // only the sizes people use
      const label = `${spec.name}[${m.size}]`;
      const named = scales.find((s) => s.tuning === spec.tuning && modeIndex(s.degrees, m.degrees, n) >= 0);
      if (named) {
        for (const a of [label, m.signature]) if (a !== named.name && !named.aka!.includes(a)) named.aka!.push(a);
        continue;
      }
      // Show the MOS in the mode (chain start) that holds the most of this tuning's named
      // scales, so containment reads naturally (Meantone[12] holds Major); ties keep 0..N-1.
      let best = { from: 0, degrees: m.degrees, score: -1 };
      for (let from = 0; from >= -(m.size - 1); from--) {
        const degrees = chainDegrees(n, spec.steps, from, from + m.size - 1);
        const set = new Set(degrees);
        const score = scales.filter((o) => o.tuning === spec.tuning && o.degrees.length < m.size && o.degrees.every((x) => set.has(x))).length;
        if (score > best.score) best = { from, degrees, score };
      }
      scales.push({
        id: `${spec.tuning}/${slugify(spec.name)}-${m.size}`,
        tuning: spec.tuning,
        name: label,
        aka: [m.signature],
        degrees: best.degrees,
        generator: { steps: spec.steps, from: best.from, to: best.from + m.size - 1 },
        sources: [{ name: 'Xenharmonic Wiki: MOS scale', url: 'https://en.xen.wiki/w/MOS_scale' }],
      });
    }
  }
  return scales;
}

export function derive(raw: RawData): Derived {
  const byId = new Map(raw.tunings.map((t) => [t.id, t]));
  const scalesRaw = expandScales(raw);

  // ---------- tunings ----------
  const tunings: DTuning[] = raw.tunings.map((t) => {
    const cents = stepCents(t);
    const period = periodCents(t);
    const N = cents.length;
    const n = t.divisions;
    const names: (string | null)[] =
      t.noteNames ?? (t.kind === 'edo' ? edoNoteNames(n!) ?? cents.map(() => null) : cents.map(() => null));
    const exact = t.ratios?.map((r) => {
      const q = parseRatio(r);
      return `${q.n}/${q.d}`;
    });
    const steps = cents.map((c, i) => {
      const near = nearestRatio(c);
      return {
        i,
        cents: r2(c),
        name: names[i],
        freq: r2(stepFreq(t, i)),
        ratio: exact ? exact[i] : null,
        nearest: Math.abs(near.error) <= NEAREST_SHOWN ? { ratio: near.ratio, error: r2(near.error) } : null,
      };
    });
    const fifth = bestStepFor(cents, period, '3/2');
    const third = bestStepFor(cents, period, '5/4');
    const harmonics = [3, 5, 7, 11, 13].map((h) => ({
      h,
      error: n ? r2(edoError(n, `${h}/1`)) : bestStepFor(cents, period, `${h}/${2 ** Math.floor(Math.log2(h))}`).error,
    }));
    let keyboard: DTuning['keyboard'];
    if (t.kind === 'edo') {
      const L = hexLayout(n!);
      keyboard = { type: 'hex', right: L.right, upRight: L.upRight, upLeft: L.upLeft, fallback: L.fallback };
    } else keyboard = N === 12 ? { type: 'piano' } : { type: 'steps' };

    const mos: DTuning['mos'] = [];
    if (n) {
      for (let g = 1; g <= Math.floor(n / 2); g++) {
        if (gcd(g, n) !== 1) continue;
        const list = mosFromGenerator(n, g).filter((m) => m.size < n - 1);
        if (list.length) mos.push({ generator: g, cents: r2((g * 1200) / n), scales: list.map((m) => ({ size: m.size, signature: m.signature })) });
      }
    }
    const family = familyOf(t);
    return {
      id: t.id,
      kind: t.kind,
      family,
      url: tuningUrl(t),
      name: t.name,
      shortName: t.name.replace(/ \(one documented example\)$/, ''),
      aka: t.aka ?? [],
      summary: t.summary ?? (n ? `${n} EDO divides the octave into ${n} equal steps of ${r2(1200 / n)} cents each.` : ''),
      size: N,
      periodCents: r2(period),
      periodRatio: t.period.ratio,
      rootHz: r2(rootHz(t)),
      rootName: t.rootName ?? names[0] ?? 'C',
      cents: cents.map((c) => Math.round(c * 1e4) / 1e4),
      steps,
      fifth,
      third,
      harmonics,
      keyboard,
      prev: n && byId.has(`${n - 1}-edo`) ? `${n - 1}-edo` : null,
      next: n && byId.has(`${n + 1}-edo`) ? `${n + 1}-edo` : null,
      similar: [],
      mos,
      chords: [],
      scales: [],
      notation: (n !== undefined && FEATURED_EDOS.includes(n)) || (t.kind !== 'edo' && N === 12),
      sources: t.sources,
      unverified: t.status === 'unverified',
      related: t.related ?? [],
      alsoIn: t.id === '7-edo' ? ['world'] : [],
      observations: [],
    };
  });
  const dt = new Map(tunings.map((t) => [t.id, t]));

  // similar: five closest by fifth and major-third error
  for (const t of tunings) {
    t.similar = tunings
      .filter((o) => o.id !== t.id)
      .map((o) => ({ id: o.id, distance: r2(Math.hypot(o.fifth.error - t.fifth.error, o.third.error - t.third.error)) }))
      .sort((a, b) => a.distance - b.distance || dt.get(a.id)!.size - dt.get(b.id)!.size)
      .slice(0, 5);
  }

  // chords in each tuning
  for (const t of tunings) {
    const rec = byId.get(t.id)!;
    for (const c of raw.chords) {
      const m = matchChord(c.ratios, c.tolerance_cents, t.cents, periodCents(rec), isEqual(rec));
      if (m) {
        t.chords.push({
          id: c.id,
          root: m.root,
          steps: m.steps,
          errors: m.errors.map(r2),
          maxError: r2(m.maxError),
          freqs: m.steps.map((s) => r2(stepFreq(rec, s))),
        });
      }
    }
    t.chords.sort((a, b) => a.maxError - b.maxError);
  }

  // ---------- scales ----------
  const scales: DScale[] = scalesRaw.map((s) => {
    const rec = byId.get(s.tuning)!;
    const t = dt.get(s.tuning)!;
    const n = t.size;
    const sig = mosSignature(s.degrees, n);
    const gen = s.generator ?? findGenerator(s.degrees, n, raw.mos.filter((m) => m.tuning === s.tuning).map((m) => m.steps));
    const slug = s.id.slice(s.tuning.length + 1);
    return {
      id: s.id,
      slug,
      tuning: s.tuning,
      url: `${t.url}${slug}/`,
      name: s.name,
      aka: s.aka ?? [],
      degrees: s.degrees,
      pattern: stepPattern(s.degrees, n),
      signature: sig,
      generator: gen,
      isMosPage: !raw.scales.some((r) => r.id === s.id),
      approximates: s.approximates ?? null,
      intervals: s.degrees.map((d, i) => {
        const c = t.cents[d];
        const near = nearestRatio(c);
        return {
          degree: i + 1,
          step: d,
          name: t.steps[d].name,
          cents: r2(c),
          freq: r2(stepFreq(rec, d)),
          nearest: Math.abs(near.error) <= NEAREST_SHOWN ? { ratio: near.ratio, error: r2(near.error) } : null,
          closest12: (() => {
            const x = closest12(c);
            return { name: x.name, semitones: x.semitones, error: r2(x.error) };
          })(),
        };
      }),
      parents: [],
      children: [],
      primaryParent: null,
      modes: s.degrees.map((_, i) => {
        const degrees = rotate(s.degrees, n, i);
        // play the mode from its own starting note
        return { index: i, degrees, name: modeName(degrees, n), freqs: degrees.map((d) => r2(stepFreq(rec, d + s.degrees[i]))) };
      }),
      chords: [],
      sameElsewhere: [],
      related: s.related ?? [],
      sources: s.sources ?? t.sources,
      unverified: s.status === 'unverified' || (s.approximates ? dt.get(s.approximates)?.unverified ?? false : false),
      observations: [],
    };
  });

  // containment
  for (const a of scales) {
    for (const b of scales) {
      if (a.tuning === b.tuning && isInside(a.degrees, b.degrees)) {
        // direct parent: nothing strictly between
        const between = scales.some(
          (c) => c.tuning === a.tuning && c.id !== a.id && c.id !== b.id && isInside(a.degrees, c.degrees) && isInside(c.degrees, b.degrees),
        );
        if (!between) {
          a.parents.push(b.id);
          b.children.push(a.id);
        }
      }
    }
  }
  const sById = new Map(scales.map((s) => [s.id, s]));
  for (const s of scales) {
    const ps = s.parents.map((p) => sById.get(p)!).sort((x, y) => x.degrees.length - y.degrees.length || x.name.localeCompare(y.name));
    s.primaryParent = ps[0]?.id ?? null;
  }

  // chords in scales
  for (const s of scales) {
    const t = dt.get(s.tuning)!;
    for (const m of t.chords) {
      const roots = chordRootsInScale(m.steps, s.degrees, t.size);
      if (roots.length) s.chords.push({ id: m.id, roots, steps: m.steps.map((x) => x - m.steps[0]) });
    }
  }

  // same scale elsewhere: same MOS pattern, or same name, in other tunings
  const featuredOrder = (id: string) => {
    const t = dt.get(id)!;
    const i = FEATURED_EDOS.indexOf(t.size);
    return t.kind === 'edo' ? (i >= 0 ? i : 50) : 100;
  };
  for (const s of scales) {
    const out: DScale['sameElsewhere'] = [];
    for (const o of scales) {
      if (o.tuning === s.tuning) continue;
      if (normName(o.name) === normName(s.name)) out.push({ id: o.id, type: 'scale', reason: 'name' });
      else if (s.signature && o.signature === s.signature) out.push({ id: o.id, type: 'scale', reason: 'pattern' });
    }
    for (const t of tunings) {
      if (t.kind === 'edo') continue;
      if (normName(t.name) === normName(s.name) || (s.approximates && s.approximates === t.id)) out.push({ id: t.id, type: 'tuning', reason: 'name' });
    }
    out.sort((a, b) => (a.reason === b.reason ? 0 : a.reason === 'name' ? -1 : 1) || featuredOrder(a.type === 'scale' ? sById.get(a.id)!.tuning : a.id) - featuredOrder(b.type === 'scale' ? sById.get(b.id)!.tuning : b.id));
    s.sameElsewhere = out;
  }

  // tuning -> scales
  for (const s of scales) dt.get(s.tuning)!.scales.push(s.id);

  // ---------- chords ----------
  const chords: DChord[] = raw.chords.map((c) => {
    const cents = c.ratios.map((r) => r2(ratioCents(r)));
    const matches = tunings
      .flatMap((t) => {
        const m = t.chords.find((x) => x.id === c.id);
        return m ? [{ ...m, tuning: t.id }] : [];
      })
      .sort((a, b) => a.maxError - b.maxError || dt.get(a.tuning)!.size - dt.get(b.tuning)!.size);
    return {
      id: c.id,
      url: `/chords/${c.id}/`,
      name: c.name,
      aka: c.aka ?? [],
      summary: c.summary ?? '',
      ratios: c.ratios,
      cents,
      semitones: c.semitones,
      tolerance: c.tolerance_cents,
      justFreqs: cents.map((x) => r2(MIDDLE_C_12 * Math.pow(2, x / 1200))),
      twelveFreqs: c.semitones.map((s) => r2(MIDDLE_C_12 * Math.pow(2, s / 12))),
      matches,
      scales: scales.flatMap((s) => {
        const m = s.chords.find((x) => x.id === c.id);
        return m ? [{ id: s.id, roots: m.roots }] : [];
      }),
      sources: c.sources ?? [],
      unverified: c.status === 'unverified',
      observations: [],
    };
  });

  return { tunings, scales, chords };
}
