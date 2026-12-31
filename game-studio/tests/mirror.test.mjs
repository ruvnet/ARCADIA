// Water as a mirror (engine/render/mirrored.js): the eye below the water sees a thing where the camera sees its image, its picture
// begins at the surface and holds nothing from under it, and a place found in the picture can be found again in the world.
//                                                                                                                node tests/mirror.test.mjs
import assert from 'node:assert/strict';
import { eyeBelow, blank, times, carried } from '../engine/render/mirrored.js';
import { planesOf, inPlanes, boxOf, invert, SIGHT } from '../engine/render/sight.js';

let n = 0; const test = (name, fn) => { const said = fn(); n++; console.log('  ok', name + (said ? `: ${said}` : '')); };
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} against ${b}`);

// a camera at a place, looking at another, as three.js would stand it (its matrixWorld), and what it takes in
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const camAt = (eye, to, o = {}) => { const b = unit([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]), r = unit(cross([0, 1, 0], b)), u = cross(b, r); return { world: Float64Array.from([...r, 0, ...u, 0, ...b, 0, ...eye, 1]), fov: o.fov ?? 50, aspect: o.aspect ?? 16 / 9, near: o.near ?? 0.1, far: o.far ?? 2000 }; };
const lens = (c, zero = true) => { const t = Math.tan(c.fov * Math.PI / 360), n = c.near, f = c.far, P = new Float64Array(16); P[0] = 1 / (t * c.aspect); P[5] = 1 / t; P[11] = -1; P[10] = zero ? -f / (f - n) : -(f + n) / (f - n); P[14] = zero ? -f * n / (f - n) : -2 * f * n / (f - n); return P; };
const seenBy = (c, zero = true) => { const V = new Float64Array(16); invert(c.world, V); return times(lens(c, zero), V, new Float64Array(16)); };
const LEVEL = 1.5, CAMS = [camAt([4, 6, 20], [0, 2, 0]), camAt([-30, 2.2, 8], [10, 1.6, -40], { fov: 38 }), camAt([0, 40, 0.5], [3, 1.5, -2], { aspect: 0.5 }), camAt([12, 3, -7], [60, 9, 30], { fov: 70, far: 600 })];
const THINGS = [[0, 4, 0], [3, 1.7, -6], [-14, 30, -50], [25, 2, 12], [8, 12, -3], [-2, 1.52, 9], [40, 80, 90]];

test('the eye below sees a thing where the camera sees its image in the water, left and right changed over', () => {
  let asked = 0; for (const wide of [1, 1.12]) for (const c of CAMS) { const M = eyeBelow(c, LEVEL, { sink: 0, wide }); assert.ok(M.ok); const vp = seenBy(c);
    for (const [x, y, z] of THINGS) { const image = carried(vp, x, 2 * LEVEL - y, z), own = carried(M.vp, x, y, z); if (image[3] <= 0) continue; near(own[0], -image[0] / wide, 1e-9, 'across'); near(own[1], image[1] / wide, 1e-9, 'up'); near(own[3], image[3], 1e-9, 'how far'); asked++; } }
  assert.ok(asked > 20); return `${asked} places`;
});

test('its picture begins at the water: there depth is nothing, above it more, and under it there is no picture', () => {
  for (const zero of [true, false]) for (const sink of [0, 0.05, 0.4]) for (const c of CAMS) { const M = eyeBelow(c, LEVEL, { sink, zero }), first = zero ? 0 : -1; assert.ok(M.ok);
    for (const [x, , z] of THINGS) { const at = carried(M.vp, x, LEVEL - sink, z); if (at[3] <= 0) continue; near(at[2], first, 1e-7, 'at the surface'); const over = carried(M.vp, x, LEVEL - sink + 0.5, z), under = carried(M.vp, x, LEVEL - sink - 0.5, z); if (over[3] > 0) assert.ok(over[2] > first, 'above'); if (under[3] > 0) assert.ok(under[2] < first, 'under'); } }
});

test('whatever the camera can see mirrored lies within the picture, however high it stands', () => {
  // a thing whose image the camera sees: it must not have been cut away at the far end of the eye's view, which leans once the near end is laid on the water
  let asked = 0; for (const c of CAMS) { const M = eyeBelow(c, LEVEL, { sink: 0.03, wide: 1.12 }), vp = seenBy(c);
    for (let k = 0; k < 400; k++) { const x = (k * 37.7) % 300 - 150, y = LEVEL + 0.1 + (k * 13.3) % 120, z = (k * 71.3) % 300 - 150, image = carried(vp, x, 2 * LEVEL - y, z); if (image[3] <= 0 || Math.abs(image[0]) > 1 || Math.abs(image[1]) > 1 || image[2] > 1) continue; const own = carried(M.vp, x, y, z); assert.ok(own[2] >= 0 && own[2] <= 1 && Math.abs(own[0]) <= 1 && Math.abs(own[1]) <= 1, `cut away: ${[x, y, z]} at depth ${own[2]}`); asked++; } }
  assert.ok(asked > 100); return `${asked} places`;
});

test('a place found in the picture is found again in the world', () => {
  let worst = 0; for (const c of CAMS) { const M = eyeBelow(c, LEVEL, { sink: 0.03, wide: 1.12 });
    for (const [x, y, z] of THINGS) { const at = carried(M.vp, x, y, z); if (at[3] <= 0) continue; const back = carried(M.inv, at[0], at[1], at[2]), off = Math.hypot(back[0] - x, back[1] - y, back[2] - z); worst = Math.max(worst, off / Math.hypot(x - c.world[12], y - c.world[13], z - c.world[14])); } }
  assert.ok(worst < 1e-6, `off by ${worst} of the way`); return `to ${worst.toExponential(1)} of the way there`;
});

test('what stands above the water is within its six planes, what lies under is not', () => {
  const c = CAMS[0], M = eyeBelow(c, LEVEL, { sink: 0.03, wide: 1.12 }), P = new Float64Array(24), B = new Float64Array(SIGHT * 3), one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; planesOf(M.vp, true, P);
  boxOf(one, [-1, 2, -1], [1, 5, 1], B, 0); boxOf(one, [-1, -4, -1], [1, 0.5, 1], B, 1); boxOf(one, [-1, 0.5, -1], [1, 3, 1], B, 2);
  assert.ok(inPlanes(P, B, 0) > 0, 'a rock above the water'); assert.equal(inPlanes(P, B, 1), 0, 'a rock under the water'); assert.ok(inPlanes(P, B, 2) > 0, 'a rock that stands in it');
});

test('it is a camera: its axes are square to one another and of length one, and it stands under the water as deep as the camera is above', () => {
  for (const c of CAMS) { const M = eyeBelow(c, LEVEL, {}), w = M.world, ax = [[w[0], w[1], w[2]], [w[4], w[5], w[6]], [w[8], w[9], w[10]]]; for (let i = 0; i < 3; i++) { near(Math.hypot(...ax[i]), 1, 1e-12, 'length'); near(ax[i][0] * ax[(i + 1) % 3][0] + ax[i][1] * ax[(i + 1) % 3][1] + ax[i][2] * ax[(i + 1) % 3][2], 0, 1e-12, 'square'); }
    const h = cross(ax[0], ax[1]); for (let k = 0; k < 3; k++) near(h[k], ax[2][k], 1e-12, 'right-handed'); near(w[13], 2 * LEVEL - c.world[13], 1e-12, 'depth'); near(w[12], c.world[12], 0, 'x'); near(w[14], c.world[14], 0, 'z');
    const I = times(M.view, M.world, new Float64Array(16)); for (let k = 0; k < 16; k++) near(I[k], k % 5 === 0 ? 1 : 0, 1e-9, 'view is its inverse'); }
});

test('where there is nothing to mirror it says so', () => {
  assert.equal(eyeBelow(camAt([0, LEVEL - 1, 0], [0, LEVEL - 2, -5]), LEVEL, {}).ok, false, 'under water'); assert.equal(eyeBelow(camAt([0, LEVEL + 0.01, 0], [0, LEVEL, -5]), LEVEL, {}).ok, false, 'at the water');
  const out = blank(); assert.equal(eyeBelow(CAMS[0], LEVEL, {}, out), out); assert.equal(out.ok, true); eyeBelow(camAt([0, LEVEL - 1, 0], [0, 0, -5]), LEVEL, {}, out); assert.equal(out.ok, false, 'said again each time');
});

console.log(`${n} of ${n} mirror tests passed`);
