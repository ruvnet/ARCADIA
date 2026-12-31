// Simpler from afar: a thing that covers forty pixels need not be drawn with sixty thousand triangles. Every mesh may have a few
// simpler versions of itself, each with an error in metres (how far its surface strays from the real one), and what is drawn is the
// simplest whose error, from where the camera stands, is smaller than a pixel. So nothing is to be seen of it, and nothing has to be set by hand.
//
//   the shelf's models   three versions come with the model, over the same corners (tools/lod/levels.mjs)
//   what is made here    a model built in the studio, a house, a plant: made in the page when it is first drawn, by the same rules
//                        (render/simpler.js), in a worker where there is one, else one small piece of work at a time
//   shadows              a version of its own, which asks only where a thing is, no coarser than half a grain of the shadow map
//
//   const L = createLod(E);      it hands the crowd (render/crowd.js) what it asks for: C.levels, C.pick, C.dark, C.thrift
//   L.of(geometry) -> [{ geometry, index, start, count, tris, error }, ...]      the finest first; L.wanted(geometry, material): and made, if there are none yet
//   L.give(geometry, versions)      made elsewhere (render/grove.js)
//   L.idle()       another world: what is still being made is not wanted any more
//   L.stats        { on, at: [things drawn at each level], saved: [triangles a frame saved at each level], shadows (saved there), making, made, ms }
// Switch: `lod` (../techniques.js). Off, everything is drawn as it was made.
import { THREE } from './lib.js';

// How large an error may be, in pixels of the picture; and how far beyond that a thing has to be before it changes, so that nothing goes to and fro between two
export const PIXELS = { minimal: 2.5, low: 2, medium: 1.4, high: 1, ultra: 0.7 }, STUBBORN = 0.18;
const DARK = 0.026;      // an error of two centimetres and a half, a grain of the finest shadow map, is not seen in a shadow
// The level for an error seen this large. errors: metres, finest first. was: the level it has now (-1: none yet). size: pixels a metre is, there
export function choose(errors, size, limit, was = -1) {
  let l = 0; while (l + 1 < errors.length && errors[l + 1] * size < limit) l++; if (was < 0 || l === was || was >= errors.length) return l;
  if (l > was) { let c = was; while (c + 1 <= l && errors[c + 1] * size < limit * (1 - STUBBORN)) c++; return c; }      // simpler only when it is well past
  return errors[was] * size < limit * (1 + STUBBORN) ? was : l;                                                           // finer only when it has to be
}

// What is worth making simpler here, and from which size on: a mesh of the page's own making, in one of the surfaces whose corners say all there is to know
const LEAST = 1500, MOST = 200000;
const FADE = 15, ORDER = [0.06, 0.56, 0.31, 0.81, 0.19, 0.69, 0.44, 0.94];      // how many pictures a change takes; and in which of them the new one is drawn

