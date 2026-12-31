// What an animal does with nobody on its back: it grazes, stands, wanders a little, comes when it is called, and shies from a fight.
// It only decides; steed.js carries it out. Its dice are the game's own, so a run can be repeated exactly.
//
//   const m = createMind(H, { rnd, home: [x, z], range (m) });      m.step(dt, { called: [x, z] | null }) -> { go, face, jump }
//   m.call([x, z])   m.scare(x, z, hard)   m.stay(seconds)   m.home = [x, z]   m.mood -> for stride.js: { graze, low, yaw, ears, shake, rest }   m.doing
import { clamp } from '../math.js';
import { angDiff } from '../play/walker.js';

export function createMind(H, o) {
  const rnd = o.rnd, m = { doing: 'stand', home: o.home || [H.x, H.z], range: o.range ?? 8, mood: { graze: 0, low: 0, yaw: 0, ears: 0, shake: 0, rest: null }, goal: null }, M = m.mood; let left = 1 + rnd() * 4, detour = null, from = null, shakeAt = 6 + rnd() * 14, step = 0, stuck = 0, peek = 0;
  const near = (p) => Math.hypot(p[0] - H.x, p[1] - H.z), to = (p) => Math.atan2(p[0] - H.x, p[1] - H.z), begin = (what, time) => { m.doing = what; left = time; detour = null; stuck = 0; };
  m.stay = (s) => { begin('stand', s); m.home = [H.x, H.z]; M.graze = 0; };
  m.call = (p) => { m.goal = p; begin('come', 30); };
  m.scare = (x, z, hard = 1) => { from = [x, z]; const a = Math.atan2(H.x - x, H.z - z) + (rnd() - 0.5) * 0.9, far = (6 + rnd() * 6) * hard; m.goal = [H.x + Math.sin(a) * far, H.z + Math.cos(a) * far]; begin('shy', 2.6 + rnd()); };
  // round what stands in the way: is a way open for a few steps, at the height of a low rail and of its breast? (Rising ground is no wall.)
  const open = (a, far) => { for (const h of [0.38, 0.85]) { const r = H.see([H.x, H.y + h * H.size, H.z], [Math.sin(a), 0, Math.cos(a)], far); if (r && Math.abs(r.normal[1]) < 0.7) return false; } return true; };
  // straight at it if that way is open, else along the nearest one that is, keeping to the side it began with
  function go(p, pace) {
    const face = to(p), d = near(p); if (peek <= 0) { peek = 0.2; const far = Math.min(d, H.half + 2.3 + H.speed * 0.4); if (open(face, far)) { if (!detour || detour.t <= 0) detour = null; } else { const s = detour?.side || 1; let found = null; for (const a of [0.45, 0.85, 1.25, 1.65, 2.1]) { for (const q of [s, -s]) if (!found && open(face + a * q, far)) found = { a: face + a * q, side: q, t: 0.7 }; if (found) break; } if (found) detour = found; } }
    return { go: pace * clamp(d / 1.8, 0.35, 1) * (detour ? 0.7 : 1), face: detour ? detour.a : face };
  }
  m.step = (dt, w = {}) => {
    left -= dt; peek -= dt; if (detour) detour.t -= dt; let want = { go: 0 }; const still = Math.abs(H.speed) < 0.1; stuck = m.doing !== 'graze' && m.doing !== 'stand' && still ? stuck + dt : 0; if (w.called) m.goal = w.called;
    if (m.doing === 'come') { const d = near(m.goal); M.graze = 0; M.ears = 1; M.low = -8; if (d < 2.3 || left <= 0 || stuck > 5) { begin('stand', 16 + rnd() * 6); m.home = [H.x, H.z]; } else want = go(m.goal, d > 14 ? H.pace.canter : d > 5 ? H.pace.trot : H.pace.walk); }
    else if (m.doing === 'shy') { M.graze = 0; M.ears = -1; M.low = -14; if (near(m.goal) < 1.5 || left <= 0) { begin('look', 3 + rnd() * 3); } else want = go(m.goal, H.pace.canter); }
    else if (m.doing === 'look') { M.ears = 1; M.low = -16; const f = to(from || [H.x, H.z + 1]); if (Math.abs(angDiff(f, H.yaw)) > 0.5) want = { go: 0.5, face: f }; if (left <= 0) { begin('stand', 3 + rnd() * 5); m.home = [H.x, H.z]; } }
    else if (m.doing === 'wander') { M.graze = 0; M.ears = 0.3; M.low = 6; if (!m.goal || near(m.goal) < 1.1 || left <= 0 || stuck > 3) begin(rnd() < 0.72 ? 'graze' : 'stand', 7 + rnd() * 13); else want = go(m.goal, H.pace.walk * 0.8); }
    else {
      const eats = m.doing === 'graze'; M.graze = eats ? 1 : 0; M.low = eats ? 0 : 5 * Math.sin(left * 0.7); M.ears = eats ? 0.2 : 0.4; M.rest = !eats && left > 2 ? (M.rest || (rnd() < 0.5 ? 'LH' : 'RH')) : null;
      if (eats && (step -= dt) <= 0) { step = 2.4 + rnd() * 4; m.nibble = 0.7; } if (eats && m.nibble > 0) { m.nibble -= dt; want = { go: 0.5, face: H.yaw + 0.12 }; }      // (a step on now and then, head down)
      if (left <= 0) { if (m.range > 0.5 && rnd() < 0.5) { const a = rnd() * 6.2832, r = Math.sqrt(rnd()) * m.range; m.goal = [m.home[0] + Math.sin(a) * r, m.home[1] + Math.cos(a) * r]; begin('wander', 18); } else begin(rnd() < 0.7 ? 'graze' : 'stand', 7 + rnd() * 14); }
    }
    if ((shakeAt -= dt) <= 0 && still) { M.shake = 1; if (shakeAt < -0.75) { M.shake = 0; shakeAt = 9 + rnd() * 22; } } else if (!still) M.shake = 0;
    return want;
  };
  return m;
}
