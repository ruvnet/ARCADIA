// What can be seen (engine/render/sight.js, hide.js, solid.js, curtain.js, pieces.js, coarse.js, see.js), with exact rays as the judge.
//   node tests/see.test.mjs
import assert from 'node:assert/strict'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { SIGHT, boxOf, planesOf, inPlanes, invert, cornersOf, slab, reachOf, throwsInto, lightAxes, REACH } from '../engine/render/sight.js';
import { createHider, fastHider, camera } from '../engine/render/hide.js';
import { solidIn } from '../engine/render/solid.js';
import { curtain, drawIn } from '../engine/render/curtain.js';
import { createHills } from '../engine/render/hills.js';
import { createTerrain, LANDS } from '../engine/terrain.js';
import { pointedAt } from '../engine/play/pointed.js';
import { paper } from '../tools/paper.mjs';

let passed = 0; const tests = [], test = (name, fn) => tests.push([name, fn]);
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a camera's matrix in the world (by columns: right, up, back, eye), its projection, and both as one
const stand = (eye, at) => { const b = unit(sub(eye, at)), r = unit([b[2], 0, -b[0]]), u = cross(b, r); return [...r, 0, ...u, 0, ...b, 0, ...eye, 1]; };
const lens = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, f / (n - f), -1, 0, 0, n * f / (n - f), 0]; };
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const both = (e, p) => mul(p, [...invert(e, new Float64Array(16))]), within = (m, p) => { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]; return w > 0 && Math.abs(x) <= w && Math.abs(y) <= w && z >= 0 && z <= w; };
const put = (B, i, c, h) => { const o = i * SIGHT; for (let k = 0; k < 3; k++) { B[o + k] = c[k]; B[o + 3 + k] = h[k]; } B[o + 6] = Math.hypot(...h); };

test('in view: a box that has any point in the picture is never left out, one that only just misses is', () => {
  const R = rng(3), B = new Float64Array(SIGHT), P = new Float64Array(24); let near = 0, out = 0;
  for (let s = 0; s < 4000; s++) {
    const eye = [R() * 20, R() * 10, R() * 20], e = stand(eye, [R() * 40 - 20, R() * 6 - 3, R() * 40 - 20]), m = both(e, lens(0.4 + R(), 1.6, 0.1, 80)); planesOf(m, true, P); const c = [R() * 80 - 40, R() * 10 - 5, R() * 80 - 40], h = [R() * 4 + 0.01, R() * 4 + 0.01, R() * 4 + 0.01]; put(B, 0, c, h); const said = inPlanes(P, B, 0);
    let any = false, all = true; for (let k = 0; k < 60; k++) { const q = c.map((v, a) => v + h[a] * (k < 8 ? (k >> a & 1 ? 1 : -1) : R() * 2 - 1)); if (within(m, q)) any = true; else all = false; } if (any) { near++; assert.ok(said, 'a box with a point in view was left out'); } if (said === 2) assert.ok(all, 'a box said to be wholly inside has a corner outside'); if (!said) out++;
  }
  assert.ok(near > 200 && out > 1500);
  // at the edge itself: pushed out along each plane until it touches no more, by a thousandth
  const m = both(stand([0, 0, 0], [0, 0, -1]), lens(1, 1.5, 0.1, 100)); planesOf(m, true, P); for (let k = 0; k < 6; k++) { const n = [P[k * 4], P[k * 4 + 1], P[k * 4 + 2]], h = [1, 2, 0.5], reach = Math.abs(n[0]) * h[0] + Math.abs(n[1]) * h[1] + Math.abs(n[2]) * h[2]; const mid = [0, 0, -40], d = dot(n, mid) + P[k * 4 + 3]; for (const [push, want] of [[1e-3, 0], [-1e-3, 1]]) { put(B, 0, mid.map((v, a) => v - n[a] * (d + reach + push)), h); assert.equal(inPlanes(P, B, 0) > 0, want === 1 && true, `plane ${k}, ${push > 0 ? 'just out' : 'just in'}`); } }
});

