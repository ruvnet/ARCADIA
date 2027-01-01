// Getting into a car, onto a tractor or aboard a boat, driving it, and getting out again. The game (game.js) makes one of these if its world has something that
// can be got into (c.enter on a thing that is driven or sailed; an aeroplane here only knows the air), and asks it once a step. As with an animal (ride.js), it wraps what a press of a button
// does, what the two buttons say, and where the camera looks.
//   G.inside.step()     G.inside.enter(T, S, now)     G.inside.leave(T)     T.inside: on a person, the vehicle they are in     S.taken: on a vehicle, who is in it
import { clamp } from '../math.js';

const DEEP = 'It is too deep to step out here. Bring it to the bank.';
const STANDS = 1.1;      // m/s: slower than this and one can get out
export function createEntering(G, o) {
  const { list, at, fx, P, host } = o, sea = host.terrain?.water ?? null, R = { vehicles: list.filter((T) => T.c.enter && T.car) }, usual = { reach: 1.6 };
  const speed = (S) => (S.car ? S.car.speed : S.plane.speed), yawOf = (S) => (S.car ? S.car.yaw() : S.plane.yaw), half = (S) => [S.size[0] / 2, S.size[2] / 2];
  // how far somebody stands from its side
  const gap = (T, S) => { const p = at(T), q = at(S), y = yawOf(S), s = Math.sin(y), c = Math.cos(y), dx = p[0] - q[0], dz = p[2] - q[2], [hx, hz] = half(S), u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(p[1] - q[1]) > 2.2 ? 1e9 : Math.hypot(Math.max(0, Math.abs(u) - hx), Math.max(0, Math.abs(v) - hz)); };
  // where whoever gets out would stand: at its left, else its right, else behind or before it; on whatever is there
  const beside = (S) => {
    const q = at(S), y = yawOf(S), s = Math.sin(y), c = Math.cos(y), [hx, hz] = half(S);
    for (const [u, v] of [[hx + 0.55, 0.1], [-hx - 0.55, 0.1], [hx + 0.55, -hz * 0.7], [-hx - 0.55, -hz * 0.7], [0, -hz - 0.7], [0, hz + 0.7]]) { const x = q[0] + u * c + v * s, z = q[2] + v * c - u * s, f = P.ray([x, q[1] + 1.6, z], [0, -1, 0], 4, S.body, true, false), h = f ? f.point[1] : null; if (h !== null && Math.abs(h - q[1]) < 1.7 && !(S.car?.boat && sea != null && h < sea - 0.55) && P.room(x, h + 0.02, z, 0.3, 1.7)) return [x, h, z]; }
    if (S.car?.boat) { for (let r = 1.2; r < 3.4; r += 0.5) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = q[0] + Math.sin(a) * (hz + r) * 0.8, z = q[2] + Math.cos(a) * (hz + r) * 0.8, f = P.ray([x, q[1] + 1.8, z], [0, -1, 0], 4, S.body, true, false), h = f ? f.point[1] : null; if (h !== null && h > (sea ?? -1e9) - 0.4 && Math.abs(h - q[1]) < 1.7 && Math.hypot(x - q[0], z - q[2]) < hz + 1.4 && P.room(x, h + 0.02, z, 0.3, 1.7)) return [x, h, z]; } return null; }      // (out of a boat onto a bank or a stage near enough to step to; in the middle of the river nobody gets out)
    return [q[0], q[1] + S.size[1] + 0.05, q[2]];      // (nowhere beside it: on its roof)
  };
  const carry = (T) => { const S = T.inside, p = at(S), v = S.body.linvel(), W = T.walker; W.px = W.x; W.py = W.y; W.pz = W.z; W.x = p[0]; W.y = p[1]; W.z = p[2]; W.vx = v.x; W.vz = v.z; W.vy = 0; W.yaw = yawOf(S); W.amp = 0; W.grounded = true; };
  R.free = (T = G.player) => { if (!T || T.gone || T.inside || T.mount || !T.walker || T.walker.down) return null; let best = null, bd = 1e9; for (const S of R.vehicles) { if (S.gone || S.taken || S.c.bot || S === G.player || Math.abs(speed(S)) > 2.5) continue; const d = gap(T, S); if (d < (S.c.enter.reach ?? usual.reach) && d < bd) { bd = d; best = S; } } return best; };
  R.enter = (T, S) => {
    if (!T?.walker || T.inside || T.mount || S.taken) return false; const W = T.walker; T.inside = S; S.taken = T; W.st = 'free'; W.emote = null; W.mover?.stop?.(); host.show?.(T, false); W.body.body.setEnabled(false); S.body.wakeUp?.(); carry(T); W.px = W.x; W.py = W.y; W.pz = W.z;
    host.seated?.(S, T); fx('getin', T, { on: S.id }); return true;
  };
  R.leave = (T, to = null) => {
    const S = T?.inside; if (!S) return false; const p = to || beside(S) || (T.gone || S.gone ? at(S).slice() : null); if (!p) { G.say?.(DEEP, 2.6); return false; } const W = T.walker, y = yawOf(S); T.inside = null; S.taken = null; S.intent = null; host.show?.(T, true); W.body.body.setEnabled(true); W.place(p[0], p[1] + 0.02, p[2], y + Math.PI / 2 * (to ? 0 : 0.9)); host.seated?.(S, null); fx('getout', T, { on: S.id }); return true;
  };
  // what the hands on the stick ask of it goes to it; whoever sits in it goes where it goes
  R.step = (inp) => { for (const S of R.vehicles) { const T = S.taken; if (!T) continue; if (T.gone || S.gone) { R.leave(T); continue; } S.intent = T === G.player && inp ? { move: inp.move, a: inp.a, b: inp.b } : { move: [0, 0], a: true }; } };
  // a boat that is tied up (c.enter.tied) lies where it was left while nobody is in it, whatever the river does; any other goes with the water
  R.moor = () => { for (const S of R.vehicles) if (S.c.enter.tied && S.car?.boat && !S.gone) { if (S.taken) { S.line = null; continue; } const v = S.body.linvel(), p = S.body.translation(), a = S.line ||= [p.x, p.z], to = (d) => clamp(d * 1.2, -0.6, 0.6); if (Math.abs(v.x) + Math.abs(v.z) > 0.004) S.body.setLinvel({ x: v.x * 0.8 + to(a[0] - p.x) * 0.2, y: v.y, z: v.z * 0.8 + to(a[1] - p.z) * 0.2 }, true); } };
  R.carry = () => { R.moor(); for (const S of R.vehicles) if (S.taken) carry(S.taken); };
  // put back on its wheels where it lies
  R.right = () => { const S = G.player?.inside; if (!S) return false; const p = at(S), y = yawOf(S); (S.car || S.plane).place(p[0], p[1] + 0.35, p[2], y); fx('reset', S); return true; };

  // ---- the game's buttons, camera and words, with something to get into
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus;
  G.press = (name) => {
    const T = G.player; if (G.status !== 'playing' || !T || G.turns?.on) return press0(name);
    if (T.inside) { if (name === 'a' && Math.abs(speed(T.inside)) < STANDS && (!T.inside.plane || !T.inside.plane.airborne)) R.leave(T); return; }
    if (name === 'a' && !o.talking()) { const S = R.free(); if (S) { R.enter(T, S); return; } }
    return press0(name);
  };
  G.hud = () => {
    const h = hud0(), T = G.player; if (!T || G.turns?.on || h.status !== 'playing') return h;
    if (T.inside) { const S = T.inside, still = Math.abs(speed(S)) < STANDS; h.buttons = { a: still ? 'Get out' : S.car ? (S.car.boat ? 'Slow' : 'Brake') : 'Boost', b: S.car ? 'Right it' : 'Slow' }; h.driving = { id: S.id, name: S.e.name, speed: speed(S) }; return h; }
    if (!o.talking() && R.free()) h.buttons = { ...h.buttons, a: 'Get in' }; return h;
  };
  // (seen the way a rider is: from further back the faster it goes, and drawn round behind it: animal/view.js)
  const view = { speed: 0, size: 1, yaw: 0, vehicle: true };
  G.focus = () => { const T = G.player; if (T && !T.gone && T.inside && !G.turns?.focus?.()) { const S = T.inside; view.speed = speed(S); view.yaw = yawOf(S); view.size = clamp(S.size[2] / 3.2, 0.9, 2.2); return { walker: T.walker, mount: view }; } return focus0(); };
  return R;
}
