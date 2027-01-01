// Somebody brought in as a file is worked on here, away from the page, so that the page stays quick: the reading, the thinning, the joints, the bones and the pictures (engine/figure/bring.js).
// Where a page may not start a worker, studio/bring.js calls serve() itself: the same work, with the page standing still for a few seconds.
//   in:  { what: 'bring', bytes, o: { height, name, from } } | { what: 'take', lods, recipe } | { what: 'joints', joints }
//   out: { say: [share, text] } ... then { done: what bring() gives, without its surfaces } or, after 'joints', { done: { info, lods, recipe } }
import { bring, refit, measured, surfacesOf } from '../engine/figure/bring.js';

const board = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })), bytesOf = async (c, q) => new Uint8Array(await (c.convertToBlob ? await c.convertToBlob({ type: 'image/jpeg', quality: q }) : await new Promise((r) => c.toBlob(r, 'image/jpeg', q))).arrayBuffer());
const open = (bytes, type) => createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
export const codec = {
  size: async (bytes, type) => { const im = await open(bytes, type), s = Math.max(im.width, im.height); im.close(); return s; },
  decode: async (bytes, type, s) => { const im = await open(bytes, type), c = board(s, s), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.drawImage(im, 0, 0, s, s); im.close(); return { w: s, h: s, data: g.getImageData(0, 0, s, s).data }; },
  encode: async (im, q) => { const c = board(im.w, im.h); c.getContext('2d').putImageData(new ImageData(im.data, im.w, im.h), 0, 0); return bytesOf(c, q); },
};
let kept = null;
export async function serve(d, post) {
  try {
    if (d.what === 'bring') { const R = await bring(d.bytes, { ...d.o, codec, say: (k, text) => post({ say: [k, text] }) }); if (!R.ok) return post({ done: R }); kept = { surfaces: R.surfaces, recipe: R.recipe }; const { surfaces, ...rest } = R; void surfaces; return post({ done: rest }); }
    if (d.what === 'take') { kept = { surfaces: surfacesOf(d.lods), recipe: d.recipe }; return post({ done: { ok: true } }); }
    if (d.what === 'joints') { if (!kept) return post({ done: { ok: false, why: 'There is nobody here to move the joints of.' } }); const recipe = measured(kept.recipe, d.joints), R = refit(kept.surfaces, recipe); kept.recipe = recipe; return post({ done: { ok: true, ...R, recipe } }); }
  } catch (err) { post({ done: { ok: false, why: 'Something went wrong with this file: ' + String(err?.message || err).slice(0, 200) } }); }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (ev) => serve(ev.data, (m) => self.postMessage(m));