// a ray against a turned box: how far along it, as a share of d; Infinity where it misses
const hits = (o, d, q, i) => { let t0 = 0, t1 = Infinity; const m = [q[i] - o[0], q[i + 1] - o[1], q[i + 2] - o[2]]; for (let k = 0; k < 3; k++) { const a = [q[i + 3 + k * 3], q[i + 4 + k * 3], q[i + 5 + k * 3]], l = Math.hypot(...a), n = a.map((v) => v / l), e = dot(n, m), g = dot(n, d); if (Math.abs(g) < 1e-12) { if (Math.abs(e) > l) return Infinity; continue; } let a0 = (e - l) / g, a1 = (e + l) / g; if (a0 > a1) [a0, a1] = [a1, a0]; if (a0 > t0) t0 = a0; if (a1 < t1) t1 = a1; if (t0 > t1) return Infinity; } return t0; };
test('hidden: in 500 scenes nothing that an exact ray reaches is hidden, most of what is truly hidden is found, and both ways of reckoning agree to the last bit', async () => {
  const W = 192, H = 108, R = rng(1), J = createHider({ width: W, height: H }), F = await fastHider(W, H); assert.ok(F, 'WebAssembly runs here'); let wrong = 0, hid = 0, truly = 0, differ = 0; const a = new Uint8Array(400), b = new Uint8Array(400);
  for (let s = 0; s < 500; s++) {
    const eye = [R() * 20 - 10, 1 + R() * 8, R() * 20 - 10], at = [eye[0] + R() * 20 - 10, eye[1] + R() * 6 - 4, eye[2] + R() * 20 - 10], e = stand(eye, at), p = lens(0.5 + R() * 0.7, W / H, 0.1, 900), C = camera(e, p, W, H, 0.1), n = 1 + (R() * 14 | 0), q = new Float64Array(n * 12);
    for (let i = 0; i < n; i++) { const yaw = R() * 6.28, c = Math.cos(yaw), z = Math.sin(yaw), h = [0.3 + R() * 6, 0.3 + R() * 3, 0.1 + R() * 3], lean = R() < 0.3 ? R() * 0.6 : 0, k = Math.cos(lean), t = Math.sin(lean); q.set([R() * 60 - 30, R() * 6, R() * 60 - 30, c * h[0], 0, -z * h[0], z * t * h[1], k * h[1], c * t * h[1], z * k * h[2], -t * h[2], c * k * h[2]], i * 12); }
    // (every tenth thing is a floor or a wall as long as the world, a part of it behind the eye: such a one is never hidden whole)
    const N = 300, B = new Float64Array(N * 6); for (let i = 0; i < N; i++) B.set(i % 10 ? [R() * 100 - 50, R() * 5, R() * 100 - 50, 0.05 + R() * 1.2, 0.05 + R() * 1.2, 0.05 + R() * 1.2] : [R() * 60 - 30, R() * 0.1, R() * 60 - 30, R() < 0.5 ? 90 : 0.4, 0.01 + R(), R() < 0.5 ? 90 : 0.4], i * 6);
    J.look(C); J.put(q, n); J.ask(B, N, 6, a); F.look(C); F.put(q, n); F.ask(B, N, 6, b); for (let i = 0; i < W * H; i++) if (J.depth[i] !== F.depth[i]) { differ++; break; } for (let i = 0; i < N; i++) if (a[i] !== b[i]) differ++;
    for (let i = 0; i < N; i++) { let seen = false, view = false; const o = i * 6, tries = a[i] ? 160 : 40;
      for (let k = 0; k < tries && !seen; k++) { const f = R() * 6 | 0, pt = [0, 1, 2].map((c) => B[o + c] + B[o + 3 + c] * (k < 8 ? (k >> c & 1 ? 0.9999 : -0.9999) : R() * 2 - 1)); if (k >= 8) pt[f >> 1] = B[o + (f >> 1)] + B[o + 3 + (f >> 1)] * (f & 1 ? 1 : -1); const v = sub(pt, eye), w = -dot(v, e.slice(8, 11)); if (w <= 0.1) continue; if (Math.abs(dot(v, e.slice(0, 3)) / w * p[0]) > 1 || Math.abs(dot(v, e.slice(4, 7)) / w * p[5]) > 1) continue; view = true; let hit = false; for (let k = 0; k < n && !hit; k++) if (hits(eye, v, q, k * 12) < 1 - 1e-9) hit = true; if (!hit) seen = true; }
      if (!view) continue; if (a[i] && seen) wrong++; if (!seen) { truly++; if (a[i]) hid++; } }
  }
  assert.equal(wrong, 0, 'something in sight was hidden'); assert.equal(differ, 0, 'the two ways differ'); assert.ok(hid / truly > 0.7, `found ${(hid / truly * 100).toFixed(0)} percent`); return `found ${(hid / truly * 100).toFixed(1)}% of ${truly} truly hidden`;
});

