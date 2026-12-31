// A figure that came as one surface with no skeleton, given Arcadia's skeleton, so that every clip and every move the engine has can be played on
// it. The recipe (find.js writes one, tools/people/*.json holds them) says where its joints are as it was made. From that come the skeleton at
// rest, with this figure's own lengths, arms hanging and legs straight, which is what clips are turns from; and how each bone was turned when the
// surface was made, which is what ties the surface to it. No page and no picture: it runs in Node (tools/people/rig.mjs), in a page and in a worker.
//
//   const F = fit(recipe, [fine, coarser, coarsest])        each a surface: { P: points, I: triangles, and for each corner of a triangle U: its place on the picture, N: its direction, C: its colour, 0..255 }
//   F.info                                                   what persons.js must know at once (arcadia.person/1, without its files)
//   F.lods = [{ name, P, N, U, J, W, I }]                    corners with four bones each, ready to be packed
//   bend(F.info, F.lods[1], quat, move)                      the same corners in a pose (rig.js createPose), for whoever looks without a renderer
//
// Two sorts of body. One of flesh and cloth: which bones a point follows is worked out from where it lies along each limb and smoothed over the surface.
// One of hard pieces (recipe.hard: a clock, a wardrobe): the surface is cut where piece meets piece, the cuts are closed, and every piece follows one bone wholly.
import { makeRig } from './rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / Math.max(1e-9, len(a))), side = (a, g) => [a[0] * g, a[1], a[2]];
const RAD = Math.PI / 180, ONE = [0, 0, 0, 1], clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qinv = (q) => [-q[0], -q[1], -q[2], q[3]], about = (axis, a) => { const u = unit(axis), s = Math.sin(a / 2); return [u[0] * s, u[1] * s, u[2] * s, Math.cos(a / 2)]; };
const turned = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const least = (a, b) => { const u = unit(a), v = unit(b), d = dot(u, v), c = cross(u, v); if (d < -0.99999) return about(Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]), Math.PI); const q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q); return q.map((k) => k / l); };      // (the smallest turn that brings a to b)
const fixed = (v, n) => +v.toFixed(n);

// ---------------------------------------------------------------------------------------------- the skeleton: at rest, and as the figure was made
export function skeletonOf(rec) {
  const std = makeRig(), names = std.bones.map((b) => b.name), parent = std.bones.map((b) => b.parent), D = std.joints, J = {}; for (const [k, v] of Object.entries(rec.joints)) J[k] = v.slice();
  for (const k of Object.keys(J)) if (k.endsWith('R') && !J[k.slice(0, -1) + 'L']) J[k.slice(0, -1) + 'L'] = side(J[k], -1);      // (one side given: the other is its mirror image. The skeleton's R is the side at +x)
  const span = (a, b) => (len(sub(J[a + 'R'], J[b + 'R'])) + len(sub(J[a + 'L'], J[b + 'L']))) / 2, thigh = span('upperLeg', 'lowerLeg'), shin = span('lowerLeg', 'foot'), upper = span('upperArm', 'forearm'), fore = span('forearm', 'hand');
  const ankle = (J.footR[1] + J.footL[1]) / 2, hip = ankle + shin + thigh, hx = (J.upperLegR[0] - J.upperLegL[0]) / 2, sx = (J.upperArmR[0] - J.upperArmL[0]) / 2, rise = hip - (J.upperLegR[1] + J.upperLegL[1]) / 2, sh = (J.upperArmR[1] + J.upperArmL[1]) / 2 + rise, nk = J.neck[1] + rise, hd = J.head[1] + rise;      // (standing straight it is a little taller than as it was made)
  // depth: the shoulders and the head stay as far before or behind the hips as they were made (a stoop stays a stoop)
  const deep = rec.depth || 0, z0 = J.hips[2], z = (v) => (v - z0) * deep, sz = z((J.upperArmR[2] + J.upperArmL[2]) / 2), arm = rec.hang != null ? [Math.sin(rec.hang * RAD), -Math.cos(rec.hang * RAD), 0] : unit(sub(D.handR, D.upperArmR));
  const R = { root: [0, 0, 0], hips: [0, hip, 0], spine: [0, hip, 0], chest: [0, rec.block ? hip : hip + (sh - hip) * 0.5, 0], neck: [0, nk, z(J.neck[2])], head: [0, hd, z(J.head[2])] };      // (block: the trunk is one stiff piece and turns about the hips)
  for (const [s, g] of [['R', 1], ['L', -1]]) { const a = side(arm, g); R['upperArm' + s] = [g * sx, sh, sz]; R['forearm' + s] = add(R['upperArm' + s], a, upper); R['hand' + s] = add(R['forearm' + s], a, fore); R['upperLeg' + s] = [g * hx, hip, 0]; R['lowerLeg' + s] = [g * hx, hip - thigh, 0]; R['foot' + s] = [g * hx, ankle, 0]; }
  Object.assign(R, { trail: [0, hd + 0.1, -0.1], trail2: [0, hd - 0.2, -0.14], cape1: [0, sh + 0.05, -0.13], cape2: [0, sh - 0.16, -0.2], cape3: [0, sh - 0.4, -0.24], sash: [0, hip + 0.1, -0.1] });

  const turn = {}, place = {}; for (const n of names) turn[n] = ONE; const base = J.hips; place.root = [base[0], 0, base[2]]; const splay = (n, s) => (rec.splay?.[n + s] ?? rec.splay?.[n] ?? 0) * RAD;
  for (const n of names.slice(1)) {
    const p = names[parent[names.indexOf(n)]], s = n.slice(-1), limb = n.slice(0, -1), g = s === 'R' ? 1 : -1; place[n] = J[n] || add(place[p], turned(turn[p], sub(R[n], R[p])));
    const next = { upperArm: 'forearm', forearm: 'hand', upperLeg: 'lowerLeg', lowerLeg: 'foot' }[limb];
    if (limb === 'upperArm' || limb === 'forearm') turn[n] = least(sub(R[next + s], R[n]), sub(J[next + s], J[n]));
    else if (limb === 'hand') turn[n] = turn['forearm' + s];
    else if (limb === 'upperLeg' || limb === 'lowerLeg') turn[n] = qmul(least(sub(R[next + s], R[n]), sub(J[next + s], J[n])), about([0, 1, 0], g * splay(limb, s)));
    else if (limb === 'foot') turn[n] = qmul(about([0, 1, 0], g * splay('foot', s)), about([1, 0, 0], (rec.pitch?.[n] || 0) * RAD));      // (pitch: made on its toes)
  }
  // A figure made with its palms to the front or to the ground; an arm that hangs has them to the thigh. So the rest of a forearm and a hand is that much turned about its own length (the two differ, and the skin between them shares it out)
  for (const n of ['upperArm', 'forearm', 'hand']) for (const [s, g] of [['R', 1], ['L', -1]]) { const a = rec.roll?.[n + s] ?? rec.roll?.[n]; if (a) turn[n + s] = qmul(turn[n + s], about(side(arm, g), -g * a * RAD)); }
  return { names, parent, R, J, turn, place, arm, hip, sh, ankle, thigh, shin, upper, fore, at: (n) => names.indexOf(n) };
}
// How far each forearm and hand has to be turned about its own length for the palm to face the thigh when the arm hangs: { forearmR, handR, forearmL, handL } in degrees, for recipe.roll. (The forearm takes a
// little under half of it, as a real one does.) From fingers.<side>: the way they point and the way the palm looks
export function palmsIn(rec) {
  const S = skeletonOf({ ...rec, roll: null }), out = {}; for (const [s, f] of Object.entries(rec.fingers || {})) {
    const g = s === 'R' ? 1 : -1, a = side(S.arm, g), p = turned(qinv(S.turn['hand' + s]), f.palm), flat = unit(sub(p, mul(a, dot(p, a)))), want = unit(sub([-g * 0.97, 0, -0.24], mul(a, dot([-g * 0.97, 0, -0.24], a)))), ang = Math.atan2(dot(cross(flat, want), a), dot(flat, want)) / RAD * g; if (Math.abs(ang) > 6) { out['forearm' + s] = Math.round(ang * 0.42); out['hand' + s] = Math.round(ang); } }
  return out;
}
// one more bone: where it is as made, and what it hangs from
export function grow(S, name, from, at, turn) { S.names.push(name); S.parent.push(S.at(from)); S.turn[name] = turn || S.turn[from]; S.place[name] = at; S.R[name] = add(S.R[from], turned(qinv(S.turn[from]), sub(at, S.place[from]))); return S.names.length - 1; }

