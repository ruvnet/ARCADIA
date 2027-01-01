// Soft things as they are drawn: cloth and soft balls (soft/sheet.js has their points, jolt/soft.js moves them). The physics works on a net
// that is coarse; what is seen is a finer skin laid through it, bent as a spline bends, with its normals worked out afresh for every picture,
// so that a fold is round and a strip has no seam where it leaves the band. One material for all cloth: colour, second colour and pattern
// belong to each piece (mesh.userData.cloth), so a street of curtains compiles one shader.
//
//   const softs = createSofts(E);      softs.wear(e, soft)   a thing of the kit that is soft, drawn at rest (engine.js: E.make)
//   softs.live(e, S)                   from now on it is drawn where its simulation S has it      softs.frame(alpha)   once a picture
//   softs.watched = () => [x, y, z] | null   the player's feet, if somebody is playing: a cloth between them and the camera is thinned
import { THREE, TSL } from './lib.js';
import { sheetOf, netOf } from '../soft/sheet.js';
import { toLinear } from './geometry.js';
const { Fn, float, vec2, vec3, attribute, uniform, mix, smoothstep, clamp, fract, floor, abs, length, min, max, mod, step, sin, normalWorld, dot, select, atan, bool, screenCoordinate } = TSL;

export const PATTERNS = ['plain', 'stripes', 'border', 'disc', 'checks', 'waves'];
const ZERO = new THREE.Vector4(0, 0, 0, 0), of = (k) => uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData[k] || ZERO); });

export function clothMaterial(U, o = {}) {
  const m = o.cheap ? new THREE.MeshLambertNodeMaterial() : new THREE.MeshStandardNodeMaterial(), A = of('cloth'), B = of('cloth2'), K = of('piece'), tint = of('tint'), at = attribute('rest', 'vec3');      // at: metres from the middle of the top edge, or a place on a ball; piece: pattern, width, height, how much of it is there to be seen
  const line = (d, w, f) => float(1).sub(smoothstep(w.sub(f), w.add(f), d));      // 1 inside a width, with an edge one pixel soft (f: a pixel, in the measure of d)
  const color = Fn(() => {
    const p = K.x, x = at.x, y = at.y.negate(), W = K.y, H = K.z, side = min(W.mul(0.5).sub(abs(x)), min(y, H.sub(y)));      // side: how far in from the nearest edge
    // px: how much cloth a pixel covers, in metres. What repeats so many times a metre is there in full while a pixel holds less than a quarter of one, and has run into its mean at six tenths: else it would crawl
    const wide = at.fwidth(), px = max(max(wide.x, wide.y), wide.z).max(1e-4).toVar(), seen = (often) => float(1).sub(smoothstep(0.25, 0.6, px.mul(often)));
    const stripes = mix(float(0.26), line(abs(fract(x.div(0.26).add(0.25)).sub(0.5)), float(0.13), px.div(0.26)), seen(3.85)), border = line(abs(side.sub(0.075)), float(0.022), px), disc = line(abs(length(vec2(x, y.sub(H.mul(0.5)))).sub(min(W, H).mul(0.12))), min(W, H).mul(0.12), px);
    const g = abs(fract(vec2(x, y).div(0.12)).sub(0.5)), checks = mix(float(0.5), line(g.x, float(0.25), px.div(0.12)).add(line(g.y, float(0.25), px.div(0.12))).mul(0.5), seen(8.3));
    // scales that lie over one another like tiles, each a fan of rings: an old pattern for water
    const R = float(0.13), ring = (row) => { const v = y.div(R.mul(0.5)).add(row), r = floor(v), c = vec2(fract(x.div(R.mul(2)).add(mod(r, 2).mul(0.5))).sub(0.5).mul(2), fract(v).mul(0.5).add(float(row).mul(-0.5)).add(0.5)); return length(c); };
    const d0 = ring(0), d = select(d0.lessThan(1), d0, ring(1).min(1.0)), waves = mix(float(0.4), line(abs(fract(d.mul(3.0)).sub(0.5)), float(0.2), px.mul(3).div(R)), seen(23));
    const dir = at.normalize(), turn = abs(fract(atan(dir.z, dir.x).div(6.28318).mul(4)).sub(0.5)), gores = max(line(turn, float(0.25), turn.fwidth().max(1e-4)), step(0.93, abs(dir.y)));      // (a ball: eight gores, and a cap at each end)
    const k = select(p.lessThan(0.5), 0, select(p.lessThan(1.5), stripes, select(p.lessThan(2.5), border, select(p.lessThan(3.5), disc, select(p.lessThan(4.5), checks, select(p.lessThan(5.5), waves, gores))))));
    const hem = select(p.lessThan(5.5), float(1).sub(float(1).sub(smoothstep(0.008, 0.016, side)).mul(0.2).mul(min(float(0.012).div(px), 1))), 1), weave = sin(x.mul(1000)).mul(sin(y.mul(1000))).mul(0.10).mul(seen(159)), slub = sin(y.mul(410).add(sin(x.mul(17)).mul(1.7))).mul(sin(x.mul(23)).mul(0.5).add(0.5)).mul(0.045).mul(seen(65));      // threads close to, and here and there a thicker one
    return mix(A.rgb, B.rgb, k).mul(hem).mul(weave.add(slub).add(1));
  });
  const c = color(), base = mix(c, tint.rgb, tint.a), back = max(dot(normalWorld.negate(), U.sunDir), 0);      // the sun on the other side shows through what is thin
  m.colorNode = mix(base, vec3(0.45, 0.445, 0.435), U.clay); m.emissiveNode = c.mul(U.sunColor).mul(back).mul(A.a).add(tint.rgb.mul(tint.a).mul(0.4)); if (o.cheap) m.setupEnvironment = () => null; else { m.roughnessNode = float(0.86); m.metalnessNode = float(0); }
  // what hangs between the player and whoever watches them is thinned to a veil of dots (frame, below)
  const dots = fract(sin(dot(floor(screenCoordinate.xy), vec2(12.9898, 78.233))).mul(43758.5453)); m.maskNode = K.w.lessThan(0.999).select(dots.lessThan(K.w), true); m.maskShadowNode = bool(true);
  m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; m.name = 'cloth'; return m;
}

