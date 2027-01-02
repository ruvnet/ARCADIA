// Swimming and diving, as a part of a game: whoever has the behaviour Swims walks as ever, and where the water is deeper than their shoulders they swim (../deep/swim.js says how). It wraps what the buttons
// say, what stands on the screen and where the camera looks; on land again everything is as it was. Water never kills: when the breath is gone it costs some health, and carries them up.
//   G.deep.step(dt, inp)      T.swim: on a person while they swim      G.deep.aim: where somebody nobody plays is to go, a function of who it is -> [x, y, z] | null
import { createSwimmer, SINKS, DEEP } from '../deep/swim.js';
import { clamp } from '../math.js';
import { levelAt } from '../lands/afloat.js';
export function createSwimming(G, o) {
  const { list, fx, P, terrain } = o, own = terrain?.land === 'landscape', level = own ? 0 : terrain?.water ?? null, S = { swimmers: list.filter((T) => T.c.swim && T.walker), level, dives: 0, deepest: 0, aim: null }; if (!S.swimmers.length || level == null) return null;
  const tell = (text, secs = 3) => { G.said = { text, until: G.time + secs, t: G.time }; }, bed = (x, z) => terrain.heightAt(x, z), top = (x, z) => (own ? levelAt(terrain, x, z) ?? -1e6 : level + (o.sea ? clamp((o.sea.waves.heightAt(x, z, o.sea.now()) || level) - level, -1.5, 1.5) : 0));
  // what there is under somebody's feet, of whatever it is made: the bed, a rock, a step of a jetty
  const floor = (T, x, y, z, far) => { const h = P.ray([x, y, z], [0, -1, 0], far, T.walker.body?.body, true, false); return Math.max(h ? y - h.dist : -1e9, bed(x, z)); };
  const can = (T) => !T.gone && !T.swim && !T.mount && !T.inside && !T.surf && !T.slope && !T.wing && !T.rests;
  const wet = (T) => { const H = T.walker, t = top(H.x, H.z); return t - bed(H.x, H.z) > DEEP && H.y < t - DEEP + (H.grounded ? 0 : 0.35) && t - floor(T, H.x, t + 0.1, H.z, DEEP + 0.3) > DEEP - 0.05; };
  const lungs = (T) => (T.c.swim.breath ?? 30) + (T.c.swim.more ?? 2) * (T.pearls || 0);
  function enter(T) {
    const H = T.walker, fell = H.vy < -3; T.swim = createSwimmer({ x: H.x, y: Math.max(H.y, top(H.x, H.z) - SINKS - (fell ? 1.1 : 0.2)), z: H.z, yaw: H.yaw, vx: H.vx * 0.5, vz: H.vz * 0.5, vy: Math.min(0, H.vy || 0) * 0.3, breath: lungs(T) }); H.st = 'free'; H.emote = null; G.water?.wakes?.drop(H.x, H.z, 0.7, fell ? 0.3 : 0.1); fx('splash-in', T, { hard: fell }); if (T === G.player && !S.told) { S.told = true; tell('Deep water. Hold Dive to go under, and Rise to come up', 5); } }
  function leave(T, y) { const W = T.swim, H = T.walker; T.swim = null; T.dried = G.time; H.surf = false; H.place(W.x, y ?? Math.max(W.y, floor(T, W.x, W.y + 1.2, W.z, 1.6)) + 0.02, W.z, W.yaw); H.vx = W.vx; H.vz = W.vz; fx('splash-out', T); }
  const carry = (T) => { const W = T.swim, H = T.walker; H.px = H.x; H.py = H.y; H.pz = H.z; H.x = W.x; H.y = W.y; H.z = W.z; H.vx = W.vx; H.vy = W.vy; H.vz = W.vz; H.yaw = W.yaw; H.amp = 0; H.grounded = false; H.surf = true; };
  // out of the water onto whatever stands a little higher than it before them: a jetty, a boat, a rock
  function climb(T) {
    const W = T.swim, t = top(W.x, W.z); if (W.under) return false; for (const r of [0.7, 1.1, 1.5]) for (const a of [0, 0.5, -0.5, 1, -1]) { const x = W.x + Math.sin(W.yaw + a) * r, z = W.z + Math.cos(W.yaw + a) * r, y = t + 1.7, h = P.ray([x, y, z], [0, -1, 0], 2.2, T.walker.body?.body, true, false), at = h ? y - h.dist : -1e9; if (at > t - 0.6 && at < t + 1.35 && !P.ray([x, at + 0.1, z], [0, 1, 0], 1.7, T.walker.body?.body, true, false)) { W.x = x; W.z = z; leave(T, at); return true; } }
    return false; }
  // somebody nobody plays: to where they are to go, and up again in good time
  function pilot(T) {
    const W = T.swim, aim = S.aim?.(T) || null, t = top(W.x, W.z), need = W.deep / 2 + 4; if (W.under && W.left() < need) T.airs = true; if (T.airs && !W.under && W.breath > 0.95) T.airs = false; if (!aim) return { go: 0, way: W.yaw, down: false, up: W.under };
    const dx = aim[0] - W.x, dz = aim[2] - W.z, d = Math.hypot(dx, dz), y = W.y + 0.5, deep = aim[1] < t - 1.2, down = !T.airs && deep && d < Math.max(3, (t - aim[1]) * 1.2) && y > aim[1] + 0.35; return { go: T.airs && W.under ? 0 : d > 0.6 ? Math.min(1, d / 1.5) : 0, way: Math.atan2(dx, dz), down, up: T.airs ? W.under : deep && y < aim[1] - 0.35, kick: false }; }
  S.pilot = pilot; const was = { a: false, b: false };
  S.step = (dt, inp) => {
    for (const T of S.swimmers) {
      if (T.gone) { T.swim = null; continue; } const H = T.walker, me = T === G.player && !T.auto; if (!T.swim) { if (!(can(T) && wet(T))) continue; enter(T); carry(T); }
      const W = T.swim; W.lungs = lungs(T); let i; if (me) { const mx = inp?.move[0] || 0, my = inp?.move[1] || 0, cy = Math.cos(inp?.camYaw || 0), sy = Math.sin(inp?.camYaw || 0); i = { go: Math.hypot(mx, my), way: Math.atan2(cy * mx - sy * my, -sy * mx - cy * my), down: !!inp?.a, up: !!inp?.b }; if (inp?.b && !was.b) { if (climb(T)) continue; if (i.go > 0.3) W.kick(); } } else { i = pilot(T); }
      const body = H.body; W.step(dt, i, { top: top(W.x, W.z), move: (dx, dy, dz) => { if (!body?.move) return [W.x + dx, Math.max(W.y + dy, bed(W.x + dx, W.z + dz) - 0.3), W.z + dz, false]; const m = body.move(dx, dy, dz, null); return [body.x, body.y, body.z, body.grounded || m.y > dy + 1e-3]; } });
      for (const e of W.take()) {
        if (e.k === 'under') { S.dives++; fx('dive', T); if (me && /^Deep water/.test(G.said?.text || '')) G.said = null; } else if (e.k === 'out' || e.k === 'gasp') fx('surface', T, { gasp: e.k === 'gasp' }); else if (e.k === 'bubbles') fx('bubbles', T); else if (e.k === 'kick') fx('kick', T, { under: W.under }); else if (e.k === 'lap') fx('stroke', T);
        else if (e.k === 'low') { if (me) tell('Your breath is nearly gone. Rise', 3); } else if (e.k === 'spent') { fx('spent', T); if (T.hp != null) G.hurt(T, T.hp > 1 ? Math.max(1, Math.min(T.hp - 1, Math.round((T.maxHp || T.hp) * 0.12))) : 0, null); if (me) tell('Out of breath', 2); } }
      S.deepest = Math.max(S.deepest, W.deepest); const t = top(W.x, W.z), deep = t - bed(W.x, W.z), under = W.touches ? floor(T, W.x, W.y + 1, W.z, 1.4) : -1e9; if (!W.under && (deep < 1.06 || under > t - 1.06)) { leave(T, Math.max(under, bed(W.x, W.z))); continue; } carry(T);
      if (!W.deep || W.deep < 1) { const R = G.water?.wakes, sp = Math.hypot(W.vx, W.vz); if (R && sp > 0.25) R.press(W.x, W.z, W.yaw, 1.7, 0.6, 0.11 * Math.min(1, sp / 1.3), dt); }      // (whoever swims pushes a small wave before them)
    }
    was.a = !!inp?.a; was.b = !!inp?.b; };
  G.keeper?.('swim', { busy: () => S.swimmers.some((T) => !!T.swim?.under), keep: () => null, back() {} });      // (play/progress.js)
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus, mine = () => (G.player && !G.player.gone ? G.player.swim || null : null);
  G.press = (name) => { if (mine() && G.status === 'playing') return; return press0(name); };
  G.hud = () => { const h = hud0(), W = mine(); if (h.status !== 'playing' || !W) return h; h.buttons = { a: 'Dive', b: 'Rise' }; h.jump = false; const left = Math.ceil(W.left()); h.rules = [...(h.rules || []), ...(W.under || W.breath < 0.995 ? [{ label: 'Breath', text: `${left} s` }] : []), ...(W.under ? [{ label: 'Deep', text: `${W.deep.toFixed(1)} m` }] : [])]; return h; };
  G.focus = () => { const W = mine(); if (W && !G.turns?.focus?.()) return { walker: G.player.walker, swim: W }; return focus0(); };
  // what makes the breath longer: each pearl somebody has taken
  S.pearl = (T) => { T.pearls = (T.pearls || 0) + 1; if (T.swim) T.swim.lungs = lungs(T); };
  return S;
}
