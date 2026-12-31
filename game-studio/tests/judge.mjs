// A judge of what is handed to the graphics card, who knows nothing of how it is decided. In every pass he writes down which things were given over
// and where they stood (out of lists, out of pages, or one by one); then he looks himself, corner by corner, who can be seen and whose shadow falls
// into what is seen, and says who is missing and how many were not needed.
//
//   const J = judge(E);      J.look() after a frame -> { picture: { due, given, spare, hidden, small, missing: [names] }, maps: [{ name, due, held, spare, late, missing }] }
import { SIGHT, planesOf, inPlanes, cornersOf, slab, reachOf, throwsInto, lightAxes, invert, boxOf, REACH } from '../engine/render/sight.js';

const HAIR = 0.996;      // (the picture is shaken by less than a pixel from frame to frame: the very edge is not judged)
export function judge(E) {
  const { THREE, renderer, scene, camera } = E.three, V = E.see, C = E.crowd, D = renderer.drawingPipeline, held = new Map(), corners = new WeakMap(), M = new THREE.Matrix4(); let picture = null, tick = 0;
  // ---- who was given over: called when three has its list for a pass
  const was = D.project; D.project = function (object, cam, order, list, clip) { was.call(this, object, cam, order, list, clip); if (object === scene) note(cam, list); };
  const lists = () => { const m = new Map(); for (const K of C.kins) for (const at of K.at) for (const L of at || []) if (L) m.set(L.mesh, L); return m; };
  function note(cam, list) {
    const got = new Map(), of = lists(), at = byPlace(); let hands = 0; for (const item of [...list.opaque, ...list.transparent, ...(list.transparentDoublePass || [])]) {
      const q = item.object; hands++; if (of.has(q)) { const L = of.get(q), A = q.instanceMatrix.array; for (let i = 0; i < q.count; i++) got.set(L.have[i].mesh, A.slice(i * 16, i * 16 + 16)); }
      else if (q.userData.page) { const P = q.userData.page, slot = P.book.slot; for (const p of P.parts) if (p[slot]?.on && p[slot].page === P) got.set(p.mesh, Float32Array.from(p.now)); }
      else got.set(at.get(q.matrixWorld) || q, Float32Array.from(q.matrixWorld.elements)); }
    const P = V.pass; if (!P) { if (cam.isPerspectiveCamera) picture = { got, hands, tick }; return; }
    const K = P.K, key = K.cube ? K.sides[P.side] : K; let h = held.get(key); if (!h) held.set(key, h = { K, side: P.side, still: new Map(), moving: new Map() });
    if (K.todo === 'fresh' || K.todo === 'moved') { if (P.list === K.list) { h.still = got; if (K.todo === 'fresh' && !K.movers.length) h.moving = new Map(); } else h.moving = got; } else { h.still = new Map(); h.moving = got; } h.hands = (h.tick === tick ? h.hands : 0) + hands; h.tick = tick; }
  // (a thing that was cut into pieces, or made simpler for a shadow, goes under another name: but it stands where the thing itself stands)
  const byPlace = () => { const m = new Map(); for (const i of V.now) { const q = V.slots[i]?.o; if (q?.isMesh) m.set(q.matrixWorld, q); } return m; };

  // ---- who there is: every mesh of every thing, and where it stands
  const some = (g) => { let s = corners.get(g); if (s) return s; const p = g.attributes.position, I = g.index, n = Math.min(I ? I.count : p.count, g.drawRange.count), k = Math.min(n, 40); s = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const j = Math.floor(i * n / k), v = I ? I.getX(j) : j; s[i * 3] = p.getX(v); s[i * 3 + 1] = p.getY(v); s[i * 3 + 2] = p.getZ(v); } corners.set(g, s); return s; };
  function all() {
    const out = []; for (const k of C.known) { if (k.e.hidden) continue; for (const p of k.parts) out.push({ mesh: p.mesh, geo: p.geo, k, casts: p.cast, at: M.multiplyMatrices(k.e.node.matrix, p.turned || k.e.turns ? p.mesh.matrix : ONE).elements.slice(), name: `${k.e.kind}${k.e.id != null ? '#' + k.e.id : ''}` }); }
    for (const e of E.entities) { if (e.kin || e.set || e.hidden || e.parked || !e.node.visible) continue; for (const q of e.node.children) if (q.isMesh && q.visible && q !== e.xnode && !q.isSkinnedMesh && !q.isInstancedMesh && !q.geometry.isInstancedBufferGeometry) out.push({ mesh: q, geo: null, k: null, casts: q.castShadow, at: q.matrixWorld.elements.slice(), name: e.kind + '#' + e.id }); }
    return out; }
  const ONE = new THREE.Matrix4(), pts = (it) => { if (it.pts) return it.pts; const g = it.geo || it.mesh.geometry, s = some(g), e = it.at, o = it.pts = new Float64Array(s.length); for (let i = 0; i < s.length; i += 3) { const x = s[i], y = s[i + 1], z = s[i + 2]; o[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; o[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; o[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } return o; };
  const B = new Float64Array(SIGHT), box = (it) => { const g = it.geo || it.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; boxOf(it.at, b.min.toArray(), b.max.toArray(), B, 0); return B; };
  const far = (a, b) => Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) + 0.5 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], a[4] - b[4], a[5] - b[5], a[6] - b[6], a[8] - b[8], a[9] - b[9], a[10] - b[10]);

  function look() {
    const eye = V.frozen || camera, vp = M.clone().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).elements, items = all(), F = V.flags(), out = { picture: null, maps: [] }, P = planesOf(vp, V.zero, new Float64Array(24)), eyeAt = eye.matrixWorld.elements;
    const flagOf = (it) => { const i = it.k && C.stats.on ? it.k.slot?.i : it.mesh.sight; return i === undefined ? 0 : F[i]; };
    { const R = out.picture = { due: 0, given: 0, spare: 0, hidden: 0, small: 0, hands: picture?.hands || 0, missing: [] }, got = picture.got;
      for (const it of items) {
        const s = pts(it); let seen = false; for (let i = 0; i < s.length && !seen; i += 3) { const x = s[i], y = s[i + 1], z = s[i + 2], w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15], a = vp[2] * x + vp[6] * y + vp[10] * z + vp[14]; seen = w > 0.02 && Math.abs(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) <= w * HAIR && Math.abs(vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) <= w * HAIR && a <= w && a >= (V.zero ? 0 : -w); }
        const at = got.get(it.mesh); if (at) { R.given++; if (!inPlanes(P, box(it), 0)) R.spare++; if (at && !(it.k && it.k.g < 1) && F && far(at, it.at) > 1e-3 && !(flagOf(it) & 8)) R.missing.push(`${it.name} is drawn ${far(at, it.at).toFixed(3)} m from where it stands`); }
        if (!seen) continue; R.due++; if (at) continue; const f = flagOf(it); if (f & 4) { R.hidden++; if (it.k) inside(it, R); if (J.walls) behind(it, [eyeAt[12], eyeAt[13], eyeAt[14]], vp, R); } else if (f & 8) { R.small++; const b = box(it), d = Math.hypot(b[0] - eyeAt[12], b[1] - eyeAt[13], b[2] - eyeAt[14]); if (2 * b[6] * eye.projectionMatrix.elements[5] * E.canvas.height / 2 / d > 9) R.missing.push(`${it.name} was taken for too small`); } else R.missing.push(`${it.name}, flag ${f}`); } }
    for (const [key, h] of held) if (h.K.light.visible !== false && E.three.casters.has(h.K.light)) out.maps.push(map(h, key, items, eye));
    tick++; return out;
  }
  // (hidden: asked with a box, so the thing must be inside it)
  const inside = (it, R) => { const o = it.k.slot.i * SIGHT, b = V.B, s = pts(it); for (let i = 0; i < s.length; i += 3) for (let c = 0; c < 3; c++) if (Math.abs(s[i + c] - b[o + c]) > b[o + 3 + c] + 2e-3) { R.missing.push(`${it.name} was asked for with a box it is not in`); return; } };
  // ...and, in a world where only boxes hide anything (J.walls: those things), a ray from the eye to every one of its corners that is in view must meet one of them first
  function behind(it, eye, vp, R) {
    const s = pts(it); for (let i = 0; i < s.length; i += 3) {
      const x = s[i], y = s[i + 1], z = s[i + 2], w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; if (!(w > 0.02 && Math.abs(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) <= w && Math.abs(vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) <= w)) continue;
      const d = [x - eye[0], y - eye[1], z - eye[2]]; let met = false; for (const e of J.walls) { if (e.gone || e.hidden) continue; const m = e.node.matrix.elements, h = e.def.size.map((v) => v / 2); let t0 = 0, t1 = 1; const o = [eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]]; for (let k = 0; k < 3 && t0 <= t1; k++) { const a = [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]], p = a[0] * o[0] + a[1] * o[1] + a[2] * o[2] - (k === 1 ? h[1] : 0), v = a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h[k]) t1 = -1; continue; } let u0 = (-h[k] - p) / v, u1 = (h[k] - p) / v; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); } if (t0 <= t1 && t0 > 0) { met = true; break; } }
      if (!met) { R.missing.push(`${it.name} was hidden, and a ray reaches it`); return; } } }
  const L = new Float64Array(9), inv = new Float64Array(16), eight = new Float64Array(24), S8 = new Float64Array(24), reach = new Float64Array(REACH);
  function map(h, key, items, eye) {
    const { K } = h, R = { name: K.cube ? `lantern ${E.three.casters.size}, side ${h.side}` : K.cascade != null ? `cascade ${K.cascade}` : 'one map', due: 0, held: h.still.size + h.moving.size, spare: 0, late: 0, hands: h.tick === tick ? h.hands : 0, missing: [] }, of = (m) => h.moving.get(m) || h.still.get(m);
    if (K.cube) {
      const ways = V.zero ? [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] : [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], w = ways[h.side], a = w.findIndex((v) => v), s = w[a], c = K.at;
      for (const it of items) { if (!it.casts) continue; const q = pts(it); let into = false; for (let i = 0; i < q.length && !into; i += 3) { const d = [q[i] - c[0], q[i + 1] - c[1], q[i + 2] - c[2]], t = d[a] * s; into = t > 0.13 && Math.hypot(...d) < K.far * 0.98 && [0, 1, 2].every((k) => k === a || Math.abs(d[k]) < t * 0.99); } const at = of(it.mesh); if (!into) continue; R.due++; if (!at) R.missing.push(it.name); else if (far(at, it.at) > 0.03) R.missing.push(`${it.name} is held ${far(at, it.at).toFixed(3)} m from where it stands`); } return R; }
    // the part of what is seen that this map lights: four sides of the view and two depths; a corner of a thing is sent along the light
    const e = eye.matrixWorld.elements, csm = V.csm, near = eye.near, end = eye.far; lightAxes(K.dir[0], K.dir[1], K.dir[2], L); let d0 = near, d1 = end; if (K.cascade != null) { const b = csm._cascades[K.cascade], span = Math.min(csm.maxFar, end) - near; d0 = near + span * b.x * 1.02; d1 = near + span * b.y * 0.98; }
    if (K.todo === 'plain' || !K.half) { const l = K.light, t = l.target.position, d = [t.x - l.position.x, t.y - l.position.y, t.z - l.position.z]; lightAxes(...d, L); }
    const p = eye.projectionMatrix.elements, sides = [[p[0], 1], [p[0], -1], [p[5], 1], [p[5], -1]].map(([f, s], k) => { const u = k < 2 ? 0 : 4; return [0, 1, 2].map((c) => -s * e[u + c] * f / HAIR - e[8 + c]); }), base = [e[12], e[13], e[14]], ahead = [-e[8], -e[9], -e[10]], dir = [L[6], L[7], L[8]];
    const half = K.cascade == null ? (K.want.half || K.camera.right) * 0.98 : Infinity, mid = K.cascade == null ? K.want.at : null, tex = K.texel || 0.05;
    invert(M.clone().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).elements, inv); cornersOf(inv, V.zero, eight); slab(eight, (d0 - near) / (end - near), (d1 - near) / (end - near), S8); reachOf(S8, L, reach, tex * 6 + 0.1);
    for (const it of items) {
      if (!it.casts) continue; const at = of(it.mesh), b = box(it); if (at && !throwsInto(reach, L, b, 0)) R.spare++; if (b[6] < tex * 1.02) continue; const q = pts(it); let into = false;
      for (let i = 0; i < q.length && !into; i += 3) {
        let long = 90; const o = [q[i] - base[0], q[i + 1] - base[1], q[i + 2] - base[2]]; if (mid) { const m = [q[i] - mid[0], q[i + 1] - mid[1], q[i + 2] - mid[2]]; if (Math.abs(L[0] * m[0] + L[1] * m[1] + L[2] * m[2]) > half || Math.abs(L[3] * m[0] + L[4] * m[1] + L[5] * m[2]) > half || L[6] * m[0] + L[7] * m[1] + L[8] * m[2] < 1) continue; long = Math.min(long, K.camera.far - 1 - (L[6] * m[0] + L[7] * m[1] + L[8] * m[2])); }      // (the map reaches no further than its camera sees)
        let t0 = 0, t1 = long; const cut = (n, c) => { const a = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] - c, g = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]; if (Math.abs(g) < 1e-9) { if (a < 0) t1 = -1; } else if (g > 0) t0 = Math.max(t0, -a / g); else t1 = Math.min(t1, -a / g); }; for (const n of sides) cut(n, 0); cut(ahead, d0); cut(ahead.map((v) => -v), -d1); into = t1 - t0 > 1e-3; }
      if (!into) continue; R.due++; if (!at) { R.missing.push(it.name); if (process.env.WHY && it.k) { const t = it.k.slot, i = t?.i; console.log('WHY', it.name, 'todo', K.todo, 'casts', t?.casts, 'loose', it.k.loose, 'out', it.k.out, 'known', C.members.includes(it.k), 'slot', V.slots[i] === t, 'moves', t?.moves, 'inBox', V.shade.inBox(K, V.B[i * SIGHT], V.B[i * SIGHT + 1], V.B[i * SIGHT + 2], V.B[i * SIGHT + 6]), 'throws', throwsInto(K.R, K.L, V.B, i), 'mine', throwsInto(reach, L, b, 0), 'odo', t?.odo, 'laid', K.laid.has(t), 'drawn', h.tick === tick, 'half', K.half, 'want', K.want.half, 'near', K.movers.includes(i)); } } else { const d = far(at, it.at); if (d > tex * 0.5 + 2e-3) R.missing.push(`${it.name} is held ${d.toFixed(3)} m from where it stands (a pixel is ${tex.toFixed(3)})`); else if (d > 1e-3) R.late++; } }
    return R; }
  const J = { look, forget() { held.clear(); }, held, walls: null }; return J;
}
