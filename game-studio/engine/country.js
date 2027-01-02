// What a big world needs of the engine (engine/stream.js says what is to be there; here it is made and taken away). One host for the scene, one for
// the run without a screen (play/headless.js): both have the same ground to stand on, the same things and the same trunks in the way.
//
//   const W = drawnStream(E, { doc, centres, nodeOf(id) });      E: the engine      nodeOf: the scene's node for a thing of the world's file
//   const W = bareStream(P, { doc, manifest, bodies, centres })                    P: the physics      bodies: id -> body
//   -> null where the world has no reach and no country made by rules; else what engine/stream.js gives: W.update(dt), W.fill(), W.dispose(), W.stats
import { KIT } from './kit.js';
import { eulerQuat } from './math.js';
import { createStream, SQUARE } from './stream.js';
import { TREES } from './trees.js';
import { MB } from './mesh.js';
import { shapesOf } from './grass/place.js';
import { waysideOf } from './grow/wayside.js';
import { PLANTED, insteadOf } from './grow/instead.js';

// how far the reach goes on each kind of device, as a share of what the world says
export const SHARE = { minimal: 0.35, low: 0.5, medium: 0.75, high: 1, ultra: 1.25 };
// one square of the ground, as the physics wants it: 32 cells of two metres a side
function field(T, ix, iz) { const n = 32, c = SQUARE / n, h = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[j + i * (n + 1)] = T.heightAt(ix * SQUARE + i * c, iz * SQUARE + j * c); return { n, heights: h, size: SQUARE, at: [(ix + 0.5) * SQUARE, (iz + 0.5) * SQUARE] }; }
// the trunks of a square, as one body (a tree is solid as far as its trunk goes)
function trunks(list, kinds = TREES) { const parts = []; for (let i = 0; i < list.length; i += 7) { const s = list[i + 5], h = 3 * s, r = kinds[list[i]].trunk * s; if (r <= 0) continue; parts.push({ type: 'cylinder', axis: 'y', halfHeight: h / 2, radius: r, center: [list[i + 1], list[i + 2] + h / 2, list[i + 3]] }); } return parts.length ? { label: 'Trees', size: [1, 1, 1], mass: 1, friction: 0.7, restitution: 0.1, collider: { type: 'multi', parts } } : null; }
const solid = (P, src) => ({
  ground(ix, iz, T) { const own = { ground: true, name: 'Ground' }, out = [P.heightfield(field(T, ix, iz), 0.9, own)], w = trunks(src.plants(ix, iz) || [], src.kinds); if (w) out.push(P.body(w, { pos: [0, 0, 0], fixed: true, owner: { name: 'Tree' } })); return out; },
  bare(h) { for (const b of h) P.remove(b); },
});
// how a thing that can move stands when its square goes: undefined if it is where it was put. (Only what lies still is put away for good: what is falling falls again)
const leftAs = (body, t) => { if (t.body !== 'dynamic') return undefined; const p = body.translation(), q = body.rotation(); return Math.hypot(p.x - t.pos[0], p.y - t.pos[1], p.z - t.pos[2]) < 0.01 ? undefined : { pos: [p.x, p.y, p.z], quat: { x: q.x, y: q.y, z: q.z, w: q.w } }; };

// round whom the world has to be there: whoever is played first, then everybody who acts or moves (what lies asleep needs nothing under it)
export function centresOf(G, at, rest = []) {
  const out = [], P1 = G.player, put = (T, first) => { const p = at(T); if (!p) return; const v = first && T.body?.isDynamic?.() ? T.body.linvel() : null; out.push({ x: p[0], z: p[2], vx: v?.x || 0, vz: v?.z || 0 }); }; if (P1) put(P1, true); else if (rest.length) out.push(rest[0]);
  for (const T of G.things.values()) { if (T === P1 || T.gone || T.waits) continue; const c = T.c || {}; if (c.bot || c.mover || c.walk || c.drive || c.fly || c.roll || c.player || T.body?.isDynamic?.() && T.body.isEnabled() && !T.body.isSleeping()) put(T, false); } return out;
}