test('shadows: whatever could throw its shadow into the picture stays, behind the camera or not; what cannot is left out', () => {
  const R = rng(5), B = new Float64Array(SIGHT), C = new Float64Array(24), D = new Float64Array(24), Q = new Float64Array(REACH), L = new Float64Array(9), inv = new Float64Array(16); let kept = 0, left = 0, behind = 0;
  for (let s = 0; s < 3000; s++) {
    const eye = [0, 2 + R() * 3, 0], e = stand(eye, [R() * 20 - 10, R() * 2, -8 - R() * 10]), m = both(e, lens(0.7, 1.7, 0.1, 100)); invert(m, inv); cornersOf(inv, true, C); const a = 0, b = 0.1 + R() * 0.3; slab(C, a, b, D); const sun = unit([R() * 2 - 1, -0.2 - R(), R() * 2 - 1]); lightAxes(...sun, L); reachOf(D, L, Q, 0);
    const c = [R() * 60 - 30, R() * 12, R() * 60 - 30], h = [0.2 + R(), 0.2 + R() * 2, 0.2 + R()]; put(B, 0, c, h); const said = throwsInto(Q, L, B, 0);
    // the judge: points of the thing sent along the light; does one pass through the slice of the view?
    let into = false; for (let k = 0; k < 24 && !into; k++) { const p = c.map((v, i) => v + h[i] * (k < 8 ? (k >> i & 1 ? 1 : -1) : R() * 2 - 1)); for (let t = 0; t < 60; t += 0.25) { const q = p.map((v, i) => v + sun[i] * t); if (within(m, q)) { const deep = -dot(sub(q, eye), e.slice(8, 11)); if (deep < 0.1 + (100 - 0.1) * b) { into = true; break; } } } }
    if (into) { assert.ok(said, 'a shadow that falls into the picture was left out'); kept++; if (dot(sub(c, eye), e.slice(8, 11)) > 1) behind++; } else if (!said) left++;
  }
  assert.ok(kept > 100 && behind > 15 && left > 1200, `${kept} kept, ${behind} of them behind the camera, ${left} left out`); return `${behind} casters behind the camera kept, ${left} of 3000 left out`;
});

