// A world run without being drawn: the document's bodies in a physics world of their own, stepped as fast as the machine allows.
// This is how a change is checked before anyone is shown it: does everything stand where it was put, or does something fall,
// fly off or sink? It needs no screen, so the same check runs in the studio, in tests and on a server.
//
//   const report = await settle(doc, manifest, { seconds: 3 });
//   report.moved -> [{ id, name, kind, moved (m), dy (m), turned (degrees) }], worst first;  report.ok when nothing moved more than `tolerance`
import { createPhysics } from './physics.js';
import { KIT, footprints, spreadCtx } from './kit.js';
import { physicsOf } from './physics-choice.js';
import { useRules } from './build/kinds.js';
import { eulerQuat } from './math.js';
import { terrainOf } from './sources.js';
import { built, MODEL } from './models.js';
import { setDef } from './setdef.js';
import { troddenOf } from './land/trodden.js';
import { createFloat, floats, waterOf } from './play/float.js';
import { worn } from './material/material.js';
import { TREE, treeOf, treeDef, standOf, woodDef } from './grow/kinds.js';
import { THING, thingDef } from './haven/thing.js';

const FIGURE = { label: 'Figure', size: [0.64, 1.75, 0.64], mass: 70, friction: 0.5, restitution: 0, collider: { type: 'cylinder', axis: 'y', halfHeight: 0.875, radius: 0.32, center: [0, 0.875, 0] } };

// A model that can be driven stands on its own wheels until it is; then springs hold it up (play/car.js), and what it collides with is its body alone.
// (a boat that came without a place to sit is given one where it can be steered: on the after thwart, both hands on the sweep)
const SEATS = { gen_riverboat: { at: [0, 0.66, -1.62], lean: 6, hands: { L: [-0.16, 0.98, -1.26], R: [0.20, 1.02, -1.30] }, feet: [0.15, 0.32, -1.0], toes: 8, who: 'fisherman' } };
export const drivenDef = (def, e) => { if (def?.driven && e.c?.drive) return { ...def, ...def.driven.def }; const seat = e.c?.enter && !def?.seat && SEATS[e.kind.slice(6)]; return seat ? { ...def, seat } : def; };
// An animal (animal/animals.js): how big it is, and how far apart its ends stand, for whatever carries it in play (play/steed.js). Set down in a world that is not played it is only a shape to be picked.
export const steedOf = (e, manifest) => { const d = manifest.animals?.[e.kind.slice(7)]; return { size: e.p?.size || 1, height: d?.height || 1.62, base: d ? d.bones.find((b) => b.name === 'hoofLF').pos[2] - d.bones.find((b) => b.name === 'hoofLH').pos[2] : 1.3 }; };
export const beastDef = (e, manifest) => { const d = manifest.animals?.[e.kind.slice(7)], k = e.p?.size || 1, h = (d?.height || 1.62) * k; return { label: d?.label || 'Animal', size: [0.62 * k, h, 2.1 * k], mass: 500 * k * k * k, friction: 0.5, restitution: 0, collider: { type: 'box', half: [0.29 * k, h * 0.5, 1.05 * k], center: [0, h * 0.5, 0] } }; };
// what the physics is told about an entity: the manifest's word for a model, the kit's for a made thing
export function defOf(e, manifest, ctx) {
  if (e.kind.startsWith('asset:')) return drivenDef(manifest.assets[e.kind.slice(6)], e) || null;
  if (KIT[e.kind]) return KIT[e.kind].make(worn(e.p, manifest?.materials, ctx?.materials).p, ctx || {}).def;      // (one made of a surface weighs and grips like what that surface is)
  if (e.kind.startsWith('figure:')) return FIGURE;
  if (e.kind.startsWith('animal:')) return beastDef(e, manifest);
  if (e.kind.startsWith('set:')) { const d = manifest.sets?.[e.kind.slice(4)]; return d?.colliders ? setDef(d, e.kind.slice(4)) : null; }      // a baked set: its ground and walls, as the manifest lists them
  if (e.kind === TREE + 'wood') return woodDef(e.p, standOf(e.p, ctx || {}));
  if (e.kind.startsWith(TREE)) { const t = treeOf(e.kind, e.p, ctx?.trees); return t ? treeDef(t.doc, t.scale) : null; }      // a grown tree: its trunk (grow/kinds.js)
  if (e.kind.startsWith(THING)) { const id = e.kind.slice(THING.length), t = ctx?.things?.[id]; return t ? thingDef(id, t) : null; }      // a model from a file, which the world carries
  if (e.kind.startsWith(MODEL)) { const m = ctx?.models?.[e.kind.slice(MODEL.length)]; return m ? built(m).def : null; }      // a model made in the studio: its collider comes with its mesh
  return null;
}