// ---------------------------------------------------------------------------------------------- the surface as the recipe wants it
const inside = (p, box) => { for (const k in box) { const v = k === 'x' ? Math.abs(p[0]) : k === '+x' ? p[0] : k === 'y' ? p[1] : p[2]; if (v < box[k][0] || v > box[k][1]) return false; } return true; };      // x, y, z between two values (x: on either side alike; +x: signed)
const eulers = (e) => qmul(about([0, 0, 1], e[2] * RAD), qmul(about([0, 1, 0], e[1] * RAD), about([1, 0, 0], e[0] * RAD)));
function made(rec, s) {
  const mv = rec.shift || [0, 0, 0]; let P = Float64Array.from(s.P, (v, i) => v + mv[i % 3]), N = Float32Array.from(s.N), I = Uint32Array.from(s.I), U = s.U, C = s.C || new Uint8Array(s.I.length * 3).fill(160); const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (const b of rec.straighten || []) {      // {box, at, axis, angle, over}: a part that was made bent laid straight: turned about `at` by `angle`, more and more across `over` metres along `along`
    const u = unit(b.along), Q = []; for (let i = 0; i < P.length / 3; i++) { const p = pt(i), t = inside(p, b.box) ? ss(-b.over / 2, b.over / 2, dot(sub(p, b.at), u)) : 0, q = about(b.axis, t * b.angle * RAD); Q.push(q); P.set(add(turned(q, sub(p, b.at)), b.at), i * 3); } for (let c = 0; c < I.length; c++) N.set(turned(Q[I[c]], [N[c * 3], N[c * 3 + 1], N[c * 3 + 2]]), c * 3); }
  for (const a of rec.again || []) {      // {box, by, turn, size}: every face that lies wholly in the box, once more somewhere else (a knob to hide a joint the maker left out)
    const ids = new Map(), f = []; for (let t = 0; t < I.length; t += 3) if ([0, 1, 2].every((k) => inside(pt(I[t + k]), a.box))) f.push(t); const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const t of f) for (let k = 0; k < 3; k++) { const i = I[t + k]; if (!ids.has(i)) { ids.set(i, P.length / 3 + ids.size); pt(i).forEach((v, j) => { lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v); }); } }
    const mid = mul(add(lo, hi), 0.5), q = eulers(a.turn || [0, 0, 0]), P2 = new Float64Array(P.length + ids.size * 3), n = f.length * 3, I2 = new Uint32Array(I.length + n), U2 = new Float32Array(U.length + n * 2), N2 = new Float32Array(N.length + n * 3), C2 = new Uint8Array(C.length + n * 3); P2.set(P); I2.set(I); U2.set(U); N2.set(N); C2.set(C);
    for (const [i, j] of ids) P2.set(add(add(turned(q, mul(sub(pt(i), mid), a.size || 1)), mid), a.by), j * 3); let c = I.length; for (const t of f) for (let k = 0; k < 3; k++, c++) { const o = t + k; I2[c] = ids.get(I[o]); U2.set(U.subarray(o * 2, o * 2 + 2), c * 2); N2.set(turned(q, [N[o * 3], N[o * 3 + 1], N[o * 3 + 2]]), c * 3); C2.set(C.subarray(o * 3, o * 3 + 3), c * 3); } P = P2; I = I2; U = U2; N = N2; C = C2; }
  return { P, I, U, N, C };
}

