// A koi: its body, and how it swims.
//
//   const mesh = koiMesh('fine')              // 'fine' (about 1,300 triangles) or 'plain' (about 480), one unit long from lips to tail root, facing +z
//   const K = createKoi({ size: 0.5, x, y, z, yaw })      a fish as it is now     K.muscle(dt, { yaw, speed, pitch })     what it wants, carried out as a fish can
//   K.pose(M, o)                               its BONES bones, as matrices, written into the list M from o on
//
// A carp drives itself with a wave that runs down its back from the head to the tail and grows on its way (Videler and Hess 1984: least
// a quarter of the way from the nose, a tenth of the body to either side at the tail; about one wave to a body length). It covers some
// two thirds of its length with each beat, so how fast it swims says how fast it beats. It does not beat all the time: a few strokes,
// then a long glide with the body straight. It turns by bending: the head goes first and the bend runs down the body after it, more
// tightly the quicker the turn, within a third of a length (Wu, Yang and Zeng 2007 filmed koi doing this). At rest it hangs in the
// water and paddles with its breast fins, one and then the other. The spine keeps its length whatever it does: only its joints turn.
import { Hide, B12 } from './hide.js';
import { koiUp, koiDown, koiWide, koiTail, koiSail } from './koi-shape.js';
import { CELL } from './coat.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SPINE = [0.1, 0.24, 0.34, 0.44, 0.54, 0.64, 0.74, 0.84, 0.93, 1, 1.07, 1.14, 1.22];      // where the joints lie: the skull is one bone; the last three are in the tail fin, which gives
const N = SPINE.length, PECT = [N, N + 2], VENT = [N + 4, N + 5], JAW = N + 6; export const BONES = N + 7;      // two to each breast fin, one to each belly fin, the lower lip
const ANCHOR = 0.3;                                // the point of the fish that is where it is said to be: just behind the head, about its middle by weight
const boneAt = (s) => { let k = 0; while (k < N - 2 && s > SPINE[k + 1]) k++; return [k, k + 1, clamp((s - SPINE[k]) / (SPINE[k + 1] - SPINE[k]), 0, 1)]; };
const zOf = (s) => 0.5 - s;

// a point of the skin: s along, a round it (0 the back, +-PI the belly; + is towards +x)
function skin(s, a) { const w = koiWide(s), c = Math.cos(a), n = Math.sin(a), h = c >= 0 ? koiUp(s) : koiDown(s); return [w * Math.sign(n) * Math.pow(Math.abs(n), 0.92), h * Math.sign(c) * Math.pow(Math.abs(c), c < 0 ? 0.86 : 1.04), zOf(s)]; }
// the angles that divide the way round at s into equal steps: the coat is laid by length, not by angle
function evenly(s, n) { const m = 96, at = [], L = [0]; let p = skin(s, 0); for (let i = 1; i <= m; i++) { const q = skin(s, i / m * Math.PI); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; } for (let k = 0; k <= n; k++) { const want = k / n * L[m]; let i = 0; while (i < m - 1 && L[i + 1] < want) i++; at.push((i + (want - L[i]) / Math.max(1e-9, L[i + 1] - L[i])) / m * Math.PI); } return at; }
const onBody = (s, t) => { const a = evenly(s, 40), x = Math.abs(t) * 40, i = Math.min(39, Math.floor(x)); return skin(s, (a[i] + (a[i + 1] - a[i]) * (x - i)) * Math.sign(t || 1)); };

export const HINGE = { pect: [], vent: [], jaw: [0, -0.018, zOf(0.1)], tip: [] };
for (const g of [1, -1]) { const p = onBody(0.262, 0.63 * g); HINGE.pect.push([p[0] * 0.9, p[1], p[2]]); const v = onBody(0.485, 0.84 * g); HINGE.vent.push([v[0] * 0.9, v[1] * 0.96, v[2]]); HINGE.tip.push([p[0] + 0.1 * g, p[1] - 0.012, p[2] - 0.06]); }

