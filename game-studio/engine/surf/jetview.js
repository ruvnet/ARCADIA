// A ski that somebody rides, as it is seen (jet.js says where it is and how it has turned): its hull, the tow ski's without the driver and the sled (skimodel.js), built once; whoever rides it, astride
// it with both hands on its bars (stance.js), thrown off it, and swimming back to it; and the water it throws.
//
//   const D = createJetView(E, T, look)      T: who rides (T.surf: the ski, T.walker: who is drawn)      look: { stripe }      D.draw(dt, body)      D.dispose()
//   seatOnSki(E, F, c, P) -> draws a figure seated on a ski that lies still on the water, while a world is edited (surfers.js: seat)
import { buildModelAsync } from '../model/index.js';
import { skiDoc, SKI } from './skimodel.js';
import { skiSpray } from './skiview.js';
import { createStance } from './stance.js';
import { CELL } from './spray.js';
import { basis, cross, unit, dot, scale, sub, add } from '../animal/turns.js';
import { clamp, rng } from '../math.js';

const NOBODY = new Float32Array(24), lerp = (a, b, t) => a + (b - a) * t, off = (v, n) => unit(sub(v, scale(n, dot(v, n)))), HULL = [0.94, 0.93, 0.89], SIZE = 0.82, MID = 0.6 * SIZE, DRAFT = SKI.draft * SIZE;      // (it is a smaller, quicker thing than the ski that tows: the same hull, at four fifths)
const hullOf = (E, stripe) => buildModelAsync(skiDoc({ color: HULL, stripe, driver: false, sled: false, hood: true, detail: E.LOW || E.SOFT ? 0.046 : 0.032 }), { collider: false });
const lay = (h, p, b, n, f) => { const q = basis(b, n, f); h.position.set(p[0], p[1], p[2]); h.quaternion.set(q[0], q[1], q[2], q[3]); h.scale.setScalar(SIZE); };