export function createLod(E) {
  const C = E.crowd, tech = E.tech, { mats } = E.three, vers = new WeakMap(), S = { on: false, at: [0, 0, 0, 0], saved: [0, 0, 0, 0], shadows: 0, making: 0, made: 0, ms: 0 }; let on = false, beat = 0, smooth = false, seeds = 0;
  const base = (g) => ({ geometry: g, index: g.index, start: g.drawRange.start, count: Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count), error: 0, tris: C.source(g).tris });
  const lesser = (g, l, dark) => ({ geometry: g, index: new THREE.BufferAttribute(l.I, 1), start: 0, count: l.I.length, error: l.error, tris: l.I.length / 3, dark: !!dark });
  const L = { stats: S, of(g) { let v = vers.get(g); if (!v) { v = [base(g)]; vers.set(g, v); for (const l of g.userData.lod || []) v.push(lesser(g, l)); if (g.userData.shade) v.push(lesser(g, g.userData.shade, true)); } return v; } };
  const scaleOf = (p) => { const m = p.now; return Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])) || 1; };

  // ---- what is made in the page
  const asked = new WeakSet(), wait = new Map(), kept = new Map(); let hand = null, seq = 0;      // (kept: what was made for a shape, by what the shape is: pressing Play makes every piece of the kit anew, number for number the same)
  // a mesh as one row of numbers a corner: place, normal, colour, and whatever else its surface wants to know
  const plain = (g) => {
    const at = g.attributes, names = ['position', 'normal', ...(at.color ? ['color'] : []), ...Object.keys(at).filter((k) => !['position', 'normal', 'color'].includes(k))], n = at.position.count; if (!at.normal || names.some((k) => at[k].isInterleavedBufferAttribute)) return null; const form = names.map((k) => [k, at[k].itemSize, at[k].array.constructor, at[k].normalized]), stride = form.reduce((a, [, s]) => a + s, 0), V = new Float32Array(n * stride); let o = 0;
    for (const [k, s] of form) { const a = at[k].array; for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) V[i * stride + o + c] = a[i * s + c]; o += s; } const f = Math.min(g.drawRange.count, g.index ? g.index.count : n);
    return { form, V, stride, uv: -1, colour: at.color ? 6 : -1, I: g.index ? Uint32Array.from(g.index.array.subarray(g.drawRange.start, g.drawRange.start + f)) : Uint32Array.from({ length: f }, (_, i) => i + g.drawRange.start) };
  };
  function done(r) {
    const q = wait.get(r.id); if (!q) return; wait.delete(r.id); S.making = wait.size; const { g, form } = q, name = g.userData.shape; if (r.failed) return; if (name && !kept.has(name)) { kept.set(name, r); if (kept.size > 60) kept.delete(kept.keys().next().value); } if (!(r.levels.length || r.shade) || q.gone) return; S.made++;
    const w = new THREE.BufferGeometry(), n = r.V.length / r.stride, fit = n > 65535 ? Uint32Array : Uint16Array; let o = 0; for (const [k, s, Kind, share] of form) { const a = new Kind(n * s); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) a[i * s + c] = r.V[i * r.stride + o + c]; w.setAttribute(k, new THREE.BufferAttribute(a, s, share)); o += s; }
    w.boundingBox = g.boundingBox; w.boundingSphere = g.boundingSphere; w.setIndex(new THREE.BufferAttribute(fit.from(r.I), 1)); const v = [base(w)]; for (const l of r.levels) v.push(lesser(w, { I: fit.from(l.I), error: l.error })); if (r.shade) v.push(lesser(w, { I: fit.from(r.shade.I), error: r.shade.error }, true)); vers.set(g, v);
    g.addEventListener('dispose', () => { for (const a of [...Object.values(w.attributes), ...v.map((l) => l.index)]) a.dispose?.(); }); if (on) C.renew(g);
  }
  // Leaves are a hundred small sheets that no edge joins: nothing about them can be made simpler this way (a grove knows another: render/grove.js)
  const fits = (g, mat) => mat && mat !== mats.leaf && mat !== mats.decal && !mat.transparent && !g.userData.lod && !Object.keys(g.morphAttributes).length;
  const ask = (g, mat) => {
    if (asked.has(g) || !fits(g, mat)) return; const n = C.source(g).tris; if (n < LEAST || n > MOST) return; asked.add(g); const m = plain(g); if (!m) return; const id = ++seq, q = { g, form: m.form, gone: false }, had = kept.get(g.userData.shape); if (had) { wait.set(id, q); queueMicrotask(() => done({ ...had, id })); return; } g.addEventListener('dispose', () => { q.gone = true; });
    if (!hand) { try { hand = new Worker(new URL('./simpler_work.js', import.meta.url), { type: 'module' }); hand.onmessage = ({ data }) => { if (data.id) done(data); }; hand.onerror = () => { hand = { none: true }; for (const [k] of wait) done({ id: k, failed: 'no worker' }); }; } catch { hand = { none: true }; } }      // (a page that may not start one draws everything as it was made)
    if (hand.none) return; wait.set(id, q); S.making = wait.size; const { form, ...rest } = m; hand.postMessage({ id, ...rest, ways: [[0.12, 0.4, true], [0.3, 1, true], [0.6, 2, true]] }, [m.V.buffer, m.I.buffer]);
  };
  L.idle = () => { hand?.terminate?.(); hand = null; wait.clear(); S.making = 0; };
  L.take = (g, r) => { const m = plain(g), id = ++seq; asked.add(g); wait.set(id, { g, form: m.form, gone: false }); done({ ...r, id }); };      // (for whoever makes them elsewhere: the tests)
  L.plain = plain;
  // versions that somebody else has made (render/grove.js): [{ geometry, error, also }], the finest first. also: it serves for shadows too, however near
  L.give = (g, list) => { const v = [base(g)]; for (const l of list) v.push({ ...base(l.geometry), error: l.error }); for (const l of list) if (l.also) v.push({ ...base(l.geometry), error: 0.005, dark: true }); vers.set(g, v); asked.add(g); };

  // ---- which one is drawn
  L.wanted = (g, mat) => { if (on) ask(g, mat); return L.of(g); };
  C.levels = (g, mat) => (on ? L.wanted(g, mat) : [base(g)]);
  // the version a thing is drawn with: in the picture by how far away its nearest point is, in a shadow map by how fine that map is
  const errs = new WeakMap(), list = (V) => { let e = errs.get(V); if (!e) errs.set(V, e = V.filter((l) => !l.dark).map((l) => l.error)); return e; };
  C.pick = (p, v, view, laid) => {
    const V = p.kin.levels, scale = scaleOf(p); if (v) { let best = 0; const most = Math.max(0.006, Math.min(DARK * 2, view.texel || 0.01)); for (let i = 1; i < V.length; i++) if (V[i].error * scale <= most && V[i].tris < V[best].tris) best = i; return best; }
    const k = p.k, d = Math.max(0.3, k.d - k.r), had = p.lv ?? -1, l = p.lv = choose(list(V), scale * view.px / d, PIXELS[E.tier] ?? 1, had); if (l !== had) { p.from = had; p.since = had < 0 ? -99 : beat; }      // (laid: it lies in a page, where a change means writing its triangles anew: once will do)
    // The change is dithered in time: for a quarter of a second it is drawn now as the one, now as the other, and more and more often as the
    // new one. The eye (and the picture's own smoothing) takes the middle. So nothing jumps, no surface needs a second shader with holes in it, and nothing is drawn twice
    const age = beat - p.since; return age < FADE && smooth && !laid ? (age + 1) / (FADE + 1) > ORDER[(beat + (p.seed ??= seeds++ * 3)) & 7] ? l : Math.min(p.from, V.length - 1) : l;
  };
  C.dark = (p) => { if (!on) return null; const V = L.of(p.geo), scale = scaleOf(p); let best = null; for (const l of V) if (l.error && l.error * scale <= DARK && (!best || l.tris < best.tris)) best = l; return best && C.source(best.geometry, best); };
  // A level that only one or two small things use is a draw more for a few triangles less: they are drawn with whoever stands nearer.
  C.thrift = (K, next) => { const V = K.levels, few = E.LOW ? 8000 : 12000; for (let l = next.length - 1; l > 0; l--) { const n = next[l]; if (!n.length) continue; let to = l - 1; while (to > 0 && !next[to].length) to--; if (!next[to].length) continue; if ((V[to].tris - V[l].tris) * n.length < few && !V[to].dark) { next[to].push(...n); n.length = 0; } } };
  L.update = () => { beat++; smooth = E.tier !== 'minimal' && E.tier !== 'low'; const now = !!tech.on('lod') && C.stats.on; if (now !== on) { on = S.on = now; C.epoch++; } if (beat % 20 === 0) L.count(); };
  L.count = () => {
    const twice = E.tier === 'minimal' || E.tier === 'low' ? 1 : 2; S.at = [0, 0, 0, 0]; S.saved = [0, 0, 0, 0]; S.shadows = 0; if (!on) return S;
    for (const K of C.kins) K.at.forEach((at, v) => at?.forEach((l, i) => { if (!l?.n) return; const less = (K.levels[0].tris - l.lv.tris) * l.n; if (v) S.shadows += less; else { S.at[Math.min(3, i)] += l.n; S.saved[Math.min(3, i)] += less * twice; } })); return S;
  };
  return L;
}