// ---- what a thing is made of, for the finders
const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], rect = (axis, sign, u0, u1, v0, v1, at) => { const p = (u, v) => (axis === 0 ? [at, v, u] : [u, v, at]), q = [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]; return (axis === 0 ? sign < 0 : sign > 0) ? quad(...q) : quad(q[3], q[2], q[1], q[0]); }, roof = (x, z, y) => quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]);
// a house: four walls, each with some openings [side, u0, u1, v0, v1], a roof; its inside walls are not there (one looks through an opening at the back of a wall, which is not drawn)
const house = (w, d, h, holes) => { const T = [...roof(w, d, h)]; for (const [k, axis, sign, len, at] of [[0, 0, 1, d, w], [1, 0, -1, d, -w], [2, 2, 1, w, d], [3, 2, -1, w, -d]]) { let cols = [[-len, len]]; const mine = holes.filter((q) => q[0] === k).sort((a, b) => a[1] - b[1]); let u = -len; for (const [, u0, u1, v0, v1] of mine) { T.push(...rect(axis, sign, u, u0, 0, h, at)); if (v0 > 0) T.push(...rect(axis, sign, u0, u1, 0, v0, at)); if (v1 < h) T.push(...rect(axis, sign, u0, u1, v1, h, at)); u = u1; } T.push(...rect(axis, sign, u, len, 0, h, at)); void cols; } return new Float32Array(T); };
// a ray against its triangles, only those that face it: the nearest, as a share of d
const meets = (T, o, d) => { let best = Infinity; for (let t = 0; t < T.length; t += 9) { const a = [T[t], T[t + 1], T[t + 2]], e1 = [T[t + 3] - a[0], T[t + 4] - a[1], T[t + 5] - a[2]], e2 = [T[t + 6] - a[0], T[t + 7] - a[1], T[t + 8] - a[2]], n = cross(e1, e2), k = dot(n, d); if (k > -1e-12) continue; const s = dot(n, sub(a, o)) / k; if (s < 0 || s > best) continue; const p = [o[0] + d[0] * s - a[0], o[1] + d[1] * s - a[1], o[2] + d[2] * s - a[2]], l = dot(n, n), u = dot(cross(p, e2), n) / l, v = dot(cross(e1, p), n) / l; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) best = s; } return best; };
const all = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
test('walls and rooms: from anywhere outside, a ray that meets a found solid or a drawn-in curtain has met the surface of the thing first', () => {
  const R = rng(9); let solids = 0, panes = 0, rays = 0, met = 0, area = 0;
  for (let s = 0; s < 40; s++) {
    const w = 2 + R() * 3, d = 2 + R() * 3, h = 2.4 + R() * 1.5, holes = []; if (s % 4) for (let k = 0; k < 4; k++) if (R() < 0.6) {      // (every fourth house is shut)
      const len = k < 2 ? d : w, u0 = -len + 0.3 + R() * (len * 1.2), u1 = Math.min(len - 0.1, u0 + 0.05 + R() * 1.4); if (u1 > u0 + 0.03) holes.push([k, u0, u1, R() < 0.5 ? 0 : 0.8, 2]); }
    const T = house(w, d, h, holes), lo = [-w, 0, -d], hi = [w, h, d], boxes = solidIn(T, { lo, hi }), sides = [[0, 1], [0, -1], [2, 1], [2, -1]].map(([a, g]) => [a, g, all(curtain(T, a, g, lo.map((v, i) => v - (i === 1 ? 0 : 0.1)), hi.map((v) => v + 0.1)))]).filter((q) => q[2]); solids += boxes.length; panes += sides.length; if (!holes.length) assert.ok(boxes.length, 'a shut house is solid');
    for (let k = 0; k < 250; k++) { const a = R() * 6.283, r = 7 + R() * 20, eye = [Math.sin(a) * r, 0.3 + R() * 9, Math.cos(a) * r]; if (Math.abs(eye[0]) < w + 0.5 && Math.abs(eye[2]) < d + 0.5) continue;
      const look = [], n = 6; for (const b of boxes) for (let i = 0; i < n; i++) look.push([b, [0, 1, 2].map((c) => b[c] + b[3 + c] * (R() * 2 - 1))]);
      for (const [axis, sign, c] of sides) { const out = (eye[axis] - c[4]) * sign, q = out > c[5] + 0.05 ? drawIn(c, eye[axis === 0 ? 2 : 0], eye[1], out, []) : null; if (!q) continue; area += (q[1] - q[0]) * (q[3] - q[2]); for (let i = 0; i < n; i++) { const u = q[0] + (q[1] - q[0]) * (i < 2 ? i : R()), v = q[2] + (q[3] - q[2]) * (i < 2 ? R() : i < 4 ? i - 2 : R()); look.push([null, axis === 0 ? [c[4], v, u] : [u, v, c[4]]]); } }
      for (const [b, p] of look) { const v = sub(p, eye); let to = 1; if (b) { const t = hits(eye, v, [b[0], b[1], b[2], b[3], 0, 0, 0, b[4], 0, 0, 0, b[5]], 0); if (t < to) to = t; } if (b && eye[1] < b[1] - b[4]) continue; rays++; const t = meets(T, eye, v); if (t <= to + 1e-6) met++; else assert.fail(`house ${s}: a ray reaches the ${b ? 'solid' : 'curtain'} at ${p.map((x) => x.toFixed(2))} from ${eye.map((x) => x.toFixed(2))} without meeting the surface (${t} > ${to}); holes ${JSON.stringify(holes)}`); } }
  }
  assert.ok(solids >= 8 && panes > 80 && rays > 30000, `${solids} rooms, ${panes} walls, ${rays} rays`); return `${solids} rooms, ${panes} walls, ${rays} rays`;
});
test('a fence with gaps hides nothing, and is not taken for a wall', () => {
  const T = []; for (let u = -3; u < 3; u += 0.12) T.push(...rect(2, 1, u, u + 0.09, 0, 1.8, 0.02), ...rect(2, -1, u, u + 0.09, 0, 1.8, -0.02)); const F = new Float32Array(T); assert.equal(all(curtain(F, 2, 1, [-3.1, 0, -0.1], [3.1, 1.9, 0.1])), null); assert.equal(solidIn(F, { lo: [-3, 0, -0.1], hi: [3, 1.8, 0.1] }).length, 0);
});
test('hills: what a ridge hides is hidden by the ground itself, wherever one stands', () => {
  const R = rng(11), W = 192, H = 108, J = createHider({ width: W, height: H }), out = new Uint8Array(200); let hid = 0, truly = 0, pillars = 0;
  for (const land of LANDS.filter((l) => l !== 'flat')) for (let s = 0; s < 12; s++) {
    const T = createTerrain({ land, size: 240, relief: 8 + R() * 14, scale: 40 + R() * 50, seed: s + 1, level: 14, water: false, vista: 0 }), K = createHills(T), F = T.field(), cell = F.size / F.n, h = (x, z) => { const a = (x + F.size / 2) / cell, b = (z + F.size / 2) / cell, i = Math.min(F.n - 1, Math.max(0, Math.floor(a))), j = Math.min(F.n - 1, Math.max(0, Math.floor(b))), u = a - i, v = b - j, g = (p, q) => F.heights[q + p * (F.n + 1)]; return u + v <= 1 ? g(i, j) * (1 - u - v) + g(i + 1, j) * u + g(i, j + 1) * v : g(i + 1, j + 1) * (u + v - 1) + g(i, j + 1) * (1 - u) + g(i + 1, j) * (1 - v); };
    const x = R() * 160 - 80, z = R() * 160 - 80, eye = [x, h(x, z) + 1.5 + R() * 5, z], yaw = R() * 6.283, at = [x + Math.sin(yaw) * 20, eye[1] - 1 - R() * 4, z + Math.cos(yaw) * 20], fov = 0.75, e = stand(eye, at), p = lens(fov, W / H, 0.1, 900), boxes = []; K.ridges(eye, yaw, 1.9, (a, b, c, half, tall) => boxes.push(a, b, c, half, 0, 0, 0, tall, 0, 0, 0, half)); pillars += boxes.length / 12; J.look(camera(e, p, W, H, 0.1)); J.put(new Float64Array(boxes), boxes.length / 12);
    const N = 160, B = new Float64Array(N * 6); for (let i = 0; i < N; i++) { const a = yaw + R() * 1.2 - 0.6, d = 15 + R() * 120, bx = x + Math.sin(a) * d, bz = z + Math.cos(a) * d, t = 0.4 + R() * 1.6; if (Math.abs(bx) > 118 || Math.abs(bz) > 118) { B.set([0, -500, 0, 0.1, 0.1, 0.1], i * 6); continue; } B.set([bx, h(bx, bz) + t, bz, 0.3 + R() * 1.5, t, 0.3 + R() * 1.5], i * 6); } J.ask(B, N, 6, out);
    for (let i = 0; i < N; i++) { const o = i * 6; if (B[o + 1] < -400) continue; let seen = false, view = false; for (let k = 0; k < 40 && !seen; k++) { const pt = [0, 1, 2].map((c) => B[o + c] + B[o + 3 + c] * (k < 8 ? (k >> c & 1 ? 1 : -1) : R() * 2 - 1)); if (pt[1] < h(pt[0], pt[2])) continue; const v = sub(pt, eye), w = -dot(v, e.slice(8, 11)); if (w < 0.2 || Math.abs(dot(v, e.slice(0, 3)) / w * p[0]) > 1 || Math.abs(dot(v, e.slice(4, 7)) / w * p[5]) > 1) continue; view = true; let hit = false; const n = Math.ceil(Math.hypot(v[0], v[2]) / 0.25); for (let q = 1; q < n && !hit; q++) { const u = q / n; if (eye[1] + v[1] * u < h(eye[0] + v[0] * u, eye[2] + v[2] * u) - 1e-6) hit = true; } if (!hit) seen = true; } if (!view) continue; if (out[i]) assert.ok(!seen, `${land}: something in sight was hidden by a hill`); if (!seen) { truly++; if (out[i]) hid++; } }
  }
  assert.ok(truly > 200 && hid / truly > 0.3, `${hid} of ${truly}`); return `${(hid / truly * 100).toFixed(0)}% of ${truly} things behind hills found, ${(pillars / 72).toFixed(0)} pillars a view`;
});
test('what a game points at: things with behaviours, and what they call by name', () => {
  const doc = { settings: { game: { goal: 'reach', target: 'The Gate' } }, entities: { a: { id: 'a', name: 'Lamp', c: { trigger: { does: 'brings', thing: 'Key, Old chest' } } }, b: { id: 'b', name: 'Key', c: {} }, c: { id: 'c', name: 'the gate' }, d: { id: 'd', name: 'Crate' }, e: { id: 'e', name: 'old chest' } } }; assert.deepEqual([...pointedAt(doc)].sort(), ['a', 'b', 'c', 'e']);
});

