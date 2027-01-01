// The worker that makes simpler versions of what was made in the page (render/lod.js hands it a mesh as plain numbers; render/simpler.js does the
// work). A house takes it a tenth of a second, a dense sculpture a few: too long for the page itself, which has a picture to draw meanwhile.
//   in:  { id, V, stride, uv, colour, I, size }      out: { id, V, stride, I, levels: [{ I, error }], shade }  or  { id, failed }
import { simpler, weld } from './simpler.js';
import { MeshoptSimplifier } from '../../vendor/meshopt/simplifier.js';

// (welded first: a mesh made in code has three corners of its own to every triangle, and nothing could be drawn together)
export async function work(q) {
  await MeshoptSimplifier.ready; const w = weld(q), r = simpler(MeshoptSimplifier, w, { size: q.size, ways: q.ways });
  return { id: q.id, V: w.V, stride: w.stride, I: w.I, levels: r.levels.map(({ I, error }) => ({ I, error })), shade: r.shade && { I: r.shade.I, error: r.shade.error } };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let turn = Promise.resolve();
  self.onmessage = ({ data }) => { turn = turn.then(async () => { try { const r = await work(data); self.postMessage(r, [r.V.buffer]); } catch (e) { self.postMessage({ id: data.id, failed: String(e?.message || e) }); } }); };
  self.postMessage({ ready: true });
}
