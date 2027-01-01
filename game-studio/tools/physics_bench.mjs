// How long a step of the physics takes, on both engines: crates let fall in a heap, and the same heap at rest. The same code runs in Node
// and in a page (tests/browser/jolt_bench.mjs), because the two do not run WebAssembly equally fast.
//   node tools/physics_bench.mjs [200,500,1000]      -> a table, in milliseconds a step of 1/60 s
export async function crates(createPhysics, engine, n, now = () => performance.now()) {
  const P = await createPhysics({ engine, bodies: n + 200 }), side = Math.ceil(Math.cbrt(n * 1.6)), def = { label: 'Crate', size: [0.6, 0.6, 0.6], mass: 14, friction: 0.55, restitution: 0.12, collider: { type: 'box', half: [0.3, 0.3, 0.3], center: [0, 0.3, 0] } }; P.ground(60, 0);
  let a = 7; const R = () => (a = (a * 16807) % 2147483647) / 2147483647, all = [];
  for (let i = 0; i < n; i++) { const x = i % side, z = Math.floor(i / side) % side, y = Math.floor(i / side / side), t = R() * 6.283; all.push(P.body(def, { pos: [(x - side / 2) * 0.86 + R() * 0.12, 0.6 + y * 0.92, (z - side / 2) * 0.86 + R() * 0.12], quat: { x: 0, y: Math.sin(t / 2), z: 0, w: Math.cos(t / 2) } })); }
  P.refresh?.(); const run = (steps) => { const t = []; for (let i = 0; i < steps; i++) { const t0 = now(); P.step(); t.push(now() - t0); } return t; }, mean = (t) => t.reduce((x, y) => x + y, 0) / t.length, worst = (t) => t.slice().sort((x, y) => y - x)[Math.floor(t.length * 0.02)];
  const fall = run(150); run(600); const rest = run(120), awake = all.filter((b) => !b.isSleeping()).length; P.free(); return { engine, n, falling: +mean(fall).toFixed(3), worst: +worst(fall).toFixed(2), resting: +mean(rest).toFixed(4), awake };
}
export async function table(createPhysics, counts = [200, 500, 1000], say = console.log) {
  const out = []; await crates(createPhysics, 'rapier', 60); await crates(createPhysics, 'jolt', 60);      // (so that neither is timed while its code is still being compiled)
  for (const n of counts) for (const engine of ['rapier', 'jolt']) { const r = await crates(createPhysics, engine, n); out.push(r); say(`${String(n).padStart(5)} crates  ${engine.padEnd(6)}  falling ${r.falling.toFixed(2)} ms (one step in fifty takes over ${r.worst.toFixed(1)})   after 12 s ${r.resting.toFixed(3)} ms, ${r.awake} still awake`); }
  return out;
}
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('physics_bench.mjs')) { const { createPhysics } = await import('../engine/physics.js'); await table(createPhysics, process.argv[2] ? process.argv[2].split(',').map(Number) : undefined); }