export function createJetView(E, T, look = {}) {
  const H = T.walker, W = E.sea.waves, R0 = rng(31), some = (a, b) => a + (b - a) * R0(), c = T.c.surf || {}, D = { T, hull: null, stance: null, sprays: 0, was: 'ride', adrift: null, P: {} }; let gone = false;
  hullOf(E, c.stripe || look.stripe).then((b) => { if (gone) return; D.hull = E.propBuilt(b); D.hull.castShadow = true; D.hull.name = 'ski'; D.hull.visible = false; }).catch(() => { /* (no hull to be seen: whoever rides sits on the water) */ });
  D.draw = (dt, body) => {
    const R = T.surf, a = E.alpha ?? 1, Z = R?.at, Y = R?.was, h = D.hull; if (!R || !Z) { if (h) h.visible = false; return; } body.carry?.(false); body.hidden = H.hidden || T.gone; if (h) h.visible = !body.hidden; if (body.hidden) { body.pose(null); return; } D.stance ||= createStance(body.rig); if (E.paused) dt = 0;
    const v = Z.map((q, i) => lerp(Y[i], q, a)), t = E.sea.now(), tall = T.e.p?.tall || 1, apart = R.state === 'lost' || R.state === 'back', F = E.sea?.wall?.spray, pos = [v[0], v[1], v[2]], n0 = unit([v[6], v[7], v[8]]), f0 = off([v[3], v[4], v[5]], n0), b0 = cross(n0, f0);
    // in the air it turns round, over and about its own length: about the middle of it and of whoever is on it. On the water it banks into its turns (to the right is the other way from its +x side)
    const whole = (i) => (Math.abs(Z[i] - Y[i]) > 3 ? Z[i] : v[i]), spin = whole(14), flip = whole(15), about = whole(16) + v[9] * 0.44, lift = Math.min(1, R.speed / 11);
    const f1 = unit(add(scale(f0, Math.cos(spin)), scale(b0, Math.sin(spin)))), f2 = unit(add(scale(f1, Math.cos(flip)), scale(n0, Math.sin(flip)))), n2 = unit(sub(scale(n0, Math.cos(flip)), scale(f1, Math.sin(flip)))), b2 = cross(n2, f2), n3 = unit(sub(scale(n2, Math.cos(about)), scale(b2, Math.sin(about)))), b3 = cross(n3, f2);
    const keel = add(add(pos, scale(n0, MID - DRAFT + 0.08 * lift)), scale(n3, -MID));
    if (apart) {
      // thrown off: the ski runs on by itself, slows and lies there; they go over and over, come up, and swim to it
      const j = R.hull, A = D.adrift ||= { x: j.x, z: j.z, yaw: j.yaw, rock: 0 }; A.x = lerp(A.x, j.x, Math.min(1, dt * 20)); A.z = lerp(A.z, j.z, Math.min(1, dt * 20)); W.at(A.x, A.z, t, D.P); const n = unit([D.P.n[0] * 0.8, D.P.n[1], D.P.n[2] * 0.8]), f = off([Math.sin(j.yaw), 0, Math.cos(j.yaw)], n);
      if (h) lay(h, [A.x, D.P.y - DRAFT, A.z], cross(n, f), n, f);
      const swim = R.state === 'back', at = D.stance.step(dt, { x: pos[0], y: pos[1], z: pos[2], f: f0, n: n0, hand: 1, lean: 0, low: 0, prone: swim ? 1 : 0, sits: 0, stroke: swim ? R.t * 1.9 : 0, thrown: swim ? null : R.t, look: f0, tall, load: 1, weight: 0, deck: 0.02 }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance);
      if (F && dt > 0 && R.state === 'lost' && R.t < 0.25 && !(D.burst > t - 1)) { D.burst = t; for (let i = 0; i < 30; i++) F.throw(add(pos, [some(-0.6, 0.6), some(0, 0.6), some(-0.6, 0.6)]), [R.vx * 0.5 + some(-3, 3), some(1.4, 5.2), R.vz * 0.5 + some(-3, 3)], some(0.16, 0.38), i % 9 === 0 ? CELL.torn : i % 2 ? CELL.fine : CELL.drops, some(0.6, 1.2), t); }
      D.was = R.state; return;
    }
    D.adrift = null; if (h) lay(h, keel, b3, n3, f2);
    // whoever rides: astride, hung into the turn, up off the seat in the air; they look where they are going, and into a turn
    const g = unit(add(add(scale(f1, 1), scale(b0, -v[9] * 0.55)), [0, R.state === 'air' ? -0.25 : 0.02, 0]));
    const at = D.stance.step(dt, { ski: SIZE, x: keel[0], y: keel[1], z: keel[2], f: f2, n: n3, yaw: Math.atan2(f1[0], f1[2]), hand: 1, lean: v[9], low: 0, prone: 0, sits: 0, stroke: 0, thrown: null, air: R.state === 'air', gk: R.gk, pace: R.speed, look: g, tall, load: 1, weight: 0, deck: 0 }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance);
    // the water it throws: as it goes, more in a hard turn; and a great deal where it comes down
    if (F && dt > 0) { if (R.state === 'ride') skiSpray(F, R0, D, { x: pos[0], y: pos[1], z: pos[2], yaw: Math.atan2(f0[0], f0[2]), speed: R.speed, vx: R.vx, vz: R.vz, hard: clamp(Math.abs(v[9]) * 1.2, 0, 1) }, dt);
      if (D.was === 'air' && R.state === 'ride') { const much = clamp(R.air / 1.1, 0.25, 1); for (let i = 0; i < 16 + 30 * much; i++) { const w = some(0, 6.283), r = some(0.4, 1.5); F.throw([pos[0] + Math.sin(w) * r, pos[1] + 0.05, pos[2] + Math.cos(w) * r], [R.vx * 0.45 + Math.sin(w) * some(1.5, 5) * much, some(1.6, 6.5) * much, R.vz * 0.45 + Math.cos(w) * some(1.5, 5) * much], some(0.2, 0.5), i % 3 ? CELL.torn : CELL.fine, some(0.6, 1.1), t); } } }
    D.was = R.state;
  };
  D.dispose = () => { gone = true; if (D.hull) E.unprop(D.hull); D.hull = null; };
  return D;
}

// While a world is edited: seated on a ski that lies on the water and rises and falls with it. S keeps what was built (S.hull, S.stance); P: what the sea says of the place
export function seatOnSki(E, F, c, S, P, dt) {
  if (!S.asked) { S.asked = true; hullOf(E, c.stripe || [0.86, 0.32, 0.16]).then((b) => { if (S.gone) return; S.hull = E.propBuilt(b); S.hull.castShadow = true; }).catch(() => {}); } S.stance ||= createStance(F.body3.rig);
  const n = unit([P.n[0] * 0.75, P.n[1], P.n[2] * 0.75]), f = off([Math.sin(F.yaw), 0, Math.cos(F.yaw)], n), keel = [F.x, P.y - DRAFT, F.z]; if (S.hull) { S.hull.visible = true; lay(S.hull, keel, cross(n, f), n, f); }
  const at = S.stance.step(dt, { ski: SIZE, x: keel[0], y: keel[1], z: keel[2], f, n, hand: 1, lean: 0, low: 0, prone: 0, sits: 0, stroke: 0, thrown: null, air: false, gk: null, pace: 0, look: [f[0], 0.02, f[2]], tall: 1, load: 1, weight: 0, deck: 0 });
  F.body3.hidden = false; F.body3.carry?.(false); F.body3.place(at.x, at.y, at.z, at.yaw); F.body3.pose(NOBODY, 0, S.stance);
}