// The finer skin of a sheet. fine: how many of its squares to one of the net's, a side. set(points) works it all out again.
function skinOfSheet(M, fine) {
  const { cols, rows, per, n, cut, at, size: [w, h] } = M, fc = per * fine + 1, fr = rows * fine + 1, N = n * fc * fr, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 3), idx = [], num = (r, s, j) => (r * n + s) * fc + j;
  // how much of which point goes into each place across (a list of eight numbers a place: four points, four shares), and the same down
  const across = new Float32Array((rows + 1) * n * fc * 4), from = new Int32Array((rows + 1) * n * fc * 4), spline = (t) => { const t2 = t * t, t3 = t2 * t; return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]; };
  for (let r = 0; r <= rows; r++) for (let s = 0; s < n; s++) for (let j = 0; j < fc; j++) {
    const i = Math.min(per - 1, Math.floor(j / fine)), k = spline((j - i * fine) / fine), c = s * per + i, q = ((r * n + s) * fc + j) * 4, whole = r <= cut, lo = whole ? 0 : s * per, hi = whole ? cols : (s + 1) * per, pt = (cc) => at(r, cc, cc <= s * per + per && cc >= s * per ? s : Math.max(0, Math.min(n - 1, Math.floor(cc / per))));
    const put = (slot, cc, share) => { from[q + slot] = pt(cc); across[q + slot] += share; };
    put(1, c, k[1]); put(2, c + 1, k[2]); if (c - 1 >= lo) put(0, c - 1, k[0]); else { from[q] = from[q + 1]; across[q + 1] += 2 * k[0]; across[q + 2] -= k[0]; } if (c + 2 <= hi) put(3, c + 2, k[3]); else { from[q + 3] = from[q + 2]; across[q + 2] += 2 * k[3]; across[q + 1] -= k[3]; }
  }
  const down = []; for (let r = 0; r < fr; r++) { const i = Math.min(rows - 1, Math.floor(r / fine)), k = spline((r - i * fine) / fine), a = [Math.max(0, i - 1), i, i + 1, Math.min(rows, i + 2)], b = k.slice(); if (i === 0) { b[1] += 2 * k[0]; b[2] -= k[0]; b[0] = 0; } if (i === rows - 1) { b[2] += 2 * k[3]; b[1] -= k[3]; b[3] = 0; } down.push([a, b]); }
  // each place's neighbours: over a cut only where the band is whole
  const L = new Int32Array(N), Rn = new Int32Array(N), Up = new Int32Array(N), Dn = new Int32Array(N);
  for (let r = 0; r < fr; r++) for (let s = 0; s < n; s++) for (let j = 0; j < fc; j++) { const q = num(r, s, j), whole = r <= cut * fine; L[q] = j > 0 ? q - 1 : s > 0 && whole ? num(r, s - 1, fc - 2) : q; Rn[q] = j < fc - 1 ? q + 1 : s < n - 1 && whole ? num(r, s + 1, 1) : q; Up[q] = r > 0 ? num(r - 1, s, j) : q; Dn[q] = r < fr - 1 ? num(r + 1, s, j) : q;
    uv[q * 3] = ((s * per + j / fine) / cols - 0.5) * w; uv[q * 3 + 1] = -r / fine / rows * h; if (r < fr - 1 && j < fc - 1) { const b = num(r + 1, s, j); idx.push(q, b, q + 1, b, b + 1, q + 1); } }
  const mid = new Float32Array((rows + 1) * n * fc * 3);
  return { pos, nor, uv, index: N > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), set(P) {
    for (let q = 0, o = 0; q < from.length; q += 4, o += 3) { const a = from[q] * 3, b = from[q + 1] * 3, c = from[q + 2] * 3, d = from[q + 3] * 3, A = across[q], B = across[q + 1], C = across[q + 2], D = across[q + 3]; mid[o] = P[a] * A + P[b] * B + P[c] * C + P[d] * D; mid[o + 1] = P[a + 1] * A + P[b + 1] * B + P[c + 1] * C + P[d + 1] * D; mid[o + 2] = P[a + 2] * A + P[b + 2] * B + P[c + 2] * C + P[d + 2] * D; }
    const row = n * fc * 3; for (let r = 0, o = 0; r < fr; r++) { const [i, k] = down[r], a = i[0] * row, b = i[1] * row, c = i[2] * row, d = i[3] * row, [A, B, C, D] = k; for (let q = 0; q < row; q++, o++) pos[o] = mid[a + q] * A + mid[b + q] * B + mid[c + q] * C + mid[d + q] * D; }
    for (let q = 0; q < N; q++) { const l = L[q] * 3, r = Rn[q] * 3, u = Up[q] * 3, d = Dn[q] * 3, ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = 1 / (Math.sqrt(x * x + y * y + z * z) || 1), o = q * 3; nor[o] = x * m; nor[o + 1] = y * m; nor[o + 2] = z * m; }
  } };
}
// The finer skin of a ball: each edge of the net gets a point of its own, lifted to where the surface would be if it were round there.
function skinOfNet(M) {
  const n = M.count, F = M.faces, mid = new Map(), E = [], idx = [], between = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let m = mid.get(k); if (m == null) { m = n + E.length / 2; E.push(a, b); mid.set(k, m); } return m; };
  for (let i = 0; i < F.length; i += 3) { const a = F[i], b = F[i + 1], c = F[i + 2], x = between(a, b), y = between(b, c), z = between(c, a); idx.push(a, x, z, b, y, x, c, z, y, x, y, z); }
  const N = n + E.length / 2, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 3);
  return { pos, nor, uv, index: new Uint16Array(idx), set(P) {
    nor.fill(0); pos.set(P.subarray(0, n * 3));
    for (let i = 0; i < F.length; i += 3) { const a = F[i] * 3, b = F[i + 1] * 3, c = F[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { nor[o] += x; nor[o + 1] += y; nor[o + 2] += z; } }
    const unit = (o) => { const m = 1 / (Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1); nor[o] *= m; nor[o + 1] *= m; nor[o + 2] *= m; }; for (let i = 0; i < n; i++) unit(i * 3);
    for (let i = 0, o = n * 3; i < E.length; i += 2, o += 3) { const a = E[i] * 3, b = E[i + 1] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], ka = (dx * nor[a] + dy * nor[a + 1] + dz * nor[a + 2]) / 2, kb = -(dx * nor[b] + dy * nor[b + 1] + dz * nor[b + 2]) / 2;
      for (let k = 0; k < 3; k++) { pos[o + k] = (P[a + k] + P[b + k]) / 2 - 0.375 * (ka * nor[a + k] + kb * nor[b + k]); nor[o + k] = nor[a + k] + nor[b + k]; } unit(o); }
  } };
}

