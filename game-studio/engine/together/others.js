// The others who play in the same world from pages of their own, as they are seen here: in their own look, walking, on a board, under a wing, or as the light of their car. They are seen and not felt:
// nobody is pushed, struck or held up by them, for each page keeps its own game.
//   const O = createOthers(E, { kinds, dress, riders: () => S.riders, flyers: () => S.flyers, divers: () => S.divers, KIT })      O.sync([{ id, data, at }])      whoever is there just now, as unpack (pack.js) reads them
//   O.draw(dt)      once a picture      O.list -> [{ id, name, x, y, z, tall, word, score, state }]      O.dispose()
// What comes ten or more times a second is drawn a little late (LATE), between the last two that came, so that they move evenly; what is missing is guessed on for a quarter of a second, no longer.
import { unpack } from './pack.js';
const LATE = 0.12, GUESS = 0.25, MOST = 16, SAYS = 4.5, lerp = (a, b, t) => a + (b - a) * t, turn = (a, b, t) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return a + d * t; };
export function createOthers(E, o) {
  const O = { list: [], count: 0 }, P = new Map(), now = () => performance.now() / 1000; let clock = now();
  function come(id, u) {
    const H = { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, yaw: 0, vx: 0, vy: 0, vz: 0, amp: 0, phase: 0, st: 'free', t: 0, dur: 0.4, combo: 0, stun: 0, emote: null, act: null, grounded: true, surf: false, destroy() {}, body: null }; o.dress(H, u.kind);
    const q = { id, u, H, kind: u.kind, snaps: [], T: { id: 'other' + id, c: {}, e: { p: {} }, walker: H, gone: false, slope: null, wing: null, swim: null }, on: null, car: null, carKind: null, word: null, wordAt: 0, said: null }; H.tall = H.tall || 1; P.set(id, q); return q;
  }
  const off = (q) => { if (q.on === 'board') o.riders()?.without(q.T); else if (q.on === 'wing') o.flyers()?.without(q.T); else if (q.on === 'swim') o.divers()?.without(q.T); q.on = null; q.T.slope = q.T.wing = q.T.swim = null; q.H.surf = false; if (q.car) { E.world3.remove(q.car.node); q.car = null; } };
  const leave = (q) => { off(q); q.H.destroy(); P.delete(q.id); };
  O.sync = (peers) => {
    const here = new Set(); let n = 0; for (const p of peers) { if (n >= MOST) break; const u = unpack(p.data, { kinds: o.kinds() }); if (!u) continue; n++; here.add(p.id); let q = P.get(p.id); if (q && q.kind !== u.kind) { leave(q); q = null; } q ||= come(p.id, u); q.u = u;
      if (q.raw !== p.data) { q.raw = p.data; q.snaps.push({ t: now(), u }); if (q.snaps.length > 4) q.snaps.shift(); q.acted = now(); }
      if (u.word && u.wordAt !== q.wordAt) { q.wordAt = u.wordAt; if (q.met) { q.word = u.word; q.said = now(); } } q.met = true; }
    for (const q of [...P.values()]) if (!here.has(q.id)) leave(q); O.count = P.size;
  };
  // where they are between two things they said: everything that can lie between is between, the rest is the nearer one's
  function between(q, t) {
    const S = q.snaps; if (!S.length) return null; let a = S[0], b = S[S.length - 1]; for (let i = 1; i < S.length; i++) if (S[i].t >= t) { a = S[i - 1]; b = S[i]; break; } else a = S[i]; if (a === b && S.length > 1) a = S[S.length - 2]; const k = b.t > a.t ? Math.max(0, Math.min((t - a.t) / (b.t - a.t), 1 + GUESS / Math.max(0.03, b.t - a.t))) : 1, A = a.u, B = b.u;
    const far = Math.hypot(A.p[0] - B.p[0], A.p[2] - B.p[2]) > 30, w = far || A.mode !== B.mode ? 1 : k, one = Math.min(1, w); return { u: B, p: [lerp(A.p[0], B.p[0], w), lerp(A.p[1], B.p[1], w), lerp(A.p[2], B.p[2], w), turn(A.p[3], B.p[3], one)], amp: lerp(A.amp, B.amp, one), phase: B.phase >= A.phase && B.phase - A.phase < 8 ? lerp(A.phase, B.phase, w) : B.phase, q: B.q && A.q && A.q.length === B.q.length && w !== 1 ? B.q.map((v, i) => (B.mode === 'board' && (i === 11 || i === 12) && Math.abs(v - A.q[i]) > 1.5 ? v : lerp(A.q[i], v, i < 3 ? w : one))) : B.q, c: B.car && A.car && w !== 1 ? B.car.map((v, i) => lerp(A.car[i], i > 2 && A.car[3] * B.car[3] + A.car[4] * B.car[4] + A.car[5] * B.car[5] + A.car[6] * B.car[6] < 0 ? -v : v, i < 3 ? w : one)) : B.car };
  }
  // everybody begins on the same spot: whoever stands where one stands oneself is seen beside one instead, each a place further out, and the less so the further they go
  const beside = (x, y, z, yaw, n) => { const m = o.me?.(); if (!m) return [0, 0]; const d = Math.hypot(x - m.x, y - m.y, z - m.z), k = Math.max(0, 1 - d / 4), w = k * k * (3 - 2 * k) * 1.15 * (n % 2 ? -1 : 1) * (1 + (n >> 1)); return [Math.cos(yaw) * w, -Math.sin(yaw) * w]; };
  O.draw = (dt) => {
    let nth = 0; clock = now(); O.list = []; for (const q of P.values()) {
      const v = between(q, clock - LATE); if (!v) continue; const u = v.u, H = q.H, [x0, y, z0, yaw] = v.p, b0 = u.mode === 'drive' ? [0, 0] : beside(x0, y, z0, yaw, nth++), x = x0 + b0[0], z = z0 + b0[1]; if (v.q && (u.mode === 'board' || u.mode === 'wing' || u.mode === 'swim')) { if (v.q === u.q) v.q = [...v.q]; v.q[0] += b0[0]; v.q[2] += b0[1]; } H.vx = (x - H.x) / Math.max(dt, 1e-3); H.vz = (z - H.z) / Math.max(dt, 1e-3); H.x = H.px = x; H.y = H.py = y; H.z = H.pz = z; H.yaw = yaw; H.amp = v.amp; H.phase = v.phase; H.grounded = u.grounded; H.st = u.st; H.dur = u.dur; H.combo = u.combo; H.t = u.act + Math.min(0.6, clock - q.acted);
      const way = u.mode === 'board' && o.riders() && v.q ? 'board' : u.mode === 'wing' && o.flyers() && v.q ? 'wing' : u.mode === 'swim' && o.divers?.() && v.q ? 'swim' : u.mode === 'drive' && v.c ? 'drive' : null; if (way !== q.on) { off(q); q.on = way; if (way === 'board') { q.T.slope = { at: new Float64Array(14), was: new Float64Array(14), n: [0, 1, 0], low: 0 }; o.riders().add(q.T); H.surf = true; } else if (way === 'wing') { q.T.wing = { at: new Float64Array(10), was: new Float64Array(10), v: 10, vy: 0 }; o.flyers().add(q.T); H.surf = true; } else if (way === 'swim') { q.T.swim = { at: new Float64Array(11), was: new Float64Array(11), under: false, yaw }; o.divers().add(q.T); H.surf = true; } }
      if (way === 'board') { const R = q.T.slope, b = u.board; R.was.set(v.q); R.at.set(v.q); R.x = v.q[0]; R.y = v.q[1]; R.z = v.q[2]; R.n = [v.q[6], v.q[7], v.q[8]]; R.lean = v.q[9]; R.low = v.q[10]; R.state = b.state; R.speed = b.speed; R.skid = b.skid; R.grab = b.grab; R.gk = b.gk; R.vx = v.q[3] * b.speed; R.vy = v.q[4] * b.speed; R.vz = v.q[5] * b.speed; R.t = clock - q.acted; }
      else if (way === 'wing') { const W = q.T.wing; W.was.set(v.q); W.at.set(v.q); W.v = u.wing.v; W.vy = u.wing.vy; W.yaw = yaw; }
      else if (way === 'swim') { const W = q.T.swim; W.was.set(v.q); W.at.set(v.q); W.under = u.under; W.yaw = yaw; }
      H.hidden = way === 'drive'; if (way === 'drive') { if (!q.car) { q.car = o.car?.(u) || null; if (q.car) E.world3.add(q.car.node); } if (q.car) { q.car.node.position.set(v.c[0], v.c[1], v.c[2]); q.car.node.quaternion.set(v.c[3], v.c[4], v.c[5], v.c[6]); q.car.show(1); } }
      H.draw?.(dt); O.list.push({ id: q.id, name: u.name, x, y: way === 'wing' ? y + 1.9 : way === 'swim' ? v.q[1] - 0.9 : way === 'drive' ? v.c[1] + 1.1 : y, z, tall: 1.8 * (H.tall || 1), word: q.said && clock - q.said < SAYS ? q.word : null, score: u.score, state: u.state, mode: u.mode });
    } };
  O.dispose = () => { for (const q of [...P.values()]) leave(q); O.list = []; O.count = 0; }; return O;
}
