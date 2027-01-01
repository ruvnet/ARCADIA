// Where one is in a game, as a small piece of data that can be kept and gone on from: which step of the quest is in hand, what was taken, felled, lit and opened, the hour and the season,
// what the people remember, and where the player stands. Any game can be kept (a race and a settlement too), at any moment that is one to stop at. The page keeps it (studio/saved.js);
// nothing here knows where.
//
//   createProgress(G, { list, carried, at, host, doc, fx, rules }) gives the game these words:
//   G.note() -> data, or null when this is no moment to stop (something is just changing, somebody is falling, a fight in turns, the game is over)
//   G.noting() -> the same in small steps (a generator that returns the data): a phone has four milliseconds to spare in a picture, and a village takes more
//   G.goOn(data) -> true when it has been taken up. Asked before the first step of a new game, and not after.   G.wentOn = { whole, lost: [text] }: whether all of it still fitted
//
// Each behaviour gives and takes its own part, so that whoever adds one adds what is kept of it, in the same place:
//   on a thing   a row in KEEPS, by the behaviour's name: keep(T, G) -> a small value, or undefined while it is as the document has it;  back(T, value, G)
//   of a whole   G.keeper(id, { v, keep, back, busy }): keep() -> data or null;  back(data, { v, whole }) -> what did not fit any more, in words (or nothing);  busy() -> true: not now
//                never: true on a part: nothing is ever kept of a game that has it (G.kept() says so)
// v is the part's own version: what an older one gave is handed over with its number, and a part that cannot read it says so by throwing. tests/keep.test.mjs plays the templates half-way,
// goes on from what was kept, compares everything the two games know of every thing, and fails when a behaviour has forgotten to keep something.
export const FORMAT = 'arcadia.progress/2';
const r3 = (v) => Math.round(v * 1000) / 1000, low = (v) => String(v ?? '').trim().toLowerCase();
const mix = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h; };      // (FNV-1a, by G. Fowler, L. C. Noll and P. Vo)

// A world is known again by what is in it and what is to be done in it, not by how it looks: a number from its quest and its things, each with its id, kind, name, place and behaviours.
// Settings that a later release adds do not change it. A world with another number is another one, or this one changed since: then what still fits is taken up, thing by thing.
export function markOf(doc) {
  const g = doc.settings.game || {}, s = [g.goal, g.quest, ...doc.order.map((id) => { const e = doc.entities[id]; return [id, e.kind, e.name, e.hidden ? 1 : 0, ...e.pos, ...Object.keys(e.c || {}).sort()].join(' '); })].join('\n');
  return mix(s).toString(36) + '.' + s.length.toString(36);
}
const same = (T) => (mix(`${T.e.kind}|${T.e.name}`) % 1679616).toString(36);      // (a thing is still the one it was: its kind and its name)

// How far along its way a thing that moves by itself is, 0 to 1, when its clock says so much: out, a pause, back, a pause (or out once, and there it stays).
const ease = (t) => t * t * (3 - 2 * t);
export const wayOf = (m, clock) => (clock < m.seconds ? ease(clock / m.seconds) : m.once || clock < m.seconds + m.pause ? 1 : clock < 2 * m.seconds + m.pause ? 1 - ease((clock - m.seconds - m.pause) / m.seconds) : 0);

