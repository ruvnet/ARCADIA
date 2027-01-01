// A world played with no screen: the same physics and the same game (game.js), stepped as fast as the machine allows, with the
// player's hands replaced by a function. This is how a game is checked before anyone is shown it: can the coins be reached, does
// the platform carry, is the level won by the route it was built for?
//
//   const run = await playHeadless(doc, manifest, { seconds: 30, input: (G, t) => ({ move: [0, 1], b: t > 2 && t < 2.1 }) });
//   run.status -> 'playing' | 'won' | 'lost';   run.score, run.time, run.events, run.at(id) -> [x, y, z]
//   run.G, run.P, run.step(input)   the game itself, to go on by hand (opts.past keeps a finished game stepping; opts.voice answers for people)
//   opts.from: what G.note() of an earlier run gave (a world with settings.game.saves): it goes on from there; run.wentOn says whether it did
//   opts.pause: awaited between the pieces of building it, for a page that must not stand still meanwhile
//   run.free()   done with it. opts.engine: 'rapier' | 'jolt', whatever the world says
import { buildSim, defOf, steedOf } from '../sim.js';
import { createGame } from './game.js';
import { createWalker } from './walker.js';
import { createSteed } from './steed.js';
import { KIT } from '../kit.js';
import { sourceOf } from '../sources.js';
import { bareStream, centresOf } from '../country.js';
import { surf, hasBreaks } from '../surf/bring.js';

const RAD = Math.PI / 180;

export async function playHeadless(doc, manifest, opts = {}) {
  if (hasBreaks(doc)) await surf.need();
  const { P, bodies, terrain } = await buildSim(doc, manifest, { atRest: true, hidden: true, engine: opts.engine, pause: opts.pause }), things = new Map();
  for (const id of doc.order) {
    if (opts.pause) await opts.pause();
    const e = doc.entities[id], def = defOf(e, manifest, { models: doc.models, materials: doc.materials, trees: doc.trees, things: doc.things }); if (!def) continue;      // (what is hidden waits: game.js keeps it only if something can bring it)
    things.set(id, { id, e, def, body: bodies.get(id)?.body || null, size: def.size.map((v) => v * (e.scale || 1)), ...(e.hidden ? { waits: true } : {}) });
  }
  let cur = { move: [0, 0], a: false, b: false, camYaw: 0 };
  const host = {
    dice: opts.dice, P, doc, things, terrain, source: sourceOf(doc.settings), input: () => cur, fx: opts.fx, defOf: (T) => defOf(T.e, manifest, { models: doc.models }),
    walker(T, o) { if (T.body) { P.remove(T.body); T.body = null; } return createWalker(P, { ...o, pos: T.e.pos, yaw: (T.e.rot[1] || 0) * RAD, owner: { data: { id: T.id } } }); },
    steed(T, o) { if (T.body) { P.remove(T.body); T.body = null; } return createSteed(P, { ...o, ...steedOf(T.e, manifest), pos: T.e.pos, yaw: (T.e.rot[1] || 0) * RAD, owner: { data: { id: T.id } } }); },
    kinematic(T) { P.kinematic(T.body); },
    // what a sling throws: a ball of a given weight, sent on its way
    launch(o) { const r = o.radius, body = P.body({ label: 'Shot', size: [2 * r, 2 * r, 2 * r], mass: o.mass, friction: 0.6, restitution: 0.2, collider: { type: 'ball', radius: r, center: [0, 0, 0] } }, { pos: o.pos, owner: { shot: true } }); body.enableCcd(true); body.setLinvel({ x: o.vel[0], y: o.vel[1], z: o.vel[2] }, true); return { body }; },
    show(T, on) { T.body?.setEnabled(on); T.walker?.body.body.setEnabled(on); T.steed?.enable(on); },
    // a wall raised in play: a fixed slab, standing on the ground where it was asked for
    raise(o) { raised.push({ pos: o.pos, yaw: o.yaw, size: o.size, body: P.block(o.pos[0], o.pos[1] + o.size[1] / 2, o.pos[2], o.size[0] / 2, o.size[1] / 2, o.size[2] / 2, o.yaw, { raised: true }) }); },
    // a building put up in play (a settlement): it stands, and is solid as far as its footprint goes
    spawn(o) { const k = KIT[o.kind]; if (!k) return; const yaw = o.yaw || 0, def = k.make(Object.fromEntries(Object.entries(k.params).map(([n, f]) => [n, structuredClone(f.d)])), {}).def;
      built.push({ kind: o.kind, pos: o.pos, yaw, body: P.body(def, { pos: o.pos, quat: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, fixed: true, owner: { built: true } }) }); },
    // a thing that waited is put up where the player wants it (raise.js)
    put(T) { const [x, y, z] = T.e.pos, a = (T.e.rot?.[1] || 0) * Math.PI / 360; T.body?.setTranslation({ x, y, z }, true); T.body?.setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, true); },
    minds: opts.minds || null,
    voice: opts.voice || null,      // someone to answer for the people in it (play/voice.js); a test gives a stand-in
  };
  const raised = [], built = []; Object.assign(host, opts.host);      // (opts.host: more that the game may ask for, as a page gives it: which techniques are on)
  if (opts.mine) host.mine = opts.mine; const G = createGame(host), steps = Math.round((opts.seconds ?? 20) * 60), t0 = performance.now(), wentOn = opts.from ? !!G.goOn?.(opts.from) : false; let n = 0;
  // a big world in pieces (../stream.js), as the scene has it: only what the physics needs of it. (opts.stream: false for all of it, always)
  const solid = new Map([...things].filter(([, T]) => T.body).map(([id, T]) => [id, { body: T.body, size: Math.hypot(T.size[0], T.size[2]) / 2 }])), W = bareStream(P, { doc, manifest, source: sourceOf(doc.settings), bodies: solid, centres: () => centresOf(G, (T) => G.at(T)) }); if (W) { W.set(opts.stream !== false); W.fill(); }
  const along = () => { if (W && n % 6 === 0) W.update(P.STEP * 6); };
  for (; n < steps && (G.status === 'playing' || opts.past); n++) {
    if (opts.input) { const i = opts.input(G, n * P.STEP) || {}; cur = { move: i.move || [0, 0], a: !!i.a, b: !!i.b, camYaw: i.camYaw || 0 }; if (i.press) G.press(i.press); }
    along(); G.fixed(P.STEP); P.step();
  }
  // one more step by hand, for a test that has to wait for something between steps (an answer from a voice): i as opts.input returns
  const step = (i = {}) => { cur = { move: i.move || [0, 0], a: !!i.a, b: !!i.b, camYaw: i.camYaw || 0 }; if (i.press) G.press(i.press); n++; along(); G.fixed(P.STEP); P.step(); };
  return { wentOn, status: G.status, reason: G.reason, score: G.score, time: +G.time.toFixed(3), steps: n, hud: G.hud(), events: G.events, raised, built, step, stream: W, at: (id) => { const T = things.get(id); return T ? G.at(T).map((v) => +v.toFixed(3)) : null; }, G, P, free: () => P.free(), ms: Math.round(performance.now() - t0) };
}
