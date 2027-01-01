// Flying under a wing, as a part of a game: whoever has the behaviour Wing walks as ever, and off the ground, with the jump button pressed again, hangs beneath it (../air/wing.js says how it flies). It wraps
// what the buttons say, what stands on the screen and where the camera looks; on the ground again everything is as it was.
//   G.air.step(dt, inp)      T.wing: on a person while they fly      G.air.lift(x, y, z)      G.air.warm: where warm air rises
import { createWing, airOf } from '../air/wing.js';
import { clamp } from '../math.js';
const LEAST = 1.1;      // (how far above the ground it opens)
export function createFlying(G, o) {
  const { list, at, fx, P, terrain, water } = o, land = (x, z) => Math.max(terrain ? (terrain.faceAt || terrain.heightAt)(x, z) : 0, water ?? -1e9), dry = (x, z) => (terrain ? terrain.heightAt(x, z) : 0) >= (water ?? -1e9), S = { flyers: list.filter((T) => T.c.wing && T.walker), flights: 0, far: 0 }; if (!S.flyers.length) return null;
  S.warm = list.filter((T) => T.e.kind === 'air:warm' && !T.gone).map((T) => { const p = T.e.p || {}; return { x: T.e.pos[0], y: T.e.pos[1], z: T.e.pos[2], r: p.wide ?? 18, high: p.high ?? 90, strong: p.strong ?? 4 }; }); S.lift = airOf(S.warm, { height: land, wind: o.wind || [0, 0] });
  const tell = (text, secs = 3) => { G.said = { text, until: G.time + secs, t: G.time }; }, under = (T) => { const W = T.walker, h = P.ray([W.x, W.y + 0.3, W.z], [0, -1, 0], 40, W.body?.body, true, false); return Math.min(h ? h.dist - 0.3 : 99, W.y - land(W.x, W.z)); };
  // what is solid in the way: a wall, a tree, a cliff; not the ground beneath, which is landed on
  const hits = (T) => (p, d, far) => { const h = P.ray(p, d, far, T.walker.body?.body, true, false); return !!h && (!h.normal || h.normal[1] < 0.45) && p[1] - land(p[0], p[2]) > 0.3; };
  const can = (T) => !T.gone && !T.wing && !T.mount && !T.inside && !T.surf && !T.slope && !T.walker.grounded && T.walker.st === 'free' && under(T) > LEAST && !(G.time - (T.folded ?? -9) < 0.35);
  function open(T) { const H = T.walker, v = Math.hypot(H.vx, H.vz), yaw = v > 1 ? Math.atan2(H.vx, H.vz) : H.yaw; T.wing = createWing({ height: land, lift: S.lift, hits: hits(T), x: H.x, y: H.y, z: H.z, yaw, v: v + 3, vy: Math.max(0, H.vy) * 0.3 + 3.2 }); S.flights++; fx('wing', T); if (T === G.player && S.flights === 1) tell('Forward to dive, back to slow down. Where leaves turn in the air, it carries you up', 6); }
  function close(T, how) { const W = T.wing, H = T.walker; T.wing = null; T.folded = G.time; S.far = Math.max(S.far, W.far); H.surf = false; H.place(W.x, W.y + (how === 'down' ? 0.02 : 0), W.z, W.yaw); if (how === 'down' || how === 'fold') { H.vx = W.vx * 0.5; H.vz = W.vz * 0.5; H.vy = how === 'fold' ? Math.min(0, W.vy) : 0; } }
  const carry = (T) => { const W = T.wing, H = T.walker; H.px = H.x; H.py = H.y; H.pz = H.z; H.x = W.x; H.y = W.y; H.z = W.z; H.vx = W.vx; H.vz = W.vz; H.vy = W.vy; H.yaw = W.yaw; H.amp = 0; H.grounded = false; H.surf = true; };
  // somebody nobody plays flies towards what the game wants next, and turns in warm air while they are low
  function pilot(T) {
    const W = T.wing, aim = S.aim?.(T) || null, over = W.over ?? 9; if (!aim) return { steer: 0, pitch: 0 }; const far = Math.hypot(aim[0] - W.x, aim[2] - W.z), key = aim.join(), M = W.mind?.key === key ? W.mind : (W.mind = { key, does: aim[1] - W.y + far * 0.14 > 2 ? 'climb' : 'go' });
    // up first, in the nearest warm air, until they are a little higher than what they want; then off it, and round, and down to it from further out
    const c = M.does === 'climb' ? S.warm.filter((q) => W.y < q.y + q.high * 0.9).sort((a, b) => Math.hypot(a.x - W.x, a.z - W.z) - Math.hypot(b.x - W.x, b.z - W.z))[0] : null; if (M.does === 'climb' && (!c || W.y > aim[1] + 9 + (far > 60 ? far * 0.12 : 0))) M.does = far < 70 ? 'out' : 'go'; if (M.does === 'out') { if (far > 80) M.does = 'go'; else return { steer: 0, pitch: over < 6 ? -0.6 : 0 }; }
    if (M.does === 'go' && ((far > 25 && aim[1] - W.y > 7) || (far < 14 && M.near < far))) M.does = aim[1] - W.y > 2 ? 'climb' : 'out'; M.near = far;
    if (c) { const d = Math.hypot(c.x - W.x, c.z - W.z); if (d < c.r * 1.3) { const want = c.r * 0.5, to = Math.atan2(W.x - c.x, W.z - c.z) + Math.PI / 2 + clamp((d - want) / want, -0.9, 0.9) * 1.1; return { steer: clamp(wrap(to - W.yaw) * 1.8, -1, 1), pitch: -0.45 }; } return { steer: clamp(wrap(Math.atan2(c.x - W.x, c.z - W.z) - W.yaw) * 1.6, -1, 1), pitch: over < 6 ? -0.6 : 0 }; }
    return { steer: clamp(wrap(Math.atan2(aim[0] - W.x, aim[2] - W.z) - W.yaw) * 2.2, -1, 1), pitch: over < 6 ? -0.6 : clamp(((W.y - aim[1]) / Math.max(12, far) - 0.10 + W.air * 0.06) * 2.6, -0.35, 1) };
  }
  const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)); S.pilot = pilot; let was = false;
  S.step = (dt, inp) => {
    for (const T of S.flyers) {
      const me = T === G.player && !T.auto; if (T.gone) { if (T.wing) T.wing = null; continue; } if (!T.wing) { if (me && inp?.b && !was && can(T)) open(T); else if (!me && can(T) && T.walker.vy < 0.5) open(T); if (!T.wing) continue; }
      const W = T.wing; let i; if (me) { const mx = inp?.move[0] || 0, my = (inp?.move[1] || 0) + (inp?.go || 0) - (inp?.stop || 0); i = { steer: -mx, pitch: clamp(my, -1, 1) }; if (inp?.b && !was && W.t > 0.4) { close(T, 'fold'); fx('fold', T); continue; } } else i = pilot(T);
      W.step(dt, i); carry(T);
      for (const e of W.take()) {
        if (e.k === 'swoop') fx('swoop', T, { high: +e.high.toFixed(1) }); else if (e.k === 'lift') { fx('lift', T); if (me) tell('Warm air. Turn in it, and it takes you up', 3); }
        else if (e.k === 'crash') { close(T, 'fold'); T.walker.vx = -W.vx * 0.2; T.walker.vz = -W.vz * 0.2; fx('thud', T); if (me) tell('Into something solid', 2); }
        else if (e.k === 'land') { const wet = !dry(W.x, W.z); close(T, 'down'); if (!wet) { fx('landed', T, { snow: true, soft: e.soft, far: Math.round(e.far) }); if (!e.soft) { T.walker.stun = Math.max(T.walker.stun || 0, 0.7); if (me) tell('Hard. Pull back just before the ground', 2.4); } } } }
    }
    was = !!inp?.b; };
  G.keeper?.('wing', { busy: () => S.flyers.some((T) => !!T.wing), keep: () => null, back() {} });      // (play/progress.js)
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus, mine = () => (G.player && !G.player.gone ? G.player.wing || null : null);
  G.press = (name) => { if (mine() && G.status === 'playing') return; if (name === 'b' && G.player && S.flyers.includes(G.player) && can(G.player)) return; return press0(name); };
  G.hud = () => { const h = hud0(), W = mine(); if (h.status !== 'playing') return h; if (!W) { if (G.player && S.flyers.includes(G.player) && can(G.player)) { h.buttons = { ...h.buttons, b: 'Wing' }; h.jump = false; } return h; } h.buttons = { a: null, b: 'Fold' }; h.jump = false; h.speed = Math.hypot(W.v, W.vy) * 3.6; h.rules = [...(h.rules || []), { label: 'Up', text: `${Math.max(0, Math.round(W.over ?? 0))} m` }, { label: W.vy > 0.3 ? 'Rising' : 'Sinking', text: `${Math.abs(W.vy).toFixed(1)} m/s` }]; return h; };
  G.focus = () => { const W = mine(); if (W && !G.turns?.focus?.()) return { walker: G.player.walker, wing: W }; return focus0(); };
  void at; return S;
}
