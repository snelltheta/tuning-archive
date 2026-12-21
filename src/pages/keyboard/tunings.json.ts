// Compact data for the keyboard tool's and compare tool's tuning pickers.
import { tunings, kbTuning } from '../../lib/data';
export function GET() {
  return new Response(
    JSON.stringify(tunings.map((t) => ({ ...kbTuning(t), url: t.url, harmonics: t.harmonics, fifth: t.fifth, third: t.third }))),
    { headers: { 'content-type': 'application/json' } },
  );
}
