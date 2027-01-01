// Walking that keeps its feet where they were put (engine/figure/gait.js): walked with no screen at every pace, for several bodies.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'); let pass = 0, fail = 0; const ok = (n, c, d = '') => { if (c) { pass++; console.log('  ok  ', n, d); } else { fail++; console.log('  FAIL', n, d); } };
const { createGait } = await import('../engine/figure/gait.js'), { makeRig, createPose, poseFromChannels, BONE } = await import('../engine/figure/rig.js');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')), T = man.people?.traveller, rigs = { standard: makeRig() }; if (T) rigs.traveller = { bones: T.bones, scale: T.scale, height: T.height, joints: Object.fromEntries(T.bones.map((b) => [b.name, b.pos])) };
const rot = (q, i, v) => { const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3], tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; }, mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export function stand(rig, pose) {      // where every joint is, and how it is turned, in the figure's frame
  const A = [], X = []; rig.bones.forEach((b, i) => { const q = [...pose.quat.slice(i * 4, i * 4 + 4)]; if (b.parent < 0) { A[i] = q; X[i] = [...b.pos]; return; } const p = rig.bones[b.parent].pos, d = [b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]]; if (b.name === 'hips') for (let k = 0; k < 3; k++) d[k] += pose.move[k]; const r = rot(A[b.parent], 0, d); X[i] = X[b.parent].map((v, k) => v + r[k]); A[i] = mul(A[b.parent], q); }); return { A, X };
}
// walk: a path as a function of time -> { x, z, yaw }; looks at the skeleton itself, not at what the gait says of it
export function walk(rig, seconds, path3, o = {}) {
  const g = createGait(rig), pose = createPose(rig), dt = o.dt || 1 / 60, out = { slide: 0, low: 0, reach: 0, stretch: 0, bend: 0, back: 0, jump: 0, steps: 0, hip: [9, -9], frames: [] }, last = {}, foot = { L: BONE.footL, R: BONE.footR }, len = rig.joints.upperLegR[1] - rig.joints.footR[1];
  for (let t = 0; t < seconds; t += dt) {
    const p = path3(t), y = o.ground ? o.ground(p.x, p.z) : 0; g.step(dt, { x: p.x, y, z: p.z, yaw: p.yaw, tall: o.tall, grounded: p.grounded, ground: o.ground }); poseFromChannels(rig, new Float32Array(24), pose); g.lay(pose, 1, 1); const S = stand(rig, pose), c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = o.tall || 1; out.steps += g.struck.length;
    for (const f of g.feet()) { const n = f.side > 0 ? 'R' : 'L', a = S.X[foot[n]].map((v) => v * k), w = [p.x + a[0] * c + a[2] * s, y + a[1], p.z - a[0] * s + a[2] * c], toe = rot(S.A[foot[n]], 0, [0, -rig.joints.footR[1], 0.12]).map((v) => v * k), miss = Math.hypot(w[0] - f.at[0], w[1] - f.at[1], w[2] - f.at[2]); if (t > 0.5) { out.reach = Math.max(out.reach, miss); }
      const flat = f.on && Math.abs(f.pitch) < 0.01; if (flat && last[n]?.flat && t > 0.5) out.slide = Math.max(out.slide, Math.hypot(w[0] - last[n].w[0], w[2] - last[n].w[2])); if (last[n] && t > 0.5) out.jump = Math.max(out.jump, Math.hypot(...w.map((v, i) => v - last[n].w[i])) / dt); if (t > 0.5) out.low = Math.min(out.low, w[1] + toe[1] - (o.ground ? o.ground(w[0], w[2]) : 0)); last[n] = { w, flat };
      const kn = S.A[BONE['lowerLeg' + n]], q = pose.quat.slice(BONE['lowerLeg' + n] * 4, BONE['lowerLeg' + n] * 4 + 4), ang = 2 * Math.asin(Math.max(-1, Math.min(1, q[0] * Math.sign(q[3] || 1)))); void kn; out.bend = Math.max(out.bend, ang); out.back = Math.min(out.back, ang); }
    if (t > 0.8) { const h = S.X[BONE.hips][1]; out.hip = [Math.min(out.hip[0], h), Math.max(out.hip[1], h)]; }
    if (o.keep) out.frames.push({ t, p, X: S.X.map((v) => [...v]) });
  }
  void len; return out;
}
if (process.argv[1] === import.meta.filename) {
  for (const [name, rig] of Object.entries(rigs)) for (const v of [0.5, 1, 1.4, 2, 3, 4.4, 5.6]) {
    const r = walk(rig, 6, (t) => ({ x: 0, z: v * t, yaw: 0 })), d = `slides ${(r.slide * 1000).toFixed(1)} mm a frame, misses ${(r.reach * 100).toFixed(1)} cm, lowest ${(r.low * 100).toFixed(1)} cm, knee ${(r.bend * 57.3).toFixed(0)}, hips ${r.hip.map((h) => h.toFixed(3)).join('..')}, ${r.steps} steps, foot ${r.jump.toFixed(1)} m/s`;
    ok(`${name} at ${v} m/s`, r.slide < 0.002 && r.reach < 0.06 && r.low > -0.03 && r.back > -0.02 && r.bend > 0.4 && r.bend < 2.4 && r.steps > 5, d);
  }
  const R = rigs.traveller || rigs.standard; let r = walk(R, 6, (t) => ({ x: 1.4 * t, z: 0, yaw: 0 })); ok('sideways', r.slide < 0.002 && r.reach < 0.08, `misses ${(r.reach * 100).toFixed(1)} cm`);
  r = walk(R, 6, (t) => ({ x: 0, z: -1.2 * t, yaw: 0 })); ok('backwards', r.slide < 0.002 && r.reach < 0.08, `misses ${(r.reach * 100).toFixed(1)} cm`);
  r = walk(R, 8, (t) => ({ x: 2 * Math.sin(t * 0.8), z: 2 * Math.cos(t * 0.8), yaw: t * 0.8 + Math.PI / 2 })); ok('round in a circle', r.slide < 0.002 && r.reach < 0.08, `misses ${(r.reach * 100).toFixed(1)} cm`);
  const stairs = (x, z) => Math.floor(Math.max(0, z) / 0.32) * 0.15; r = walk(R, 6, (t) => ({ x: 0, z: 1.1 * t, yaw: 0 }), { ground: stairs }); ok('up a flight of steps', r.reach < 0.16, `misses ${(r.reach * 100).toFixed(1)} cm, lowest ${(r.low * 100).toFixed(1)} cm`);
  r = walk(R, 5, (t) => ({ x: 0, z: t < 2 ? 1.4 * t : 2.8, yaw: t < 3 ? 0 : Math.min(1.5, (t - 3) * 2) })); ok('stops, and turns on the spot by stepping', r.slide < 0.002 && r.reach < 0.05, `${r.steps} steps`);
  r = walk(R, 6, (t) => ({ x: 0, z: 1.4 * t, yaw: 0 }), { tall: 1.2 }); ok('somebody taller', r.slide < 0.002 && r.reach < 0.06);
  r = walk(R, 6, (t) => ({ x: 0, z: 1.4 * t, yaw: 0 }), { dt: 1 / 24 }); ok('on a slow machine (24 frames a second)', r.slide < 0.003 && r.reach < 0.07, `misses ${(r.reach * 100).toFixed(1)} cm`);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}
