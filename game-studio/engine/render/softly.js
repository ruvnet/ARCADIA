// Ground that gives way, as it is seen (what happens in it: land/soft.js). Round whoever is looked at a cover lies over the ground: as deep as the snow or the sand is loose, let down where something
// has pressed it, raised where it was pushed to. Feet stand on the ground under it, so they are in it up to the ankle. It is a mesh like any other, made of what the ground is made of; so every
// material, shadow and way of drawing takes it as it is. Two of them: a fine one close by, and a coarse one round that, where only trails are told.
//
//   const F = createSoftly(E, world, mats);      F.lay(kind, deep, { heightAt, color, keep, ref })      kind: a name of soft.js KINDS, or null; keep(x, z) -> 0..1: how much of it may lie there (none on a slab, none in water)
//   F.tick(dt, x, z, fall)          once a frame, after the feet have been handed in:
//   F.walker(key, w), F.thing(key, e, groundAt)      who goes there (figures: { x, y, z, yaw, vx, vz, size, down }) and what lies or rolls there (E.entities)
//   F.at(x, z) -> how far the cover stands above the ground there, in metres      F.on, F.tris
import { THREE } from './lib.js';
import { toLinear } from './geometry.js';
import { createSoft, KINDS } from '../land/soft.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PALE = { snow: [0.93, 0.955, 0.985], sand: [0.8, 0.77, 0.72], clay: [0.82, 0.78, 0.74], mud: [0.66, 0.64, 0.62] };
export function createSoftly(E, world, mats) {
  const F = { on: false, kind: null, deep: 0, tris: 0, fine: null, wide: null }, was = new Map(); let how = null, beat = 0;
  // a level cover of n by n points, c metres apart, that goes with the eye a few cells at a time. hole: metres in the middle that are left to the finer one
  // outer: nothing lies round it, so it runs out gently into the ground; else what is round it is as high as it, and only its marks fade
  const cover = (n, c, low, hole, outer) => {
    const S = createSoft({ n, span: n * c }), B = new Float32Array(n * n), K = new Float32Array(n * n), C = new Float32Array(n * n * 3), Y = new Float32Array(n * n), pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), wrap = (v) => ((v % n) + n) % n, STEP = 8; let i0 = 1e9, j0 = 1e9;
    const g = new THREE.BufferGeometry(), I = new (n * n > 65535 ? Uint32Array : Uint16Array)((n - 1) * (n - 1) * 6), h = hole ? Math.floor(hole / c / 2) : 0, a0 = n / 2 - h, a1 = n / 2 + h - 1; let q = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { if (h && i >= a0 && i < a1 && j >= a0 && j < a1) continue; const k = j * n + i; if ((i + j) & 1) { I[q++] = k; I[q++] = k + n; I[q++] = k + n + 1; I[q++] = k; I[q++] = k + n + 1; I[q++] = k + 1; } else { I[q++] = k; I[q++] = k + n; I[q++] = k + 1; I[q++] = k + 1; I[q++] = k + n; I[q++] = k + n + 1; } }
    const attr = (name, a, s) => { const A = new THREE.BufferAttribute(a, s); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, A); return A; }, AP = attr('position', pos, 3), AN = attr('normal', nor, 3), AC = attr('color', col, 3); g.setAttribute('aux', new THREE.BufferAttribute(new Float32Array(n * n), 1)); g.setIndex(new THREE.BufferAttribute(I.slice(0, q), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), n * c); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e4, -1e4, -1e4), new THREE.Vector3(1e4, 1e4, 1e4));
    const mesh = new THREE.Mesh(g, mats.ground); mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'soft ground'; mesh.visible = false;
    // what the land is like at a point of it: asked for once, when it comes into reach
    const learn = (i, j) => { const x = (i + 0.5) * c, z = (j + 0.5) * c, k = wrap(j) * n + wrap(i); B[k] = how.heightAt(x, z); K[k] = how.keep ? how.keep(x, z) : 1; const p = how.color ? how.color(x, z, B[k]) : [1, 1, 1]; for (let b = 0; b < 3; b++) C[k * 3 + b] = toLinear(p[b]); };
    const rows = (from, to) => {
      const D = S.deep, tone = PALE[S.kind], edge = Math.max(3, Math.round((outer ? n * c * 0.22 : 0.9) / c)); from = clamp(from, j0, j0 + n - 1); to = clamp(to, j0, j0 + n - 1);
      for (let j = from; j <= to; j++) { const v = j - j0, ev = Math.min(v, n - 1 - v); for (let i = i0, u = 0; u < n; i++, u++) { const k = wrap(j) * n + wrap(i), o = v * n + u, e = Math.min(1, Math.min(ev, Math.min(u, n - 1 - u)) / edge), w = outer ? K[k] * e * e * (3 - 2 * e) : K[k], y = B[k] - low + (w > 0 ? (D + S.high(i, j) * (outer ? 1 : e)) * w : 0) - (1 - Math.min(1, w * 6)) * 0.05 - (outer || e > 0 ? 0 : 0.014); Y[o] = y; pos[o * 3] = (i + 0.5) * c; pos[o * 3 + 1] = y; pos[o * 3 + 2] = (j + 0.5) * c; const t = S.pack(i, j); for (let b = 0; b < 3; b++) col[o * 3 + b] = C[k * 3 + b] * (1 + (tone[b] - 1) * t); } }
      const a = Math.max(j0, from - 1) - j0, z = Math.min(j0 + n - 1, to + 1) - j0; for (let v = a; v <= z; v++) for (let u = 0; u < n; u++) { const o = v * n + u, l = Y[u ? o - 1 : o], r = Y[u < n - 1 ? o + 1 : o], f = Y[v ? o - n : o], b = Y[v < n - 1 ? o + n : o], nx = l - r, nz = f - b, s = 1 / Math.sqrt(nx * nx + nz * nz + 4 * c * c); nor[o * 3] = nx * s; nor[o * 3 + 1] = 2 * c * s; nor[o * 3 + 2] = nz * s; }
      for (const [A, p, m] of [[AP, from - j0, to - j0], [AC, from - j0, to - j0], [AN, a, z]]) { if (m - p < n - 1) A.addUpdateRange(p * n * 3, (m - p + 1) * n * 3); else A.clearUpdateRanges(); A.needsUpdate = true; }
    };
    return { S, mesh, n, c, tris: q / 3, learnAll: () => { i0 = 1e9; }, dispose: () => { mesh.removeFromParent(); g.dispose(); },
      draw(x, z) {
        const i1 = Math.floor(x / c / STEP) * STEP - n / 2, j1 = Math.floor(z / c / STEP) * STEP - n / 2, moved = i1 !== i0 || j1 !== j0;
        if (moved) { const far = Math.abs(i1 - i0) >= n || Math.abs(j1 - j0) >= n; for (let j = j1; j < j1 + n; j++) for (let i = i1; i < i1 + n; i++) if (far || i < i0 || i >= i0 + n || j < j0 || j >= j0 + n) learn(i, j); i0 = i1; j0 = j1; g.boundingSphere.center.set(x, B[wrap(j0 + n / 2) * n + wrap(i0 + n / 2)], z); }
        if (moved) { AP.clearUpdateRanges(); AN.clearUpdateRanges(); AC.clearUpdateRanges(); rows(j0, j0 + n - 1); } else if (S.rows) rows(S.rows[0], S.rows[1]); S.rows = null;
      } };
  };
  const put = () => { const T = E.tier, big = T === 'ultra' ? [384, 0.04] : T === 'high' ? [320, 0.042] : T === 'medium' ? [256, 0.046] : E.SOFT ? [96, 0.08] : [208, 0.05], out = E.LOW || E.SOFT ? null : [208, 0.17]; F.fine = cover(big[0], big[1], 0, 0, !out); F.wide = out ? cover(out[0], out[1], 0.012, big[0] * big[1] - 2.4, true) : null; for (const q of [F.fine, F.wide]) if (q) world.add(q.mesh); };
  F.lay = (kind, deep = 0, o = {}) => {
    if (!kind || !KINDS[kind]) { if (F.on) { for (const q of [F.fine, F.wide]) if (q) { E.surfaces.leave?.(q.mesh); q.dispose(); } F.fine = F.wide = null; was.clear(); } F.on = false; F.kind = null; F.tris = 0; return F; }
    how = o; if (!F.fine) put(); F.on = true; F.kind = kind; F.tris = F.fine.tris + (F.wide?.tris || 0); was.clear(); for (const q of [F.fine, F.wide]) if (q) { q.S.be(kind, deep); q.S.clear(); q.learnAll(); if (o.ref) E.surfaces.cover(q.mesh, o.ref, 'land'); else { E.surfaces.leave?.(q.mesh); q.mesh.material = mats.ground; } } F.deep = F.fine.S.deep; return F;
  };
  F.at = (x, z) => (F.on ? Math.max(0, (F.deep + F.fine.S.at(x, z)) * (how.keep ? how.keep(x, z) : 1)) : 0);
  const print = (x, z, yaw, k, load) => { F.fine.S.print(x, z, yaw, 0.3 * k, 0.125 * k, load); F.wide?.S.print(x, z, yaw, 0.52, 0.5, load * 0.34); };
  // a step falls when half a stride has been gone; whoever stands still has both feet in it, and whoever comes down from a leap comes down on both
  F.walker = (key, w) => {
    const k = w.size || w.scale || 1, up = w.y - how.heightAt(w.x, w.z), q = was.get(key) || { x: w.x, z: w.z, gone: 0, side: 1, still: 0, high: up > 0.12, set: false }; if (!was.has(key)) was.set(key, q); const dx = w.x - q.x, dz = w.z - q.z, d = Math.hypot(dx, dz); q.x = w.x; q.z = w.z; q.beat = beat; if (up > 0.12 || up < -1) { q.high = true; return; } if (d > 3) { q.gone = 0; return; }
    const yaw = d > 0.004 ? Math.atan2(dx, dz) : w.yaw || 0, foot = (s, y = yaw) => { const c = Math.cos(y), n = Math.sin(y), o = 0.095 * k * s; print(w.x + c * o + n * 0.05 * k, w.z - n * o + c * 0.05 * k, y + s * 0.12, k, 1); };
    if (w.down) { if (!q.set) { q.set = true; F.fine.S.lay(w.x, w.z, w.yaw || 0, 0.5 * k, 1.7 * k, 0.6); F.wide?.S.lay(w.x, w.z, w.yaw || 0, 0.6, 1.7, 0.6); } return; }
    if (q.high) { q.high = false; q.gone = 0; foot(1); foot(-1); return; } q.gone += d; const speed = Math.hypot(w.vx || 0, w.vz || 0), half = (0.36 + Math.min(0.75, speed * 0.115)) * k; if (q.gone >= half) { q.gone = 0; q.side = -q.side; q.set = false; q.still = 0; foot(q.side); } else if (d < 0.004) { q.still++; if (q.still === 8 && !q.set) { q.set = true; foot(1, w.yaw || 0); foot(-1, w.yaw || 0); } } else q.still = 0;
  };
  // somebody on a snowboard: one long track, as wide as the board where it slides and as its edge where it is turned on it
  F.board = (key, w, lean = 0, skid = 0) => { const up = w.y - how.heightAt(w.x, w.z), q = was.get(key) || {}, first = !was.has(key); if (first) was.set(key, q); q.beat = beat; const x = q.x, z = q.z; q.x = w.x; q.z = w.z; if (first || up > 0.5 || Math.hypot(w.x - x, w.z - z) > 3) return; const wide = 0.30 - 0.13 * Math.min(1, Math.abs(lean)) + 0.55 * Math.min(1, skid); F.fine.S.roll(x, z, w.x, w.z, wide, 0.8 + 0.2 * Math.abs(lean)); F.wide?.S.roll(x, z, w.x, w.z, wide + 0.2, 0.8); };
  F.thing = (key, e) => {
    const b = e.body, size = e.def?.size; if (!b || !size || e.hidden || e.fixed) return; const s = e.scale || 1, g = how.heightAt(e.pos.x, e.pos.z); if (e.pos.y - g > 0.9 + size[1] * s) return; const Q = e.quat, yaw = Math.atan2(2 * (Q.x * Q.z + Q.w * Q.y), 1 - 2 * (Q.x * Q.x + Q.y * Q.y)), up = 1 - 2 * (Q.x * Q.x + Q.z * Q.z), q = was.get(key) || {}, first = !was.has(key); if (first) was.set(key, q); q.beat = beat; const c = Math.cos(yaw), n = Math.sin(yaw), D = F.deep;
    if (e.wheels) { q.at ||= []; e.wheels.forEach((w, i) => { const x = e.pos.x + (w[0] * c + w[2] * n) * s, z = e.pos.z + (w[2] * c - w[0] * n) * s, p = q.at[i]; q.at[i] = [x, z]; if (!p || Math.hypot(x - p[0], z - p[1]) < 0.03) { if (p) q.at[i] = p; return; } if (e.pos.y - how.heightAt(x, z) > 0.7 * s) return; F.fine.S.roll(p[0], p[1], x, z, 0.24 * s, 1); F.wide?.S.roll(p[0], p[1], x, z, 0.36 * s, 0.7); }); return; }
    const moved = first || Math.hypot(e.pos.x - q.x, e.pos.z - q.z) > 0.03 || Math.abs(yaw - q.yaw) > 0.04 || Math.abs(e.pos.y - q.y) > 0.01; if (!moved) return; const px = q.x, pz = q.z; q.x = e.pos.x; q.z = e.pos.z; q.y = e.pos.y; q.yaw = yaw; if (e.pos.y - g > 0.06 + D) return; const m = (e.def.mass || 5) * s ** 3;
    if (e.def.collider?.type === 'ball') { const r = e.def.collider.radius * s, half = Math.sqrt(Math.max(0, 2 * r * Math.min(r, D) - Math.min(r, D) ** 2)); if (px !== undefined) F.fine.S.roll(px, pz, q.x, q.z, Math.max(0.08, half * 1.7), Math.min(1, m / (half * half * 900 + 0.2))); return; }
    if (up < 0.7) return; const w = size[0] * s, d = size[2] * s, load = clamp(m / (w * d) / 160, 0.12, 1); F.fine.S.lay(q.x, q.z, yaw, w, d, load); F.wide?.S.lay(q.x, q.z, yaw, w, d, load);
  };
  F.tick = (dt, x, z, fall = 0) => { if (!F.on) return; beat++; if (!(beat % 240)) for (const [k, q] of was) if (beat - (q.beat || 0) > 480) was.delete(k); for (const q of [F.fine, F.wide]) if (q) { q.S.tick(dt, x, z, fall); q.draw(x, z); q.mesh.visible = true; } };
  F.forget = () => { was.clear(); if (F.on) for (const q of [F.fine, F.wide]) q?.S.clear(); };
  return F;
}