export function bareStream(P, o) {
  const src = o.source, B = (id) => o.bodies.get(id);
  return createStream({
    thing(t, was) { if (t.look) return null; const def = t.made ? t.made.def : t.kind.startsWith('asset:') ? o.manifest.assets[t.kind.slice(6)] : null; if (!def) return null; const body = P.body(def, { pos: was?.pos || t.pos, quat: was?.quat || eulerQuat(t.rot || [0, 0, 0]), scale: t.scale || 1, fixed: t.body !== 'dynamic', sensor: t.body === 'none', sleeping: true, owner: { data: {} } }); return { body, t }; },
    left: (h) => (h ? leftAs(h.body, h.t) : undefined), gone(h) { if (h) P.remove(h.body); }, ...(src ? solid(P, src) : {}), centres: o.centres, budget: Infinity,
    at(id) { const b = B(id); if (!b) return null; const p = b.body.translation(), s = b.size || 1; return [p.x, p.z, s, !b.body.isDynamic() || b.body.isSleeping()]; }, away(id) { B(id).body.setEnabled(false); }, back(id) { const b = B(id).body, d = b.isDynamic(); b.setEnabled(true); if (d) b.sleep(); },
  }, { settings: o.doc.settings, doc: o.doc, manifest: o.manifest, factor: 1 });
}