// ---------------------------------------------------------------------------------------------- flesh and cloth: how much of each bone every point follows
function weigh(rec, S, m) {
  const { P, I, C } = m, n = P.length / 3, { J } = S, names = S.names.slice(0, 24), NB = 24, W = new Float32Array(n * NB), B = rec.bands, col = new Float32Array(n * 3), times = new Uint16Array(n); for (let c = 0; c < I.length; c++) { times[I[c]]++; for (let k = 0; k < 3; k++) col[I[c] * 3 + k] += C[c * 3 + k] / 255; } for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) col[i * 3 + k] /= times[i] || 1;
  const sk = rec.skirt, hinge = rec.hinge, stride = rec.stride ? astride(J, P, I, rec.stride) : null, arms = {}, id = Object.fromEntries(names.map((k, i) => [k, i])); for (const [s, g] of [['R', 1], ['L', -1]]) { const a = J['upperArm' + s], e = J['forearm' + s], r = J['hand' + s]; arms[s] = { g, a, ax: unit(sub(r, a)), Lu: len(sub(e, a)), Lt: len(sub(r, a)) }; }
  const holes = rec.armhole ? Object.fromEntries(['R', 'L'].map((s) => [s, sleeved(rec.armhole[s], arms[s].g, J['hand' + s], P, I, B.armpit)])) : null, reach = rec.reach || [0.17, 0.24], near = (p, a, b) => { const u = unit(sub(b, a)), t = clamp(dot(sub(p, a), u), 0, len(sub(b, a))); return len(sub(p, add(a, u, t))); };
  for (let i = 0; i < n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [x, y, z] = p, o = i * NB;
    // the trunk, up the back; the head above the collar
    const s1 = ss(B.waist[0], B.waist[1], y), s2 = ss(B.ribs[0], B.ribs[1], y), s3 = ss(B.collar[0], B.collar[1], y + (rec.lean || 0) * z);
    // the legs: each side its own, let go of across the hip. (A long coat has no gap between the legs: across its middle it is shared out between them)
    const wide = sk ? 0.012 + (sk.mid - 0.012) * ss(sk.hem - 0.02, sk.hem + 0.05, y) : 0.012, across = stride ? stride(i, p) : x; let legs = 0, held = 0; const L = {}, A = {};
    for (const s of ['R', 'L']) {
      const { g, a, ax, Lu, Lt } = arms[s], K = J['lowerLeg' + s], F = J['foot' + s]; let lw, k, f;
      if (hinge) {      // thin legs that were made in a stride lie anywhere: each point belongs to the leg it is nearest to, and to the piece of it that it lies along
        const far = (q) => Math.min(near(p, J['upperLeg' + q], J['lowerLeg' + q]), near(p, J['lowerLeg' + q], J['foot' + q]), near(p, J['foot' + q], add(J['foot' + q], turned(S.turn['foot' + q], [0, -0.08, 0.16])))), along = dot(sub(p, K), unit(add(unit(sub(K, J['upperLeg' + s])), unit(sub(F, K)))));
        lw = far(s) < far(s === 'R' ? 'L' : 'R') ? 1 - ss(B.hip[0], B.hip[1], y) : 0; k = ss(-hinge, hinge, along); f = ss(-hinge, hinge, dot(sub(p, F), mul(unit(sub(K, F)), -1)) + 0.02);
      } else { lw = ss(-1, 1, across * g / wide) * (1 - ss(B.hip[0], B.hip[1], y - 0.35 * (Math.abs(x) - 0.1))); k = 1 - ss(K[1] - 0.07, K[1] + 0.07, y); f = 1 - ss(F[1] - 0.015, F[1] + 0.055, y - 0.25 * clamp(-(z - F[2]), 0, 0.1)); }
      L[s] = [lw * (1 - k), lw * k * (1 - f), lw * f]; legs += lw;
      // the arms, along them
      const d = sub(p, a), t = dot(d, ax), rad = len(sub(d, mul(ax, t))), inn = holes ? holes[s][i] : ss(B.armpit[0], B.armpit[1], t) * (1 - ss(reach[0], reach[1], rad)), eb = hinge || 0.055, el = ss(Lu - eb, Lu + eb, t), wr = hinge ? ss(Lt - hinge, Lt + hinge, t) : ss(Lt - 0.03, Lt + 0.025, t); A[s] = [inn * (1 - el), inn * el * (1 - wr), inn * wr]; held += inn;
    }
    held = clamp(held, 0, 1); const body = clamp(1 - legs - held, 0, 1); W[o + id.hips] += (1 - s1) * body; W[o + id.spine] += s1 * (1 - s2) * body; W[o + id.chest] += s2 * (1 - s3) * body; W[o + id.head] += s3 * body;
    for (const s of ['R', 'L']) { ['upperLeg', 'lowerLeg', 'foot'].forEach((q, j) => { W[o + id[q + s]] += L[s][j] * (1 - held); }); ['upperArm', 'forearm', 'hand'].forEach((q, j) => { W[o + id[q + s]] += A[s][j]; }); }
  }
  // what is worn or carried, told apart by where it is and (if asked) by its colour
  const stiff = new Uint8Array(n), loose = new Uint8Array(n), say = {};
  for (const q of rec.parts || []) { let count = 0; const from = q.at && hanging(P, I, q), line = q.near && { a: q.near[0], u: unit(sub(q.near[1], q.near[0])), l: len(sub(q.near[1], q.near[0])), r: q.near[2] };
    for (let i = 0; i < n; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [r, , b] = [col[i * 3], 0, col[i * 3 + 2]]; if (stiff[i] || (from && !from[i]) || (q.box && !inside(p, q.box)) || (q.above && !(p[1] > q.above[0] + q.above[1] * p[2])) || (q.straw && !(r - b > 0.13 && r > 0.3)) || (q.brown && !(r > b + 0.015))) continue; if (line && len(sub(p, add(line.a, line.u, clamp(dot(sub(p, line.a), line.u), 0, line.l)))) >= line.r) continue;
      const o = i * NB; W.fill(0, o, o + NB); for (const [k, v] of Object.entries(q.bones || {})) W[o + id[k]] = v; if (q.over) loose[i] = 1;
      if (q.down) { const [a, b2, y0, y1] = q.down, k = ss(y1, y0, p[1]), sh = q.share ?? 1; W[o + id[a]] += k * sh; W[o + id[b2]] += (1 - k) * sh; }      // (down: hangs, from the first bone to the next as it goes down, and swings the more)
      if (q.stiff !== false) stiff[i] = 1; count++; } say[q.name] = count; }
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < NB; k++) s += W[i * NB + k]; s = 1 / Math.max(1e-9, s); for (let k = 0; k < NB; k++) W[i * NB + k] *= s; }
  // smoothed over the surface, so that a joint bends in a curve; what is stiff keeps its own
  const near2 = neighbours(I, n); let A = W, T = new Float32Array(W.length); for (let it = 0; it < (rec.smooth ?? 8); it++) { for (let i = 0; i < n; i++) { const o = i * NB, a = near2.from[i], b = near2.from[i + 1]; if (stiff[i] || a === b) { for (let k = 0; k < NB; k++) T[o + k] = A[o + k]; continue; } for (let k = 0; k < NB; k++) { let s = 0; for (let q = a; q < b; q++) s += A[near2.to[q] * NB + k]; T[o + k] = A[o + k] * 0.5 + s / (b - a) * 0.5; } } [A, T] = [T, A]; }
  // over: an apron, a flap: it goes as the body under it goes, so that it lies on a thigh that is lifted and does not sink into it. Then it is smoothed by itself, across the gap between the legs
  if (loose.includes(1)) { const under = [], l = []; for (let i = 0; i < n; i++) (loose[i] ? l : under).push(i); const Q = new Float64Array(under.length * 3); under.forEach((i, k) => Q.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], k * 3)); const grid = hash(Q, 0.025);
    for (const i of l) { const o = i * NB, q = grid.near(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 24); let all = 0; for (let k = 0; k < NB; k++) A[o + k] = 0; for (const [d, j] of q) { const w = Math.exp(-(d * d - q[0][0] ** 2) / 0.0008); all += w; for (let k = 0; k < NB; k++) A[o + k] += A[under[j] * NB + k] * w; } for (let k = 0; k < NB; k++) A[o + k] /= all; }
    for (let it = 0; it < 12; it++) { for (const i of l) for (let k = 0, o = i * NB, a = near2.from[i], b = near2.from[i + 1]; k < NB; k++) { let s = 0; for (let q = a; q < b; q++) s += A[near2.to[q] * NB + k]; T[o + k] = A[o + k] * 0.5 + s / (b - a) * 0.5; } for (const i of l) for (let k = 0; k < NB; k++) A[i * NB + k] = T[i * NB + k]; } }
  return { W: A, NB, col, say, stiff };
}
// every point that can be reached over the surface from the one nearest to `at`, going only through those that `may`
function walk(P, I, at, may, near = neighbours(I, P.length / 3)) { const n = P.length / 3, out = new Uint8Array(n), pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let k = -1, best = Infinity; for (let i = 0; i < n; i++) if (may(pt(i))) { const d = len(sub(pt(i), at)); if (d < best) { best = d; k = i; } } if (k < 0) return out; const work = [k]; out[k] = 1; while (work.length) { const i = work.pop(); for (let q = near.from[i]; q < near.from[i + 1]; q++) { const j = near.to[q]; if (!out[j] && may(pt(j))) { out[j] = 1; work.push(j); } } } return out; }
// a sheet that hangs before the body (at: a place on it, y: from where to where, front: nothing of it is further back): walked over from there. A string that ties it on would lead round to the back: then its top is taken lower
function hanging(P, I, q) { const near = neighbours(I, P.length / 3); for (let top = q.y[1]; ; top -= 0.008) { const out = walk(P, I, q.at, (p) => p[1] > q.y[0] && p[1] < top, near); if (q.front == null || top < q.at[1] || !out.some((v, i) => v && P[i * 3 + 2] < q.front)) return out; } }
// Somebody made in a stride: below `high` the two legs are two pieces of surface, and each is walked over from its own foot; above, the middle between them runs where it lies between the two thighs, not along
// the middle of the body. -> how far to the R side of that middle a point is
function astride(J, P, I, high) {
  const n = P.length / 3, own = new Int8Array(n), line = (s, y) => { const a = J['upperLeg' + s], b = J['lowerLeg' + s], c = J['foot' + s], [p, q] = y > b[1] ? [a, b] : [b, c], t = clamp((y - p[1]) / (q[1] - p[1] || 1), 0, 1); return [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]; };
  for (const [s, g] of [['R', 1], ['L', -1]]) { const l = walk(P, I, J['foot' + s], (p) => p[1] < high); for (let i = 0; i < n; i++) if (l[i] && !own[i]) own[i] = g; }
  return (i, p) => { if (own[i]) return own[i]; const a = line('R', p[1]), b = line('L', p[1]), d = [a[0] - b[0], a[1] - b[1]], l = Math.hypot(...d) || 1; return ((p[0] - (a[0] + b[0]) / 2) * d[0] + (p[2] - (a[1] + b[1]) / 2) * d[1]) / l; };
}
// Which points go with an arm, and how much. hole: [[x, y], [x, y]], the seam where a sleeve is set in, seen from the front: over the shoulder, and in the armpit. Whatever can be reached from the hand over the
// surface without passing that seam is arm or sleeve, however low it hangs; the trunk's side below the armpit is not, however far out it stands. Across the seam one hands over to the other.
function sleeved(hole, g, hand, P, I, band) {
  const n = P.length / 3, [top, pit] = hole, u = [pit[0] - top[0], pit[1] - top[1]], l = Math.hypot(...u) || 1, nx = -u[1] / l * g, ny = u[0] / l * g, out = nx * g >= 0 ? 1 : -1, off = (i) => (P[i * 3 + 1] > top[1] ? (P[i * 3] - top[0]) * g : ((P[i * 3] - top[0]) * nx + (P[i * 3 + 1] - top[1]) * ny) * out), near = neighbours(I, n), arm = new Uint8Array(n); let k = 0, best = Infinity; for (let i = 0; i < n; i++) { const d = Math.hypot(P[i * 3] - hand[0], P[i * 3 + 1] - hand[1], P[i * 3 + 2] - hand[2]); if (d < best) { best = d; k = i; } }
  const work = [k]; arm[k] = 1; while (work.length) { const i = work.pop(); for (let q = near.from[i]; q < near.from[i + 1]; q++) { const j = near.to[q]; if (!arm[j] && off(j) > 0.014) { arm[j] = 1; work.push(j); } } }
  const W = new Float32Array(n); for (let i = 0; i < n; i++) { const d = off(i), w = ss(band[0], band[1], d); W[i] = arm[i] ? w : w * (1 - ss(-0.01, 0.035, pit[1] - P[i * 3 + 1])); } return W;
}
export function neighbours(I, n) { const has = new Set(), count = new Uint32Array(n + 1), l = []; for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], key = a < b ? a * n + b : b * n + a; if (has.has(key)) continue; has.add(key); l.push(a, b); count[a + 1]++; count[b + 1]++; } for (let i = 0; i < n; i++) count[i + 1] += count[i]; const at = count.slice(), to = new Uint32Array(l.length); for (let k = 0; k < l.length; k += 2) { to[at[l[k]]++] = l[k + 1]; to[at[l[k + 1]]++] = l[k]; } return { from: count, to }; }

