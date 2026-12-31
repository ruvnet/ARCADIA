// People who came from a generator or a sculptor as one surface with pictures of its own, and were given Arcadia's skeleton by
// tools/people/rig.py. They stand on the same bones as everybody else (rig.js), so every clip (anim.js) and every filmed move
// (moves.js) works on them as it is. What differs is only what is drawn: body.js asks here for the surface and its pictures.
//
//   E.people.know(manifest.people)      { id: { label, height, dir, bones, scale, bind, lods, textures } }
//                                        (own in place of dir, lods and textures: own(fineness, small) -> { lod: { P, N, U, J, W, I }, pics: { albedo, normal, orm } as bytes })
//   E.people.rig(id)                    a skeleton as makeRig gives one, with this person's own lengths
//   E.people.dye(id, [r, g, b])          their clothes in another colour
//   E.people.inverses(id)               how each bone stood when the surface was made, undone
//   E.people.wear(id) -> { geometry, tex }      fetched once, shared by all who look alike
//   E.people.worn(id, 1), (id, -1)      somebody wears it from now on, or no longer (body.js)      E.people.trim()      those whom nobody wears are let go of: a phone has room for some ten of them (scene.js tidy)
//   (own() may also give its pictures ready: { lod, tex: { albedo, normal, orm }, release() } - they are then somebody else's to throw away - and lod.C: for each corner the point it turns about, figure/lifelike.js)
import { THREE } from '../render/lib.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { patient } from '../net.js';
import { fromShipped } from './own.js';
import { toLinear } from '../render/geometry.js';
import { clothColor } from './cloth.js';

// one version of the surface, out of its packed streams (tools/people/pack.mjs)
export function unpack(L, text) {
  const bin = atob(text.trim()), all = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) all[i] = bin.charCodeAt(i);
  const n = L.vertices, get = (k, count) => { const [at, len, stride] = L.streams[k], out = new Uint8Array(count * stride); if (k === 'idx') MeshoptDecoder.decodeIndexBuffer(out, count, stride, all.subarray(at, at + len)); else MeshoptDecoder.decodeVertexBuffer(out, count, stride, all.subarray(at, at + len)); return out; };
  const p = new Uint16Array(get('pos', n).buffer), q = new Int8Array(get('nrm', n).buffer), u = new Uint16Array(get('uv', n).buffer), jw = get('jw', n), I = new Uint32Array(get('idx', L.triangles * 3).buffer);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) P[i * 3 + k] = L.lo[k] + p[i * 4 + k] / 65535 * L.span;
    let x = q[i * 4] / 127, y = q[i * 4 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } const l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    U[i * 2] = u[i * 2] / 65535; U[i * 2 + 1] = u[i * 2 + 1] / 65535; for (let k = 0; k < 4; k++) { J[i * 4 + k] = jw[i * 8 + k]; W[i * 4 + k] = jw[i * 8 + 4 + k] / 255; }
  }
  return { P, N, U, J, W, I };
}

