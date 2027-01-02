// Trees from afar, taken beforehand: what stands in a world from its first picture on, while the trees themselves are still growing (render/grown.js). They are the
// pictures a tree takes of itself (picture.js: eight sides; colour, cover, facing, sky), one for each shape the Plants shelf and a belt can ask for and one
// for every other species and season. A tree of another seed or age is lent the one most like it, drawn out to its own height and width.
//
//   const P = await afar(doc)      -> what picture() gives, and `exact`: whether it is this very tree. null where there is none, or no page to read it with
//   afar.ahead()                   // the ones most worlds need are fetched now
// Files 0 to 2: the first shape of what a belt and the shelf are made of; the other species and seasons; and the second shapes, which only a larger machine asks for.
// File 5: what grows in hot countries (engine/lands).
// Files 3 and 4: the sixteen trees of EZ-Tree in their own season, and some of them in another. (They are fetched only where such a tree stands.)
//
// The files in assets/trees/ and afar_list.js are written by tools/tree_afar.mjs: run it again when a species, a leaf sheet or the way trees grow has changed
// (tests/trees.test.mjs says when they no longer agree).
import { whole, SPECIES } from './species.js';
import { clock } from './shape.js';
import { VIEWS } from './picture.js';
import { AFAR, SIDE } from './afar_list.js';
import { EZ_PRESETS } from './ezpresets.js';
import { repairEz } from './ez.js';
import { ezSize } from './kinds.js';
import { patient } from '../net.js';

const FILES = ['assets/trees/afar0.webp', 'assets/trees/afar1.webp', 'assets/trees/afar2.webp', 'assets/trees/afar3.webp', 'assets/trees/afar4.webp', 'assets/trees/afar5.webp'], sheets = [], open = new Map();
// Where the parts of a picture lie on its strip, at each size: colour and cover whole, and the facing (two numbers), the sky and what is leaf at half their size
export const TALL = SIDE * 3 + SIDE * 1.5 * (0.5 + 0.25 + 0.125);
export const lay = (l) => { const w = (VIEWS * SIDE) >> l, h = SIDE >> l, u = w / 2, v = h / 2; let y = 0; for (let i = 0; i < l; i++) y += (SIDE >> i) * (i ? 1.5 : 3); return l ? { w, h, colour: [0, y], cover: [w, y], rest: [[0, y + h], [u, y + h], [w, y + h], [w + u, y + h]] } : { w, h, colour: [0, 0], cover: [0, h], rest: [[0, 2 * h], [u, 2 * h], [0, 2 * h + v], [u, 2 * h + v]] }; };

const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const read = (i) => (sheets[i] ||= (async () => {
  const f = await patient(FILES[i], { what: 'trees from afar' }), b = await createImageBitmap(f, plain).catch(() => createImageBitmap(f)), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close?.(); return g.getImageData(0, 0, c.width, c.height);
})().catch((e) => { console.warn(String(e?.message || e)); return null; }));

function unpack(q, im) {
  const levels = [], W = im.width, D = im.data, y0 = q.at * TALL; for (let l = 0; l < 4; l++) {
    const { w, h, colour, cover, rest } = lay(l), d = new Uint8Array(w * h * 2 * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y * w + x) * 4, a = ((y0 + colour[1] + y) * W + colour[0] + x) * 4; d[p] = D[a]; d[p + 1] = D[a + 1]; d[p + 2] = D[a + 2]; d[p + 3] = D[((y0 + cover[1] + y) * W + cover[0] + x) * 4 + 1];
      const s = p + w * h * 4, u = Math.max(0, (x - 0.5) / 2), v = Math.max(0, (y - 0.5) / 2), i = Math.floor(u), j = Math.floor(v), i2 = Math.min(w / 2 - 1, i + 1), j2 = Math.min(h / 2 - 1, j + 1), fu = u - i, fv = v - j; for (let k = 0; k < 4; k++) { const [ox, oy] = rest[k], at = (m, n) => D[((y0 + oy + n) * W + ox + m) * 4 + 1]; d[s + k] = (at(i, j) * (1 - fu) + at(i2, j) * fu) * (1 - fv) + (at(i, j2) * (1 - fu) + at(i2, j2) * fu) * fv + 0.5; } }
    levels.push({ w, h: h * 2, data: d }); }
  return { levels, views: VIEWS, wide: q.wide, low: q.low, tall: q.tall, size: SIDE, cut: q.cut, veil: !!q.veil, wrap: false, mean: q.mean };
}
// the tree a picture is of: in the list one of EZ-Tree's is kept by its name
const docs = new Map(); export const docOf = (q) => { if (!q.doc.preset) return q.doc; let d = docs.get(q); if (!d) { const { preset, season } = q.doc, P = EZ_PRESETS[preset]; docs.set(q, d = { species: P.species, seed: P.seed, age: 100, season, ez: repairEz(P.ez).ez }); } return d; };
const sizeOf = (d) => { const S = d.ez ? ezSize(d, SPECIES[d.species]) : SPECIES[d.species], C = clock(d.age); return [S.tall * d.height * C.high, (S.wide || S.tall * 0.3) * d.spread * C.wide]; }, same = (d) => JSON.stringify(whole({ ...d, size: 1 }));
// the one most like it: of its species, in its season if there is one, of an age as near as may be
// (where its limbs are EZ-Tree's: of those the one nearest to it in height and width)
const pickEz = (d) => { let best = null, far = 1e9; const own = JSON.stringify(d.ez), [t, w] = sizeOf(whole(d)); for (const q of AFAR) { if (!q.doc.preset) continue; const e = docOf(q), [t0, w0] = sizeOf(whole(e)), k = (e.species === d.species ? 0 : 100) + (e.season === d.season ? 0 : 10) + (JSON.stringify(e.ez) === own ? 0 : 1 + Math.abs(Math.log(t / t0)) + Math.abs(Math.log(w / w0))) + (e.seed === d.seed ? 0 : 0.1); if (k < far) { far = k; best = q; } } return best; };
export const pickOf = (d) => { if (d.ez) return pickEz(d); let best = null, far = 1e9; for (const q of AFAR) { if (q.doc.preset || q.doc.species !== d.species) continue; const k = (q.doc.season === d.season ? 0 : 1000) + Math.abs(q.doc.age - d.age) + (q.doc.seed === d.seed ? 0 : 0.5); if (k < far) { far = k; best = q; } } return best; };
export async function afar(doc) {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return null; const d = whole({ ...doc, size: 1 }), q = pickOf(d); if (!q) return null; const im = await read(q.file); if (!im) return null; let P = open.get(q); if (!P) open.set(q, P = unpack(q, im));
  const own = same(d), told = same(docOf(q)); if (own === told) return { ...P, exact: true }; const [t, w] = sizeOf(d), [t0, w0] = sizeOf(whole(docOf(q))); return { ...P, wide: P.wide * w / w0, tall: P.tall * t / t0, low: P.low * t / t0, exact: false };
}
afar.ahead = () => { if (typeof document !== 'undefined' && typeof createImageBitmap !== 'undefined') read(0); };