// Hands that close. A generator leaves them open, and a skeleton for games stops at the wrist: three more bones a hand (the fingers at the knuckles, their ends at the
// middle joint, the thumb), each with the axis and the angle that make a fist of it. flat: as made they are bent by so many degrees, and at rest they are to lie straight
function fingerBones(rec, S) {
  const curl = []; for (const [s, f] of Object.entries(rec.fingers || {})) {
    // (palm and thumbTo may be left out: fingers go on bending the way they are bent, and a thumb closes over them)
    const H = 'hand' + s, back = qinv(S.turn[H]), d = unit(sub(f.tip, f.knuckle)), own = unit(sub(f.knuckle, S.J[H])), palm = f.palm || unit(sub(mul(d, dot(own, d)), own)), axis = cross(d, palm), v = unit(sub(f.thumbTip, f.thumb)), out = sub(f.thumbTip, f.knuckle), t = unit(sub(sub(out, mul(d, dot(out, d))), mul(palm, dot(out, palm)))), idle = 0.4;
    for (const [n, from, at, ax, ang, k] of [['fingers', H, f.knuckle, axis, f.close[0], 0], ['tips', 'fingers' + s, f.middle, axis, f.close[1], 1], ['thumb', H, f.thumb, cross(v, f.thumbTo ? unit(f.thumbTo) : unit(add(add(mul(d, 0.25), palm, 0.85), t, -0.45))), f.close[2], 2]]) {
      const u = unit(turned(back, ax)), a = ang * RAD, b0 = f.flat ? f.flat[k] * RAD + idle * a : 0, t = b0 ? qmul(n === 'tips' ? S.turn['fingers' + s] : S.turn[H], about(u, b0)) : S.turn[from]; const bone = grow(S, n + s, from, at, t); curl.push({ bone, axis: u.map((v) => fixed(v, 4)), angle: fixed(a, 4) }); } }
  return curl;
}
function fingerWeights(rec, S, m, w) {
  const extra = Object.keys(rec.fingers || {}).length * 3; if (!extra) return w; const { P } = m, n = P.length / 3, NB = w.NB + extra, W = new Float32Array(n * NB); for (let i = 0; i < n; i++) for (let k = 0; k < w.NB; k++) W[i * NB + k] = w.W[i * w.NB + k];
  for (const [s, f] of Object.entries(rec.fingers)) { const g = s === 'R' ? 1 : -1, d = unit(sub(f.tip, f.knuckle)), H = S.at('hand' + s), a = S.at('fingers' + s), by = f.by || [0, 1, 0], v = unit(sub(f.thumbTip, f.thumb));
    for (let i = 0; i < n; i++) { const o = i * NB, hand = W[o + H]; if (!(hand > 0)) continue; const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], al = dot(sub(p, f.knuckle), d), over = dot(p, by) - (f.split[0] + f.split[1] * (p[0] * g - f.split[2])), th = ss(-0.0025, 0.0025, over) * ss(0, 0.012, dot(sub(p, f.thumb), v)), wf = ss(-0.008, 0.006, al) * (1 - ss(-0.0015, 0.0015, over)), wt = ss(-0.006, 0.006, dot(sub(p, f.middle), d)); W[o + a] = hand * wf * (1 - wt); W[o + a + 1] = hand * wf * wt; W[o + a + 2] = hand * th; W[o + H] -= hand * (wf + th); } }
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < NB; k++) { const v = Math.max(0, W[i * NB + k]); W[i * NB + k] = v; s += v; } s = 1 / Math.max(1e-9, s); for (let k = 0; k < NB; k++) W[i * NB + k] *= s; }
  return { ...w, W, NB };
}