// ---- with the engine itself, on a card made of paper (tools/paper.mjs)
const ROOT = path.resolve(import.meta.dirname, '..'); let P = null; const card = async () => (P ||= await paper({ root: ROOT, quality: 'high', width: 1280, height: 720 }));
test('pieces: put back together they are the whole thing; what is wanted is what is handed over', async () => {
  await card(); const at = (f) => import(pathToFileURL(path.join(ROOT, f)).href), { cut, sow } = await at('engine/render/pieces.js'), { coarse } = await at('engine/render/coarse.js'), { THREE } = await at('engine/render/lib.js'), R = rng(2), n = 9000, pos = new Float32Array(n * 9), g = new THREE.BufferGeometry();
  for (let t = 0; t < n; t++) { const c = [R() * 60 - 30, R() * 4, R() * 60 - 30]; for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) pos[t * 9 + v * 3 + k] = c[k] + R() * 0.6; } g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const C = cut(g, { most: 80 }); assert.ok(C.n > 20); const L = C.list(), key = (a, i) => [0, 1, 2].map((v) => a[i + v]).sort((x, y) => x - y).join(); const mask = new Uint8Array(C.n).fill(1); assert.equal(L.want(mask), n);
  const ix = L.geometry.index.array, got = new Set(); for (let i = 0; i < n * 3; i += 3) got.add(key(ix, i)); assert.equal(got.size, n, 'every triangle once');
  for (let turn = 0; turn < 20; turn++) { for (let p = 0; p < C.n; p++) mask[p] = R() < 0.4 ? 1 : 0; const t = L.want(mask); assert.equal(L.geometry.drawRange.count, t * 3); for (let i = 0; i < t * 3; i++) { const a = L.geometry.index.array[i] * 3; let ok = false; for (let p = 0; p < C.n && !ok; p++) ok = !!mask[p] && [0, 1, 2].every((k) => Math.abs(pos[a + k] - C.B[p * 6 + k]) <= C.B[p * 6 + 3 + k] + 1e-4); if (!ok) assert.fail('a corner of a piece that nobody asked for'); if (i > 600) break; } }
  const inst = new Float32Array(5000 * 9); for (let i = 0; i < 5000; i++) { inst[i * 9] = R() * 80; inst[i * 9 + 2] = R() * 80; inst[i * 9 + 3] = 0.4; inst[i * 9 + 8] = i; } const G = sow(inst, 9, 5000, { cell: 12 }), into = new Float32Array(inst.length), share = new Float32Array(G.n).fill(1); assert.equal(G.pack(share, into), 5000); assert.equal(new Set([...Array(5000).keys()].map((i) => into[i * 9 + 8])).size, 5000, 'every tuft once'); assert.equal(G.pack(share, into), -1, 'nothing changed'); share.fill(0); share[1] = 0.5; assert.equal(G.pack(share, into), Math.ceil((G.start[2] - G.start[1]) / 2));
  // simpler for a shadow: a ball of 20,000 triangles, corners taken together within a twentieth of its size
  const ball = new THREE.SphereGeometry(1, 140, 72), c = coarse(ball, 0.05), P0 = ball.attributes.position; assert.ok(c.tris < 11000 && c.tris > 500, `${c.tris}`);      // (about two triangles to a square)
  assert.equal(c.geometry.attributes.position, P0, 'the corners are shared'); const used = new Set(c.geometry.index.array); for (let i = 0; i < P0.count; i += 7) { let best = 9; for (const k of used) best = Math.min(best, Math.hypot(P0.getX(i) - P0.getX(k), P0.getY(i) - P0.getY(k), P0.getZ(i) - P0.getZ(k))); assert.ok(best < 0.05 * Math.sqrt(3) + 1e-6, 'a corner further from any that stayed than a square is wide'); }
});
test('in play, on every side: under half the triangles and fewer hand-overs; and off is off', async () => {
  const { E, open, play, frame } = await card(), IDS = ['culling', 'occlusion', 'distance', 'thrift'], said = [];
  for (const id of ['yard', 'alley']) {
    await open(id); await play(true); for (let i = 0; i < 6; i++) frame(); const y0 = E.cam.yaw; let on = [0, 0], off = [0, 0];
    for (let s = 0; s < 4; s++) { E.cam.yaw = y0 + s * Math.PI / 2; for (const k of IDS) E.tech.set(k, true); for (let i = 0; i < 40; i++) frame(); let f; for (let i = 0; i < 12; i++) { f = frame(); on[0] += f.draws / 12; on[1] += f.tris / 12; } for (const k of IDS) E.tech.set(k, false); frame(); f = frame(); off[0] += f.draws; off[1] += f.tris; }
    assert.ok(on[1] < off[1] * 0.62 && on[0] < off[0] * 0.95, `${id}: ${Math.round(on[0])} of ${off[0]} hand-overs, ${Math.round(on[1] / 1000)} k of ${Math.round(off[1] / 1000)} k triangles`); said.push(`${id} ${Math.round(on[0])}/${off[0]} hand-overs, ${Math.round(on[1] / off[1] * 100)}% of the triangles`); for (const k of IDS) E.tech.set(k, true); await play(false);
  } return said.join('; ');
});
test('a thing whose list of triangles is changed where it is: seen at once, in its pieces and in its kept shadow', async () => {
  const { E, open, play, frame } = await card(), { THREE } = E.three, V = E.see; await open('yard'); await play(true); const n = 120, g = new THREE.PlaneGeometry(60, 60, n, n); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, E.three.mats.kit), c = new Float32Array(g.attributes.position.count * 3).fill(0.5), a = new Float32Array(g.attributes.position.count); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aux', new THREE.BufferAttribute(a, 1)); m.castShadow = true; m.position.y = 0.4; E.three.world.add(m); for (let i = 0; i < 60; i++) frame();
  const t = V.slots[m.sight]; assert.ok(t.cut, 'it is large, and was cut'); const e0 = V.epoch; g.index.array.fill(0, 0, 3000); g.index.needsUpdate = true; frame(); assert.equal(m.geometry, g, 'whole again, with its own list'); assert.ok(V.epoch > e0 || t.moves, 'whoever keeps its shadow was told'); for (let i = 0; i < 80; i++) frame(); assert.equal(t.cut, null, 'and it is left whole for a while'); E.three.world.remove(m); g.dispose(); for (let i = 0; i < 4; i++) frame(); await play(false);
});
test('the view held still: what it saw is what is drawn, wherever the camera goes; let go, all is as before', async () => {
  const { E, open, frame } = await card(); await open('yard'); for (let i = 0; i < 6; i++) frame(); await E.grove?.ready?.(); for (let i = 0; i < 20; i++) frame(); const V = E.see, list = () => V.now.filter((i) => V.flags()[i] & 2).length, a = list(); assert.ok(V.freeze(true)); assert.equal(E.three.overlay.children.filter((o) => o.visible).length > 0, true, 'its lines are in the world'); E.cam.yaw += 2; for (let i = 0; i < 8; i++) frame(); assert.equal(list(), a); V.freeze(false); for (let i = 0; i < 8; i++) frame(); assert.notEqual(V.frozen, true); assert.equal(V.frozen, null);
});

