// Compact data for the keyboard tool's tuning picker.
import { tunings, kbTuning } from '../../lib/data';
export function GET() {
  return new Response(JSON.stringify(tunings.map((t) => ({ ...kbTuning(t), url: t.url }))), { headers: { 'content-type': 'application/json' } });
}