// ---- where two things only touched as the figure was made (the end of a roll and the sleeve below it), a generator joins them into one skin, and the
// join is drawn out into a flap as soon as the arm comes down. The surface is stood in a few postures; what stretches many times over is cut.
const E3 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, eulers(v)])), POSTURES = () => [{}, E3({ upperArmR: [-90, 0, 0], upperArmL: [-90, 0, 0] }), E3({ upperArmR: [0, 0, 60], upperArmL: [0, 0, -60] }), E3({ upperArmR: [40, 0, 0], upperArmL: [40, 0, 0], forearmR: [-100, 0, 0], forearmL: [-100, 0, 0] }), E3({ upperLegR: [-80, 0, 0], upperLegL: [-80, 0, 0], lowerLegR: [80, 0, 0], lowerLegL: [80, 0, 0], spine: [30, 0, 0] }), E3({ head: [32, 0, 0] }), E3({ head: [0, 50, 0] }), E3({ head: [0, -50, 0], chest: [0, 25, 0] })];
export function standing(S, W, NB, P, q = {}) {      // the surface with each bone turned by q (a name -> a turn), the rest straight
  const n = P.length / 3, out = new Float64Array(P.length), { names, parent, R, turn, place } = S, A = [], X = []; names.forEach((b, i) => { const p = parent[i], t = q[b] || ONE; A.push(p < 0 ? t : qmul(A[p], t)); X.push(p < 0 ? R[b] : add(X[p], turned(A[p], sub(R[b], R[names[p]])))); });
  for (let i = 0; i < Math.min(NB, names.length); i++) { const t = qmul(A[i], qinv(turn[names[i]])), from = place[names[i]], M = [turned(t, [1, 0, 0]), turned(t, [0, 1, 0]), turned(t, [0, 0, 1])]; for (let v = 0; v < n; v++) { const w = W[v * NB + i]; if (!(w > 1e-3)) continue; const x = P[v * 3] - from[0], y = P[v * 3 + 1] - from[1], z = P[v * 3 + 2] - from[2]; for (let k = 0; k < 3; k++) out[v * 3 + k] += w * (M[0][k] * x + M[1][k] * y + M[2][k] * z + X[i][k]); } }
  return out;
}
function torn(rec, S, W, NB, P, I) {
  const cut = new Uint8Array(I.length / 3), most = rec.tear || 0; if (!most) return cut; const edge = (V, t) => { let m = 0; for (let k = 0; k < 3; k++) { const a = I[t + k] * 3, b = I[t + (k + 1) % 3] * 3; m = Math.max(m, Math.hypot(V[a] - V[b], V[a + 1] - V[b + 1], V[a + 2] - V[b + 2])); } return m; };
  for (const q of POSTURES()) { const V = standing(S, W, NB, P, q); for (let t = 0; t < I.length; t += 3) if (!cut[t / 3]) { const e = edge(V, t); if (e > 0.045 && e > most * Math.max(edge(P, t), 0.006)) cut[t / 3] = 1; } } return cut;
}

