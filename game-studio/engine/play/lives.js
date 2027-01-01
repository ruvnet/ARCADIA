// People who live somewhere: the behaviours "Lives here" (c.lives, on somebody who walks) and "A place for" (c.place, on whatever people go to). Every morning each of them has a plan for
// the day (plans.js); this file sees that it is lived: they set out, find the way (ways.js), work there or sit down, meet, go home at dusk, and say what is on their mind when spoken to.
// They remember the player and each other, a little, and tomorrow's plan is made with it.
//
//   const L = createLives(G, { list, host, at, fx, rnd, doc, P, named })      null when nobody lives here
//   L.step(dt)   L.line(T) -> what they say when spoken to now   L.heard(name, T, data): what happened in the game   L.V: the village   L.ways
//   host.canPlan() -> may Claude be asked (it is there, and the player has said yes)?      host.plan({ messages, signal }) -> its answer, as text
// Claude is asked for the plans of all of them at once, at most once a day of the game, and only while somebody plays: this is called from the game's own step.
import { planning, planMessages, readPlans, together, welcomes, WANTS, LIMITS } from './plans.js';
import { createWays, feet } from './ways.js';
import { readGroom } from '../grass/groom.js';
import { each } from './components.js';
import { angDiff } from './walker.js';

export const MORNING = 5;      // the hour a new day's plans are made
const FAR = 58, NEAR = 50, RAD = Math.PI / 180, low = (v) => String(v ?? '').trim().toLowerCase(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// an hour as somebody would say it
export const timeOf = (h) => (h < 5 ? 'the small hours' : h < 7 ? 'sunrise' : h < 9.5 ? 'the morning' : h < 11.5 ? 'mid-morning' : h < 13 ? 'noon' : h < 15.5 ? 'the early afternoon' : h < 17.5 ? 'the late afternoon' : h < 19.5 ? 'dusk' : 'nightfall');
const said = (name) => (/^(the|a|an) /i.test(name) ? name[0].toLowerCase() + name.slice(1) : /['\u2019]s\b/.test(name) ? name : 'the ' + name[0].toLowerCase() + name.slice(1));      // a place's name in a sentence: "Tea house" is the tea house, "Genta\u2019s house" is itself
const WISH = { food: 'a hot meal', wood: 'a dry log to put on the fire', company: 'somebody to sit with', quiet: 'an hour with nobody in it', prayer: 'a word at the shrine' };
// what anybody might say, anywhere (one of them hardly more than once a day, whoever says it): {at} the place, {to} until when, {with} who is there, {wish} what they want most, {who} and {where}: whom
// they were with yesterday, and where; {season} and {then}: which season was rung in, and where that found them; {news}: what the village talks of
const LINES = {
  going: ['I am on my way to {at}.', '{at} first, and then we shall see what is left of the day.', 'Walk with me if you like. I am going to {at}.', 'To {at}, before somebody else thinks of it.', 'I am late, and I would rather be late than run.'],
  work: ['There is work here until {to}, and it does not do itself.', 'Talk if you want. My hands go on by themselves.', 'Ask me again at {to}. I will have time then.', 'A little to the left. You are in my light.', 'Nearly done. I say that every day at this time.', 'Hand me that. No, the other one.'],
  food: ['I am better company once I have eaten.', 'Sit. There is enough for one more.', 'Have you eaten? That was not really a question.', 'Whoever cooks is not to be hurried.'], wood: ['One cold night and you know how much wood you have.', 'Split it green and it hisses at you all winter.', 'Two more bundles, and I can look the winter in the face.'],
  company: ['It is better with somebody to sit with.', 'I came to hear a voice that is not mine.', 'We have got as far as the weather. It will get better.', 'Sit down. People who stand make me nervous.'], with: ['{with} said to meet here, so here we are.', 'Ask {with}. We were just speaking of it.', '{with} is telling it wrong, but go on, listen.'],
  quiet: ['I come here when I have had enough of talk. Not you. Well, a little.', 'Listen. No, there is nothing. That is why I come.', 'I will be good company again in an hour.'], prayer: ['I say a word here most days. It does no harm.', 'I ask for small things. They are given more often.', 'I do not ask for anything. I only say what happened.'],
  wish: ['What I want most just now is {wish}.', 'I would give a good deal for {wish}.'], who: ['{who} and I were at {where} yesterday.', 'I keep thinking of something {who} said at {where}.', 'Ask {who} about yesterday. I am saying nothing.', 'I still owe {who} an answer from yesterday.'],
  rang: ['I was at {then} when the {season} came in. I put down what I was holding.', 'The {season} came while I was at {then}. I thought somebody had lit a lamp.', 'They say it was you who rang the {season} in. So that is what you look like.', 'I heard the bell from {then}. Then I heard everything else.'],
  news: ['Have you heard? {news}.', '{news}. Three people have told me, and each of them was the first.'], struck: ['Mind that staff of yours.', 'Swing that somewhere else. I bruise.'], you: ['You again. Good.', 'I was wondering where you had got to.', 'Still on your feet, I see.'], home: ['It is late. Come by tomorrow.', 'Good night, wayfarer. Mind the step.'],
};

export function createLives(G, { list, host, at, fx, rnd, doc, P, named }) {
  const folk = list.filter((T) => T.c.lives && T.walker); if (!folk.length) return null;
  const S = doc.settings, road = doc.groom ? (() => { const M = readGroom(doc.groom), o = { tall: 1 }; return (x, z) => { M.at(x, z, 1, o); return o.tall < 0.22; }; })() : null, yawOf = (T) => (T.e.rot[1] || 0) * RAD;
  const stands = () => list.filter((T) => !T.gone && T.body && T.e.body === 'fixed' && !T.walker && !T.steed && T.e.kind !== 'effect').flatMap((T) => feet({ pos: T.e.pos, size: T.size, yaw: yawOf(T), scale: T.e.scale || 1, collider: T.def?.collider }));
  const strangers = list.filter((T) => T.walker && !T.c.lives && !T.c.player);      // (whoever else walks here is not moved either while the player is far off)
  const L = { folk, places: [], ways: createWays({ P, terrain: host.terrain, size: S.ground?.size || 240, things: stands, road }), asked: 0, askedAt: -1e9, asking: null, told: 0, from: 'rules' };

  // -- the places: whatever is "A place for" something, and everybody's own home
  const place = (T, k, more = {}) => { const s = T.size, y = yawOf(T), stand = k.stand || 'in front', ahead = s[2] / 2 + k.reach + 0.4; return { name: T.e.name, T, x: T.e.pos[0], z: T.e.pos[2], for: k.for, who: each(k.who), act: k.act, room: k.room | 0, opens: k.opens, shuts: Math.max(k.shuts, k.opens + 1), stand, season: T.c.alter?.season && T.c.alter.season !== 'as it is' ? T.c.alter.season : undefined, wide: Math.max(1, s[0] * 0.7), edge: stand === 'in it' ? Math.min(s[0], s[2]) * 0.3 + k.reach : Math.max(s[0], s[2]) / 2 + k.reach, front: [T.e.pos[0] + Math.sin(y) * ahead, T.e.pos[2] + Math.cos(y) * ahead], yaw: y, door: [T.e.pos[0] + Math.sin(y) * (s[2] / 2 + 0.7), T.e.pos[2] + Math.cos(y) * (s[2] / 2 + 0.7)], ...more }; };
  for (const T of list) if (T.c.place && T.e.name && !L.places.some((p) => low(p.name) === low(T.e.name))) L.places.push(place(T, T.c.place));
  const homes = new Map(); for (const T of folk) { const h = String(T.c.lives.home || '').trim(), H = h && named(h)[0]; if (!H || homes.has(low(h))) continue; const p = place(H, { for: 'food', who: '', act: 'idle', room: LIMITS.people, opens: 0, shuts: 24, reach: 0.7 }, { homeOf: H.e.name }); if (L.places.some((q) => low(q.name) === low(p.name))) p.homeOf = p.name += ', at home'; homes.set(low(h), p); L.places.push(p); }
  const wanted = (p) => { const [x, z, r] = p.homeOf ? [...p.door, 0.9] : p.stand === 'in front' ? [...p.front, 1.6] : [p.x, p.z, p.stand === 'in it' ? p.edge : p.edge + 0.9]; p.gx = x; p.gz = z; p.near = r + 1.5; L.ways.want(p.key, x, z, r); }; L.places.forEach((p, i) => { p.key = 'p' + i; wanted(p); });
  L.ways.look();      // (the land is looked at as the world is made ready to play; the way to each place is worked out in the first minute of it, a little in every step)
  // can this one get there from home? (a place over a river whose bridge is down is out of reach until the bridge is there)
  const reach = (p, pl) => { const h = homes.get(low(p.home)), H = h || null, x = H ? H.door[0] : p.x0, z = H ? H.door[1] : p.z0; return !(pl.T.gone && !pl.T.c.lives) && (pl.homeOf === p.home || L.ways.same(x, z, pl.gx, pl.gz)); };
  const placeOf = (name) => L.places.find((p) => low(p.name) === low(name)) || null;

  // -- the people
  const wants = (T) => Object.fromEntries(WANTS.map((w) => [w, T.c.lives[w]]));
  for (const T of folk) { const k = T.c.lives, w = wants(T), home = homes.get(low(k.home)); T.life = { name: T.e.name, trade: k.trade, home: home?.name || '', work: each(k.work), wants: w, need: Object.fromEntries(WANTS.map((q) => [q, clamp(w[q] * (0.7 + 0.5 * rnd()), 0, 1)])), fond: each(k.fond), about: k.about, rises: k.rises, beds: Math.max(k.beds, k.rises + 6), was: '', mem: { you: { met: 0, day: 0, warm: 0, notes: [] }, of: {} },
    plan: [], i: -1, state: 'be', spot: null, slot: 0, hold: 0, think: rnd() * 0.3, dir: null, stuck: 0, said: [], lines: sayings(k.says), pace: T.c.walk.pace, x0: T.e.pos[0], z0: T.e.pos[2] }; T.walker.waits = T.walker.waits || (() => false); }
  function sayings(text) { return String(text || '').split(/\n+/).map((l) => { const b = l.indexOf('|'); return b < 0 ? { tag: '', text: l.trim() } : { tag: low(l.slice(0, b)), text: l.slice(b + 1).trim() }; }).filter((l) => l.text); }
  const V = L.V = { title: S.game?.title || doc.meta?.name || '', get day() { return G.day; }, get hour() { return G.hour; }, get season() { return G.alters.season; }, get weather() { return G.alters.now('look.weather') || 'clear'; }, get still() { return still(); }, news: [], get places() { return L.places.filter((p) => !p.T.gone); }, get people() { return folk.filter((T) => !T.gone || T.indoors).map((T) => T.life); }, reach,
    hours: (p, a, b) => { const k = G.alters.now('world.clock') || 0; return Math.hypot(a.x - b.x, a.z - b.z) * 1.25 / p.pace * k / 3600; } };      // (a metre as the crow flies is a metre and a quarter by the path; the clock says how much of the day goes by meanwhile)
  const still = () => !(G.alters.now('world.clock') > 0);      // (a day that does not move: they are all where that hour finds them)

  // -- a new day
  let making = null, made = 0, stood = false, since = 0; const spare = new Map();      // (stood: the day stood still until just now; since: how long this has gone on)
  const morning = () => { made = G.day; stood = still(); for (const p of V.people) { if (p.plan.length) { p.was = p.plan.filter((b) => b.do !== 'work' && low(b.at) !== low(p.home)).at(-1)?.at || ''; for (const w of WANTS) p.need[w] = clamp(p.need[w] + p.wants[w] * 0.55, 0, 1); } } making = planning(V, rnd); ask(); };
  const live = (p, plan, from) => { const c = L.calling; p.plan = c && reach(p, c) ? [{ from: 0, to: 24, do: c.for, at: c.name, with: [], mind: '' }] : plan; p.from = from; p.i = -1; };
  // a place that calls everybody has been brought: whoever can get there sets out, and nobody has other plans until the game is over
  const call = (pl) => { L.calling = pl; for (const p of V.people) live(p, p.plan, p.from); };
  // the one request of a day. The rules have made a plan already: whatever does not come back, or cannot be used, changes nothing
  function ask() {
    if (!host.plan || L.asked === G.day || G.time - L.askedAt < 120 || still() || !(host.canPlan ? host.canPlan() : false)) return; L.asked = G.day; L.askedAt = G.time; L.told++; const day = G.day, ctl = typeof AbortController === 'function' ? new AbortController() : null; let sent = null; L.asking = { day, ctl }; fx('plans-asked', null, { day });
    try { sent = host.plan({ messages: planMessages(V), signal: ctl?.signal }); } catch { sent = null; }
    const come = (r) => { if (L.asking?.day !== day) return; L.asking = null; const text = typeof r === 'string' ? r : r && typeof r.text === 'string' ? r.text : null; if (text == null || G.day !== day || G.status !== 'playing') { fx('plans', null, { day, by: 'rules', used: 0 }); return; } const got = readPlans(text, V); L.problems = got.problems; for (const [name, plan] of got.plans) spare.set(name, plan); L.from = got.plans.size ? 'Claude' : 'rules'; fx('plans', null, { day, by: L.from, used: got.plans.size, of: folk.length }); };
    Promise.resolve(sent).then(come, () => come(null));
  }
  L.hush = () => { try { L.asking?.ctl?.abort(); } catch { /* nothing to stop */ } L.asking = null; };

  // -- where one of them stands at a place: side by side in front of it, on the side of it they come from, or somewhere in it
  function spotAt(T, pl) {
    const p = T.life; if (pl.homeOf) return pl.door; const taken = folk.filter((O) => O.life !== p && O.life.place === pl && O.life.spot).map((O) => O.life), n = Math.max(pl.room, 1); let q = 0; while (taken.some((o) => o.slot === q) && q < n + 4) q++; p.slot = q; const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), side = (k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2);
    const put = (x, z) => { const at_ = L.ways.ready ? L.ways.spot(x, z, 1.7) : [x, z]; return at_ && !taken.some((o) => Math.hypot(o.spot[0] - at_[0], o.spot[1] - at_[1]) < 0.7) ? at_ : null; };
    if (pl.stand === 'in front') { const row = Math.max(1, Math.floor(pl.wide / 1.15) + 1); for (let k = q; k < q + 6; k++) { const a = side(k % row) * 1.15, b = Math.floor(k / row) * 1.2, r = put(pl.front[0] + a * c + b * s, pl.front[1] - a * s + b * c); if (r) return r; } }
    else if (pl.stand === 'in it') { for (let k = 0; k < 6; k++) { const a = pl.yaw + (q + k * 0.4) * 2.4, d = pl.edge * (0.35 + 0.65 * ((q * 7 + k * 3) % 5) / 5), r = put(pl.x + Math.sin(a) * d, pl.z + Math.cos(a) * d); if (r) return r; } }
    else { const from = Math.atan2(T.walker.x - pl.x, T.walker.z - pl.z); for (let k = 0; k < 14; k++) { const a = from + side(k) * Math.max(0.35, 1.1 / pl.edge), r = put(pl.x + Math.sin(a) * pl.edge, pl.z + Math.cos(a) * pl.edge); if (r) return r; } }
    return [pl.gx, pl.gz];
  }
  const indoors = (T, on) => { if (on === !!T.indoors) return; T.indoors = on; if (on) { T.gone = true; T.why = 'indoors'; T.intent = null; host.show(T, false); } else { T.gone = false; T.why = null; host.show(T, true); } fx(on ? 'goes-in' : 'comes-out', T); };
  const needed = (T) => { const s = G.quest && G.quest[G.step]; return !!s && (s.need === 'talk' || s.need === 'reach') && low(s.name) === low(T.e.name); };      // (whom the player has been sent to does not go indoors, or stay there)
  const setDown = (T, x, z, yaw) => { const y = L.ways.high(x, z); T.walker.place(x, y + 0.02, z, yaw); };

  // the next part of somebody's day begins
  function begin(T, i, first) {
    const p = T.life, b = p.plan[i]; p.i = i; if (!b) return; const pl = placeOf(b.at); if (!pl) return; const again = p.place === pl && p.state !== 'go'; p.place = pl; if (T.indoors && !(pl.homeOf && i === p.plan.length - 1)) { indoors(T, false); setDown(T, p.spot[0], p.spot[1]); }
    if (!again || !p.spot) { L.ways.soon(pl.key); p.spot = spotAt(T, pl); p.state = 'go'; p.stuck = 0; p.came = false; T.walker.emote = null; T.walker.face = null; } else if (!first) arrive(T);
    if (first) { setDown(T, p.spot[0], p.spot[1], Math.atan2(pl.x - p.spot[0], pl.z - p.spot[1])); arrive(T); }      // (as the game begins they are where that hour finds them)
  }
  function arrive(T) {
    const p = T.life, b = p.plan[p.i], pl = p.place, H = T.walker; p.state = 'be'; p.dir = null; T.intent = null; if (!b) return; if (pl.homeOf && (b.do === 'quiet' || p.i === p.plan.length - 1) && p.i > 0 && !needed(T)) { indoors(T, true); return; }
    const other = folk.find((O) => O !== T && !O.indoors && b.with.includes(O.life.name) && O.life.place === pl), a = other ? at(other) : null, away = b.do === 'quiet'; H.face = a ? Math.atan2(a[0] - H.x, a[2] - H.z) : pl.homeOf ? Math.atan2(H.x - pl.x, H.z - pl.z) : Math.atan2((pl.x - H.x) * (away ? -1 : 1), (pl.z - H.z) * (away ? -1 : 1));
    H.emote = pl.homeOf ? null : b.do === 'company' && other ? (p.slot % 2 ? 'listen' : pl.act === 'sit' ? 'sit' : 'talk') : pl.act === 'idle' ? null : pl.act; fx('at', T, { place: pl.name, do: b.do });
    if (other) for (const [x, y] of [[p, other.life], [other.life, p]]) { const m = x.mem.of[y.name] ||= { warm: 0, day: null, place: '' }; if (m.day !== G.day || m.place !== pl.name) { m.warm = clamp(m.warm + (b.do === 'company' ? 0.08 : 0.03), -1, 1); m.day = G.day; m.place = pl.name; } }
  }
  // somebody on foot: the way is asked for a few times a second and held between. Far from whoever plays they go without the physics, a step at a time
  function walk(T, dt, far) {
    const p = T.life, H = T.walker, x = H.x, z = H.z, tx = p.spot[0] - x, tz = p.spot[1] - z, left = Math.hypot(tx, tz); if (left < 0.4) { T.intent = null; arrive(T); return; }
    if ((p.think -= dt) <= 0 || !p.dir) { p.think = far ? 0.5 : 0.22; const w = left > 1.2 ? L.ways.next(p.place.key, x, z, p.out ||= [0, 0, 0]) : null, there = Math.hypot(p.place.gx - x, p.place.gz - z) < p.place.near; if (there && p.place.stand === 'round it' && !p.came) { p.came = true; p.spot = spotAt(T, p.place); } p.dir = w && !there ? [w[0], w[1]] : left < 14 || L.ways.has(p.place.key) ? [tx / left, tz / left] : null; }
    if (!p.dir) { T.intent = null; if (L.ways.has(p.place.key) && !L.ways.busy() && !reach(p, p.place)) { const h = homes.get(low(p.home)); if (h && p.place !== h) { p.place = h; p.spot = h.door; } } return; }      // (the way is still being worked out; or there is none any more, and they turn for home)
    if (far) { p.owe = (p.owe || 0) + dt; if (p.owe < 0.18) return; const s = Math.min(left, p.pace * p.owe); p.owe = 0; setDown(T, x + p.dir[0] * s, z + p.dir[1] * s, Math.atan2(p.dir[0], p.dir[1])); H.amp = 0.5; return; }
    let [dx, dz] = p.dir; for (const O of folk) { if (O === T || O.gone) continue; const ox = O.walker.x - x, oz = O.walker.z - z, d = Math.hypot(ox, oz); if (d < 1.5 && ox * dx + oz * dz > 0.4 * d) { const s = (1.5 - d) * 0.8; [dx, dz] = [dx - dz * s, dz + dx * s]; const l = Math.hypot(dx, dz); dx /= l; dz /= l; } }      // (who meets somebody keeps to their right)
    T.intent = { move: [dx, -dz], a: false, b: false, camYaw: 0 }; const gone = Math.hypot(H.x - (p.wasX ?? 1e9), H.z - (p.wasZ ?? 1e9)); if ((p.look = (p.look || 0) + dt) > 1) { p.stuck = gone < 0.35 ? p.stuck + 1 : 0; p.wasX = H.x; p.wasZ = H.z; p.look = 0; if (p.stuck === 2) { const a = rnd() < 0.5 ? 1.3 : -1.3, c = Math.cos(a), s = Math.sin(a); p.dir = [p.dir[0] * c - p.dir[1] * s, p.dir[0] * s + p.dir[1] * c]; p.think = 0.7; } else if (p.stuck > 5) { const q = L.ways.spot(H.x + p.dir[0] * 2, H.z + p.dir[1] * 2, 5); if (q) setDown(T, q[0], q[1]); p.stuck = 0; } }
  }

  L.step = (dt) => {
    since += dt; L.ways.step(L.ways.ready ? 14 : 34); if (made !== G.day && G.hour >= MORNING) morning(); else if (made === 0 || (stood && !still())) morning();
    if (making) { const r = making.next(); if (r.done) { making = null; for (const [name, plan] of r.value) { const p = V.people.find((q) => q.name === name); if (p) live(p, plan, 'rules'); } } }
    if (!making && spare.size) { const [name, plan] = spare.entries().next().value; spare.delete(name); const p = V.people.find((q) => q.name === name), now = p?.plan[p.i]; if (p) { const same = p.place, b = plan.find((q) => q.from <= G.hour && q.to > G.hour); live(p, plan, 'Claude'); if (now && b && low(b.at) === low(now.at) && same) p.i = plan.indexOf(b); if (!spare.size) together(new Map(V.people.map((q) => [q.name, q.plan]))); } }
    const me = G.player && !G.player.gone ? at(G.player) : null, first = since < 0.6;
    for (const T of strangers) if (!T.gone) { const d = me ? Math.hypot(me[0] - T.walker.x, me[2] - T.walker.z) : 0; T.adrift = d > (T.adrift ? NEAR : FAR); }
    for (const T of folk) {
      const p = T.life, H = T.walker; T.rests = false; if (!p.plan.length || (T.gone && !T.indoors)) continue;
      const h = G.hour < p.plan[0].from && G.hour < MORNING ? G.hour + 24 : G.hour; let i = p.plan.findIndex((b) => h < b.to); if (i < 0) i = p.plan.length - 1; if (i !== p.i && !(G.with === T || p.hold > 0)) begin(T, i, first || p.i < 0 && !p.spot);
      if (T.indoors) { if (needed(T)) { indoors(T, false); setDown(T, p.spot[0], p.spot[1]); H.face = null; p.state = 'be'; } continue; }
      const d = me ? Math.hypot(me[0] - H.x, me[2] - H.z) : 0; T.adrift = d > (T.adrift ? NEAR : FAR);
      if (H.stun > 0 && !p.hurt && d < 3.4) { p.hurt = 6; p.mem.you.warm = clamp(p.mem.you.warm - 0.3, -1, 1); note(p, 'the player hit them with a staff'); p.state = p.state === 'be' ? 'go' : p.state; } if (p.hurt > 0) p.hurt = Math.max(0, p.hurt - dt);
      if (G.with === T || p.hold > 0) { p.hold = Math.max(0, p.hold - dt); T.intent = null; if (p.looks && G.with !== T) { if (p.hold <= 0) p.looks = null; } else if (me && d < 6) H.face = Math.atan2(me[0] - H.x, me[2] - H.z); if (p.hold <= 0 && G.with !== T) { H.face = null; if (p.state === 'be') arrive(T); } continue; }      // spoken to: they stop, and turn to whoever it is
      if (p.state === 'go') walk(T, dt, T.adrift);
      else if (H.grounded && H.st === 'free' && !(H.stun > 0) && H.amp < 0.01 && Math.abs(H.vx) + Math.abs(H.vz) < 0.02 && (H.face == null || Math.abs(angDiff(H.face, H.yaw)) < 0.03)) { T.rests = true; H.px = H.x; H.py = H.y; H.pz = H.z; }      // (stands where they stand: the physics need not be asked)
    }
  };
  const common = { day: 0, said: new Set() };      // (what is anybody's to say has been said once today)
  const note = (p, text) => { const n = p.mem.you.notes; if (n.at(-1) !== text) n.push(text); if (n.length > 6) n.shift(); };

  // -- what is on their mind
  L.line = (T) => {
    const p = T.life; if (!p) return null; const y = p.mem.you, new_ = y.met === 0; y.met++; y.day = G.day; y.warm = clamp(y.warm + 0.04, -1, 1); p.hold = 5; T.walker.emote = 'talk';
    const step = p.lines.filter((l) => l.tag === `step ${G.step + 1}`); if (step.length && G.quest) { const s = step.find((l) => !p.said.includes(l.text)) || step[0]; p.said.push(s.text); return s.text; }
    if (new_ && T.c.talk?.says) return T.c.talk.says; const b = p.plan[p.i], pl = p.place, going = p.state === 'go'; if (b?.mind && !p.said.includes(b.mind)) { p.said.push(b.mind); return b.mind; }
    const stands = still(), built = (G.raising?.up || []).map((O) => 'new ' + low(O.c.raise.label || O.e.name)), tags = new Set([...built, stands ? '' : V.season, stands ? '' : V.weather, b?.do, going ? 'going' : '', stands ? 'still' : 'moving', y.met > 3 ? 'you' : '', G.hour > 19.5 || G.hour < 5 ? 'night' : '', G.hour >= 5 && G.hour < 8 ? 'morning' : '', G.hour > 16.5 && G.hour <= 19.5 && !stands ? 'evening' : '', '']), own = p.lines.filter((l) => tags.has(l.tag)).map((l) => l.text), pool = [];
    if (common.day !== G.day) { common.day = G.day; common.said.clear(); } const other = Object.entries(p.mem.of).filter(([, m]) => m.day === G.day - 1).sort((a, c) => c[1].warm - a[1].warm)[0], most = WANTS.slice().sort((a, c) => p.need[c] - p.need[a])[0], fresh = V.news.filter((n) => p.told !== n && !/ has come to the valley$/.test(n)).at(-1), add = (k, w) => { for (const t of LINES[k]) pool.push([t, common.said.has(t) ? w * 0.02 : w, k]); };
    if (p.hurt > 0 || y.warm < -0.15) add('struck', 6); for (const t of own) pool.push([t, 3.4]); if (p.rang && !p.rang.told) add('rang', 3); if (going) add('going', 1.2); else if (b && !stands) { if (LINES[b.do]) add(b.do, pl?.homeOf ? 0.2 : 0.6); if (b.with.some((n) => folk.find((O) => O.life.name === n)?.life.place === pl)) add('with', 0.8); } if (other) add('who', 0.6); if (fresh && !stands) add('news', 1); if (p.need[most] > 0.5 && !stands) add('wish', 0.6); if (y.met > 3 && y.warm > 0) add('you', 0.3); if (pl?.homeOf && G.hour > 19) add('home', 3);
    const left = pool.filter(([t]) => !p.said.includes(t)), late = p.said.slice(-3), but = (l) => pool.filter(([t]) => !l.includes(t)), from = left.length ? left : (p.said = late, but(late).length ? but(late) : but(late.slice(-1)).length ? but(late.slice(-1)) : pool);      // (all of it said: from the beginning again, but not what they said just now)
     if (!from.length) return T.c.talk?.says || null; let sum = from.reduce((a, q) => a + q[1], 0) * rnd(), pickd = from[0]; for (const q of from) { sum -= q[1]; if (sum <= 0) { pickd = q; break; } } const [text, , kind] = pickd; p.said.push(text); if (p.said.length > 40) p.said.shift(); if (kind) common.said.add(text); if (kind === 'rang') p.rang.told = true; if (kind === 'news') p.told = fresh;
    const who = b?.with[0], up = (t) => t[0].toUpperCase() + t.slice(1); return up(text.replace('{at}', pl?.homeOf ? 'home' : pl ? said(pl.name) : 'the road').replace('{to}', timeOf(b?.to ?? 18)).replace('{with}', who || 'They').replace('{wish}', WISH[most]).replace('{who}', other?.[0] || '').replace('{where}', other?.[1].place ? said(other[1].place) : '').replace('{season}', p.rang?.season || '').replace('{then}', p.rang?.at || 'home').replace('{news}', fresh ? up(fresh) : '').replace(/\bto home\b/i, (m) => (m[0] === 'T' ? 'Home' : 'home')));
  };
  // for whoever puts words in their mouth (voice.js): what they are about today, and what they remember
  L.facts = (T) => { const p = T.life; if (!p) return []; const b = p.plan[p.i], f = [`It is ${timeOf(G.hour)}, day ${G.day}, ${V.season}`]; if (p.trade) f.push(`Their trade: ${p.trade}`); if (b) f.push(`What they are doing: ${p.state === 'go' ? 'on the way to' : 'at'} ${p.place?.name}, for ${b.do}${b.with.length ? ', with ' + b.with.join(' and ') : ''}`); if (b?.mind) f.push(`What is on their mind: ${b.mind}`); for (const n of p.mem.you.notes.slice(-3)) f.push(`They remember: ${n}`); if (V.news.length) f.push(`The talk of the village: ${V.news.slice(-2).join('; ')}`); return f; };
  // what happens in the game and is spoken of
  const tell = (text) => { if (!V.news.includes(text)) V.news.push(text); if (V.news.length > 8) V.news.shift(); };
  L.tell = (text) => { tell(text); for (const p of V.people) note(p, text); };
  // a house has been put up where the player wanted it: it is a place there now, with a door, and there is one more thing to walk round
  const moved = (T) => { for (const p of L.places) if (p.T === T) { const n = place(T, p.homeOf ? { for: 'food', who: '', act: 'idle', room: LIMITS.people, opens: 0, shuts: 24, reach: 0.7 } : T.c.place), { name, homeOf } = p; Object.assign(p, n, { name }, homeOf ? { homeOf } : {}); wanted(p); } L.ways.changed(T.e.pos, T.size, yawOf(T)); };
  // whoever is near looks up from what they are doing
  const cheer = (T) => { const q = T.e.pos; for (const O of folk) { if (O.gone || O.indoors || G.with === O) continue; const H = O.walker, d = Math.hypot(H.x - q[0], H.z - q[2]); if (d > 34) continue; O.life.hold = 3 + rnd() * 1.5; O.intent = null; H.emote = rnd() < 0.6 ? 'cheer' : 'wave'; H.face = Math.atan2(q[0] - H.x, q[2] - H.z); O.life.looks = q; } };
  // somebody who has come to live here: they walk to their door first, then to where people sit, and from tomorrow they have days like everybody else
  const settleIn = (T) => { const p = T.life, h = homes.get(low(p.home)); if (h && h.T.gone) return; p.x0 = T.walker.x; p.z0 = T.walker.z; const own = h?.name || L.places[0].name, inn = L.places.filter((q) => !q.T.gone && q.for === 'company' && !q.who.length).sort((a, b) => Math.hypot(a.x - (h?.x ?? 0), a.z - (h?.z ?? 0)) - Math.hypot(b.x - (h?.x ?? 0), b.z - (h?.z ?? 0)))[0], t = G.hour; tell(`${p.name} has come to live here`); live(p, inn && t < 18 ? [{ from: 0, to: Math.min(24, t + 0.8), do: 'food', at: own, with: [], mind: '' }, { from: Math.min(24, t + 0.8), to: 20, do: 'company', at: inn.name, with: [], mind: '' }, { from: 20, to: 24, do: 'quiet', at: own, with: [], mind: '' }] : [{ from: 0, to: 21, do: 'food', at: own, with: [], mind: '' }, { from: 21, to: 24, do: 'quiet', at: own, with: [], mind: '' }], 'rules'); };
  L.heard = (name, T, d) => {
    if (name === 'altered' && d?.season) { tell(`${d.season} has come to the valley`); for (const p of V.people) { note(p, `the wayfarer brought back the ${d.season}`); p.mem.you.warm = clamp(p.mem.you.warm + 0.15, -1, 1); p.rang = { season: d.season, at: p.place ? (p.place.homeOf === p.home ? 'home' : said(p.place.name)) : 'home', told: false }; } }
    else if (name === 'calm' && T) tell(T.c.talk ? `${T.e.name || 'somebody'} has laid down the stick and gone` : `${said(T.e.name || 'Restless one')} has gone to its rest`); else if (name === 'defeat' && T?.c.health?.counts) tell(`${T.c.talk ? T.e.name || 'somebody' : said(T.e.name || 'Restless one')} was beaten with a staff`); else if (name === 'build' && d?.kind) tell('something new is being built');
    else if (name === 'raised' && T) { moved(T); if (!d?.again) { tell(`there is a new ${low(d.label)} in the village`); cheer(T); } return; }
    else if (name === 'grown') { tell('there is room for strangers here again'); return; }
    else if (name === 'bring' && T?.life) { settleIn(T); return; }
    if (name === 'bring' && T?.c.place?.calls) { const pl = L.places.find((p) => p.T === T); if (pl) call(pl); }
    else if ((name === 'bring' || name === 'away' || name === 'stop') && T && T.e.body === 'fixed') L.ways.changed(T.e.pos, T.size, yawOf(T));      // (a bridge is there, a wall is gone, a gate has opened)
  };
  // where they are in their days and what they remember, to be kept and gone on from (progress.js): they are found again where that hour has them
  L.note = () => ({ made, calling: L.calling?.name || null, asked: L.asked, askedAt: L.askedAt, from: L.from, news: V.news.slice(), common: [common.day, ...common.said], people: Object.fromEntries(V.people.map((p) => [p.name, { need: p.need, was: p.was, you: p.mem.you, of: p.mem.of, plan: p.plan, from: p.from, said: p.said.slice(-20), rang: p.rang || null, told: p.told || null }])) });
  L.again = (S) => {
    for (const T of list) if (T.e.body === 'fixed' && (!!T.gone !== !!T.waits || T.arrived)) L.ways.changed(T.e.pos, T.size, yawOf(T));      // (the land was looked at as the document has it: the bridge that was built since is there now)
    if (!S) return; since = 0; made = S.made; stood = still(); making = null; spare.clear(); L.asked = S.asked; L.askedAt = S.askedAt; L.from = S.from; L.calling = S.calling ? placeOf(S.calling) : null; V.news.splice(0, V.news.length, ...S.news); common.day = S.common[0]; common.said = new Set(S.common.slice(1));
    for (const p of V.people) { const o = S.people[p.name]; if (o && !o.plan.every((b) => placeOf(b.at))) { o.plan = []; made = 0; } if (o) Object.assign(p, { need: { ...o.need }, was: o.was, mem: { you: { ...o.you, notes: [...o.you.notes] }, of: structuredClone(o.of) }, plan: structuredClone(o.plan), from: o.from, said: [...o.said], rang: o.rang, told: o.told || undefined, i: -1, spot: null, place: undefined }); }
  };
  L.state = () => ({ day: G.day, hour: +G.hour.toFixed(2), season: V.season, by: L.from, people: V.people.map((p) => ({ name: p.name, at: p.place?.name || '', state: p.state, do: p.plan[p.i]?.do || '' })) });
  return L;
}