// ------------------------------------------------------------------------------------------------ what each behaviour keeps of a thing. A line of words: nothing, and why
export const KEEPS = {
  health: { keep: (T, G) => (T !== G.player && T.hp != null && T.hp !== T.maxHp ? T.hp : undefined), back: (T, v) => { T.hp = Math.min(v, T.maxHp); } },
  pickup: { keep: (T) => (T.back > 0 ? r3(T.back) : undefined), back: (T, v) => { T.back = v; } },
  trigger: { keep: (T) => (T.fired ? 1 : undefined), back: (T) => { T.fired = true; } },
  mover: { keep: (T) => (T.from && (T.clock > 0 || T.arrived || T.going !== !T.c.mover.waits) ? [r3(T.clock), T.going ? 1 : 0, T.arrived ? 1 : 0] : undefined), back: (T, v) => { if (!T.from) return; T.clock = v[0]; T.going = !!v[1]; T.arrived = !!v[2]; const u = T.arrived ? 1 : wayOf(T.c.mover, T.clock), [x, y, z] = T.last = T.from.map((a, i) => a + T.c.mover.to[i] * u); T.body.setTranslation({ x, y, z }, true); T.body.setNextKinematicTranslation({ x, y, z }); } },      // (it is put where its clock says at once: the first picture has it there, and nothing that stands on it is thrown)
  spin: { keep: (T) => (T.angle ? r3(T.angle) : undefined), back: (T, v) => { if (T.q0) T.angle = v; } },
  works: { keep: (T) => (T.works.on || T.works.turn ? [T.works.on ? 1 : 0, r3(T.works.turn), r3(T.works.full)] : undefined), back: (T, v) => { Object.assign(T.works, { on: !!v[0], turn: v[1] || 0, full: v[2] ?? 1 }); } },
  bot: { keep: (T) => (T.asleep !== !!T.c.bot.waits ? (T.asleep ? 1 : 0) : undefined), back: (T, v) => { T.asleep = !!v; } },
  build: { keep: (T) => (T.walls !== (T.c.build.walls | 0) ? T.walls : undefined), back: (T, v) => { T.walls = v; } },
  light: { keep: (T) => (T.lit ? 1 : undefined), back: (T) => { T.lit = true; } },
  sling: { keep: (T, G) => { const s = T.sling; return s && (s.left !== (T.c.sling.throws | 0) || s.turn || s.draw !== 0.72) ? [s.left, r3(s.turn), r3(s.draw), s.at >= 0 ? r3(G.time - s.at) : null, s.rest != null ? r3(G.time - s.rest) : null] : undefined; },      // (and how long ago the last throw was, and when it came to rest: whoever has none left is given a moment before the game is lost)
    back: (T, v, G) => { const s = T.sling; if (!s) return; Object.assign(s, { left: v[0], turn: v[1], draw: v[2] }); if (v[3] != null) { s.at = G.time - v[3]; s.burst = false; } if (v[4] != null) s.rest = G.time - v[4]; } },
  talk: { keep: (T) => (T.did || T.heard?.length ? [T.did ? 1 : 0, ...(T.heard || []).map((h) => [h.you, h.they])] : undefined), back: (T, v) => { T.did = !!v[0]; T.heard = v.slice(1).map(([you, they]) => ({ you, they })); } },      // (and what the two have said to each other: they would not know the player again without it)
  timer: { keep: (T) => { const t = T.timer; return t && (t.t > 0 || t.on !== !T.c.timer.waits || t.done) ? [t.on ? 1 : 0, r3(t.t), t.n, t.done ? 1 : 0] : undefined; }, back: (T, v) => { Object.assign(T.timer, { on: !!v[0], t: v[1], n: v[2], done: !!v[3] }); } },
  counter: { keep: (T) => { const t = T.tally; return t && (t.n || t.rounds) ? [t.n, t.rounds, t.done ? 1 : 0] : undefined; }, back: (T, v) => { Object.assign(T.tally, { n: v[0], rounds: v[1], done: !!v[2] }); } },
  calm: { keep: (T) => (T.calm && (T.calm.left !== (T.c.calm.rings | 0) || T.calm.hears > 0) ? [T.calm.left, r3(Math.max(0, T.calm.hears))] : undefined), back: (T, v, G) => { const [left, hears = 0] = [].concat(v); T.calm.left = left; T.calm.hears = hears; T.calm.by = hears > 0 ? G.player || null : null; } },      // (and for how long it still listens to the last ring)
  mind: { keep: (T) => (T.mind && T.mind.mind.steps - T.mind.was >= 40 ? T.mind.dump() : undefined), back: (T, v) => { T.relearn?.(v); } },      // (the network is made again out of what it had learned)
  player: 'where they are and what they have is the part "player"', lives: 'their days and what they remember is the part "people"', place: 'a place is where it is', raise: 'what was put up is the part "raised"', yard: 'the part "raised"', alter: 'what has changed is the part "world"; while something is changing nothing is kept', spar: 'the part "spar"',
  walk: 'where somebody stands is kept for everybody', roll: 'where it lies is kept for everything', enter: 'who sits in it: the part "player"', drive: 'where it stands is kept for everything', fly: 'where it flies is kept for everything', ride: 'where it stands, and who is on it: the part "player"', sail: 'where it lies is kept for everything', float: 'it finds its own level again',
  wing: 'nothing is kept while somebody is in the air under it (the part "wing" says so); on the ground there is nothing to keep',
  snowboard: 'a run is a few minutes long and is begun again: nothing is kept while somebody rides (the part "run" says so)',
  swim: { keep: (T) => T.pearls || undefined, back: (T, v) => { T.pearls = Math.max(0, Math.min(999, v | 0)); } },      // (what each pearl gave them stays theirs. Nothing is kept while they are under water: play/swim.js)
  surf: 'a heat is a few minutes long and is begun again: nothing is kept while somebody surfs (the part "heat" says so)',
  hazard: 'it knows nothing', shoot: 'the last shot is a second old', fight: 'a blow is over in a second', turn: 'nothing is kept while a fight in turns goes on', emit: 'it gives off what its lamp, its mover or its bot says', fluid: 'it flows again', ragdoll: 'whoever lies there gets up', soft: 'it hangs again', zone: 'how wide it is follows from the time', bell: 'the last ring is a second old', dressing: 'it lies about', taps: 'a song is begun again from its first bar', beat: 'it goes by the music, wherever that is',
};

