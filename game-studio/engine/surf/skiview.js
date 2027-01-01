// The ski as it is seen (ski.js says where it is): its hull with whoever drives it and the sled behind, built once from its model (skimodel.js) when play begins; the rope while somebody
// hangs on it; and the water it throws up behind when it goes.
//
//   const V = createSkiView(E, list)      list: [{ K, R, color, stripe }]: each ski, the ride of whoever it tows, and the colours of their board      V.add(one more)      V.frame(dt)      V.dispose()
import { buildModelAsync } from '../model/index.js';
import { skiDoc, SKI } from './skimodel.js';
import { MB } from '../mesh.js';
import { CELL } from './spray.js';
import { rng } from '../math.js';

// What a ski throws up as it goes: a fan behind its stern, higher and further the faster it goes, a wave off each side of its bow, and more of all of it when it is turned hard (hard: 0..1).
// D keeps what is left over between pictures (D.sprays); k: { x, y, z, yaw, speed, vx, vz, hard }, where it lies on the water.
export function skiSpray(F, R0, D, k, dt) {
  if (!(k.speed > 2.2)) return; const some = (a, b) => a + (b - a) * R0(), sy = Math.sin(k.yaw), cy = Math.cos(k.yaw), much = Math.min(1, (k.speed - 2) / 11), hard = k.hard || 0; D.sprays += dt * (36 + 250 * much + 110 * hard * much); let n = 0;
  while (D.sprays >= 1 && n++ < 22) { D.sprays--; const bow = much > 0.35 && R0() < 0.3, sd = R0() < 0.5 ? -1 : 1, sx = bow ? sd * some(0.45, 0.6) : some(-0.5, 0.5), along = bow ? some(0.2, 1.0) : -some(1.5, 2.3), at = [k.x + sy * along + cy * sx, k.y + 0.06, k.z + cy * along - sy * sx], up = bow ? 0.8 + 1.6 * much * R0() : (1.6 + 4.6 * much) * (0.35 + 0.85 * R0()), out = bow ? sd * (1.6 + 2.6 * much) * (0.5 + R0()) : some(-1, 1) * (0.7 + 2.0 * hard), back = bow ? 0.2 : some(0.4, 2.0), v = [k.vx * (bow ? 0.7 : 0.38) + cy * out - sy * back, up, k.vz * (bow ? 0.7 : 0.38) - sy * out - cy * back], big = R0() > 0.62; F.throw(at, v, (big ? 0.44 : 0.25) * (0.7 + 0.6 * R0()), big ? CELL.torn : CELL.fine, 0.6 + 0.6 * R0()); }
}
const lerp = (a, b, t) => a + (b - a) * t, round = (a, b, t) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return a + d * t; };
export function createSkiView(E, list) {
  const V = { skis: [] }, R0 = rng(53), fine = !(E.LOW || E.SOFT); let gone = false;
  const line = () => { const mb = new MB(); mb.limb([0, 0, 0], [0, 0, 1], 0.011, 0.011, [0.80, 0.78, 0.68], 5); return E.prop(mb.finish()); };
  V.add = (o) => {
    const D = { ...o, hull: null, rope: line(), sprays: 0, wet: 0 }; V.skis.push(D);
    buildModelAsync(skiDoc({ color: o.color, stripe: o.stripe, detail: fine ? 0.032 : 0.046 }), { collider: false }).then((b) => { if (gone) return; D.hull = E.propBuilt(b); D.hull.castShadow = true; D.hull.name = 'tow ski'; D.tris = b.mesh.index.length / 3; }).catch(() => { /* (no ski to be seen: the rope still pulls) */ });
  };
  for (const o of list) V.add(o);
  V.frame = (dt) => {
    const a = E.alpha ?? 1, F = E.sea?.wall?.spray;
    for (const D of V.skis) {
      const K = D.K, R = D.R, p = K.was, x = lerp(p[0], K.x, a), y = lerp(p[1], K.y, a), z = lerp(p[2], K.z, a), yaw = round(p[3], K.yaw, a), pitch = lerp(p[4], K.pitch, a), roll = lerp(p[5], K.roll, a), sy = Math.sin(yaw), cy = Math.cos(yaw), h = D.hull, show = !R.hidden;
      // (it planes: the faster it goes the higher its bow, and the less of it lies in the water)
      const lift = Math.min(1, K.speed / 11), top = y - SKI.draft + 0.10 * lift, nose = pitch + 0.10 * lift;
      if (h) { h.visible = show; h.position.set(x, top, z); h.rotation.set(-nose, yaw, roll, 'YXZ'); }
      // the rope: from the cleat at its stern to the hands of whoever it pulls
      const c = SKI.cleat, cx = x + sy * c[2], cz = z + cy * c[2], cyy = top + c[1] - Math.sin(nose) * c[2], Z = R.at, Y = R.was; D.rope.visible = false;
      if (K.rope && show && Z && Y) { const rx = lerp(Y[0], Z[0], a), ry = lerp(Y[1], Z[1], a), rz = lerp(Y[2], Z[2], a), fx = lerp(Y[3], Z[3], a), fz = lerp(Y[5], Z[5], a), hx = rx + fx * 0.5, hy = ry + 0.98, hz = rz + fz * 0.5, d = Math.hypot(hx - cx, hy - cyy, hz - cz); if (d > 0.5) { D.rope.visible = true; D.rope.position.set(cx, cyy, cz); D.rope.lookAt(hx, hy, hz); D.rope.scale.set(1, 1, d); } }
      if (F && show && dt > 0) skiSpray(F, R0, D, { x, y, z, yaw, speed: K.speed, vx: K.vx, vz: K.vz, hard: Math.min(1, Math.abs(roll) * 2.5) }, dt);
    }
  };
  V.dispose = () => { gone = true; for (const D of V.skis) { if (D.hull) E.unprop(D.hull); E.unprop(D.rope); } V.skis.length = 0; };
  return V;
}
