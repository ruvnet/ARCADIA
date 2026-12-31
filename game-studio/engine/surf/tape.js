// What was ridden, kept so that it can be looked at again from elsewhere (film.js). A wave is known from the time alone (breaks.js), but for how long its break was held back for whoever rides it. So
// it is enough to keep the time, that number, and where everybody was and how they stood: whoever surfs, the skis, the dolphins, the whale and the gulls. Nothing here knows of a picture.
//
//   const X = createTape({ breaks, things(), now(), step })      things() -> [{ key, of, list }]: what is kept, by a name that stays the same; of: the object it stands in      step: seconds between two steps of the game
//   X.take(on)      once a step: on is true while there is something to keep. When it has ended, a little is kept after it
//   X.end({ score, ... })      what the ride came to. The last ride is X.last, the one that came to most X.best (which may be the same)
//   X.put(reel, t)      everything stands as it stood at t      X.save() -> back()      as it stands now, to be put back
//   a reel: { t0, t1, frames, marks: [{ t, name }], score, ... }      X.mark(name): something happened (a flight, a tube), for whoever cuts the film
const HZ = 30, BEFORE = 1.6, AFTER = 1.8, MOST = 75, SKIP = new Set(['was', 'card', 'pilot', 'heard', 'at_', 'events']);

export function createTape(o) {
  const X = { last: null, best: null, now: null }, gap = 1 / HZ - 1e-4; let lead = [], due = -1, off = 0;
  // one thing as it stands: its numbers in a row of their own, whatever else it holds only when that has changed since the frame before
  const keysOf = new Map();
  function shot(key, of, before, exact) {
    let K = keysOf.get(key); if (!K) { keysOf.set(key, K = []); K.has = new Set(SKIP); } for (const k in of) if (!K.has.has(k)) { K.has.add(k); if (typeof of[k] !== 'function') K.push(k); }
    const n = exact ? new Float64Array(K.length) : new Float32Array(K.length), rest = before ? before.rest : {}; let mine = rest; for (let i = 0; i < K.length; i++) { const k = K[i]; let v = of[k]; if (typeof v === 'number') { n[i] = v; if (k in mine) { if (mine === rest) mine = { ...rest }; delete mine[k]; } continue; }
      n[i] = NaN; if (typeof v === 'function') continue; if (Array.isArray(v) && (typeof v[0] === 'number' || !v.length) && v.length <= 32) v = exact ? Float64Array.from(v) : Float32Array.from(v); else if (v && typeof v === 'object' && !(ArrayBuffer.isView(v)) && !held(k)) continue; if (mine[k] !== v || !(k in mine)) { if (mine === rest) mine = { ...rest }; mine[k] = v; } }
    return { n, rest: mine };
  }
  const held = (k) => k === 'wave' || k === 'spot' || k === 'w' || k === 'ski';      // (what is only pointed at, and stays what it is)
  function frame(t, before, exact) { const f = { t, at: {}, slip: [] }; for (const q of o.things()) { f.at[q.key] = shot(q.key, q.of, before?.at[q.key], exact); const w = q.of.wave; if (w && w.slip != null && !f.slip.some((s) => s[0] === w)) f.slip.push([w, w.slip]); } return f; }
  X.take = (on) => {
    const t = o.now(); if (due >= 0 && t < due - 1e-6 && t > due - 1) return; due = t + gap; const R = X.now, f = frame(t, R ? R.frames.at(-1) : lead.at(-1));
    if (R && on && off && R.score != null) { close(); return; }
    if (R) { R.frames.push(f); R.t1 = t; if (on) off = 0; else off += 1 / HZ; if (off >= AFTER || R.t1 - R.t0 > MOST) close(); return; }
    if (on) { X.now = { t0: lead[0]?.t ?? t, t1: t, frames: [...lead, f], marks: [] }; lead = []; off = 0; return; }
    lead.push(f); while (lead.length && lead[0].t < t - BEFORE) lead.shift();
  };
  function close() { const R = X.now; if (!R) return; X.now = null; lead = []; if (R.score == null) return; X.last = R; if (!X.best || R.score >= X.best.score) X.best = R; }      // (a wave that was only paddled for is no ride)
  X.end = (d) => { if (X.now) Object.assign(X.now, d); }; X.mark = (name, more) => { if (X.now) X.now.marks.push({ t: o.now(), name, ...more }); };
  X.finish = close;      // (the game is over, or somebody wants to look: what there is of the ride is all there will be)

  const put1 = (key, of, a, b, k) => { const K = keysOf.get(key); if (!K || !a) return; for (let i = 0; i < a.n.length; i++) { const key1 = K[i], v = a.n[i]; if (v === v) { let q = b && i < b.n.length ? b.n[i] : v; if (q !== q || Math.abs(q - v) > 2.2 * (key1 === 's' || key1 === 'x' || key1 === 'z' ? 4 : 1)) q = v; of[key1] = v + (q - v) * k; } }
    for (const key1 in a.rest) { const v = a.rest[key1]; if (ArrayBuffer.isView(v)) { const q = b?.rest[key1], l = of[key1] = Array.isArray(of[key1]) && of[key1].length === v.length ? of[key1] : new Array(v.length); for (let j = 0; j < v.length; j++) { const w = ArrayBuffer.isView(q) && q.length === v.length && Math.abs(q[j] - v[j]) < 2.2 ? q[j] : v[j]; l[j] = v[j] + (w - v[j]) * k; } } else of[key1] = v; } };
  const slips = (list) => { for (const [w, v] of list) { w.slip = v; const q = o.breaks.wave(w.b, w.k); if (q !== w) q.slip = v; } };
  X.put = (R, t) => { const F = R.frames; let lo = 0, hi = F.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[m].t <= t) lo = m; else hi = m; } const a = F[lo], b = F[hi], k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0; for (const q of o.things()) put1(q.key, q.of, a.at[q.key], b.at[q.key], k); slips(a.slip.map(([w, v]) => { const n = b.slip.find((s) => s[0] === w); return [w, n ? v + (n[1] - v) * k : v]; })); return a; };
  X.save = () => { const was = frame(o.now(), null, true), waves = new Set(); for (const R of [X.last, X.best]) if (R) for (const f of R.frames) for (const [w] of f.slip) waves.add(w); const kept = [...waves].map((w) => [w, w.slip]); return () => { for (const q of o.things()) put1(q.key, q.of, was.at[q.key], null, 0); slips(kept); }; };
  // one number of one thing through a whole reel, for whoever cuts the film: X.track(reel, key, name) -> [a number a frame]
  X.track = (R, key, name) => { const i = keysOf.get(key)?.indexOf(name) ?? -1; return R.frames.map((f) => { const v = i < 0 ? NaN : f.at[key]?.n[i]; return v === v && v != null ? v : 0; }); };
  X.forget = () => { X.last = X.best = X.now = null; lead = []; due = -1; keysOf.clear(); };
  return X;
}