// how free each point of a sheet is to swing: 0 where it is held, 1 farthest from there
const looseOf = (M) => { const W = new Float32Array(M.count); let top = 1e-6; for (let i = 0; i < M.count; i++) { let d = 1e9; for (let j = 0; j < M.count; j++) if (M.held[j]) d = Math.min(d, Math.hypot(M.rest[i * 3] - M.rest[j * 3], M.rest[i * 3 + 1] - M.rest[j * 3 + 1])); W[i] = d === 1e9 ? 0 : d; top = Math.max(top, W[i]); } for (let i = 0; i < M.count; i++) W[i] = Math.pow(W[i] / top, 1.4); return W; };

export function createSofts(E) {
  const { world, U } = E.three, all = new Set(); let cloth = null, turn = 0; const lin = (c) => c.map(toLinear);
  const build = (soft, M) => {
    const sheet = M.kind === 'sheet', skin = sheet ? skinOfSheet(M, E.SOFT ? 1 : E.LOW || E.tier === 'low' ? 2 : 3) : skinOfNet(M), g = new THREE.BufferGeometry(), dyn = (a, k) => { const b = new THREE.BufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', dyn(skin.pos, 3)); g.setAttribute('normal', dyn(skin.nor, 3)); if (!sheet) { skin.set(M.rest); skin.uv.set(skin.pos); } g.setAttribute('rest', new THREE.BufferAttribute(skin.uv, 3)); g.setIndex(new THREE.BufferAttribute(skin.index, 1)); g.boundingSphere = new THREE.Sphere();
    const m = new THREE.Mesh(g, cloth ||= clothMaterial(U, { cheap: E.SOFT })); m.castShadow = !E.SOFT; m.receiveShadow = true; m.name = 'soft';
    const a = lin(soft.color), b = lin(soft.trim || soft.color); m.userData.cloth = new THREE.Vector4(a[0], a[1], a[2], sheet ? { silk: 0.3, cotton: 0.17, canvas: 0.05 }[M.cloth] ?? 0.17 : 0.08); m.userData.cloth2 = new THREE.Vector4(b[0], b[1], b[2], 1); m.userData.piece = new THREE.Vector4(sheet ? Math.max(0, PATTERNS.indexOf(soft.pattern)) : 6, sheet ? M.size[0] : 0, sheet ? M.size[1] : 0, 1);
    return { mesh: m, skin, M };
  };
  // the points as they are now, through the skin and into what the card draws
  const lay = (B, P) => { B.skin.set(P); const g = B.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const s = g.boundingSphere; s.center.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); s.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 0.05; };
  const S = {
    count: () => all.size,
    // soft: what the kit says of it: { size, pin, slits, cloth, color, trim, pattern } or { radius, color, trim }
    wear(e, soft) { const M = soft.radius ? netOf(soft.radius) : sheetOf(soft), B = build(soft, M); if (soft.radius) { for (let i = 1; i < M.rest.length; i += 3) M.rest[i] += soft.radius; } lay(B, M.rest); e.mesh.geometry.dispose(); e.node.remove(e.mesh); e.mesh = B.mesh; e.node.add(B.mesh); e.tris = B.skin.index.length / 3; e.soft = soft; },
    live(e, sim) { const B = build(e.soft, sim.made), P = new Float32Array(sim.points.length), one = { e, sim, B, P }; B.mesh.frustumCulled = true; world.add(B.mesh); e.mesh.visible = false; all.add(one); const was = e.onRemove; e.onRemove = () => { was?.(); S.rest(one); }; lay(B, sim.points); return one; },
    still(e) { for (const one of all) if (one.e === e) S.rest(one); },      // it is drawn as it was put down, again
    rest(one) { if (!all.delete(one)) return; world.remove(one.B.mesh); one.B.mesh.geometry.dispose(); if (one.e.mesh) one.e.mesh.visible = true; },
    // who is watched, and from where: a cloth that comes between the two is thinned, so that nobody plays with a curtain over their eyes
    veil(one, eye, who, dt) { const s = one.B.mesh.geometry.boundingSphere, c = s.center, ax = who[0] - eye.x, ay = who[1] + 1 - eye.y, az = who[2] - eye.z, l2 = ax * ax + ay * ay + az * az, u = Math.max(0, Math.min(1, ((c.x - eye.x) * ax + (c.y - eye.y) * ay + (c.z - eye.z) * az) / l2)), d = Math.hypot(eye.x + ax * u - c.x, eye.y + ay * u - c.y, eye.z + az * u - c.z), hides = l2 < 400 && u < 0.93 && d < s.radius * 0.8 && Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) < 7.5, p = one.B.mesh.userData.piece; p.w += Math.max(-dt * 4, Math.min(dt * 4, (hides ? 0.28 : 1) - p.w)); },
    frame(alpha) {
      const t = E.time, dt = Math.max(0, Math.min(0.1, t - (S.at ?? t))); S.at = t; turn++; let k = 0; const who = S.watched?.(), eye = E.three.camera.position;
      for (const one of all) {
        const { sim, B, P, e } = one, far = !!sim.far; k++; B.mesh.visible = !e.hidden; if (e.hidden) continue; if (B.M.kind === 'sheet') { if (who) S.veil(one, eye, who, dt); else B.mesh.userData.piece.w = 1; } one.sway = far ? Math.min(1, (one.sway || 0) + dt * 0.8) : Math.max(0, (one.sway || 0) - dt * 2); if (!sim.moved && one.settled && !one.sway) continue; if (far && one.sway >= 1 && (turn + k) % 3) continue;      // (a far one is drawn afresh every third picture)
        const a = sim.before, b = sim.points, f = sim.moved ? alpha : 1; for (let i = 0; i < P.length; i++) P[i] = a[i] + (b[i] - a[i]) * f;
        if (one.sway > 0) { const W = one.loose ||= looseOf(B.M), w = E.wind || {}, g = one.sway * 0.075 * (E.tech?.on('wind') === false ? 0 : E.look?.sway ?? 1), x = w.x ?? 0.84, z = w.z ?? 0.54; for (let i = 0, j = 0; i < P.length; i += 3, j++) { const s = W[j] * g * (Math.sin(t * 2.3 + P[i] * 1.7 - P[i + 1] * 2.1 + k) + 0.5 * Math.sin(t * 3.9 - P[i + 1] * 3.3 + P[i + 2] * 1.3)); P[i] += x * s; P[i + 2] += z * s; } }
        lay(B, P); one.settled = !sim.moved;
      }
    },
    dispose() { for (const one of [...all]) S.rest(one); cloth?.dispose(); cloth = null; },
  };
  return S;
}
