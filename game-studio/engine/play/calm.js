// Those who need not be fought: the behaviours "Can be calmed" (c.calm, on a foe) and "Rings a bell" (c.bell, on the player). Rung to, they stand and listen for a moment.
// Rung to often enough, or spoken to while they listen, they lay down what they came with and go to their rest; it counts as a defeat does. Where Claude can be asked and they have a
// persona, a word is not enough: the talk must have earned it (voice.js).
//   const K = createCalm(G, { host, at, fx, setOff, DOES, gone })      K.ring(P1)   K.near(P1) -> is there anybody to ring to?   K.step(dt)   K.hears(T) -> does this one listen just now?   K.rest(T, how)
export function createCalm(G, { list, host, at, fx, setOff, DOES, gone }) {
  const calms = list.filter((T) => T.c.calm), resting = []; for (const T of calms) T.calm = { left: T.c.calm.rings | 0, hears: 0 }; let last = -9;
  const K = { any: calms.length > 0, hears: (T) => !T?.calm || T.calm.hears > 0 || !!T.asleep };
  const has = (P1) => { const need = String(P1.c.bell.needs || '').trim().toLowerCase(); return !need || G.taken.has(need); };
  K.can = (P1) => !!P1?.c.bell && has(P1);
  // is there somebody within the bell's reach who would listen?
  K.near = (P1) => { if (!K.can(P1)) return false; const p = at(P1); return calms.some((T) => { if (T.gone) return false; const q = at(T); return Math.hypot(q[0] - p[0], q[2] - p[2]) <= P1.c.bell.reach && Math.abs(q[1] - p[1]) <= 6; }); };
  K.ring = (P1) => {
    if (!K.can(P1) || G.time - last < P1.c.bell.every) return false; last = G.time; const p = at(P1); let n = 0;
    for (const T of calms) { if (T.gone || !T.calm) continue; const q = at(T); if (Math.hypot(q[0] - p[0], q[2] - p[2]) > P1.c.bell.reach || Math.abs(q[1] - p[1]) > 6) continue; n++; T.calm.left--; T.calm.hears = T.c.calm.listens; T.calm.by = P1; if (T.walker) { T.walker.st = 'free'; T.walker.emote = 'listen'; } fx('listens', T, { left: Math.max(0, T.calm.left) }); if (T.calm.left <= 0) K.rest(T, 'rung'); else if (T.calm.left === (T.c.calm.rings | 0) - 1 && String(T.c.calm.says || '').trim()) G.say(T.c.calm.says, 3); }
    fx('bell', P1, { n }); return true;
  };
  K.rest = (T, how) => { if (T.gone) return false; T.gone = true; T.why = 'calmed'; if (T.calm) { T.calm.hears = 0; T.calm.by = null; }      // (whoever is at rest listens to nothing more)
    T.walker?.body.body.setEnabled(false); if (T.walker) { T.walker.emote = 'sit'; T.walker.face = null; } resting.push({ T, t: 0 }); fx('calm', T, { how }); if (DOES.includes(T.c.calm.then)) setOff(T.c.calm.then, T.c.calm.thing, T); gone(T); return true; };
  K.step = (dt) => {
    for (const T of calms) if (!T.gone && T.calm.hears > 0) { T.calm.hears -= dt; if (G.with === T) T.calm.hears = Math.max(T.calm.hears, 0.5); T.intent = null; const O = T.calm.by, W = T.walker; if (W && O && !O.gone) { const a = at(O), b = at(T); W.face = Math.atan2(a[0] - b[0], a[2] - b[2]); if (T.calm.hears <= 0) { W.face = null; if (W.emote === 'listen') W.emote = null; } } }      // (in talk with the player they go on listening)
    for (let i = resting.length - 1; i >= 0; i--) if ((resting[i].t += dt) > 3) { host.show(resting[i].T, false); resting.splice(i, 1); }
  };
  return K;
}
