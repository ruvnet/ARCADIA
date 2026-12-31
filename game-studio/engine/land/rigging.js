// What a boat carries that no model of a boat can bring: a sail that fills with the wind, the spars it hangs from, the wake it draws
// behind it, and a lid over its inside that keeps the sea out of it.
//
//   const R = createRig(E, { mast, ahead, cloth, size, rim, inside });      // metres: how tall the mast stands over the bottom of the hull, how far ahead of its middle; size: the hull's
//      inside: where the lid lies in a hull that is not shaped like a dinghy: { y, line: [[z, half its width], ...] } from stern to bow; false: it has a deck, and needs none
//   node.add(R.group);   R.step(dt, { yaw, vel, trim, turn });   R.draw();   R.dispose();
//
// The sail is a standing lug: four corners, the top edge laced to a yard that crosses the mast near its head, the bottom one held at its
// ends by a boom. It is cloth: a net of points joined by threads of fixed length (Jakobsen's way of doing it), pushed by the wind that
// blows over the moving boat, square to itself at each point. That is all there is to it, and so it bellies when the wind stands in it, shakes
// when the boat points too near the wind or the sheet is let go, and goes over with a slam when the wind comes round the other side.
import { THREE, TSL } from '../render/lib.js';
import { fromMB, toLinear } from '../render/geometry.js';
import { MB } from '../mesh.js';
import { clamp } from '../math.js';
import { shared as small } from './maps.js';
const { float, vec2, vec3, uniform, attribute, texture, mix, smoothstep, abs, max, min, fract, dot, exp, positionWorld, normalWorld, uv } = TSL;

const OWN = 0.42, NU = 9, NV = 11, WOOD = [0.45, 0.31, 0.19], DARK = [0.27, 0.19, 0.13];
const WHITE = [1, 1, 1];

// one material for every sail there is: the cloth's own colour is on the thing itself (userData.cloth: three plain numbers, which is what is left of anything there when a thing is copied for a snapshot)
function clothMaterial(E) {
  const { U, mats } = E.three, own = uniform(new THREE.Color()).onObjectUpdate(({ object }, self) => { self.value.setRGB(...(object.userData.cloth || WHITE)); }), at = uv(), m = E.SOFT ? new THREE.MeshLambertNodeMaterial() : new THREE.MeshStandardNodeMaterial(); m.name = 'sail'; m.side = THREE.DoubleSide;
  // sewn from strips along the after edge, with a hem all round and a row of reef points; a little weathered
  const strip = abs(fract(at.x.mul(4.5).add(0.5)).sub(0.5)), seam = smoothstep(0.012, 0.03, strip), hem = smoothstep(0.012, 0.03, min(min(at.x, at.x.oneMinus()), min(at.y, at.y.oneMinus()))), reef = smoothstep(0.02, 0.045, abs(at.y.sub(0.24)).add(smoothstep(0.03, 0.09, abs(fract(at.x.mul(6)).sub(0.5)).sub(0.0)).mul(0.05)));
  const worn = E.SOFT ? float(1) : texture(small(E, 'grain'), at.mul(vec2(0.7, 1.1))).r.mul(0.16).add(0.91), color = own.mul(seam.mul(0.14).add(0.86)).mul(hem.mul(0.12).add(0.88)).mul(reef.mul(0.18).add(0.82)).mul(worn);
  m.colorNode = mix(color, vec3(0.45, 0.445, 0.435), U.clay); if (E.SOFT) { m.setupEnvironment = () => null; return m; }
  m.roughnessNode = float(0.88); m.metalnessNode = float(0);
  // thin cloth lets light through: seen from the shaded side with the sun behind it, it glows in its own colour
  m.emissiveNode = color.mul(color).mul(U.sunColor).mul(max(dot(normalWorld, U.sunDir).negate(), 0)).mul(0.13); return m;
}
// the lid: nothing is seen of it, but the water behind it is not drawn
function lidMaterial() { const m = new THREE.MeshBasicNodeMaterial(); m.name = 'boat, lid'; m.colorWrite = false; m.transparent = true; m.depthWrite = true; m.side = THREE.DoubleSide; m.fog = false; return m; }
// the wake: churned white behind the stern, thinning, and the bow's wave going out to either side
function wakeMaterial(E) {
  const { U } = E.three, age = attribute('age', 'vec3'), m = new THREE.MeshStandardNodeMaterial(); m.name = 'wake';      // age: how old (0..1; below 0 beside the hull), across (-1..1), how hard it was driven (0..1)
  const f1 = texture(small(E, 'foam'), positionWorld.xz.div(2.1)), f2 = texture(small(E, 'foam'), positionWorld.zx.div(0.83)), side = abs(age.y), old = age.x.max(0), churn = exp(old.mul(-7)).mul(smoothstep(0.7, 0.05, side.add(f1.b.sub(0.5).mul(0.35)))).mul(smoothstep(-0.02, 0.01, age.x)), arms = smoothstep(mix(float(0.35), float(0.8), old), 0.93, side).mul(smoothstep(1, 0.95, side)).mul(exp(old.mul(-5))).mul(0.85);
  const much = max(churn, arms).mul(age.z).mul(smoothstep(1, 0.75, old)), net = f1.r.mul(0.55).add(f2.g.mul(0.35)).add(f1.b.mul(0.35)), cover = smoothstep(much.oneMinus().mul(0.95), much.oneMinus().mul(0.95).add(0.5), net).mul(smoothstep(0, 0.12, much));
  m.colorNode = vec3(0.82, 0.86, 0.87); m.opacityNode = cover.mul(0.85); m.roughnessNode = float(0.9); m.metalnessNode = float(0); m.normalNode = TSL.transformNormalToView(vec3(0, 1, 0)); m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m;
}