export function koiMesh(detail = 'fine') {
  const fine = detail === 'fine', h = new Hide(), S = fine ? [0, 0.012, 0.03, 0.055, 0.085, 0.12, 0.16, 0.2, 0.24, 0.29, 0.345, 0.4, 0.455, 0.51, 0.565, 0.62, 0.675, 0.73, 0.785, 0.84, 0.89, 0.935, 0.97, 1] : [0, 0.03, 0.075, 0.14, 0.22, 0.32, 0.43, 0.54, 0.65, 0.76, 0.87, 0.95, 1], half = fine ? 8 : 5, [u0, v0, u1, v1] = CELL.body, cell = (name, u, v) => { const c = CELL[name]; return [c[0] + (c[2] - c[0]) * u, c[1] + (c[3] - c[1]) * v]; };
  // ---- the body, in rings
  const rings = S.map((s) => { const at = evenly(s, half), row = []; for (let k = -half; k <= half; k++) { const a = at[Math.abs(k)] * Math.sign(k), p = skin(s, a), t = k / half, low = s < 0.1 ? sm(0.1, 0.02, s) * sm(0.42, 0.62, Math.abs(t)) : 0;
    row.push(h.at(p, [u0 + (u1 - u0) * clamp(s, 0.004, 0.996), v0 + (v1 - v0) * clamp((t + 1) / 2, 0.006, 0.994)], low > 0 ? [0, JAW, low] : s < SPINE[0] ? [0, 0, 0] : boneAt(s))); } return row; });
  h.loft(rings);
  { const k = rings[0].length, lip = [], deep = []; for (let i = 0; i < k; i++) { const q = rings[0][i] * 3, p = [h.p[q], h.p[q + 1], h.p[q + 2]], b = h.b.slice(rings[0][i] * 4, rings[0][i] * 4 + 3); lip.push(h.at([p[0] * 0.74, p[1] * 0.74, p[2] - 0.002], cell('lips', 0.5, 0.5), b)); deep.push(h.at([p[0] * 0.5, p[1] * 0.3, p[2] - 0.045], cell('lips', 0.5, 0.5), b, 0, [0.12, 0.08, 0.08])); } h.loft([deep, lip, rings[0]]); const e = h.at([0, 0, zOf(0.05)], cell('lips', 0.5, 0.5), [0, 0, 0], 0, [0.05, 0.03, 0.03]); for (let i = 1; i < k; i++) h.tri(deep[i], deep[i - 1], e); }      // the mouth: lips turned in, and dark behind them
  { const last = rings[rings.length - 1], e = h.at([0, 0, zOf(1.004)], [u1 - 0.004, v0 + (v1 - v0) * 0.5], boneAt(1)); for (let i = 1; i < last.length; i++) h.tri(last[i - 1], last[i], e); }
  // ---- eyes: low domes that look out and a little forward
  for (const g of [1, -1]) { const c = onBody(0.098, 0.4 * g), near = [onBody(0.09, 0.4 * g), onBody(0.106, 0.4 * g), onBody(0.098, 0.36 * g), onBody(0.098, 0.44 * g)], u = near[0].map((v, i) => v - near[1][i]), w = near[2].map((v, i) => v - near[3][i]); let n = [(u[1] * w[2] - u[2] * w[1]) * g, (u[2] * w[0] - u[0] * w[2]) * g, (u[0] * w[1] - u[1] * w[0]) * g]; if (n[0] * g < 0) n = n.map((v) => -v); const l = Math.hypot(...n); n = n.map((v) => v / l);
    const e = Math.hypot(n[0], n[2]), a = [n[2] / e, 0, -n[0] / e], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], r = 0.0155, rows = [], K = fine ? 10 : 6; for (const [th, uu] of fine ? [[0, 0], [0.45, 0.4], [0.62, 0.6], [1.0, 0.8], [1.5, 0.98]] : [[0, 0], [0.55, 0.55], [1.4, 0.95]]) { const row = []; for (let k = 0; k <= K; k++) { const q = k / K * TAU, x = Math.cos(q) * Math.sin(th) * r, y = Math.sin(q) * Math.sin(th) * r, z = (Math.cos(th) * 0.72 - 0.2) * r; row.push(h.at([c[0] + a[0] * x + b[0] * y + n[0] * z, c[1] + a[1] * x + b[1] * y + n[1] * z, c[2] + a[2] * x + b[2] * y + n[2] * z], cell('eye', uu, 0.5), [0, 0, 0])); } rows.push(row); } h.loft(rows, -1); }
  // ---- whiskers, two to a side
  for (const g of [1, -1]) for (const [s, len] of [[0.022, 0.03], [0.036, 0.05]]) { const p = onBody(s, 0.72 * g), a = h.at([p[0], p[1] + 0.003, p[2] + 0.003], cell('whisker', 0.5, 0.5), [0, 0, 0]), b = h.at([p[0], p[1] - 0.003, p[2] - 0.004], cell('whisker', 0.5, 0.5), [0, 0, 0]), c = h.at([p[0] + g * len * 0.55, p[1] - len * 0.55, p[2] - len * 0.5], cell('whisker', 0.5, 0.5), [0, 0, 0]); h.tri(a, b, c); }
  // ---- fins. A fin is a fan of rays: each has a root, a way and a length; u runs out along them, v across them
  const fan = (name, n, m, ray, bone) => { const rows = []; for (let j = 0; j <= n; j++) { const v = j / n, R = ray(v), row = []; for (let i = 0; i <= m; i++) { const u = i / m, p = [0, 1, 2].map((q) => R.root[q] + R.way[q] * R.long * u + (R.sag ? R.sag[q] * u * u : 0)); row.push(h.at(p, cell(name, u, v), bone(u, v, p), 1)); } rows.push(row); } return h.loft(rows); };
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, along = (u, v, p) => boneAt(0.5 - p[2]);
  const m = fine ? 4 : 2;
  [1, -1].forEach((g, i) => {
    const [px, py, pz] = HINGE.pect[i], [vx, vy, vz] = HINGE.vent[i];
    // the breast fins, spread as at rest: round paddles, the first ray stiff and longest but one
    fan('fin', fine ? 9 : 5, m, (v) => { const a = 0.32 + v * 1.12; return { root: [px, py, pz - v * 0.034], way: norm([Math.cos(a) * g, -0.1, -Math.sin(a)]), long: 0.205 * (0.9 + 0.32 * Math.sin(Math.min(1, v * 1.5 + 0.12) * Math.PI * 0.62)) * (1 - 0.36 * v * v), sag: [0, -0.018, -0.012] }; }, (u) => [PECT[i], PECT[i] + 1, sm(0.25, 0.9, u)]);
    // the belly fins, half as large, under the front of the sail
    fan('fin', fine ? 5 : 3, fine ? 3 : 2, (v) => { const a = 0.55 + v * 0.85; return { root: [vx, vy, vz - v * 0.022], way: norm([Math.cos(a) * 0.62 * g, -0.5, -Math.sin(a)]), long: 0.118 * (1 - 0.3 * v * v) * (0.86 + 0.3 * Math.sin(v * 2.4 + 0.3)) }; }, () => [VENT[i], VENT[i], 0]);
  });
  // the tail: two lobes with a shallow fork, rounded; the lobes' tips lie furthest back and so come last in every beat
  fan('tail', fine ? 20 : 10, fine ? 5 : 3, (v) => { const o = Math.abs(2 * v - 1), a = (1 - 2 * v) * 0.74; return { root: [0, 0.056 - v * 0.109, zOf(0.992)], way: [0, Math.sin(a), -Math.cos(a)], long: koiTail(o) }; }, along);
  // the sail along the back: tall in front, low behind, its rays laid back
  fan('sail', fine ? 13 : 7, fine ? 3 : 2, (q) => { const v = Math.pow(q, 1.5), s = 0.395 + v * 0.4, a = 1.02 - v * 0.46; return { root: [0, koiUp(s) - 0.01, zOf(s)], way: [0, Math.sin(a), -Math.cos(a)], long: koiSail(v) + 0.01 }; }, along);
  // and the small one underneath, before the tail
  fan('sail', fine ? 4 : 2, 2, (v) => { const s = 0.79 + v * 0.07, a = 0.86 - v * 0.2; return { root: [0, -koiDown(s) + 0.008, zOf(s)], way: [0, -Math.sin(a), -Math.cos(a)], long: 0.105 * (1 - 0.45 * v) }; }, along);
  return h.done();
}