// ---------------------------------------------------------------------------------------------- hard pieces
// recipe.hard: { rest: the bone of whatever is no limb, limbs: [{ box: where the first cut is made, cuts: [{ bone, at, n }, ...] }], balls: [{ bone, at, r, like }], rods: [{ bone, from, to, r, like }] }. A cut is a plane through `at`; what lies
// beyond it (the way n points) follows `bone`, until the next cut. A piece that hangs together with nothing else needs no plane: whole: [x, y, z], a place on it. balls: a ball put into a joint, so that nobody sees between two
// pieces; rods: a round bar between two places, for a limb the maker hid (a thigh inside a case). Both are coloured like the surface nearest to `like`.
function pieces(rec, S, m, lod) {
  const pts = Array.from(m.P), tri = [], bone = [], corner = []; for (let c = 0; c < m.I.length; c++) corner.push([m.I[c], m.U[c * 2], m.U[c * 2 + 1], m.N[c * 3], m.N[c * 3 + 1], m.N[c * 3 + 2]]); const HR = rec.hard, rest = S.at(HR.rest || 'chest'); for (let t = 0; t < m.I.length; t += 3) { tri.push([corner[t], corner[t + 1], corner[t + 2]]); bone.push(rest); }
  const pt = (i) => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]], count = {};
  const cap = (stay, go) => {      // where two pieces came apart, each is closed: a fan from the middle of the opening
    const other = new Map(), next = new Map(); for (let t = 0; t < tri.length; t++) if (bone[t] === stay) for (let k = 0; k < 3; k++) other.set(tri[t][(k + 1) % 3][0] * 1e7 + tri[t][k][0], 1); for (let t = 0; t < tri.length; t++) if (bone[t] === go) for (let k = 0; k < 3; k++) { const p = tri[t][k], q = tri[t][(k + 1) % 3]; if (other.has(p[0] * 1e7 + q[0])) next.set(p[0], [p, q]); }
    const seen = new Set(), n0 = tri.length; for (const start of next.keys()) { if (seen.has(start)) continue; const loop = []; let k = start; while (next.has(k) && !seen.has(k)) { seen.add(k); const [p, q] = next.get(k); loop.push(p); k = q[0]; } if (loop.length < 3) continue;
      const mid = mul(loop.reduce((v, p) => add(v, pt(p[0])), [0, 0, 0]), 1 / loop.length), i = pts.length / 3; pts.push(...mid); let n = [0, 0, 0]; loop.forEach((p, q) => { n = add(n, cross(sub(pt(p[0]), mid), sub(pt(loop[(q + 1) % loop.length][0]), mid))); }); n = unit(n); const u = loop[0][1], v = loop[0][2], r = Math.max(...loop.map((p) => len(sub(pt(p[0]), mid)))) || 1, e = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), f = cross(n, e), grain = 0.012, on = (q, p, s) => { const d = sub(p, mid); return [q, clamp(u + dot(d, e) / r * grain, 0, 1), clamp(v + dot(d, f) / r * grain, 0, 1), n[0] * s, n[1] * s, n[2] * s]; };      // (wood is wood: the cap takes a patch of the picture beside the cut)
      loop.forEach((p, q) => { const w = loop[(q + 1) % loop.length], A = pt(p[0]), B = pt(w[0]); tri.push([on(p[0], A, 1), on(w[0], B, 1), on(i, mid, 1)]); bone.push(stay); tri.push([on(w[0], B, -1), on(p[0], A, -1), on(i, mid, -1)]); bone.push(go); }); }
    return tri.length - n0; };
  for (const l of HR.limbs) l.cuts.forEach((c, step) => {
    const go = S.at(c.bone), stay = step ? S.at(l.cuts[step - 1].bone) : l.from ? S.at(l.from) : rest, seeds = [], edges = [], shut = new Set(), key_ = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
    if (c.whole) { let best = Infinity; for (let t = 0; t < tri.length; t++) if (bone[t] === stay) { const d = len(sub(pt(tri[t][0][0]), c.whole)); if (d < best) { best = d; seeds[0] = t; } } }
    else for (const w of [c, ...(c.also || [])]) {      // (also: more planes that part the same piece from the rest)
      const n = unit(w.n), off = (i) => { const d = dot(sub(pt(i), w.at), n); return Math.abs(d) < 1e-7 ? 1e-7 : d; }, box = w.box || (step ? null : l.box), made_ = new Map(), count0 = tri.length, first = edges.length;
      const between = (a, b) => { const key = key_(a[0], b[0]), da = off(a[0]), db = off(b[0]), t = da / (da - db); let i = made_.get(key); if (i == null) { i = pts.length / 3; made_.set(key, i); pts.push(...add(pt(a[0]), sub(pt(b[0]), pt(a[0])), t)); if (shut.has(key)) { shut.add(key_(a[0], i)); shut.add(key_(i, b[0])); } } const q = [i]; for (let k = 1; k < 6; k++) q.push(a[k] + (b[k] - a[k]) * t); return q; };
      for (let t = 0; t < count0; t++) { if (bone[t] !== stay) continue; const T = tri[t]; if (box && !T.some((q) => inside(pt(q[0]), box))) continue; const s = T.map((q) => off(q[0]) > 0), up = s.filter(Boolean).length; if (!up) continue; if (up === 3) { seeds.push(t); continue; }
        const k = up === 1 ? s.indexOf(true) : s.indexOf(false), A = T[k], B = T[(k + 1) % 3], D = T[(k + 2) % 3], ab = between(A, B), ad = between(A, D), one = [A, ab, ad], two = [[ab, B, D], [ab, D, ad]];
        tri[t] = one; if (up === 1) { seeds.push(t); for (const q of two) { tri.push(q); bone.push(stay); } edges.push(1); shut.add(key_(ad[0], ab[0])); } else { for (const q of two) { seeds.push(tri.length); tri.push(q); bone.push(stay); } edges.push(1); shut.add(key_(ab[0], ad[0])); } }
      if (edges.length === first) throw new Error(`lod${lod}: a cut for ${c.bone} meets nothing at ${w.at}`);
    }
    if (!seeds.length) throw new Error(`lod${lod}: nothing lies beyond the cut for ${c.bone}`);
    // whatever hangs together with what is beyond, without crossing the cut, goes with it
    const byEdge = new Map(); for (let t = 0; t < tri.length; t++) if (bone[t] === stay) for (let k = 0; k < 3; k++) { const key = key_(tri[t][k][0], tri[t][(k + 1) % 3][0]); if (shut.has(key)) continue; let q = byEdge.get(key); if (!q) byEdge.set(key, q = []); q.push(t); }
    const work = seeds.slice(); for (const t of seeds) bone[t] = go; while (work.length) { const t = work.pop(); for (let k = 0; k < 3; k++) { const l2 = byEdge.get(key_(tri[t][k][0], tri[t][(k + 1) % 3][0])); if (l2) for (const q of l2) if (bone[q] === stay) { bone[q] = go; work.push(q); } } }
    count[c.bone] = bone.filter((b) => b === go).length;
    if (!cap(stay, go) && !c.whole) throw new Error(`lod${lod}: the cut for ${c.bone} does not go all the way round: the two sides still hang together somewhere`); if (!bone.includes(stay)) throw new Error(`lod${lod}: the cut for ${c.bone} leaves nothing behind it`); });
  const like = (at) => { let best = Infinity, q = null; for (const c of corner) { const d = len(sub(pt(c[0]), at)); if (d < best) { best = d; q = [c[1], c[2]]; } } return q; }, sheet = (nu, nv, q, uv, grain, place, closed) => {      // a grid wrapped round something: nu round, nv along; place(ring, step) -> [point, direction]
    const i0 = pts.length / 3, N = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = place(i / nu * Math.PI * 2, j / nv); pts.push(...p); N.push(n); }
    const on = (i, j) => { const k = j * (nu + 1) + i; return [i0 + k, clamp(uv[0] + (i / nu - 0.5) * grain, 0, 1), clamp(uv[1] + (j / nv - 0.5) * grain, 0, 1), ...N[k]]; }; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = on(i, j), c = on(i + 1, j), d = on(i + 1, j + 1), e = on(i, j + 1); if (j || !closed) { tri.push([a, c, e]); bone.push(q); } if (j < nv - 1 || !closed) { tri.push([c, d, e]); bone.push(q); } } };
  const nu = [18, 14, 10][lod] || 10, nv = [11, 8, 6][lod] || 6;
  for (const b of HR.balls || []) sheet(nu, nv, S.at(b.bone), like(b.like || b.at), b.grain ?? 0.01, (ph, v) => { const th = Math.PI * v, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; return [add(b.at, d, b.r), d]; }, true);
  for (const b of HR.rods || []) { const a = unit(sub(b.to, b.from)), e = unit(cross(Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a)), f = cross(e, a); sheet(nu, 1, S.at(b.bone), like(b.like || b.to), b.grain ?? 0.02, (ph, v) => { const d = add(mul(e, Math.cos(ph)), f, Math.sin(ph)); return [add(add(b.from, sub(b.to, b.from), v), d, b.r), d]; }, false); }
  return { pts: Float64Array.from(pts), tri, bone, count };
}

