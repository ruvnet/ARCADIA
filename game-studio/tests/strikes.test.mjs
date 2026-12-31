// White water on rock (engine/land/strikes.js): where the waves meet a thing, when a crest has just arrived there, and that a calm throws
// nothing. Then a rock in a sea, with somebody standing in for the engine: it is struck about once for each wave that passes.
//                                                                                                                node tests/strikes.test.mjs
import assert from 'node:assert/strict';
import { STRIKE, weatherSide, firstMet, struck, createStrikes } from '../engine/land/strikes.js';
import { createWaves, SEAS } from '../engine/land/waves.js';

let n = 0; const test = (name, fn) => { const said = fn(); n++; console.log('  ok', name + (said ? `: ${said}` : '')); };
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} against ${b}`);

test('the waves meet a box in the middle of the side that faces them, a little inside it', () => {
  const box = [10, 20, 14, 30]; let p = weatherSide(box, [0, 1], 0); near(p[0], 12, 1e-9, 'x'); near(p[1], 20, 1e-9, 'z'); p = weatherSide(box, [1, 0], 0); near(p[0], 10, 1e-9, 'x'); near(p[1], 25, 1e-9, 'z');
  p = weatherSide(box, [0, -1], 0.2); near(p[1], 29, 1e-9, 'a fifth of the way in'); p = weatherSide(box, [Math.SQRT1_2, Math.SQRT1_2], 0); assert.ok(p[0] < 12 && p[1] < 25, 'towards where they come from');
});

test('a wave has arrived when the water comes up fast through a mark an eighth of the sea\u2019s height above its rest', () => {
  const crest = 0.8, dt = 1 / 60; assert.equal(struck(0.05, 0.09, dt, crest), 0, 'below the mark'); assert.ok(struck(0.09, 0.11, dt, crest) > 0, 'through it'); assert.equal(struck(0.11, 0.15, dt, crest), 0, 'already above'); assert.equal(struck(0.11, 0.09, dt, crest), 0, 'going down');
  assert.equal(struck(0.0999, 0.1001, dt, crest), 0, 'creeping up'); assert.equal(struck(0.005, 0.02, dt, 0.1), 0, 'a calm'); assert.equal(struck(0.09, 0.11, 0, crest), 0, 'no time has passed');
  const slow = struck(0.098, 0.102, dt, crest), fast = struck(0.08, 0.12, dt, crest); assert.ok(fast > slow, 'harder when it comes up faster'); assert.ok(fast <= 1.6 && slow >= 0.45); return `${slow.toFixed(2)} to ${fast.toFixed(2)}`;
});

test('where the physics can be asked, a thing is struck where a ray that comes with the waves first meets it, and a gate is not struck at all', () => {
  const box = [10, 20, 30, 24], d = [0, 1], rock = {}, other = {}, asked = [];
  let p = firstMet(box, d, 0.05, (o, way, max) => { asked.push([o, way, max]); return { owner: rock, point: [o[0], o[1], 21.5] }; }, rock); near(p[0], 20, 1e-9, 'in the middle'); near(p[1], 21.4, 1e-9, 'a hand in front of where it was met');
  assert.deepEqual(asked[0][1], [0, 0, 1]); assert.ok(asked[0][0][2] < 20, 'from outside, on the side they come from'); assert.ok(asked[0][2] > 4, 'right through it'); near(asked[0][0][1], 0.05, 0, 'along the water');
  p = firstMet(box, d, 0.05, (o) => (Math.abs(o[0] - 20) < 1 ? null : { owner: rock, point: [o[0], 0.05, 22] }), rock); assert.ok(p && Math.abs(p[0] - 20) > 2, 'off the middle when the middle is open');
  assert.equal(firstMet(box, d, 0.05, () => null, rock), null, 'two posts and nothing between'); assert.equal(firstMet(box, d, 0.05, (o) => ({ owner: other, point: o }), rock), null, 'behind another');
});

// somebody standing in for the engine: a sea, one rock in deep water, one on the beach, a boat, and a list of what was thrown
const place = (sea, o = {}) => {
  const W = createWaves({ ...SEAS[sea], direction: 30 }, { level: 0 }), thrown = [], box = (x0, y0, z0, x1, y1, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
  const thing = (id, b, more = {}) => ({ id, fixed: true, solid: true, hidden: false, rev: 0, scale: 1, pos: { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2 }, node: { b }, ...more });
  class Box3 { setFromObject(node) { this.min = node.b.min; this.max = node.b.max; return this; } isEmpty() { return false; } }
  const E = { SOFT: false, tech: o.tech || null, entities: [thing(1, box(-2, -3, -2, 2, 1.5, 2)), thing(2, box(48, -1, -2, 52, 1.5, 2)), thing(3, box(20, -0.3, 20, 22, 0.5, 24), { fixed: false }), thing(4, box(-30, -2, 0, -29.8, 2, 0.2)), thing(5, box(10, -4, 10, 13, -0.5, 13)), thing(6, box(-14, -1, -14, -10, 1.5, -10), { loose: true })],
    parts: { burst: (id, at, opt) => { thrown.push({ id, at, ...opt }); return {}; } }, three: { THREE: { Box3 }, camera: { position: { x: 0, y: 2, z: -20 } } },
    sea: { level: 0, waves: W, off: '', T: { heightAt: (x) => (x > 40 ? -0.1 : -6) }, clock: 0, now() { return this.clock; } } };
  return { E, W, thrown, K: createStrikes(E), run(seconds) { for (let i = 0; i < seconds * 60; i++) { E.sea.clock += 1 / 60; this.K.step(1 / 60); } return this; } };
};

test('a rock in a sea is struck about once for each wave that passes, where the waves meet it; nothing else is', () => {
  const P = place('sea').run(40), { thrown, K, W } = P; assert.equal(K.stats.rocks, 1, 'the rock in deep water: not the one on the beach, the boat, the post, the one under water, or the boat held still while its world is edited'); assert.ok(thrown.length >= 5 && thrown.length <= 32, `${thrown.length} in 40 s`);
  const d = [Math.sin(W.direction), Math.cos(W.direction)]; for (const s of thrown) { assert.equal(s.id, 'strike'); assert.ok(s.at[0] * d[0] + s.at[2] * d[1] < -1, 'at the side they come from'); assert.ok(Math.abs(s.at[1]) < W.crest * 0.5 + 0.1, 'at the water'); assert.ok(s.k > 0.2 && s.k < 5); assert.ok(s.vel[0] * d[0] + s.vel[2] * d[1] > 0, 'and on with the wind'); near(Math.hypot(...s.q), 1, 1e-9, 'a turn'); }
  assert.equal(K.stats.thrown, thrown.length); return `${thrown.length} times in 40 s of a sea ${W.crest.toFixed(2)} m high`;
});

test('never twice within a breath, nothing in a calm, nothing far from the camera, nothing when switched off', () => {
  const P = place('storm').run(40), times = []; let last = -9, t = 0; assert.ok(P.thrown.length > 3);
  { const Q = place('storm'); for (let i = 0; i < 40 * 60; i++) { Q.E.sea.clock += 1 / 60; t += 1 / 60; const before = Q.thrown.length; Q.K.step(1 / 60); if (Q.thrown.length > before) { times.push(t - last); last = t; } } assert.ok(Math.min(...times) >= STRIKE.rest - 1e-6, `two within ${Math.min(...times)} s`); }
  assert.equal(place('calm').run(30).thrown.length, 0, 'a calm'); { const Q = place('sea'); Q.E.three.camera.position.x = 900; assert.equal(Q.run(20).thrown.length, 0, 'far off'); assert.equal(Q.K.stats.near, 0); }
  assert.equal(place('sea', { tech: { on: (id) => id !== 'strike' } }).run(20).thrown.length, 0, 'switched off'); { const Q = place('sea'); Q.E.sea.off = 'waves'; assert.equal(Q.run(20).thrown.length, 0, 'a sea drawn flat'); }
  { const Q = place('sea').run(10); Q.K.forget(); assert.equal(Q.K.stats.rocks, 0); }
});

console.log(`${n} of ${n} tests of white water on rock passed`);