export function createRig(E, o = {}) {
  const { mats, world } = E.three, [W, , L] = o.size || [1.4, 1, 4.2], M = o.mast ?? 2.2, group = new THREE.Group(), R = { group, boom: 0.4, swing: 0, full: 0 }, own = []; group.name = 'rigging';
  const shared = E.three.rigging ||= {};      // (the materials: one of each for every boat there is)

  // ---- the lid: the hull's outline a hand below its rim, pointed at the bow, a little inside the planking
  if (o.inside !== false) { const H = o.inside, rim = H?.y ?? o.rim ?? Math.min(0.5, L * 0.115), n = H ? H.line.length - 1 : 12, p = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, z = H ? H.line[i][0] : (t - 0.5) * L * 0.93, b = H ? H.line[i][1] : W / 2 * 0.86 * (t > 0.45 ? 1 - ((t - 0.45) / 0.55) ** 2.4 : 1 - 0.24 * ((0.45 - t) / 0.45) ** 2); p.push(-b, rim, z, b, rim, z); if (i < n) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeBoundingSphere(); const lid = new THREE.Mesh(g, shared.lid ||= lidMaterial()); lid.renderOrder = 4; lid.castShadow = lid.receiveShadow = false; lid.name = 'lid'; group.add(lid); own.push(g); R.lid = lid; }

  if (M > 0) {
    // ---- the sail's corners, in the plane it hangs in: how far aft of the mast, and how high
    const S = M / 2.2, tack = [-0.30 * S, 0.80 * S], clew = [1.92 * S, 0.93 * S], throat = [-0.38 * S, 1.70 * S], peak = [1.02 * S, 3.34 * S], N = NU * NV, z0 = o.ahead ?? L * 0.17;
    const flat = (u, v) => { const bow = Math.sin(v * Math.PI) * 0.07 * S * u; return [(tack[0] * (1 - u) + clew[0] * u) * (1 - v) + (throat[0] * (1 - u) + peak[0] * u) * v + bow, (tack[1] * (1 - u) + clew[1] * u) * (1 - v) + (throat[1] * (1 - u) + peak[1] * u) * v]; };
    const pos = new Float32Array(N * 3), was = new Float32Array(N * 3), nor = new Float32Array(N * 3), uvs = new Float32Array(N * 2), rest = [], fix = new Uint8Array(N), idx = [], k = (i, j) => j * NU + i;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const u = i / (NU - 1), v = j / (NV - 1), n = k(i, j); uvs[n * 2] = u; uvs[n * 2 + 1] = v; rest.push(flat(u, v)); fix[n] = j === NV - 1 || (j === 0 && (i === 0 || i === NU - 1)) ? 1 : 0; }
    // threads: along, up, and both ways across the squares. The cloth is cut a little fuller than its frame, so that there is a belly to fill
    const ties = [], tie = (a, b, full) => ties.push(a, b, Math.hypot(rest[a][0] - rest[b][0], rest[a][1] - rest[b][1]) * full); for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { if (i + 1 < NU) tie(k(i, j), k(i + 1, j), j === NV - 1 ? 1 : 1.055); if (j + 1 < NV) tie(k(i, j), k(i, j + 1), i === 0 ? 1.004 : i === NU - 1 ? 1.012 : 1.025); if (i + 1 < NU && j + 1 < NV) { tie(k(i, j), k(i + 1, j + 1), 1.045); tie(k(i + 1, j), k(i, j + 1), 1.045); } }
    for (let j = 0; j + 1 < NV; j++) for (let i = 0; i + 1 < NU; i++) { const a = k(i, j), b = k(i + 1, j), c = k(i, j + 1), d = k(i + 1, j + 1); idx.push(a, b, d, a, d, c); }
    // from the sail's plane to the boat: it hangs from the mast and stands out over the stern, swung by the boom's angle to one side. up: how far the gaff's end lags behind the boom
    const put = (n, angle, side = 0) => { const s = Math.sin(angle), c = Math.cos(angle), a = rest[n][0]; return [a * s + side * c, rest[n][1], z0 - a * c + side * s]; };
    const pinned = []; for (let n = 0; n < N; n++) if (fix[n]) pinned.push(n);
    const lay = (angle, belly) => { for (let n = 0; n < N; n++) { const u = uvs[n * 2], v = uvs[n * 2 + 1], p = put(n, angle, belly * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.02)) * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.2)) * 0.24 * S); pos.set(p, n * 3); was.set(p, n * 3); } };
    const geo = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', pa); geo.setAttribute('normal', na); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geo.setIndex(idx); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2 * S, 0), 4 * S);
    const sail = new THREE.Mesh(geo, shared.sail ||= clothMaterial(E)); sail.castShadow = sail.receiveShadow = true; sail.userData.cloth = (o.cloth || [0.9, 0.86, 0.76]).map(toLinear); sail.name = 'sail'; group.add(sail); own.push(geo); R.sail = sail;
    // the yard and the boom, swung about the mast; and the sheet, from the boom's end to the stern
    const spar = (a, b, r) => { const mb = new MB(); mb.sw = -3; mb.limb([a[0], a[1], 0], [b[0], b[1], 0], r, r * 0.7, WOOD, 7, -3, -3); mb.sw = 0; const m = new THREE.Mesh(fromMB(mb.finish()), mats.kit); m.castShadow = m.receiveShadow = true; own.push(m.geometry); return m; };
    const spars = new THREE.Group(); spars.position.set(0, 0, z0); const over = 0.09 * S; spars.add(spar([throat[0] - over, throat[1] - over * 1.1], [peak[0] + over * 0.6, peak[1] + over * 0.7], 0.026 * S), spar([tack[0] - over, tack[1] - 0.02], [clew[0] + over, clew[1] - 0.02], 0.024 * S)); group.add(spars);
    const rope = (() => { const mb = new MB(); mb.cyl(0, 0, 0, 0.009 * S, 0.009 * S, 1, 5, [0.62, 0.56, 0.42]); const m = new THREE.Mesh(fromMB(mb.finish()), mats.kit); own.push(m.geometry); group.add(m); return m; })(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    lay(R.boom, 1);

    // s: { yaw (which way the boat points), vel [x, y, z] (how it goes), trim (0..1: 0 with the sheet let go) }.   One step of the cloth
    let time = Math.random() * 50; const w = [0, 0, 0], force = new Float32Array(N * 3);
    const turnTo = (s, dt) => {      // the wind over the boat, in the boat's own frame (x to its left, z ahead), and what the boom does about it
      // (These boats are quicker than real ones, and would outrun the wind that drives them: with all of the wind of their own going in it no sail would ever stand full. It feels a good part of the wind and less of the going.)
      const blow = (E.sea ? Math.max(3.2, E.sea.waves.wind) : 4) * 1.3, c = Math.cos(s.yaw), q = Math.sin(s.yaw), wx = E.wind.x * blow - s.vel[0] * OWN, wz = E.wind.z * blow - s.vel[2] * OWN; w[0] = wx * c - wz * q; w[2] = wx * q + wz * c; const sp = Math.hypot(w[0], w[2]) || 1, off = Math.acos(clamp(-w[2] / sp, -1, 1));      // (off: 0 with the wind straight in the face)
      const lee = Math.abs(w[0]) / sp > 0.09 ? Math.sign(w[0]) : Math.sign(R.boom) || 1, out = clamp((off - 0.42) * 0.56, 0.07, 1.36) + (1 - s.trim) * 0.42, want = lee * Math.min(1.45, out); R.swing += ((want - R.boom) * 7 - R.swing * 3.6) * dt; R.boom = clamp(R.boom + R.swing * dt, -1.5, 1.5); R.off = off; R.wind = sp; return sp;
    };
    R.step = (dt, s) => {
      if (E.tech && !E.tech.on('cloth')) { if (!R.stiff) { R.stiff = true; lay(R.boom, R.boom < 0 ? -1 : 1); R.dirty = true; } return; } R.stiff = false;      // (without its cloth being worked out it hangs as it was cut)
      dt = Math.min(dt, 1 / 30); const steps = dt > 1 / 45 ? 2 : 1, h = dt / steps;
      for (let r = 0; r < steps; r++) {
        time += h; const sp = turnTo(s, h), hold = Math.min(1, sp / 5), push = Math.min(70, sp * sp * 1.15), nx = Math.cos(R.boom), nz = Math.sin(R.boom);
        faces(); let sum = 0;
        for (let n = 0; n < N; n++) { if (fix[n]) continue; const u = uvs[n * 2], v = uvs[n * 2 + 1], j = n * 3; // gusts and eddies: what makes a sail shake along its leech when the wind is nearly in line with it
          const e = 0.10 + 0.16 * u, g1 = Math.sin(time * 9.3 - u * 5.1 + v * 3.3), g2 = Math.sin(time * 14.7 - u * 8.2 - v * 4.6 + 1.3), ax = w[0] / sp + (g1 * nx) * e + g2 * nx * e * 0.6, az = w[2] / sp + (g1 * nz) * e + g2 * nz * e * 0.6, d = ax * nor[j] + az * nor[j + 2], p = push * d * (0.35 + 0.65 * Math.abs(d)) * (0.75 + 0.35 * v); sum += d;
          const vx = (pos[j] - was[j]) * 0.965, vy = (pos[j + 1] - was[j + 1]) * 0.965, vz = (pos[j + 2] - was[j + 2]) * 0.965; was[j] = pos[j]; was[j + 1] = pos[j + 1]; was[j + 2] = pos[j + 2]; pos[j] += vx + nor[j] * p * h * h; pos[j + 1] += vy + (nor[j + 1] * p - 5) * h * h; pos[j + 2] += vz + nor[j + 2] * p * h * h; }
        for (const n of pinned) { const p = put(n, R.boom); pos.set(p, n * 3); was.set(p, n * 3); }
        for (let it = 0; it < 7; it++) for (let t = 0; t < ties.length; t += 3) { const a = ties[t], b = ties[t + 1], l = ties[t + 2], i = a * 3, j = b * 3, dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (d < l * 0.985) continue;      // (cloth pulls and does not push)
          const fa = fix[a], fb = fix[b]; if (fa && fb) continue; const q = (d - Math.min(d, l)) / d * (fa || fb ? 1 : 0.5); if (!fa) { pos[i] += dx * q; pos[i + 1] += dy * q; pos[i + 2] += dz * q; } if (!fb) { pos[j] -= dx * q; pos[j + 1] -= dy * q; pos[j + 2] -= dz * q; } }
        R.full += (Math.abs(sum) / N * hold - R.full) * Math.min(1, h * 4);
      }
      R.dirty = true;
    };
    const faces = () => { nor.fill(0); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { nor[q] += x; nor[q + 1] += y; nor[q + 2] += z; } } for (let n = 0; n < N * 3; n += 3) { const l = Math.sqrt(nor[n] ** 2 + nor[n + 1] ** 2 + nor[n + 2] ** 2) || 1; nor[n] /= l; nor[n + 1] /= l; nor[n + 2] /= l; } };
    R.rigUp = () => { if (!R.dirty) return; R.dirty = false; faces(); pa.needsUpdate = true; na.needsUpdate = true; spars.rotation.y = Math.PI / 2 - R.boom; const e = put(NU - 1, R.boom), s = [0, Math.min(0.55, L * 0.13), -L * 0.47]; dir.set(e[0] - s[0], e[1] - 0.04 - s[1], e[2] - s[2]); const l = dir.length(); rope.position.set(s[0], s[1], s[2]); rope.quaternion.setFromUnitVectors(up, dir.divideScalar(l)); rope.scale.set(1, l, 1); };
    R.points = () => ({ pos, uv: uvs, fix, z0, corners: { tack, clew, throat, peak } });
    faces(); R.dirty = true; R.rigUp();
  } else { R.step = () => {}; R.rigUp = () => {}; }

  // ---------------------------------------------------------------------------------------------- the wake: where its stern has been, laid on the water
  const K = 30, ACROSS = 5, LIFE = 6, trail = []; let ribbon = null;
  const lace = () => {
    const g = new THREE.BufferGeometry(), n = (K + 4) * ACROSS, ix = [], up = new Float32Array(n * 3); for (let i = 0; i < n; i++) up[i * 3 + 1] = 1; for (let i = 0; i + 1 < K + 4; i++) for (let j = 0; j + 1 < ACROSS; j++) { const a = i * ACROSS + j, b = a + ACROSS; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('age', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.setDrawRange(0, 0);
    ribbon = new THREE.Mesh(g, shared.wake ||= wakeMaterial(E)); ribbon.frustumCulled = false; ribbon.renderOrder = 6; ribbon.receiveShadow = true; ribbon.name = 'wake'; world.add(ribbon); own.push(g);
  };
  // p: where the boat is; yaw: which way it points; speed: metres a second
  R.wake = (dt, p, yaw, speed) => {
    if (!E.sea || E.SOFT || E.sea.off.includes('foam')) { if (ribbon) ribbon.visible = false; return; } if (!ribbon) lace(); const fx = Math.sin(yaw), fz = Math.cos(yaw), hard = clamp((speed - 0.6) / 4, 0, 1), now = { x: p[0] - fx * L * 0.42, z: p[2] - fz * L * 0.42, sx: fz, sz: -fx, age: 0, hard }, last = trail[0], far = last ? Math.hypot(now.x - last.x, now.z - last.z) : 9;
    for (const q of trail) q.age += dt; if (far > L * 3) trail.length = 0; if (far > Math.max(0.3, L * 0.11)) { trail.unshift({ ...now }); if (trail.length >= K) trail.pop(); }
    const beside = (at, half) => ({ ...now, x: p[0] + fx * L * at, z: p[2] + fz * L * at, age: -0.2, half }), g = ribbon.geometry, P = g.attributes.position.array, Q = g.attributes.age.array, line = [beside(0.44, 0.06), beside(0.22, W * 0.44), beside(-0.12, W * 0.56), now, ...trail]; line.forEach((q, i) => { const wide = q.half ?? W * 0.56 + Math.min(4.5, q.age * 1.05) * (0.35 + 0.65 * q.hard); for (let j = 0; j < ACROSS; j++) { const s = 2 * j / (ACROSS - 1) - 1, x = q.x + q.sx * wide * s, z = q.z + q.sz * wide * s, o3 = (i * ACROSS + j) * 3; P[o3] = x; if (j % 2 === 0) P[o3 + 1] = E.sea.heightAt(x, z) + 0.025; P[o3 + 2] = z; Q[o3] = clamp(q.age / LIFE, -1, 1); Q[o3 + 1] = s; Q[o3 + 2] = q.hard; } for (let j = 1; j < ACROSS; j += 2) { const o3 = (i * ACROSS + j) * 3; P[o3 + 1] = (P[o3 - 2] + P[o3 + 4]) / 2; } });      // (between two places a metre apart the water is as good as straight)
    g.attributes.position.needsUpdate = true; g.attributes.age.needsUpdate = true; g.setDrawRange(0, (line.length - 1) * (ACROSS - 1) * 6); ribbon.visible = hard > 0 || trail.length > 1;
  };
  R.calm = () => { trail.length = 0; if (ribbon) ribbon.visible = false; };
  R.dispose = () => { group.removeFromParent(); if (ribbon) world.remove(ribbon); for (const g of own) g.dispose(); };
  return R;
}