// ------------------------------------------------------------------------------------------------ and of everything, whatever it does: whether it is there, and where
const turned = (q, e) => { const p = Math.PI / 360, [x, y, z] = e.rot.map((v) => v * p), c = [Math.cos(x), Math.cos(y), Math.cos(z)], s = [Math.sin(x), Math.sin(y), Math.sin(z)]; return 1 - Math.abs(q.x * (c[1] * s[0] * c[2] + s[1] * c[0] * s[2]) + q.y * (s[1] * c[0] * c[2] - c[1] * s[0] * s[2]) + q.z * (c[1] * c[0] * s[2] - s[1] * s[0] * c[2]) + q.w * (c[1] * c[0] * c[2] + s[1] * s[0] * s[2])); };
function lies(T, G) {      // (what was pushed about lies where it lies; whoever walks by a bot's will stands where they stood; the player, and those who live here, are parts of their own)
  const e = T.e.pos, put = (a) => [...a.map(r3), r3(e[0]), r3(e[2])]; if (T.steed) { const S = T.steed; return Math.hypot(S.x - e[0], S.z - e[2]) > 0.05 || Math.abs(S.yaw - (T.e.rot[1] || 0) * Math.PI / 180) > 0.02 ? put([S.x, S.y, S.z, S.yaw]) : undefined; } if (T.gone || T.raised) return undefined;
  if (T.walker) { const W = T.walker; return T !== G.player && !T.life && !T.mount && !T.inside && (Math.hypot(W.x - e[0], W.z - e[2]) > 0.3 || Math.abs(W.y - e[1]) > 0.6) ? put([W.x, W.y, W.z, W.yaw]) : undefined; }
  if (T.plane) { const p = T.body.translation(); return put([p.x, p.y, p.z, T.plane.yaw]); } if (!T.body?.isDynamic?.() || T.soft) return undefined;
  const p = T.body.translation(), q = T.body.rotation(); return Math.hypot(p.x - e[0], p.y - e[1], p.z - e[2]) > 0.3 || turned(q, T.e) > 0.01 ? put([p.x, p.y, p.z, q.x, q.y, q.z, q.w]) : undefined;
}
function lay(T, v) {
  const e = T.e.pos, n = v.length - 2; if (Math.abs(v[n] - e[0]) > 0.01 || Math.abs(v[n + 1] - e[2]) > 0.01) return;      // (its maker has moved it since: there it stands)
  if (T.steed) T.steed.place(v[0], v[1], v[2], v[3]); else if (T.walker) T.walker.place(v[0], v[1] + 0.02, v[2], v[3]); else if (T.plane) T.plane.place(v[0], v[1], v[2], v[3]);
  else if (n === 7 && T.body) { const [x, y, z, qx, qy, qz, qw] = v; T.body.setTranslation({ x, y, z }, true); T.body.setRotation({ x: qx, y: qy, z: qz, w: qw }, true); T.body.setLinvel?.({ x: 0, y: 0, z: 0 }, true); T.body.setAngvel?.({ x: 0, y: 0, z: 0 }, true); }
}

