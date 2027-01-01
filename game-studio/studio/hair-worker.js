// Hair from a model is worked out here, away from the page (engine/figure/mane_make.js). Where a page may not start a worker, studio/mane.js calls serve() itself: the same work, with the page standing still for a while.
//   in:  { what: 'bring', bytes, o: { name, turn, dyes } } | { what: 'sample', o } | { what: 'strands', as: 'abc' | 'obj', name }
//   out: { say: [share, text] } ... then { done: { ok, mane, hair, about } } or, after 'strands', { done: { ok, data } }
import { readGlb } from '../engine/figure/glb.js';
import { maneFrom, sampleHead, abc, obj } from '../engine/figure/mane_make.js';
import { codec } from './bring-worker.js';

let kept = null;
export async function serve(d, post) {
  try {
    if (d.what === 'strands') { if (!kept) return post({ done: { ok: false, why: 'The strands are gone. Bring the model again to save them.' } }); return post({ done: { ok: true, data: d.as === 'abc' ? await abc(kept, d.name) : await obj(kept, d.name) } }); }
    const say = (k, text) => post({ say: [k, text] }); let G, image; kept = null;
    if (d.what === 'sample') ({ G, image } = sampleHead()); else { say(0.02, 'Reading the file'); G = await readGlb(d.bytes); if (!G.ok) return post({ done: G }); image = []; for (const m of G.mats) { const p = m.albedo; image.push(p ? await codec.decode(p.bytes, p.type, Math.min(1024, await codec.size(p.bytes, p.type))) : null); } if (image.length === 1) [image] = image; }
    const R = await maneFrom({ G, image }, { ...d.o, say }); if (!R.ok) return post({ done: R }); kept = R.strands; const { strands, ...rest } = R; void strands; post({ done: rest });
  } catch (err) { console.warn(err); post({ done: { ok: false, why: 'Something went wrong with this file: ' + String(err?.message || err).slice(0, 200) } }); }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (ev) => serve(ev.data, (m) => self.postMessage(m));