test('another world: what the last one held is let go of in the frame it leaves the scene, and what is only hidden keeps its number', async () => {
  const { E, open, frame } = await card(), { THREE } = E.three, V = E.see, live = () => V.slots.filter(Boolean).length;
  // (the corners held through the numbers things have: a mesh's own, each buffer once)
  const held = () => { const seen = new Set(); let b = 0; for (const t of V.slots) { const g = t?.geo; if (!g || seen.has(g)) continue; seen.add(g); for (const a of [...Object.values(g.attributes || {}), g.index]) { const buf = a?.array?.buffer || a?.data?.array?.buffer; if (buf && !seen.has(buf)) { seen.add(buf); b += buf.byteLength; } } } return b / 1048576; };
  await open('circuit'); for (let i = 0; i < 12; i++) frame(); const there = live(), mb = held(), f0 = V.freed; assert.ok(there > 40 && mb > 5, `${there} things holding ${mb.toFixed(1)} MB`);
  await open('slab'); frame(); frame(); const after = live(), left = held(); assert.ok(after < there / 3, `${there} things, then ${after}`); assert.ok(left < mb / 4, `${mb.toFixed(1)} MB, then ${left.toFixed(1)}`); assert.ok(V.freed - f0 >= there - after, 'each gave its number back');
  for (const t of V.slots) if (t) assert.equal(t.seen >= V.tick - 1 || !!t.o.parent, true, 'whatever still has a number is drawn, or is in the scene and hidden');
  const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.5), 3)); g.setAttribute('aux', new THREE.BufferAttribute(new Float32Array(n), 1)); const m = new THREE.Mesh(g, E.three.mats.kit); m.position.y = 1; E.three.world.add(m); frame(); frame();
  const i = m.sight; assert.equal(V.slots[i].o, m); m.visible = false; for (let k = 0; k < 5; k++) frame(); assert.equal(V.slots[i]?.o, m, 'hidden, it keeps its number'); m.visible = true; frame(); assert.equal(m.sight, i, 'and has it still when it is shown again');
  E.three.world.remove(m); frame(); assert.equal(V.slots[i], null, 'taken out, it gives it back in that frame'); assert.equal(m.sight, undefined); E.three.world.add(m); frame(); assert.equal(V.slots[m.sight].o, m, 'put back, it is given one again'); E.three.world.remove(m); g.dispose(); frame();
  return `${there} things holding ${mb.toFixed(0)} MB of corners; two frames into the next world ${after} holding ${left.toFixed(1)} MB`;
});

const ONLY = process.argv[2]; for (const [name, fn] of tests.filter(([n]) => !ONLY || n.includes(ONLY))) { const t = performance.now(); try { const said = await fn(); passed++; console.log(`ok   ${name} (${((performance.now() - t) / 1000).toFixed(1)} s)${said ? ': ' + said : ''}`); } catch (e) { console.log(`FAIL ${name}\n     ${e?.stack?.split('\n').slice(0, 4).join('\n     ')}`); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);