export function createProgress(G, { list, carried, at, host, doc, fx, rules, racers = [] }) {
  // (in a world that was changed: the thing with that id, if it is still of that kind and name; else the only one that is. A world written by code gives its things other ids when one is added)
  const finder = () => { const by = new Map(list.map((T) => [String(T.id), T])), kin = new Map(); for (const T of list) { const k = same(T); kin.set(k, kin.has(k) ? null : T); } return (id, who) => { const T = by.get(String(id)); return T && (who == null || same(T) === who) ? T : kin.get(who) || null; }; };
  const mark = markOf(doc), parts = []; G.wentOn = null; G.keeper = (id, part) => { parts.push({ v: 1, ...part, id }); };
  G.kept = () => !parts.some((p) => p.never);      // (false: a game of which nothing is ever kept, a heat of a few minutes say. Then nobody is offered to go on with one)

  // -- the game itself: its time, its score, its quest. (keys: the steps before the one in hand, so that a quest that was written anew is gone on with where it comes to the same)
  const keyOf = (s) => (mix(`${s.need} ${low(s.name)} ${s.n ?? ''}`) % 1679616).toString(36);
  G.keeper('game', {
    keep: () => ({ time: r3(G.time), step: G.step, since: r3(G.time - G.stepAt), score: G.score, lives: G.lives, left: G.left, defeated: G.defeated, bonus: G.bonus || 0, taken: [...G.taken], carried: [...carried].map(([k, v]) => [k, v.name, v.n]), ...(G.quest?.length ? { keys: G.quest.slice(0, G.step + 1).map(keyOf) } : {}), ...(G.began != null ? { began: r3(G.began) } : {}) }),
    back(S, how) {
      let step = S.step, lost = ''; if (!how.whole && G.quest) { const keys = G.quest.map(keyOf), here = S.keys?.[S.step], i = here ? keys.indexOf(here) : -1; if (i >= 0) step = i; else { step = 0; for (const k of S.keys || []) { const j = keys.lastIndexOf(k); if (j >= 0) step = Math.max(step, j + 1); } step = Math.min(step, Math.max(0, G.quest.length - 1)); lost = 'the step you were at is not there any more'; } }
      Object.assign(G, { time: S.time, step, stepAt: S.time - S.since, score: S.score, lives: S.lives, defeated: S.defeated, bonus: S.bonus }); if (S.began != null) G.began = S.began; G.taken = new Set(S.taken); carried.clear(); for (const [k, name, n] of S.carried) carried.set(k, { name, n }); if (how.whole) G.left = S.left; return lost;
    },
  });

  // -- every thing, and what its behaviours keep of it: nothing for most
  function thing(T) {
    const o = {}, gone = !!T.gone && !T.indoors; if (gone ? T.why !== 'waits' || !T.waits : T.waits) o.gone = gone ? T.why || 'gone' : 0;      // (whoever has only gone home for the night is not gone)
    const p = lies(T, G); if (p) o.at = p; if (T.lit && !T.c.light) o.lit = 1; for (const k in T.c) { const K = KEEPS[k]; if (!K || typeof K === 'string') continue; const v = K.keep(T, G); if (v !== undefined) (o.c ||= {})[k] = v; }
    for (const k in o) return [same(T), o]; return null;
  }
  G.keeper('things', {
    *keep() { const out = {}; let n = 0; for (const T of list) { const o = thing(T); if (o) out[T.id] = o; if (!(++n % 40)) yield; } return out; },
    back(S, how) {
      const by = new Map(list.map((T) => [String(T.id), T])), find = finder(); let lost = 0;
      for (const [id, [who, o]] of Object.entries(S)) {
        const T = how.whole ? by.get(id) : find(id, who); if (!T) { lost++; continue; } if (o.gone != null) { T.gone = !!o.gone; T.why = o.gone || null; host.show(T, !T.gone); }
        if (o.lit) T.lit = true; if (o.at) lay(T, o.at); for (const [k, v] of Object.entries(o.c || {})) if (T.c[k] && typeof KEEPS[k] === 'object') KEEPS[k].back(T, v, G); }
      if (!how.whole) G.left = list.filter((T) => T.c.health?.counts && !(T.gone && T.why !== 'waits')).length;
      return lost ? `${lost} thing${lost > 1 ? 's' : ''} you had changed ${lost > 1 ? 'are' : 'is'} not there any more` : '';
    },
  });

  // -- a race: who has taken which gate
  if (racers.length) G.keeper('race', { keep: () => Object.fromEntries(racers.map((T) => [T.id, [T.gate, T.lap, T.done == null ? null : r3(T.done), T.lapFrom == null ? null : r3(T.lapFrom), T.lapLast == null ? null : r3(T.lapLast), T.lapBest == null ? null : r3(T.lapBest)]])), back(S, how) { if (!how.whole) throw new Error('the course has been changed'); for (const T of racers) { const o = S[T.id]; if (o) { T.gate = o[0]; T.lap = o[1]; T.done = o[2]; if (o[3] != null) T.lapFrom = o[3]; if (o[4] != null) T.lapLast = o[4]; if (o[5] != null) T.lapBest = o[5]; } } } });
  if (G.race) G.keeper('circuit', { never: true, keep: () => null });      // (a race on a circuit is a few minutes long, and is begun again; what was won in it is kept by the page: studio/race.js)

  // -- whoever is played: where, on what or in what, how well, and where they come back to when they fall
  if (G.player) G.keeper('player', {
    busy: () => { const P1 = G.player, W = P1.walker; return P1.gone || G.floored > 0 || !!P1.sling?.ball || (!!W && (W.down || !!P1.rise || !!W.limp?.on || !(P1.mount || P1.inside || W.grounded))); },
    keep: () => { const P1 = G.player, W = P1.walker, c = G.checkpoint; return { ...(W ? { at: at(P1).map(r3), yaw: r3(W.yaw) } : {}), hp: P1.hp ?? null, on: P1.mount?.id || P1.inside?.id || null, ...(P1.mount || P1.inside ? { what: same(P1.mount || P1.inside) } : {}), from: { pos: c.pos.map(r3), yaw: r3(c.yaw || 0) } }; },
    back(p, how) {
      const P1 = G.player, on = p.on && finder()(p.on, how.whole ? null : p.what); let lost = ''; if (p.hp != null && P1.maxHp) P1.hp = Math.min(p.hp, P1.maxHp);
      // (in a world that was changed, is there still room where they stood, and ground under it?)
      const fits = ([x, y, z]) => { if (how.whole) return true; const f = G.P.ray([x, y + 1, z], [0, -1, 0], 3, P1.walker?.body?.body, true); return !!f && G.P.room(x, f.point[1] + 0.04, z, 0.3, 1.6); };
      if (p.from && fits(p.from.pos)) G.checkpoint = { pos: p.from.pos.slice(), yaw: p.from.yaw }; if (!P1.walker) return '';
      if (on?.steed && G.riding) G.riding.mount(P1, on, true); else if (on?.car && G.inside?.enter) G.inside.enter(P1, on); else if (p.at && fits(p.at)) P1.walker.place(p.at[0], p.at[1] + 0.02, p.at[2], p.yaw); else { const c = G.checkpoint; P1.walker.place(c.pos[0], c.pos[1] + 0.05, c.pos[2], c.yaw); lost = 'the place you stood at has changed'; }
      const q = at(P1); for (const T of list) if (T.c.trigger && Math.hypot(at(T)[0] - q[0], at(T)[2] - q[2]) < T.c.trigger.reach) T.inside.add(P1.id); return lost;      // (whoever goes on beside a sign has not just come to it)
    },
  });
  G.keeper('world', { busy: () => G.alters.runs.length > 0, keep: () => ({ hour: r3(G.hour), day: G.day, season: G.alters.season, live: [...G.alters.live] }), back: (S) => { G.alters.again(S.season, S.live, S.hour, S.day); } });
  if (G.folk) G.keeper('people', { keep: () => G.folk.note(), back: (S) => { G.folk.again(S); } });
  if (G.spar) G.keeper('spar', { keep: () => G.spar.note() || null, back: (S) => { G.spar.again(S); } });
  if (G.town) G.keeper('town', { keep: () => G.town.keep(), back: (S) => { for (const b of G.town.back(S)) host.spawn?.(b); } });

  // ---- keeping
  const now = () => G.status === 'playing' && !G.turns?.on && !parts.some((p) => p.never || p.busy?.());
  G.noting = function* () { if (!now()) return null; const out = { format: FORMAT, of: mark, time: r3(G.time), parts: {} }; for (const p of parts) { let d = p.keep(); if (d && typeof d.next === 'function') d = yield* d; if (d != null) out.parts[p.id] = [p.v, d]; yield; } return out; };
  G.note = () => { const it = G.noting(); for (;;) { const r = it.next(); if (r.done) return r.value; } };
  // ---- going on. A part that cannot be read any more is left as the game begins with it, and said; one that is gone altogether is let go of
  G.goOn = (S) => {
    if (!S || S.format !== FORMAT || !S.parts || typeof S.parts !== 'object' || G.time > 0) return false; const whole = S.of === mark, lost = [];
    for (const p of parts) { const d = S.parts[p.id]; if (!Array.isArray(d)) continue; try { const said = p.back(d[1], { v: d[0], whole }); if (said) lost.push(said); } catch (err) { if (whole && d[0] === p.v) throw err; lost.push(String(err?.message || err)); } }
    G.wentOn = { whole, lost }; fx('goes-on', G.player || null, { step: G.step, whole }); return true;
  };
}
