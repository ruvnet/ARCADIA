// The woods of a land without an end (engine/lands): tens of thousands of trees, each of them what it is from near and a picture of itself from afar.
//
//   near     the trees about the eye are grown ones (grown.js), with wood, leaves, wind and shadow: as many as the device may have, the nearest first
//   far      all others are two small cards with a picture of such a tree, the same picture grown.js shows from that distance: so nobody sees one become the other. Where they
//            stand is written once, when their square comes; nothing of them is worked out from one picture to the next, however many there are
//   small    ferns, reeds and bushes stand about the eye only
//
//   const V = createWoods(E, { kinds })      kinds: engine/lands/grow.js KINDS
//   const h = V.plant(list)      list: seven numbers a plant, as grow.js gives them      V.fell(h)      V.update(eye)      V.stats { trees, near, cards, kinds }      V.dispose()
import { THREE } from './lib.js';
import { afar } from '../grow/afar.js';
import { crownIn } from '../grow/picture.js';
import { SPECIES } from '../grow/species.js';
import { ezSize } from '../grow/kinds.js';
import { leafOf } from '../grow/tree.js';
import { PER_TREE, leanOf } from './leafage.js';

// how many trees may be grown ones at once, how far off at most, and how far off something small is still seen, by device
const NEAR = { minimal: [60, 60, 18], low: [170, 90, 26], medium: [420, 130, 42], high: [900, 190, 60], ultra: [1500, 240, 80] }, SMALLS = { minimal: 60, low: 220, medium: 700, high: 1500, ultra: 2600 }, FLAT = leanOf(0, 0);
const UP = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export function createWoods(E, o) {
  const { world } = E.three, kinds = o.kinds, [MOST, FAR, LOW] = NEAR[E.tier] || NEAR.high, FEW = SMALLS[E.tier] || SMALLS.high, group = new THREE.Group(), S = { trees: 0, near: 0, small: 0, cards: 0, kinds: 0, ms: 0 }, squares = new Set(), sheets = new Map(), last = { x: 1e9, z: 1e9, t: 0 }; group.name = 'woods'; world.add(group); let G = null, dead = false, reach = FAR, low = LOW, dirty = true;
  E.withGrove().then((g) => { if (!dead) { G = g; dirty = true; for (const c of sheets.values()) c.begin(); } });

  // ---- the cards of one kind: a row of places, each with room for one tree
  const sheetOf = (k) => {
    let c = sheets.get(k); if (c) return c; const K = kinds[k]; c = { room: 0, top: 0, free: [], a: null, buf: null, g: null, mesh: null, from: 1e9, to: -1, tall: 9 }; sheets.set(k, c); S.kinds = sheets.size;
    const fit = () => { const g = c.g; ['at', 'turn', 'tone', 'more'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(c.buf, 4, i * 4))); };
    c.grow = () => { const was = c.a; c.room = Math.max(64, Math.ceil(c.room * 1.7)); c.a = new Float32Array(c.room * PER_TREE); if (was) c.a.set(was); c.buf = new THREE.InstancedInterleavedBuffer(c.a, PER_TREE, 1); c.buf.setUsage(THREE.DynamicDrawUsage); if (c.g) fit(); };
    c.take = () => { if (c.free.length) return c.free.pop(); if (c.top >= c.room) c.grow(); return c.top++; }; c.mark = (i) => { if (i < c.from) c.from = i; if (i > c.to) c.to = i; };
    c.begin = () => { if (c.asked || !G) return; c.asked = true; afar(K.doc).then((P) => { if (!P || dead) return; P.crown ||= crownIn(P); const S0 = SPECIES[K.doc.species], sp = K.doc.ez ? ezSize(K.doc, S0) : S0, L = leafOf(sp, K.doc.season), f = P.crown.foot, quad = (a, b, z) => [-0.5, a, z, 0.5, a, z, 0.5, b, z, -0.5, b, z], g = c.g = new THREE.InstancedBufferGeometry(); c.tall = P.tall;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...quad(f, 1, 1), ...quad(0, f, 0)]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(f > 0 ? [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] : [0, 1, 2, 0, 2, 3]), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.instanceCount = 0; if (!c.buf) c.grow(); else fit();
      for (let i = 0; i < c.top; i++) c.a[i * PER_TREE + 13] = 1 / Math.max(0.2, c.tall * (c.a[i * PER_TREE + 3] || 1)); c.key = 'land|' + k; const m = c.mesh = new THREE.Mesh(g, G.mats.far(sp, c.key, P, L ? L.through : [0, 0, 0])); m.name = 'trees from afar'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; group.add(m); c.buf.needsUpdate = true; }).catch(() => {}); };
    c.begin(); return c;
  };
  const write = (c, i, T, shown) => { const a = c.a, q = i * PER_TREE, s = shown ? T.s : 0; a[q] = T.x; a[q + 1] = T.y; a[q + 2] = T.z; a[q + 3] = s; a[q + 4] = 0; a[q + 5] = Math.sin(T.yaw / 2); a[q + 6] = 0; a[q + 7] = Math.cos(T.yaw / 2); a[q + 8] = T.shade; a[q + 9] = T.shade * 1.01; a[q + 10] = T.shade * 0.98; a[q + 11] = T.yaw; a[q + 12] = 1; a[q + 13] = 1 / Math.max(0.2, c.tall * T.s); a[q + 14] = 0; a[q + 15] = FLAT; c.mark(i); };

  const V = { group, stats: S, get near() { return reach; } };
  V.plant = (list) => {
    const h = { big: [], small: [], x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, y: 0 }; for (let i = 0; i < list.length; i += 7) { const K = kinds[list[i]], T = { k: list[i], x: list[i + 1], y: list[i + 2], z: list[i + 3], yaw: list[i + 4], s: list[i + 5] * K.scale, shade: list[i + 6], own: null, slot: -1 }; (K.small ? h.small : h.big).push(T); h.x0 = Math.min(h.x0, T.x); h.x1 = Math.max(h.x1, T.x); h.z0 = Math.min(h.z0, T.z); h.z1 = Math.max(h.z1, T.z); h.y += T.y * 7 / list.length; }
    for (const T of h.big) { const c = sheetOf(T.k); T.slot = c.take(); write(c, T.slot, T, true); } S.trees += h.big.length; S.cards += h.big.length; squares.add(h); dirty = true; return h;
  };
  const gone = (T) => { if (!T.own) return; T.own.remove(); T.own = null; if (T.slot >= 0) { write(sheets.get(T.k), T.slot, T, true); S.near--; S.cards++; } else S.small--; };
  V.fell = (h) => { squares.delete(h); for (const T of h.small) gone(T); for (const T of h.big) { gone(T); const c = sheets.get(T.k); write(c, T.slot, T, false); c.free.push(T.slot); } S.trees -= h.big.length; S.cards -= h.big.length; };
  const grow = (T) => { T.own = G.add({ doc: kinds[T.k].doc, pos: [T.x, T.y, T.z], quat: UP(T.yaw), scale: T.s, tint: [T.shade, T.shade * 1.01, T.shade * 0.98], shed: 0 }); if (T.slot >= 0) { write(sheets.get(T.k), T.slot, T, false); S.near++; S.cards--; } else S.small++; };
  // Who stands near enough. Asked afresh when the eye has gone a few steps. Where more stand near than may be, the reach draws in until it is right, and out again where the wood is thin; who is in
  // stays in until it is a good step beyond, so that somebody walking to and fro on the edge sets nothing going
  V.update = (eye) => {
    const t0 = performance.now(); for (const c of sheets.values()) { if (!c.g) continue; c.g.instanceCount = c.top; c.mesh.visible = c.top > 0; if (c.to >= 0) { c.buf.addUpdateRange(c.from * PER_TREE, (c.to - c.from + 1) * PER_TREE); c.buf.needsUpdate = true; c.from = 1e9; c.to = -1; } }
    if (!G) return; const moved = Math.hypot(eye.x - last.x, eye.z - last.z), jump = moved > 60; if (!dirty && moved < 4) { S.ms = performance.now() - t0; return; } last.x = eye.x; last.z = eye.z; dirty = false;
    const sort = (key, far, most, count) => { const L = []; for (const h of squares) { const d = Math.hypot(Math.max(h.x0 - eye.x, 0, eye.x - h.x1), Math.max(h.z0 - eye.z, 0, eye.z - h.z1)); if (d > far * 1.15) { if (h[count]) { for (const T of h[key]) gone(T); h[count] = 0; } continue; } for (const T of h[key]) { const e = Math.hypot(T.x - eye.x, T.z - eye.z); L.push([T.own ? e * 0.9 : e, T, h]); } } L.sort((a, b) => a[0] - b[0]); let r = far; if (L.length > most) r = Math.min(far, L[most][0]); let n = 0; for (const [e, T, h] of L) { if (e <= r) { if (!T.own) { if (!jump && n++ > 60) { dirty = true; continue; } grow(T); h[count] = 1; } } else if (T.own) gone(T); } return r; };
    reach = sort('big', FAR, MOST, 'held'); low = sort('small', LOW, FEW, 'kept'); S.ms = performance.now() - t0;
  };
  V.dispose = () => { dead = true; for (const h of [...squares]) V.fell(h); world.remove(group); for (const c of sheets.values()) { c.g?.dispose(); if (c.key) G?.mats.drop('far:' + c.key); } sheets.clear(); };
  return V;
}
