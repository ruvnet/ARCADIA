// The view that follows somebody stays on their side of walls, houses and hills, and is not made nervous by posts, crates and passers-by.    node tests/camera.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createPhysics } from '../engine/physics.js'; import { loadJolt } from '../engine/physics-jolt.js'; import { createBoom } from '../engine/play/boom.js'; import { catalog } from '../engine/world.js'; import { TEMPLATES } from '../games/index.js'; import { buildSim } from '../engine/sim.js';
let passed = 0, failed = 0; const test = async (name, fn) => { try { const said = await fn(); passed++; console.log(`  ok ${name}${said ? ': ' + said : ''}`); } catch (e) { failed++; console.log('  FAIL', name, '\n   ', e.stack.split('\n').slice(0, 4).join('\n    ')); } };
await loadJolt(); const box = (w, h, d, mass = 5) => ({ label: 'Box', size: [w, h, d], mass, friction: 0.5, restitution: 0.1, collider: { type: 'box', half: [w / 2, h / 2, d / 2], center: [0, h / 2, 0] } });
const on = async (engine, build, fn) => { const P = await createPhysics({ engine }); try { P.ground(60, 0); build(P); P.refresh?.(); return await fn(P); } finally { P.free(); } }, EYE = [0, 1, 0], steady = (P, B, n = 240, yaw = 0, pitch = 0.3, want = 8) => { let d; for (let i = 0; i < n; i++) d = B.step(P, 1 / 60, EYE, yaw, pitch, want); return d; };
for (const engine of ['rapier', 'jolt']) {
  await test(`${engine}: with the way free it stands as far back as it is asked to, at once`, () => on(engine, () => {}, (P) => { const B = createBoom(); assert.equal(B.step(P, 1 / 60, EYE, 0, 0.3, 8), 8); assert.ok(Math.abs(steady(P, B, 400, 0, 0.3, 11) - 11) < 0.02); assert.equal(P.wall(EYE, [0, 0, 1], 8), null); }));
  await test(`${engine}: a house in the way: from the first picture on the view is on this side of it`, () => on(engine, (P) => P.body(box(6, 5, 6), { pos: [0, 0, 6], fixed: true }), (P) => {
    const B = createBoom(), d = B.step(P, 1 / 60, EYE, 0, 0.3, 8), z = Math.cos(0.3) * d; assert.ok(z < 2.95 && z > 2.3, `it stands ${z.toFixed(2)} m back, the wall is at 3`); assert.ok(Math.abs(steady(P, B) - d) < 0.02, 'and stays there');
    let was = d, most = 0; for (let i = 0; i < 90; i++) { const now = B.step(P, 1 / 60, EYE, Math.PI, 0.3, 8); most = Math.max(most, now - was); assert.ok(now >= was - 1e-6); was = now; } assert.ok(was > 7.2 && most < 0.9, `turned round it goes out again without a jump (${most.toFixed(2)} m a picture at most)`); assert.ok(Math.abs(steady(P, B, 200, Math.PI) - 8) < 0.01, 'all the way');
    was = 8; let n = 0; while (B.step(P, 1 / 60, EYE, 0, 0.3, 8) > d + 0.1 && n < 60) n++; assert.ok(n < 20, `and comes in within ${n} pictures`); }));
  await test(`${engine}: a post, a crate that can be pushed and somebody who stands there change nothing`, () => on(engine, (P) => { P.body(box(0.3, 4, 0.3), { pos: [0, 0, 3], fixed: true }); P.body(box(3, 3, 1, 200), { pos: [0, 0, 5] }); P.character({ pos: [0, 0, 2] }); }, (P) => { assert.equal(steady(P, createBoom(), 5), 8); }));
  await test(`${engine}: from high up it looks over a wall instead`, () => on(engine, (P) => P.body(box(8, 3, 0.3), { pos: [0, 0, 1.2], fixed: true }), (P) => { assert.ok(steady(P, createBoom(), 5, 0, 0.3, 14) < 2); assert.equal(steady(P, createBoom(), 5, 0, 0.79, 14), 14); }));
}
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest), RAD = Math.PI / 180;
await test('in no demo that is seen from behind does the game begin with the view inside a wall', async () => {
  const said = []; for (const t of TEMPLATES) { const doc = t.make(cat), c = doc.settings.camera; if (c.mode !== 'follow') continue; const me = doc.order.map((id) => doc.entities[id]).find((e) => e.c?.player); if (!me) continue;
    const sim = await buildSim(doc, manifest); sim.P.refresh?.(); const B = createBoom(), at = [me.pos[0], me.pos[1] + 1, me.pos[2]], d = B.step(sim.P, 1 / 60, at, c.yaw * RAD, c.pitch * RAD, c.dist); assert.ok(d > c.dist * 0.72, `${t.id}: the view begins at ${d.toFixed(1)} of ${c.dist} m`); if (d < c.dist) said.push(`${t.id} ${d.toFixed(1)}/${c.dist}`); sim.P.free(); }
  return said.join(', ') || 'none is even brought nearer';
});
console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