// how far the wave throws the body to the side at s, in body lengths (its shape after Videler and Hess, its root at a tenth at the tail)
export const swing = (s) => 0.02 - 0.0825 * s + 0.1625 * s * s;
const swingD = (s) => -0.0825 + 0.325 * s, WAVES = 0.95;      // waves to a body length
export const STRIDE = 0.64;      // body lengths to a beat

export function createKoi(o = {}) {
  const K = { size: o.size ?? 0.45, x: o.x || 0, y: o.y || 0, z: o.z || 0, yaw: o.yaw || 0, pitch: 0, roll: 0, speed: o.speed || 0, turn: 0, beat: o.phase || 0, amp: 0, beating: false, curl: new Float32Array(N), bend: 0, spread: [0.4, 0.4], scull: o.phase || 0, jaw: 0, gape: 0, rate: 0, flick: 0, lift: 0 };
  const head = new Float32Array(N), px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N), T = new Float32Array(24), r = [0, 0, 0], u = [0, 0, 0], f = [0, 0, 0];
  // One step of swimming. want: { yaw (which way to go), speed (m/s), pitch, hurry (0 to 1: how sharply it may turn), gape (0 to 1: the mouth) }
  K.muscle = (dt, want = {}) => {
    const L = K.size, v = want.speed ?? 0, hurry = want.hurry || 0, bl = K.speed / L;
    // turning: a slow fish comes about with its fins, a quick or a frightened one by bending. The rate itself is eased, so that no turn begins at once
    let d = ((want.yaw ?? K.yaw) - K.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
    const most = 0.9 + Math.min(1.6, bl) * 0.9 + hurry * 7, aim = clamp(d * (1.7 + hurry * 7), -most, most); K.turn += (aim - K.turn) * Math.min(1, dt * (3.2 + hurry * 22)); K.yaw += K.turn * dt; if (K.yaw > Math.PI) K.yaw -= TAU; else if (K.yaw < -Math.PI) K.yaw += TAU;
    // beat and glide: strokes until it is as fast as it means to be, then none until it has slowed by a quarter
    if (K.beating ? K.speed > v * 1.12 : K.speed < v * 0.84) K.beating = !K.beating; if (v < 0.02 * L) K.beating = false;
    const f1 = Math.max(0.55, Math.max(v * 1.3, K.speed) / (STRIDE * L)), go = K.beating ? 1 : 0; K.rate += ((go ? f1 : 0.35) - K.rate) * Math.min(1, dt * 6); K.amp += (go * (0.62 + 0.38 * Math.min(1, v / L)) - K.amp) * Math.min(1, dt * (go ? 5 + hurry * 14 : 2.6)); K.beat = (K.beat + K.rate * dt * TAU) % TAU;
    const push = go ? (v * 1.35 - K.speed) * (1.5 + hurry * 7) : 0, slow = v < K.speed * 0.6 ? 1.2 : 0; K.speed = Math.max(0, K.speed + (push - K.speed * (0.34 + slow + 0.5 * bl * (1 - hurry * 0.8)) - Math.abs(K.turn) * K.speed * 0.12) * dt);
    // the bend: the skull leads, each joint takes it over from the one before
    const tight = clamp(K.turn * L / Math.max(0.42 * L, K.speed), -2.1, 2.1), pass = 1 - Math.exp(-dt * (9 + 16 * bl + hurry * 34)); K.curl[0] += (tight - K.curl[0]) * (1 - Math.exp(-dt * (8 + hurry * 30))); for (let k = 1; k < N; k++) K.curl[k] += (K.curl[k - 1] - K.curl[k]) * pass;
    K.pitch += (clamp(want.pitch || 0, -0.9, 0.6) - K.pitch) * Math.min(1, dt * 2.2); K.roll += (clamp(-K.turn * 0.09 - K.curl[2] * 0.05, -0.4, 0.4) - K.roll) * Math.min(1, dt * 4);
    // breast fins: laid back at speed, spread and paddling when it hangs, out on the inside of a turn, both thrown forward to brake
    const calm = sm(0.55, 0.12, bl), brake = slow && bl > 0.3 ? 1 : 0; K.scull = (K.scull + dt * (3.6 + 2 * calm + brake * 2)) % (TAU * 8);
    for (let i = 0; i < 2; i++) { const inner = clamp(K.turn * (i ? -1 : 1) * 0.5, 0, 0.5), w = clamp(0.16 + calm * 0.62 + inner + brake * 0.5, 0, 1.15); K.spread[i] += (w - K.spread[i]) * Math.min(1, dt * 4.5); }
    K.gape = clamp(want.gape || 0, 0, 1); K.jaw += (K.gape - K.jaw) * Math.min(1, dt * 11);
    const c = Math.cos(K.pitch); K.x += Math.sin(K.yaw) * c * K.speed * dt; K.z += Math.cos(K.yaw) * c * K.speed * dt; K.y += (Math.sin(K.pitch) * K.speed + (want.rise || 0)) * dt;
  };
  // the way each joint points, and where it is: kept, so that others can ask where the body lies (K.joint)
  K.lay = () => {
    const L = K.size, amp = K.amp; let b = 0; let at = 0;
    for (let k = 0; k < N; k++) { const s = SPINE[k], ph = TAU * WAVES * s - K.beat, slope = amp * (swingD(s) * Math.sin(ph) + swing(s) * TAU * WAVES * Math.cos(ph)); if (k) b -= K.curl[k] * (SPINE[k] - SPINE[k - 1]); head[k] = b - Math.atan(slope); if (s <= ANCHOR) at = k; }
    // the bend is measured from the anchor, so that a turn does not swing the whole fish about its nose
    const k0 = at, sh = (ANCHOR - SPINE[k0]) / (SPINE[k0 + 1] - SPINE[k0]); let base = 0; { let q = 0, a0 = 0, a1 = 0; for (let k = 1; k <= k0 + 1; k++) { q -= K.curl[k] * (SPINE[k] - SPINE[k - 1]); if (k === k0) a0 = q; if (k === k0 + 1) a1 = q; } base = a0 + (a1 - a0) * sh; }
    const cp = Math.cos(K.pitch), sp = Math.sin(K.pitch), step = (k, j, dir) => { const a = K.yaw - base + (head[k] + head[j]) / 2, d = Math.abs(SPINE[j] - SPINE[k]) * L * dir; px[j] = px[k] + Math.sin(a) * cp * d; py[j] = py[k] + sp * d; pz[j] = pz[k] + Math.cos(a) * cp * d; };
    { const a = K.yaw - base + head[k0], d = (ANCHOR - SPINE[k0]) * L; px[k0] = K.x + Math.sin(a) * cp * d; py[k0] = K.y + sp * d; pz[k0] = K.z + Math.cos(a) * cp * d; }
    for (let k = k0; k > 0; k--) step(k, k - 1, 1); for (let k = k0; k < N - 1; k++) step(k, k + 1, -1); for (let k = 0; k < N; k++) head[k] += K.yaw - base; return K;
  };
  K.joint = (k, out = [0, 0, 0]) => { out[0] = px[k]; out[1] = py[k]; out[2] = pz[k]; return out; };
  K.heading = (k) => head[k];
  K.nose = (out = [0, 0, 0]) => { const d = SPINE[0] * K.size, cp = Math.cos(K.pitch); out[0] = px[0] + Math.sin(head[0]) * cp * d; out[1] = py[0] + Math.sin(K.pitch) * d; out[2] = pz[0] + Math.cos(head[0]) * cp * d; return out; };
  K.pose = (M, o) => {
    K.lay(); const L = K.size, cp = Math.cos(K.pitch), sp = Math.sin(K.pitch), cr = Math.cos(K.roll), sr = Math.sin(K.roll);
    for (let k = 0; k < N; k++) {
      const a = head[k], sa = Math.sin(a), ca = Math.cos(a); f[0] = sa * cp; f[1] = sp; f[2] = ca * cp; const ux = -sa * sp, uy = cp, uz = -ca * sp, rx = ca, rz = -sa;      // (level, then rolled about the way it points)
      r[0] = rx * cr + ux * sr; r[1] = uy * sr; r[2] = rz * cr + uz * sr; u[0] = ux * cr - rx * sr; u[1] = uy * cr; u[2] = uz * cr - rz * sr;
      B12.set(M, o + k * 12, r, u, f, [px[k], py[k], pz[k]], [0, 0, zOf(SPINE[k])], L);
    }
    // the fins ride on the spine and turn on hinges of their own. fold: from laid back along the flank (1) to held out (0) and forward of that (below 0)
    for (let i = 0; i < 2; i++) { const g = i ? -1 : 1, w = K.spread[i], ph = K.scull * (i ? 1 : 1) + (i ? Math.PI * 0.8 : 0), row = Math.sin(ph) * (0.1 + 0.34 * sm(0.3, 0.8, w)), dip = Math.cos(ph) * 0.3 * sm(0.3, 0.8, w), fold = (1 - w) * 1.02;
      B12.hinge(T, 0, HINGE.pect[i], 0.16 * w + dip * 0.5, (fold + row) * g, (-0.35 * (1 - w) - 0.12 + dip) * -g, 1); B12.mul(M, o + PECT[i] * 12, M, o + 12, T, 0);
      B12.hinge(T, 12, HINGE.tip[i], Math.cos(ph - 0.9) * 0.22 * w, (Math.sin(ph - 0.9) * 0.3 * w + (1 - w) * 0.1) * g, 0, 1); B12.mul(M, o + (PECT[i] + 1) * 12, M, o + PECT[i] * 12, T, 12);
      B12.hinge(T, 0, HINGE.vent[i], 0, (0.35 - 0.3 * w + Math.sin(ph * 0.5 + i) * 0.08) * g, Math.sin(ph * 0.5 + i * 2) * 0.12 * g, 1); B12.mul(M, o + VENT[i] * 12, M, o + 4 * 12, T, 0); }
    B12.hinge(T, 0, HINGE.jaw, K.jaw * 0.42, 0, 0, 1); T[7] -= K.jaw * 0.006; T[11] += K.jaw * 0.012; B12.mul(M, o + JAW * 12, M, o, T, 0);
  };
  K.lay(); return K;
}
export const koiJoints = N;
