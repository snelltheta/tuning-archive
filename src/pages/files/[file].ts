// .scl and .tun downloads for every tuning and scale.
import type { APIRoute } from 'astro';
import { tunings, scales } from '../../lib/data';
import { writeScl, writeTun } from '../../music/files';
import type { TuningRecord } from '../../music/tuning';
import records from '../../../data/derived/records.json';
import { fileName } from '../../lib/pages';

const rec = (id: string) => (records as unknown as TuningRecord[]).find((t) => t.id === id)!;

export function getStaticPaths() {
  const out: { params: { file: string } }[] = [];
  for (const id of [...tunings.map((t) => t.id), ...scales.map((s) => s.id)]) {
    for (const ext of ['scl', 'tun']) out.push({ params: { file: `${fileName(id)}.${ext}` } });
  }
  return out;
}

export const GET: APIRoute = ({ params }) => {
  const file = params.file!;
  const ext = file.slice(-3);
  const base = file.slice(0, -4);
  const s = scales.find((x) => fileName(x.id) === base);
  let body: string;
  if (s) {
    const t = rec(s.tuning);
    const name = `${s.name} in ${t.name}`;
    body = ext === 'scl' ? writeScl(t, { name: base, description: `${name} (tuningarchive.com)`, degrees: s.degrees }) : writeTun(t, { name, degrees: s.degrees });
  } else {
    const t = rec(base);
    body = ext === 'scl' ? writeScl(t, { name: base }) : writeTun(t);
  }
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
