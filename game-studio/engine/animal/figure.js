// An animal as the scene shows it: standing where it was put while a world is edited, and in play going as its steed goes (play/steed.js),
// with whoever is on it. Each frame its stride is worked out (stride.js), its body posed (animals.js), its rider seated (rider.js, by way of the
// walker's own drawing), its reins laid, and what its hooves do to the ground told to whoever wants to know.
import { createStride, placeBones } from './stride.js';
import { createStance, BONE } from './skeleton.js';
import { createReins } from './reins.js';
import { groundUnder } from './ground.js';
import { add, sub, turn } from './turns.js';

const seedOf = (o) => { let h = 7; for (const c of String(o ?? '')) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 997 / 10; };

// look: { id, coat, saddle, size, name (for its habits: no two stand alike) }
function drawn(E, look, ground) {
  const rig = E.animals.rig(look.id), about = E.animals.about(look.id), B = E.animals.body(look), S = createStride(rig, { seed: seedOf(look.name) }), st = createStance(rig), reins = about.marks?.bitL ? createReins(E, look.parent || E.three.world) : null, V = { body: B, stride: S, rig, about, st }; S.seat = (look.saddle === false && about.marks?.bare) || about.marks?.seat || null; const pose = { size: look.size || 1, ground };
  V.show = (dt, at, rider) => {
    Object.assign(pose, at); if (at.rest) { const l = S.legs.find((q) => q.leg === at.rest); if (l && !S.moving && l.on) l.rest = Math.min(1, (l.rest || 0) + dt * 3 + dt * 1.6); } S.step(dt, pose); S.lay(st); B.place(at.x, at.y, at.z, at.yaw); B.pose(st);
    if (reins) { reins.show(!B.hidden && B.ready && (look.saddle !== false || !!rider)); if (!B.hidden) { const { A, X } = placeBones(rig, st), k = pose.size, c = Math.cos(at.yaw), s = Math.sin(at.yaw), W = (v) => [at.x + (v[0] * c + v[2] * s) * k, at.y + v[1] * k, at.z + (v[2] * c - v[0] * s) * k], on = (bone, mark) => W(add(X[BONE[bone]], turn(A[BONE[bone]], sub(mark, rig.joints[bone])))), M = about.marks; V.bits = [on('head', M.bitL), on('head', M.bitR)];
      V.neck = [on('neck1', M.restL || [0.07, 1.78, 0.62]), on('neck1', M.restR || [-0.07, 1.78, 0.62])]; V.out = [c, 0, -s]; } }
    rider?.(dt, V); if (reins && !B.hidden) { const h = V.hands; if (h) reins.lay(V.bits, h, V.out, 0.05, 0.08 * pose.size); else reins.lay(V.bits, V.neck, V.out, 0.16 * pose.size, 0.13 * pose.size); }
  };
  V.destroy = () => { B.destroy(); reins?.dispose(); }; return V;
}
const under = (E, skip) => (x, z, y) => { if (E.place?.heightAt && E.groundAt) return E.groundAt(x, y, z); const h = E.P.ray([x, y + 0.6, z], [0, -1, 0], 1.5, skip?.() || null, true); return h && !h.walker && h.dist > 0.01 && h.normal[1] > 0.4 ? h.point[1] : y; };

// the grass under its hooves lies flat, and what its legs swing through is brushed aside (E.press: the grass, if this engine has any that can be trodden)
function tread(E, V, size, y, vx, vz) { if (!E.press) return; const L = V.stride.legs, low = L.some((l) => l.on && !l.air); if (low) E.press.step(L.reduce((s, l) => s + l.toe[0], 0) / L.length, L.reduce((s, l) => s + l.toe[2], 0) / L.length, 0.5 * size, 0.7, vx, vz); for (const l of L) { const up = l.on && !l.air ? 0 : Math.max(0.05, l.toe[1] - (l.air ? y : l.y)); if (up < 0.4) E.press.step(l.toe[0], l.toe[2], (up ? 0.17 : 0.14) * size, up ? 0.7 * (1 - up / 0.4) : 1, vx, vz); } }

// one that stands where it was put (the editor)
export function createStanding(E, o) {
  const p = o.pos || [0, 0, 0], F = { steed: true, x: p[0], y: p[1], z: p[2], yaw: o.yaw || 0, hidden: false, act: null, def: o.def }; F.body = E.P.body(o.def, { pos: p, quat: { x: 0, y: Math.sin(F.yaw / 2), z: 0, w: Math.cos(F.yaw / 2) }, fixed: true, sensor: true, owner: o.owner || F }); const V = drawn(E, o, under(E, () => F.body)); F.body3 = V.body; F.view = V; let t = 0, beat = 0;
  Object.defineProperty(F, 'tint', { get: () => V.body.tint, set: (v) => { V.body.tint = v; } });
  F.place = (x, y, z, yaw) => { F.x = x; F.y = y; F.z = z; if (yaw != null) F.yaw = yaw; F.body.setTranslation({ x, y, z }, false); F.body.setRotation({ x: 0, y: Math.sin(F.yaw / 2), z: 0, w: Math.cos(F.yaw / 2) }, false); };
  F.draw = (dt) => { t += dt; V.body.hidden = F.hidden; V.show(dt, { x: F.x, y: F.y, z: F.z, yaw: F.yaw, mood: { ears: 0.3 }, rest: t % 24 > 11 ? (t % 48 > 24 ? 'LH' : 'RH') : null }); if (!F.hidden && !(beat++ % 7)) tread(E, V, o.size || 1, F.y, 0, 0); };
  F.destroy = () => { E.P.remove(F.body); V.destroy(); };
  return F;
}
// one that goes: H from play/steed.js
export function dressSteed(E, H, look) {
  const V = drawn(E, look, under(E, () => H.fore.C.body)), halt = H.destroy, at = {}; H.hidden = false; H.body3 = V.body; H.view = V; H.feet = () => V.stride.feet(); H.body = { body: { setEnabled: (on) => H.enable(on) } };
  Object.defineProperty(H, 'tint', { get: () => V.body.tint, set: (v) => { V.body.tint = v; }, configurable: true });
  H.draw = (dt) => {
    H.pose(E.alpha ?? 1, at); at.mood = H.mood; at.rest = H.mood?.rest && !H.rider ? H.mood.rest : null; V.body.hidden = H.hidden || !!E.crowds?.(at.x, at.y, at.z, V.body.height, 0.35); V.hands = null; V.show(dt, at, H.rider?.drawRiding ? (d, v) => { v.hands = H.rider.drawRiding(d, H, v, at); } : null);
    // what touches the ground says so: the grass is pressed, the sound is made, dust or water flies
    tread(E, V, H.size, H.y, H.vx, H.vz);
    for (const s of V.stride.struck) { s.on = groundUnder(E, s.x, s.y, s.z); H.onHoof?.(s, V.stride); const v = Math.abs(H.speed); if (H.hidden) continue; if (s.on === 'water') { E.parts?.burst?.('splash', [s.x, E.terrain.water + 0.01, s.z], { k: 0.3 + v * 0.05 }); E.ripple?.(s.x, s.z, 0.12); } else if (v > 3 && (s.on === 'sand' || (s.on === 'snow' && v > 5))) E.parts?.burst?.('dust', [s.x, s.y + 0.04, s.z], { k: 0.45 + v * 0.05, amount: Math.min(1, v / 9) }); }
  };
  H.destroy = () => { halt(); V.destroy(); };
  return H;
}