// corners that share a place, a direction, a spot on the picture and their bones are one vertex
function gather(corners, place, bones) {
  const at = new Map(), P = [], N = [], U = [], J = [], W = [], I = []; for (const c of corners) { const b = bones(c), u = Math.round(c.u * 8192), v = Math.round(c.v * 8192), x = Math.round(c.n[0] * 40), y = Math.round(c.n[1] * 40), z = Math.round(c.n[2] * 40), k = b.key ?? -1; let l = at.get(c.p); if (!l) at.set(c.p, l = []); let i = -1; for (const q of l) if (q[1] === u && q[2] === v && q[3] === x && q[4] === y && q[5] === z && q[6] === k) { i = q[0]; break; }
    if (i < 0) { i = P.length / 3; l.push([i, u, v, x, y, z, k]); P.push(...place(c.p)); N.push(...unit(c.n)); U.push(c.u, 1 - c.v); J.push(...b.j); W.push(...b.w); } I.push(i); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), U: Float32Array.from(U), J: Uint8Array.from(J), W: Float32Array.from(W), I: Uint32Array.from(I) };
}
const four = (W, o, NB) => { const l = []; for (let k = 0; k < NB; k++) if (W[o + k] > 0.02) l.push([W[o + k], k]); l.sort((a, b) => b[0] - a[0]); l.length = Math.min(4, l.length); while (l.length < 4) l.push([0, 0]); const s = l.reduce((v, q) => v + q[0], 0) || 1; return { j: l.map((q) => q[1]), w: l.map((q) => q[0] / s) }; };