// Put every body of the document into a fresh physics world. Returns { P, bodies: Map(id -> { body, e }) }.
export async function buildSim(doc, manifest, opts = {}) {
  const P = await createPhysics({ gravity: doc.settings?.gravity ?? -9.81, engine: opts.engine || physicsOf(doc) }), bodies = new Map();
  const T = terrainOf(doc.settings);
  useRules(KIT, doc); const rects = footprints(doc.order.map((id) => doc.entities[id]));
  if (T.tiles) { /* the ground of a country made by rules comes in squares: country.js */ } else if ((doc.settings?.ground?.type || 'meadow') !== 'none') { if (T.flat) P.ground((doc.settings?.ground?.size || 240) / 2 + 60, 0, 0.9); else P.heightfield(T.field(), 0.9); }
  for (const id of doc.order) {
    if (opts.pause) await opts.pause();      // (a page that is looked at meanwhile takes a breath now and then)
    const e = doc.entities[id], def = defOf(e, manifest, { ...spreadCtx(e, rects, T), ...troddenOf(e, doc.groom), models: doc.models, materials: doc.materials, trees: doc.trees, things: doc.things }); if (!def || (e.hidden && !opts.hidden)) continue;      // (opts.hidden: what is hidden is made too, for a game that may bring it; it takes no part until then)
    const body = P.body(def, { pos: e.pos, quat: eulerQuat(e.rot), scale: e.scale, fixed: e.body !== 'dynamic' || e.kind.startsWith('figure:'), sensor: e.body === 'none' && !e.kind.startsWith('figure:'), sleeping: opts.atRest && e.body === 'dynamic', owner: { data: { id } } });
    if (e.hidden) body.setEnabled(false);
    bodies.set(id, { body, e });
  }
  return { P, bodies, terrain: T };
}

// opts.atRest: set everything down the way play does (asleep where it stands, if something is under it); without it, every thing
// is awake from the first step and finds its own rest. A world should stand still both ways.
export async function settle(doc, manifest, opts = {}) {
  const seconds = opts.seconds ?? 3, tolerance = opts.tolerance ?? 0.05, { P, bodies, terrain } = await buildSim(doc, manifest, { atRest: !!opts.atRest, engine: opts.engine }), t0 = performance.now(), moved = []; let asleepAt = null;
  const dyn = [...bodies.values()].filter((b) => b.e.body === 'dynamic' && !b.e.kind.startsWith('figure:') && !b.e.c?.drive && !b.e.c?.fly && !b.e.c?.sail);      // (a car rests on springs and an aeroplane on air, and only the game gives them those: here they would drop)
  // What lies in water that holds things up is let float, in the same water without its waves: it may rise or settle to where it lies, and drift a little. It has moved only if it goes under.
  const wet = new Map(); let water = null; if ((terrain.water != null || terrain.land === 'landscape') && (floats(doc) || dyn.some((b) => b.e.c?.float))) { water = createFloat(P, { waves: waterOf(doc, terrain, true) }); for (const b of dyn) if (b.e.c?.float || floats(doc)) wet.set(b, water.add(b.body, defOf(b.e, manifest, { models: doc.models }) || {}, { scale: b.e.scale || 1, ...b.e.c?.float })); }
  for (let i = 0; i < Math.round(seconds * 60); i++) { water?.step(1 / 60, 0); P.step(); if (asleepAt == null && dyn.every((b) => b.body.isSleeping())) { asleepAt = (i + 1) / 60; if (opts.stopWhenStill !== false) break; } }
  for (const b of dyn) { const { body, e } = b;
    if (wet.get(b)?.wet && wet.get(b).under < 0.97 && Math.hypot(body.translation().x - e.pos[0], body.translation().z - e.pos[2]) < 1.5) continue;
    const t = body.translation(), q = body.rotation(), q0 = eulerQuat(e.rot), dot = Math.abs(q.x * q0.x + q.y * q0.y + q.z * q0.z + q.w * q0.w);
    const d = Math.hypot(t.x - e.pos[0], t.y - e.pos[1], t.z - e.pos[2]), turned = 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI;
    if (d > tolerance || turned > 8 || !Number.isFinite(d)) moved.push({ id: e.id, name: e.name, kind: e.kind, moved: +d.toFixed(3), dy: +(t.y - e.pos[1]).toFixed(3), turned: +turned.toFixed(1), fell: t.y < -5 });
  }
  moved.sort((a, b) => b.moved - a.moved); P.free();
  return { ok: moved.length === 0, moved, bodies: dyn.length, seconds: asleepAt ?? seconds, stillAt: asleepAt, ms: Math.round(performance.now() - t0) };
}