export function createPeople(E, o = {}) {
  const base = o.base || '', wait = o.patience, known = new Map(), rigs = new Map(), invs = new Map(), worn = new Map(), users = new Map(); let coming = 0;
  const letGo = (id) => { worn.get(id)?.then((w) => { w.geometry.dispose(); if (w.release) w.release(); else for (const t of Object.values(w.tex)) { t?.dispose?.(); t?.image?.close?.(); } }).catch(() => {}); for (const v of simpler.get(id) || []) v.geometry?.dispose(); worn.delete(id); simpler.delete(id); };
  const picture = async (url, srgb) => {
    return o.texture(await createImageBitmap(await patient(base + url, { wait, name: url }), { colorSpaceConversion: 'none' }), srgb); };
  // one version of somebody's surface, ready to be drawn: of what is unpacked already, or fetched and unpacked first
  function shaped(s, d) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(s.U, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(s.J instanceof Uint16Array ? s.J : Uint16Array.from(s.J), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(s.W, 4)); if (s.C) g.setAttribute('centre', new THREE.BufferAttribute(s.C, 3)); if (s.H) g.setAttribute('strand', new THREE.BufferAttribute(s.H, 1)); g.setIndex(new THREE.BufferAttribute(s.I, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, d.height / 2, 0), d.height * 0.85); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.3, -1.2), new THREE.Vector3(1.2, d.height * 1.5, 1.2));      // (room for a kick)
    return g;
  }
  const surface = async (d, L) => { await MeshoptDecoder.ready; return shaped(unpack(L, await (await patient(base + d.dir + L.file, { wait, name: L.file })).text()), d); };
  // the furthest versions are drawn over the corners of another one, and their files say only which three make a triangle
  const triples = async (d, L) => { await MeshoptDecoder.ready; const bin = atob((await (await patient(base + d.dir + L.file, { wait, name: L.file })).text()).trim()), all = Uint8Array.from(bin, (c) => c.charCodeAt(0)), [at, len] = L.streams.idx, out = new Uint32Array(L.triangles * 3); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(out.buffer), out.length, 4, all.subarray(at, at + len)); return new THREE.BufferAttribute(L.vertices > 65535 ? out : Uint16Array.from(out), 1); };
  const finest = (d) => Math.min(d.lods.length - 1, E.SOFT ? 2 : E.LOW ? 1 : 0), simpler = new Map();
  async function fetchWear(id) {
    const d = known.get(id); if (!d) throw new Error(`nobody called "${id}"`);
    if (d.own) { const w = await d.own(E.SOFT ? 2 : E.LOW ? 1 : 0, E.SOFT || E.LOW); if (w.tex) return { geometry: shaped(w.lod, d), tex: w.tex, triangles: w.lod.I.length / 3, release: w.release || (() => {}) }; const pic = async (b, srgb) => o.texture(await createImageBitmap(new Blob([b], { type: b[0] === 0x89 ? 'image/png' : b[0] === 0x52 ? 'image/webp' : 'image/jpeg' }), { colorSpaceConversion: 'none' }), srgb); return { geometry: shaped(w.lod, d), tex: { albedo: await pic(w.pics.albedo, true), normal: E.SOFT ? null : await pic(w.pics.normal, false), orm: E.SOFT ? null : await pic(w.pics.orm, false) }, triangles: w.lod.I.length / 3 }; }      // (somebody the studio's user brought: figure/own.js)
    const L = d.lods[finest(d)], T = (E.SOFT || E.LOW) && d.small ? d.small : d.textures, [geometry, albedo, normal, orm] = await Promise.all([surface(d, L), picture(d.dir + T.albedo, true), E.SOFT ? null : picture(d.dir + T.normal, false), E.SOFT ? null : picture(d.dir + T.orm, false)]);
    return { geometry, tex: { albedo, normal, orm }, triangles: L.triangles };
  }
  return {
    know(list) { for (const [id, d] of Object.entries(list || {})) known.set(id, d.raw && !d.own ? { ...d, own: fromShipped(d, async (f) => new Uint8Array(await (await patient(base + f, { wait, name: f })).arrayBuffer())) } : d); },      // (raw: somebody the maker of a published game had brought, who came along as files: own.js)
    has: (id) => known.has(id), about: (id) => known.get(id) || null, ids: () => [...known.keys()],
    rig(id) { if (!rigs.has(id)) { const d = known.get(id); rigs.set(id, { bones: d.bones, scale: d.scale, height: d.height, eye: d.height * 0.93, joints: Object.fromEntries(d.bones.map((b) => [b.name, b.pos])), head: 1, curl: d.curl || [], collar: d.collar || null, keep: d.keep || null, swing: d.swing || null, still: !!d.still });      // (keep: keep.js; still: stands like a thing until it is set going)
      } return rigs.get(id); },
    // the clothes in another colour (rgb as a world file gives it), or null for the colour they were made in
    dye(id, rgb) { const c = known.get(id)?.cloth; if (!c || !rgb) return null; const own = clothColor(c); if (rgb.every((v, i) => Math.abs(v - own[i]) < 0.004)) return null; return new THREE.Vector4(toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2]), 1); },
    inverses(id) { if (!invs.has(id)) { const b = known.get(id).bind, one = new THREE.Vector3(1, 1, 1); invs.set(id, b.pos.map((p, i) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(...b.turn[i]), one).invert())); } return invs.get(id).map((m) => m.clone()); },
    wear(id) { if (!worn.has(id)) { coming++; worn.set(id, fetchWear(id).catch((err) => { worn.delete(id); throw err; }).finally(() => { coming--; })); } return worn.get(id); },
    forget(id) { letGo(id); for (const m of [known, rigs, invs]) m.delete(id); },      // (after the last body that wears them is gone)
    shed(id) { if (!users.has(id) && worn.has(id)) letGo(id); },      // their surface and pictures are given up while nobody wears them; who they are is still known, and they are fetched or made again when somebody does
    worn(id, n) { const k = (users.get(id) || 0) + n; if (k > 0) users.set(id, k); else users.delete(id); }, used: (id) => users.get(id) || 0,
    held: () => worn.size,
    trim() { if (coming) return -1; let n = 0; for (const id of [...worn.keys()]) if (!users.has(id)) { letGo(id); n++; } return n; },
    // The simpler versions of somebody's surface, for when they stand far off (figure/afar.js): [{ error, tris, geometry, index }], the finest first
    // (index: the furthest ones are other triangles over the same corners; null: the geometry's own). A
    // geometry that is asked for (want) and has not come yet is null; it is fetched meanwhile, and nobody waits for it.
    versions(id) { let v = simpler.get(id); if (!v) { const d = known.get(id); if (!d?.lods || d.own) return null; const k0 = finest(d); simpler.set(id, v = d.lods.slice(k0).map((l, i) => ({ error: i ? l.error ?? 0.02 : 0, tris: l.triangles, geometry: null, index: null, asked: false,
      async get() { if (!i) return (await this.of()).geometry; if (l.over == null) return (this.geometry ||= await surface(d, l)); const under = v[l.over - k0], [g, ix] = await Promise.all([under.get(), triples(d, l)]); this.index = ix; return (this.geometry = g); }, of: () => worn.get(id),      // (the finest is what the body wears)
      want() { if (!i || this.asked) return; this.asked = true; this.get().then(() => E.wake?.(), () => { this.asked = false; }); } }))); } return v; },
    coming: () => coming,      // how many are still on their way (a picture of a world waits for them)
  };
}