export function drawnStream(E, o) {
  const src = o.source, { P } = E; let quilt = null, grove = null, lawn = null, water = null, meadow = null, worn = null, waters = null;
  // blades (grass/roam.js), once W.wear has said so: what stands in a square is kept off by them, trunks too, and what lies on the ground (the road) wears their colour at its edges
  const standing = new Set(), trunksOf = new Map(), off = (h) => { const e = h.e; if (h.t.look) meadow.dress(e.mesh); else { const s = shapesOf([{ x: e.pos.x, y: e.pos.y, z: e.pos.z, yaw: (h.t.rot?.[1] || 0) * Math.PI / 180, scale: e.scale || 1, collider: e.def?.collider, size: e.def?.size }], src.terrain.heightAt); if (s.length) meadow.roam?.put(e, s); } };
  const woods = (key, list) => { const s = [], T = src.kinds || TREES; for (let i = 0; i < list.length; i += 7) if (T[list[i]].trunk > 0) s.push({ x: list[i + 1], z: list[i + 3], hx: 0, hz: 0, c: 1, s: 0, r: T[list[i]].trunk * list[i + 5] * (src.kinds ? 0.8 : 1.25), clear: 0, top: 3 }); meadow.roam?.put(key, s); };
  if (src) { const f = E.LOW ? 0.55 : 1; quilt = o.quilt(E, src.terrain, { grain: src.land ? (E.tier === 'minimal' ? 4 : E.LOW ? 2.5 : E.tier === 'medium' ? 2 : 1.5) : E.tier === 'minimal' ? 6 : E.LOW ? 3.5 : E.tier === 'medium' ? 2.5 : 2, far: src.far * f, ahead: () => src.ahead }); src.begin?.({ workers: E.LOW || (navigator.hardwareConcurrency || 4) < 6 ? 1 : 2 }); grove = src.kinds ? o.woods(E, { kinds: src.kinds }) : o.grove(E); if (src.land) waters = o.waters(E, src); if (!o.blades) lawn = o.lawn(E, { heightAt: src.terrain.heightAt, keep: src.keep, tuft: src.tuft }); if (src.river && src.terrain.water != null) water = E.addWater(riverMesh(src)); }
  // where a world has grown trees, those at the side of the road are (grow/wayside.js), and so is what its things have of trees; the wood behind them is as it was
  const UP = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), asGrown = o.grown && src ? (t) => { const K = PLANTED.test(t.kind) && KIT[t.kind]; return K ? K.make(Object.fromEntries(Object.entries(K.params).map(([n, f]) => [n, t.p?.[n] ?? structuredClone(f.d)])), { grown: (name, x, z, size) => ({ ...insteadOf(name, t.pos[0] + x, t.pos[2] + z, { size, look: E.look, few: E.LOW }), pos: [x, 0, z] }) }) : null; } : null;
  const plant = (ix, iz, list) => {
    if (src.kinds || !o.grown || !src.front) return { wood: grove.plant(list), own: [], gone: false }; const rest = [], front = []; for (let i = 0; i < list.length; i += 7) { const to = src.front(list[i + 1], list[i + 3]) ? front : rest; for (let k = 0; k < 7; k++) to.push(list[i + k]); }
    const h = { wood: rest.length ? grove.plant(rest) : null, own: [], gone: false }; if (front.length) E.withGrove().then((G) => { if (h.gone) return; for (let i = 0; i < front.length; i += 7) { const t = waysideOf(front[i], front[i + 1], front[i + 2] + 0.12, front[i + 3], front[i + 4], front[i + 5], { few: E.LOW }); h.own.push(G.add({ ...t, quat: UP(front[i + 4]) })); } meadow?.roam?.stale(ix * SQUARE, iz * SQUARE, (ix + 1) * SQUARE, (iz + 1) * SQUARE); }); return h;
  };
  const W = createStream({
    thing(t, was) {
      const tree = asGrown?.(t); if (tree) t = { ...t, made: tree }; const at = { pos: was?.pos || t.pos, quat: was?.quat || eulerQuat(t.rot || [0, 0, 0]), scale: t.scale, body: t.body || 'fixed', sleeping: true, name: t.name || KIT[t.kind]?.label || t.kind || 'Road', noShadow: !!t.look };
      const e = t.made ? E.make(t.made, { ...at, kind: t.kind || 'road' }) : t.kind.startsWith('asset:') ? E.spawn(t.kind.slice(6), at) : null; if (!e) return e; if (tree?.trees) E.growOn(e, tree.trees); const h = { e, t }; if (src) standing.add(h); if (meadow) off(h); return h;
    },
    left: (h) => (h ? leftAs(h.e.body, h.t) : undefined), gone(h) { if (!h) return; if (src) { standing.delete(h); if (meadow) { meadow.roam?.take(h.e); if (h.t.look) meadow.undress(h.e.mesh); } } E.remove(h.e); },
    ...(src ? { ground(ix, iz, T) { const b = solid(P, src).ground(ix, iz, T), key = ix + ',' + iz, list = src.plants(ix, iz) || []; trunksOf.set(b, [key, list]); if (meadow && list.length) woods(key, list); return b; }, bare(b) { const [key] = trunksOf.get(b) || []; trunksOf.delete(b); meadow?.roam?.take(key); solid(P, src).bare(b); } } : {}), centres: o.centres, quilt,
    plants: grove ? plant : null, unplant(h) { h.gone = true; if (h.wood) grove.fell(h.wood); for (const T of h.own) T.remove(); },
    at(id) { const e = o.nodeOf(id)?.ent; if (!e || e.set) return null; const s = e.def?.size || [1, 1, 1], b = e.body; return [e.pos.x, e.pos.z, Math.hypot(s[0], s[2]) / 2 * (e.scale || 1), e.fixed || !b.isDynamic() || b.isSleeping()]; }, away: (id) => E.park(o.nodeOf(id).ent, true), back: (id) => { const e = o.nodeOf(id)?.ent; if (e) E.park(e, false); },
  }, { settings: o.doc.settings, doc: o.doc, manifest: E.assets.manifest, factor: SHARE[E.tier] ?? 1 });
  if (!W) return null; const update = W.update, filling = W.filling, dispose = W.dispose; if (src) E.crowd.cut = SQUARE;      // (a square's things come and go together: so do their pages)
  // (the woods and the grass go by where the camera is, everything else by where the player is)
  // (a road that has been given another surface has to be handed to the crowd again)
  const clad = () => { for (const h of standing) if (h.t.look && h.e.mesh.material !== h.mat) { h.mat = h.e.mesh.material; E.crowd.drop(h.e); E.crowd.add(h.e); } };
  W.update = (dt) => { const ms = update(dt), eye = E.three.camera.position; clad(); grove?.update(eye); waters?.update(eye); if (lawn) { const c = W.centres()[0] || { x: eye.x, z: eye.z }; lawn.update((c.x + eye.x) / 2, (c.z + eye.z) / 2, 1); } return ms; };
  W.filling = function* () { yield* filling(); const c = W.centres()[0]; if (!c) return; grove?.update({ x: c.x, y: 0, z: c.z }); waters?.fill({ x: c.x, y: 0, z: c.z }); if (lawn) { for (let i = 0; i < 400 && lawn.update(c.x, c.z, 12) > 0; i++) yield 0; lawn.update(c.x, c.z, 1e9); } };
  W.fill = () => { for (const _ of W.filling()); };
  W.dispose = () => { dispose(); if (worn) meadow?.undress(worn); worn = null; E.crowd.cut = null; grove?.dispose(); lawn?.dispose(); waters?.dispose(); if (water) E.removeWater(water); };
  // the ground is grown over with blades from now on (M: grass/meadow.js, built with roam); null: no longer
  W.wear = (M, how) => { if (meadow === M && !M) return; meadow = M; lawn?.dispose(); lawn = W.lawn = null; quilt.onMesh = !M ? null : (mesh) => { if (worn) M.undress(worn); M.dress(worn = mesh); }; quilt.paint(M ? M.roam.colour(how) : src.terrain.colour); if (M) { for (const h of standing) off(h); for (const [key, list] of trunksOf.values()) if (list.length) woods(key, list); } };
  { const again = W.again; W.again = (box, firm) => { again(box, firm); waters?.again(box); const b = box || [-1e9, -1e9, 1e9, 1e9]; meadow?.roam?.again?.(...b); }; }
  W.grove = grove; W.waters = waters; W.lawn = lawn; W.quilt = quilt; return W;
}
// the water of a river and of the lake it runs through: a ribbon along its middle and a sheet, level, a little wider than its bed
function riverMesh(src) {
  const { x: X, z: Z, half } = src.river, y = src.terrain.water, mb = new MB(), w = half + 5, L = src.lake, C = [0.2, 0.4, 0.45], ends = (i) => { const a = Math.max(0, i - 1), b = Math.min(X.length - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; return [[X[i] - dz / l * w, y, Z[i] + dx / l * w], [X[i] + dz / l * w, y, Z[i] - dx / l * w]]; };
  const R = L ? Math.max(L.a, L.b) * 1.25 : 0; for (let i = 0; i + 1 < X.length; i++) { if (L && Math.hypot(X[i] - L.x, Z[i] - L.z) < R && Math.hypot(X[i + 1] - L.x, Z[i + 1] - L.z) < R) continue; const [a, b] = ends(i), [c, d] = ends(i + 1); mb.quad(a, c, d, b, C); }
  if (L) { const n = 40, rings = 6; for (let r = 0; r < rings; r++) for (let i = 0; i < n; i++) { const p = (k, q) => [L.x + Math.sin(q / n * 6.28318) * R * k / rings, y, L.z + Math.cos(q / n * 6.28318) * R * k / rings]; if (r === 0) mb.tri(p(0, 0), p(1, i), p(1, i + 1), C); else mb.quad(p(r, i), p(r + 1, i), p(r + 1, i + 1), p(r, i + 1), C); } } return mb.finish();
}