// ---------------------------------------------------------------------------------------------- the whole of it
export function fit(rec, surfaces, o = {}) {
  const S = skeletonOf(rec), say = {}, lods = [], hard = !!rec.hard, curl = fingerBones(rec, S), swing = []; for (const w of rec.swing || []) swing.push({ bone: grow(S, w.name, w.from, w.at), axis: w.axis, angle: fixed(w.angle * RAD, 4), seconds: w.seconds });      // (swing: a pendulum, a sign: something that goes to and fro by itself)
  const surf = surfaces.map((s) => made(rec, s)); let fine = null;
  surf.forEach((m, k) => {
    let out; if (hard) { const p = pieces(rec, S, m, k), corners = []; p.tri.forEach((t, i) => { for (const c of t) corners.push({ p: c[0], u: c[1], v: c[2], n: [c[3], c[4], c[5]], b: p.bone[i] }); }); out = gather(corners, (i) => [p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]], (c) => ({ j: [c.b, 0, 0, 0], w: [1, 0, 0, 0], key: c.b })); if (!k) Object.assign(say, p.count); }
    else {
      let w; if (!fine) { w = weigh(rec, S, m); Object.assign(say, w.say); w = fingerWeights(rec, S, m, w); fine = { ...w, P: m.P, grid: hash(m.P, 0.02) }; }
      else w = { W: carry(fine, m.P), NB: fine.NB };
      const gone = torn(rec, S, w.W, w.NB, m.P, m.I), corners = [], cache = new Map(), of = (i) => { let q = cache.get(i); if (!q) cache.set(i, q = four(w.W, i * w.NB, w.NB)); return q; }; let cut = 0; for (let t = 0; t < m.I.length; t += 3) { if (gone[t / 3]) { cut++; continue; } for (let c = t; c < t + 3; c++) corners.push({ p: m.I[c], u: m.U[c * 2], v: m.U[c * 2 + 1], n: [m.N[c * 3], m.N[c * 3 + 1], m.N[c * 3 + 2]] }); }
      out = gather(corners, (i) => [m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]], (c) => of(c.p)); if (cut) say[`lod${k} cut`] = cut; }
    lods.push({ name: `lod${k}`, ...out }); });
  const info = { format: 'arcadia.person/1', name: rec.name, label: rec.label || rec.name, credit: rec.credit || '', height: fixed(rec.height, 3), ...(rec.pace ? { pace: rec.pace } : {}), bones: S.names.map((n, i) => ({ name: n, parent: S.parent[i], pos: S.R[n].map((v) => fixed(v, 4)) })), scale: fixed(S.hip / 0.78, 4),
    bind: { pos: S.names.map((n) => S.place[n].map((v) => fixed(v, 4))), turn: S.names.map((n) => S.turn[n].map((v) => fixed(v, 5))) }, material: rec.material || {}, cloth: rec.cloth || null, ...(rec.glow ? { glow: rec.glow } : {}), curl, ...(swing.length ? { swing } : {}), ...(rec.keep ? { keep: rec.keep } : {}), ...(rec.still ? { still: true } : {}), lods: lods.map((l) => ({ name: l.name, triangles: l.I.length / 3, vertices: l.P.length / 3 })) };
  return { info, lods, skeleton: S, say, fine, surfaces: surf };
}
// the weights of the fine surface at the points of a coarser one: from the three nearest
function hash(P, cell) { const g = new Map(), key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791); for (let i = 0; i < P.length / 3; i++) { const k = key(Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell)); let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); } return { near(x, y, z, most = 3) { const X = Math.floor(x / cell), Y = Math.floor(y / cell), Z = Math.floor(z / cell); for (let r = 1; r < 12; r++) { const l = []; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const q = g.get(key(X + a, Y + b, Z + c)); if (q) for (const i of q) l.push([Math.hypot(P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z), i]); } if (l.length >= most) { l.sort((p, q) => p[0] - q[0]); if (l[most - 1][0] <= r * cell || r > 3) return l.slice(0, most); } } return []; } }; }
function carry(fine, P) { const NB = fine.NB, n = P.length / 3, W = new Float32Array(n * NB); for (let i = 0; i < n; i++) { const l = fine.grid.near(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let s = 0; for (const [d, j] of l) { const w = 1 / Math.max(1e-5, d); s += w; for (let k = 0; k < NB; k++) W[i * NB + k] += fine.W[j * NB + k] * w; } if (s) for (let k = 0; k < NB; k++) W[i * NB + k] /= s; else W[i * NB + 1] = 1; } return W; }

// A person's corners in a pose, as the card would draw them. quat: four numbers a bone; move: how far the hips went
export function bend(info, L, quat, move = [0, 0, 0]) {
  const B = info.bones, A = [], X = [], M = [], n = L.P.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3); B.forEach((b, i) => { const q = quat ? [quat[i * 4], quat[i * 4 + 1], quat[i * 4 + 2], quat[i * 4 + 3]] : ONE, p = b.parent; A.push(p < 0 ? q : qmul(A[p], q)); X.push(p < 0 ? b.pos : add(X[p], turned(A[p], add(sub(b.pos, B[p].pos), b.name === 'hips' ? move : [0, 0, 0])))); const t = qmul(A[i], qinv(info.bind.turn[i])); M.push([turned(t, [1, 0, 0]), turned(t, [0, 1, 0]), turned(t, [0, 0, 1])]); });
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) { const w = L.W[v * 4 + k]; if (!(w > 0)) continue; const b = L.J[v * 4 + k], m = M[b], f = info.bind.pos[b], x = L.P[v * 3] - f[0], y = L.P[v * 3 + 1] - f[1], z = L.P[v * 3 + 2] - f[2]; for (let c = 0; c < 3; c++) { P[v * 3 + c] += w * (m[0][c] * x + m[1][c] * y + m[2][c] * z + X[b][c]); N[v * 3 + c] += w * (m[0][c] * L.N[v * 3] + m[1][c] * L.N[v * 3 + 1] + m[2][c] * L.N[v * 3 + 2]); } }
  for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; for (let c = 0; c < 3; c++) N[v * 3 + c] /= l; } return { P, N, U: L.U, I: L.I, joints: X };
}
