// The game: what happens when a world is played. It reads the behaviours on each thing (components.js) and the world's game
// settings, and runs them one fixed step at a time: who wants to go where, what moves, who met what, who was hurt, and whether
// the game is won. It draws nothing and asks its host for everything it cannot do itself, so the same game runs in the studio
// (scene.js is the host) and with no screen at all (headless.js), where a world can be played through to check it.
//
//   const G = createGame(host);      then every step, before the physics:  G.fixed(dt)
//   G.hud()  -> what a screen should show;   G.status -> 'playing' | 'won' | 'lost';   G.events -> everything that happened
//
// host: { P, doc, things: Map(id -> T), input() -> { move [x, y], a, b, camYaw }, walker(T, opts) -> a walker for T (play/walker.js),
//         kinematic(T), show(T, on), remove(T), fx(name, T, data) }       T: { id, e (the document's entity), body, size [w, h, d] }
import { qmul, clamp, eulerQuat } from '../math.js';
import { voiceMessages, tidyReply, earned, seconds as readTime, VOICE } from './voice.js';
import { COMBO, angDiff } from './walker.js';
import { COMPONENTS, DOES, setsOff, nth, namesOf, each } from './components.js';
import { parseScreen } from './screen.js';
import { createCar } from './car.js';
import { createPlane } from './plane.js';
import { createBoat } from './boat.js';
import { createFloat, floats, waterOf } from './float.js';
import { watery, levelAt } from '../lands/afloat.js';
import { parseQuest } from './quest.js';
import { STYLES } from '../audio/music.js';
import { beatsInBar } from '../audio/midi.js';
import { createSettlement, buildMenu, WORKS } from './settle.js';
import { createRaising } from './raise.js';
import { createSpar } from './spar.js'; import { createBalance } from './balance.js';
import { createTaps } from './taps.js';
import { createLayers } from './layers.js';
import { pick as partOf } from '../audio/chart.js'; import { Q } from '../audio/midi.js';
import { createDriver, see } from '../mind/driver.js';
import { createTurns } from './turns.js';
import { createRiding } from './ride.js';
import { createEntering } from './enter.js';
import { createGround, createCourse, roadsOf, drive } from './road.js';
import { createRace, isRace, carId } from '../race/race.js';
import { createSloping } from './slope.js';
import { createFlying } from './air.js';
import { createSwimming } from './swim.js';
import { createSurfing } from './surf.js';
import { createSoftThings } from './soft.js';
import { goesLimp } from './limp.js';
import { createWorks } from './pieces.js';
import { createAlters } from './alter.js';
import { createCalm } from './calm.js';
import { createLives } from './lives.js';
import { createEcho } from './echo.js';
import { leadOf } from './lead.js';
import { createProgress, wayOf } from './progress.js';
import { hittable } from './controls.js';

const RAD = Math.PI / 180, AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const ease = (t) => t * t * (3 - 2 * t);

export function createGame(host) {
  const P = host.P, doc = host.doc, rules = doc.settings.game || {}, things = host.things;
  let seed = host.dice ?? 12345; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };      // the game's own dice: a run can be repeated exactly
  const G = { time: 0, after: 0, score: 0, status: 'playing', reason: '', lives: rules.lives | 0, events: [], said: null, player: null, checkpoint: null, lap: 0, next: 0, things, P };
  const fx = (name, T, data) => { G.events.push({ t: +G.time.toFixed(3), type: name, id: T ? T.id : null, ...(data || {}) }); if (host.forgets && G.events.length > 2 * host.forgets) G.events.splice(0, host.forgets); host.fx?.(name, T, data); G.riding?.heard(name, T, data); for (const h of fxHeard) h(name, T, data); }, fxHeard = [];
  const take = (T, why = 'gone') => { T.gone = true; T.why = why; host.show(T, false); };      // out of the world, for good or for now (why: picked, defeated, fell, away, waits)
  const lower = (v) => String(v ?? '').trim().toLowerCase();
  const walkers = [], rollers = [], cars = [], planes = [], healths = [], pickups = [], triggers = [], hazards = [], movers = [], spins = [], bots = [], talks = [], checks = [], racers = [], slings = [], shooters = [], zones = [], minds = [], bolts = [], timers = [], counters = [], works = [], alters = [], beats = [];

  // where a thing is: the centre of its base, as the document has it
  const at = (T) => { const S = T.steed || T.mount?.steed; if (S) return [S.x, S.y, S.z]; if (T.walker) return [T.walker.x, T.walker.y, T.walker.z]; if (T.body) { const t = T.body.translation(); return [t.x, t.y, t.z]; } return T.e.pos; };
  const radius = (T) => (T.mount ? 0.75 : Math.max(T.size[0], T.size[2]) / 2);
  const tuned = (T) => { const m = host.mine; return m?.car && !T.c.bot && carId(T) === m.car ? { ...T.c.drive, ...(m.tune || {}), ...(m.help != null ? { help: m.help } : {}), ...(m.gears ? { gears: m.gears } : {}) } : T.c.drive; };      // (the car of whoever plays, as they set it up in the garage: race/)
  let wheelsOn = null; const underWheels = () => (wheelsOn ||= createGround(doc, { thingOf, source: host.source || null, weather: host.weather || (() => { const k = (p) => G.alters.now(p); return { wet: k('look.weather') === 'rain' ? 0.4 + 0.6 * (k('look.weatherAmount') ?? 0.5) : 0, white: Math.max(k('look.snow') || 0, 0) }; }) }));      // what each wheel of a car stands on. (How wet and how white the world is goes by its settings where nobody says how it is just now: a page does, for there the weather comes and goes)
  const thingOf = (owner) => { const id = owner?.data?.id ?? owner?.docId ?? owner?.id; return id != null ? things.get(String(id)) : null; };
  G.at = at;

  // ------------------------------------------------------------------------------------------------ setting up
  P.refresh?.();                                                  // the world was just built: let rays and walkers see it before the first step
  // A thing hidden in the document waits. One that something here can bring is in the game, gone until it is brought; any other is
  // in no game at all (its body too: it is not an unseen wall).
  const brought = new Set(); for (const T of things.values()) for (const l of setsOff(T.e.c)) if (l.does === 'brings') for (const name of namesOf(l.comp, T.e.c[l.comp])) brought.add(lower(name));
  for (const b of parseScreen(doc.settings?.screen?.layout).own) if (b.does === 'brings') for (const name of each(b.to)) brought.add(lower(name));      // (or a button on the screen does)
  const yards = [...things.values()].some((T) => T.e.c?.yard && !T.waits); if (yards) for (const T of things.values()) if (T.e.c?.raise) for (const name of each(T.e.c.raise.comes)) brought.add(lower(name));      // (what the player may put up waits too, and whoever will live by it)
  for (const T of [...things.values()]) if (T.waits && !brought.has(lower(T.e.name)) && !(yards && T.e.c?.raise)) { host.show(T, false); things.delete(T.id); }
  const list = [...things.values()];
  let chosen = list.find((T) => T.e.c.player && !T.waits);
  if (!chosen) { chosen = list.find((T) => T.e.kind === 'figure:wayfarer' && !T.waits); if (chosen) chosen.implied = { player: {}, walk: { ...defaultsOf('walk'), pace: chosen.e.p.pace || 5.2 } }; }      // a world with a wayfarer and no player: the wayfarer is the player
  function defaultsOf(name) { return Object.fromEntries(Object.entries(COMPONENTS[name].params).map(([k, f]) => [k, JSON.parse(JSON.stringify(f.d))])); }
  // the water, where it holds things up (float.js) or a boat lies in it. host.sea: { waves, now() }, the very water that is drawn; with no screen the game keeps the water's time itself
  const swims = watery(host.terrain) && (floats(doc) || list.some((T) => T.e.c.sail || T.e.c.float)), sea0 = swims ? host.sea || { waves: waterOf(doc, host.terrain), t: 0, now() { return this.t; } } : null; G.water = sea0 ? createFloat(P, { waves: sea0.waves, stir: sea0.stir }) : null;
  // (who makes waves here: a square of water that follows whoever plays, as wide as the largest boat's wake is long)
  if (G.water && sea0.wake) { const boats = list.filter((T) => T.e.c.sail), long = boats.reduce((m, T) => Math.max(m, ...(T.size || [0])), 0); G.water.wakes = sea0.wake({ size: long ? clamp(Math.round(long * 15 / 16) * 16, 64, 192) : 40 }) || null; }
  for (const T of list) {
    const c = { ...(T.implied || {}), ...T.e.c }; T.c = c; T.gone = false; T.delta = null;
    if (c.walk && T.e.kind.startsWith('figure:')) { T.walker = host.walker(T, { pace: c.walk.pace, jump: c.walk.jump, lane: c.walk.lane, fights: c.fight ? { quick: c.fight.quick } : null, armed: !c.shoot && T === chosen && (T.e.kind === 'figure:wayfarer' ? T.e.p.staff !== false : T.e.p.staff === true || doc.characters?.[T.e.kind.slice(7)]?.abilities?.strike === true) }); walkers.push(T); if (c.ragdoll) goesLimp(P, T.walker, { ...c.ragdoll, can: () => host.limps?.() !== false }); if (c.ragdoll) T.walker.onFall = () => { fx('limp', T); if (DOES.includes(c.ragdoll.then)) setOff(c.ragdoll.then, c.ragdoll.thing, T); }, T.walker.onLand = (v) => { if (v > 2.5) fx('thud', T, { pos: at(T) }); }; }
    else if (T.e.kind.startsWith('animal:') && host.steed) T.steed = host.steed(T, { jump: c.ride?.jump, water: host.terrain?.water });      // (an animal: ride.js says what it does)
    else if (c.drive && T.body && T.body.isDynamic()) { const d = tuned(T); T.car = createCar(P, T.body, { size: T.size, wheel: T.def?.driven?.wheel, at: T.def?.driven?.at, power: d.power, top: d.top, grip: d.grip, turn: d.turn, drives: d.drives, help: d.help, tyres: d.tyres, wing: d.wing, balance: d.balance, brakes: d.brakes, gearing: d.gearing, stiff: d.stiff, hand: d.gears === 'by hand', ground: underWheels(), ...T.def?.driven?.ride }); T.stuck = 0; T.back = 0; cars.push(T); }
    else if (c.sail && T.body && T.body.isDynamic() && G.water) { T.car = createBoat(P, T.body, { size: T.size, mass: T.def?.mass, float: G.water, power: c.sail.power, top: c.sail.top, turn: c.sail.turn, wind: c.sail.wind, draught: c.sail.draught || undefined, by: c.sail.by }); T.car.place(T.e.pos[0], T.e.pos[1], T.e.pos[2], (T.e.rot[1] || 0) * RAD); T.stuck = 0; T.back = 0; cars.push(T); }      // (a boat has a car's handles: whatever drives one drives the other)
    else if (c.fly && T.body && T.body.isDynamic()) { T.plane = createPlane(P, T.body, { speed: c.fly.speed, boost: c.fly.boost, turn: c.fly.turn, climb: c.fly.climb, yaw: (T.e.rot[1] || 0) * RAD }); T.plane.place(T.e.pos[0], T.e.pos[1], T.e.pos[2], (T.e.rot[1] || 0) * RAD); planes.push(T); }
    else if (c.roll && T.body && T.body.isDynamic()) rollers.push(T);
    else if (c.sling) { T.sling = { turn: 0, draw: 0.72, left: c.sling.throws | 0, ball: null, at: -9, still: 0, yaw0: (T.e.rot[1] || 0) * RAD }; slings.push(T); }
    if (c.health) { T.hp = T.maxHp = c.health.hp; T.safe = 0; healths.push(T); if (T.body && T.body.isDynamic() && c.health.breakAt > 0) { const v = T.body.linvel(); T.pv = [v.x, v.y, v.z]; } }
    if (c.pickup) { T.back = 0; pickups.push(T); }
    if (c.trigger) { T.fired = false; T.inside = new Set(); triggers.push(T); if (c.trigger.action === 'checkpoint') checks.push(T); }
    if (c.hazard) hazards.push(T);
    if (c.mover && T.body) { host.kinematic(T); const o = at(T); T.from = o.slice(); T.last = o.slice(); T.clock = 0; T.going = !c.mover.waits; T.arrived = false; movers.push(T); }
    if (c.beat) { if (c.beat.does === 'hop' && T.body && !c.walk && !c.spin && !c.mover) { host.kinematic(T); T.hop0 = at(T).slice(); } beats.push(T); }
    if (c.spin && T.body) { host.kinematic(T); const r = T.body.rotation(); T.q0 = { x: r.x, y: r.y, z: r.z, w: r.w }; T.angle = 0; spins.push(T); }
    if (c.works) { T.works = createWorks(c.works); works.push(T); }
    if (c.bot) { const o = at(T); T.home = o.slice(); T.goal = null; T.think = rnd() * 1.5; T.cool = 0; T.yaw0 = (T.e.rot[1] || 0) * RAD; T.asleep = !!c.bot.waits; bots.push(T); if (T.walker) T.walker.waits = () => T.asleep; }
    if (c.talk) { T.heard = []; T.did = false; talks.push(T); }
    if (c.timer) { T.timer = { on: !c.timer.waits, t: 0, n: 0, done: false }; timers.push(T); }      // (on: its clock is running; n: how often it has gone off)
    if (c.counter) { T.tally = { n: 0, rounds: 0, done: false }; counters.push(T); }
    if (c.shoot) { T.shotAt = -9; shooters.push(T); }
    if (c.alter) alters.push(T);
    if (c.zone) zones.push(T);
    if (c.build) T.walls = c.build.walls | 0;
    if (G.water && T.body && T.body.isDynamic() && !T.car && !T.plane && (c.float || floats(doc))) { const def = host.defOf?.(T) || { size: T.size }; G.water.add(T.body, def, { scale: T.e.scale || 1, ballast: c.float?.ballast, moored: c.float?.moored, holds: c.float?.holds }); }
    if (c.mind && T.car && host.minds) { const seed = 7 + minds.length; T.relearn = (saved) => { T.mind?.free(); T.mind = createDriver(host.minds, { saved, seed }); T.mind.was = T.mind.mind.steps; }; T.relearn(c.mind.keep || null); minds.push(T); }
  }
  for (const T of list) if (T.waits) take(T, 'waits');      // what waits is not here yet
  // the hour and the day, which go on as fast as the world's clock says (its minutes in one of ours); and what changes the world as it is played (alter.js)
  G.hour = doc.settings.hour ?? 10; G.day = 1; const clockOn = (dt) => { const k = G.alters.now('world.clock') || 0; if (!(k > 0)) return; G.hour += dt * k / 3600; if (G.hour >= 24) { G.hour -= 24; G.day++; } };
  G.alters = createAlters(G, { doc, host, fx, done: (T) => { const k = T.c.alter; if (DOES.includes(k.then)) setOff(k.then, k.thing, T); }, hour: (h) => { if (h < G.hour - 12) G.day++; G.hour = h; } });
  G.soft = createSoftThings(G, host, list);      // cloth and soft balls, where the physics can move them (play/soft.js)
  // a closing ring (the first thing with the Ring behaviour): where it is, and how wide it is now
  const zone = zones[0] || null; let ringTick = 0; if (zone) { const o = at(zone), z = zone.c.zone; G.ring = { x: o[0], z: o[2], r: z.radius, to: z.to, closing: false, in: z.wait }; }
  // (how wide the ring is follows from the time alone)
  const ringNow = () => { const z = zone.c.zone, k = clamp((G.time - z.wait) / z.over, 0, 1); G.ring.r = z.radius + (z.to - z.radius) * k; G.ring.closing = G.time >= z.wait && k < 1; G.ring.in = G.time < z.wait ? z.wait - G.time : k < 1 ? z.wait + z.over - G.time : 0; };
  // a settlement (the goal "grow", play/settle.js): the hamlet buildings that stand here at the start are its first
  const dry = (x, z) => { const t = host.terrain; if (!t) return true; const h = t.heightAt(x, z); if (t.water != null && h < t.water + 0.15) return false; let lo = h, hi = h; for (const [dx, dz] of [[3.5, 0], [-3.5, 0], [0, 3.5], [0, -3.5]]) { const v = t.heightAt(x + dx, z + dz); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo < 0.9 && !(t.water != null && lo < t.water + 0.05); };      // fit to build on: not water, and near enough level across a building’s footprint
  if (rules.goal === 'grow') G.town = createSettlement({ stock: { food: rules.food ?? 30, wood: rules.wood ?? 40, stone: rules.stone ?? 0 }, people: rules.people || 4, buildings: list.filter((T) => WORKS[T.e.kind]).map((T) => ({ kind: T.e.kind, pos: T.e.pos, id: T.id })), dry });
  G.bolts = bolts; G.arms = shooters.length > 0;
  if (chosen && (chosen.walker || chosen.car || chosen.plane || chosen.sling || rollers.includes(chosen))) { G.player = chosen; const o = at(chosen); G.checkpoint = { pos: o.slice(), yaw: (chosen.e.rot[1] || 0) * RAD }; }
  const total = { score: pickups.filter((T) => T.c.pickup.give === 'score').reduce((n, T) => n + T.c.pickup.amount, 0) + healths.reduce((n, T) => n + (T.c.health.points || 0), 0), counted: healths.filter((T) => T.c.health.counts).length };
  const blows = hittable(doc, chosen?.e);      // (is there anything to strike? The button says so only then)
  G.goal = rules.goal || 'none'; G.target = rules.goal === 'collect' ? (rules.target > 0 ? rules.target : total.score) : rules.goal === 'race' ? Math.max(1, rules.target | 0) : rules.goal === 'heat' || rules.goal === 'session' ? Math.max(0, rules.target | 0) : rules.goal === 'song' ? (rules.target > 0 ? Math.min(100, rules.target | 0) : 70) : 0;
  G.left = total.counted;
  // a race: whoever is the player, and every bot told to race, goes through the gates (the checkpoints, in the order they were added)
  if (rules.goal === 'race') for (const T of list) if (T === G.player || T.c.bot?.mode === 'race') { T.gate = 0; T.lap = 0; T.done = null; T.start = at(T).slice(); T.yaw0 = (T.e.rot[1] || 0) * RAD; racers.push(T); }
  // a quest: steps taken in order (quest.js). A step that names a thing means the thing of that name that is in this world.
  const quest = rules.goal === 'quest' ? parseQuest(rules.quest).steps : null, called = new Map(), named = (name) => { const k = lower(name); let l = called.get(k); if (!l) called.set(k, l = list.filter((T) => lower(T.e.name) === k)); return l; };      // (no name changes while a game is played: each is looked up once)
  G.step = 0; G.stepAt = 0; G.defeated = 0; const foesOf = (s) => each(s.name).flatMap(named).filter((T) => T.c.health && T !== chosen);      // (whom a step that clears names)
  // ---- one thing sets off another, by name (components.js: DOES). by: whatever did it; self: whether it may do it to itself.
  const wanted = new Set(triggers.map((T) => lower(T.c.trigger.needs)).filter(Boolean)), carried = new Map(); G.taken = new Set(); G.carried = carried; const kept = new Map(); for (const T of pickups) { const nm = lower(T.e.name || (T.c.pickup.keep ? 'Thing' : '')); if (nm && !kept.has(nm)) kept.set(nm, T.c.pickup); }      // (kept: what each thing that can be picked up gives when it is used, by its name)
  // what some trigger needs; what of it the player has taken (name -> { name, n }); every name ever taken
  const cleared = () => { if (G.status !== 'playing' || rules.goal !== 'clear' || G.left > 0) return; const S = G.player && G.player.sling ? G.player : null; if (S && S.sling.left > 0 && (S.c.sling.bonus | 0) > 0) G.add(S.sling.left * (S.c.sling.bonus | 0), S); G.win('Everything is cleared'); };
  const counted = (O) => !!(O.c.health && O.c.health.counts && O.hp > 0);      // still to be defeated, for a game won by clearing
  // what a rule does when its moment comes (a Timer, a Counter): say its text, set something off, or end the game
  const rule = (T, k, n = 1) => {      // (n: the how-manieth time it does it; {n} in its thing or its text stands for that)
    const text = nth(k.text, n).trim();
    if (k.does === 'says') G.say(text || T.e.name || '', 4);
    else if (DOES.includes(k.does)) { setOff(k.does, nth(k.thing, n), T, true, !!k.round); if (text) G.say(text, 3.5); }
    else if (k.does === 'wins the game') G.win(text); else if (k.does === 'loses the game') G.lose(text);
  };
  let deep = 0;      // (a rule may set off a rule; two that set each other off stop here rather than go round for ever)
  const setOff = (does, thing, by, self = true, round = false) => {      // (round: a loose thing that is there already is put back where it began)
    const what = String(thing ?? '').trim(), who = by ? by.id : null; let n = 0; if (!what || deep > 8) return 0;
    deep++; try {
    for (const O of each(what).flatMap(named)) {
      if (O === G.player || (!self && O === by)) continue;
      if (does === 'takes away') { if (O.gone) continue; if (counted(O)) G.left--; take(O, 'away'); fx('away', O, { by: who }); n++; }
      else if (does === 'brings') { if (round && !O.gone && O.body?.isDynamic?.()) { const p = O.e.pos, q = eulerQuat(O.e.rot); O.body.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); O.body.setRotation(Array.isArray(q) ? { x: q[0], y: q[1], z: q[2], w: q[3] } : q, true); O.body.setLinvel({ x: 0, y: 0, z: 0 }, true); O.body.setAngvel({ x: 0, y: 0, z: 0 }, true); n++; continue; } if (!O.gone || (O.why !== 'waits' && O.why !== 'away')) continue; if (O.why === 'away' && counted(O)) G.left++; O.gone = false; O.why = null; host.show(O, true); fx('bring', O, { by: who }); n++; }
      else if (does === 'sets going') {
        if (O.gone) continue;
        if (movers.includes(O) && !O.going && !O.arrived) { O.going = true; fx('go', O, { by: who }); n++; }
        if (O.asleep) { O.asleep = false; fx('wake', O, { by: who }); n++; }      // a bot that waited
        if (O.works && !O.works.on) { O.works.on = true; fx('go', O, { by: who }); n++; }      // a bell that hung still
        if (O.c.light?.when === 'once set going' && !O.lit) { O.lit = true; fx('lit', O, { by: who }); n++; }      // a lamp that was dark
        if (O.timer && !O.timer.on && !O.timer.done) { O.timer.on = true; O.timer.t = 0; fx('go', O, { by: who }); n++; }      // a timer that waited: its clock starts now
        if (O.c.alter && G.alters.start(O)) n++;      // the year turns
        if (O.c.yard && G.raising?.start(O)) n++;      // the building yard is open
        if (O.tally && !O.tally.done) {                              // a counter: one more, and at its count it does its thing
          const k = O.c.counter; O.tally.n++; n++; fx('count', O, { by: who, n: O.tally.n, of: k.count | 0 });
          if (O.tally.n >= (k.count | 0)) { if (k.again) O.tally.n = 0; else O.tally.done = true; O.tally.rounds++; fx('counted', O, { n: O.tally.rounds }); rule(O, k, O.tally.rounds); }
        }
      }
    }
    if (n && does === 'takes away') cleared();
    return n;
    } finally { deep--; }
  };
  const gateAt = (i) => { const C = checks[i]; if (!C) return null; const q = at(C); return [q[0], q[1] + (C.e.body === 'none' ? C.size[1] / 2 : Math.min(1, C.size[1] / 2)), q[2]]; };      // a ring is passed through its middle, a gate at about a car's height
  // how far round a racer is: laps, then gates, then how close the next gate is
  if (isRace(doc) && !checks.length && list.some((T) => T.car && !T.car.boat)) { G.race = createRace(G, { list, at, fx, doc, P, rnd, mine: host.mine || {}, show: (T, on) => host.show(T, on) }); racers.length = 0; racers.push(G.race.player, ...G.race.field); G.target = G.race.laps; const o = at(G.player); G.checkpoint = { pos: o.slice(), yaw: G.player.car.yaw() }; }
  G.shift = (n) => { const C = G.player?.car; if (!C || C.boat || G.status !== 'playing' || !C.hand) return false; n > 0 ? C.shiftUp() : C.shiftDown(); return true; };      // (gears changed by hand)
  const spent = () => (G.race ? G.race.t : rules.clock === 'at the first gate' ? (G.began == null ? 0 : G.time - G.began) : G.time);      // how long the race has gone on: from the start of the game, or from when the player took the first gate
  const progress = (T) => { if (G.race) return T.done != null ? 1e6 - T.done : T.along; const g = gateAt(T.gate), p = at(T); return (T.done != null ? 1e6 - T.done : T.lap * 1000 + T.gate * 10) - (g ? Math.min(9.9, Math.hypot(g[0] - p[0], g[2] - p[2]) / 100) : 0); };
  // set back on its wheels at the last gate passed, pointing at the next; in a race on a road, where it left that road
  const rescue = (T) => {
    if (G.race) { G.race.rescue(T); T.asked = 0; fx('reset', T); return; }
    const line = racers.includes(T) && !T.car.boat ? wayRound() : null, p = at(T), i = line ? line.near(p[0], p[2]) : -1; let y = null; if (line) { const h = P.ray([line.x[i], p[1] + 6, line.z[i]], [0, -1, 0], 30, T.body, true, false); if (h && Math.hypot(line.x[i] - p[0], line.z[i] - p[2]) < 30) y = h.point[1]; }
    if (y != null) { T.car.place(line.x[i], y, line.z[i], line.yaw[i]); T.asked = 0; fx('reset', T); return; }
    const from = racers.includes(T) && (T.gate > 0 || T.lap > 0) ? gateAt((T.gate + checks.length - 1) % checks.length) : null, to = racers.includes(T) ? gateAt(T.gate) : null, c = from ? { pos: [from[0], at(checks[(T.gate + checks.length - 1) % checks.length])[1], from[2]] } : G.checkpoint;
    T.car.place(c.pos[0], c.pos[1], c.pos[2], to ? Math.atan2(to[0] - c.pos[0], to[2] - c.pos[2]) : c.yaw || 0); T.asked = 0; fx('reset', T);
  };
  G.rescue = () => { if (G.player?.car && G.status === 'playing') rescue(G.player); };
  // close behind another car the air is broken already: up to four tenths less of it to push, and that is how one passes
  const sheltered = (T, dt) => { const p = at(T), y = T.car.yaw(), fx0 = Math.sin(y), fz = Math.cos(y); let best = 0; if (T.car.speed > 9) for (const O of cars) { if (O === T || O.gone || O.car.boat || O.car.speed < 7) continue; const q = at(O), dx = q[0] - p[0], dz = q[2] - p[2], far = dx * fx0 + dz * fz, side = Math.abs(dx * fz - dz * fx0); if (far > 3 && far < 22 && side < 1.9) best = Math.max(best, (1 - (far - 3) / 19) * (1 - side / 1.9)); } T.car.shelter += (best - T.car.shelter) * Math.min(1, dt * 3); };
  // the way round for those who race, where the gates stand on a road (road.js); without one they steer from gate to gate
  let course; G.raceLine = () => (G.race ? wayRound() : null); const wayRound = () => { if (course === undefined) course = G.race ? (() => { const C = G.race.course, b = G.race.back ? -1 : 1; return createCourse([0, 0.3, 0.6].map((k) => C.at(b * k * C.long)), [{ half: C.W, closed: true, pts: Array.from({ length: C.n }, (_, i) => ({ x: C.x[i], z: C.z[i], tilt: C.tilt[i] })) }], { wide: 1.35 }); })() : checks.length > 2 && racers.some((T) => T.car && !T.car.boat) ? createCourse(checks.map(at), roadsOf(doc)) : null; return course; };
  // a driver's hands for a racing car: along the line where there is one; else steer for the next gate, ease off for a sharp turn; back out when stuck
  function pilot(T, dt) {
    if (G.race) { const line = wayRound(), p = at(T), sp = Math.abs(T.car.speed); if (T.done != null) { const r = drive(T.car, { x: p[0], z: p[2], yaw: T.car.yaw() }, line, (T.hands ||= {}), { pace: 0.6 }); return { ...r, move: [r.move[0], Math.min(r.move[1], sp > 16 ? -0.3 : 0.3)] }; } if (T.back > 0) { T.back -= dt; return { move: [T.backTurn || 0, -1], a: false }; } T.stuck = sp < 0.8 && G.race.state === 'go' ? T.stuck + dt : 0; if (T.stuck > 1.5) { T.stuck = 0; T.tries = (T.tries || 0) + 1; if (T.tries > 2 && T !== G.player) { T.tries = 0; G.race.rescue(T); } else { T.back = 1.1; T.backTurn = clamp((T.hands?.err || 0) * 2, -1, 1); } } const E = G.race.event, pace = (T === G.player ? 0.95 : (T.c.bot?.pace ?? 0.92) * (0.70 + 0.32 * (E.level ?? 0.6))), r = drive(T.car, { x: p[0], z: p[2], yaw: T.car.yaw() }, line, (T.hands ||= {}), { pace, others: racers.filter((O) => O !== T && !O.gone && O.body && Math.abs(O.along - T.along) < 40).map((O) => { const q = at(O), u = O.body.linvel(); return { x: q[0], z: q[2], vx: u.x, vz: u.z }; }) }); if (sp > 4 && T === G.player) T.tries = 0;
      // (somebody who gets no further for seven seconds, whatever they try, is set back on the road)
      if (G.race.state !== 'grid') { if (T.along > (T.went?.[0] ?? -1e9) + 14) { T.went = [T.along, G.time]; if (sp > 12) T.tries = 0; } else if (G.time - T.went[1] > 7) { T.went = [T.along, G.time]; G.race.rescue(T); } } return r; }
    const g = T.done == null ? gateAt(T.gate) : null; if (!g) return { move: [0, 0], a: !T.plane };
    if (T.plane) {                                                // in the air: turn towards the ring, and climb or sink to its height; pull up from the ground
      const p = at(T), far = Math.hypot(g[0] - p[0], g[2] - p[2]), err = angDiff(Math.atan2(g[0] - p[0], g[2] - p[2]), T.plane.yaw), low = host.terrain ? p[1] - Math.max(host.terrain.heightAt(p[0], p[2]), levelAt(host.terrain, p[0], p[2]) ?? -1e9) : 99;
      return { move: [clamp(-err * 1.8, -1, 1), low < 7 ? 1 : clamp(Math.atan2(g[1] - (p[1] + T.size[1] / 2), Math.max(8, far)) / T.plane.climb * 1.6, -1, 1)], a: Math.abs(err) < 0.25 && far > 60, b: Math.abs(err) > 0.9 };
    }
    const p = at(T), turn = angDiff(Math.atan2(g[0] - p[0], g[2] - p[2]), T.car.yaw()), sp = Math.abs(T.car.speed), far = Math.hypot(g[0] - p[0], g[2] - p[2]);
    if (T.back > 0) { T.back -= dt; return { move: [clamp(turn * 2, -1, 1), -1], a: false }; }
    T.stuck = sp < 0.8 ? T.stuck + dt : 0; if (T.stuck > 1.6) { T.stuck = 0; T.back = 1.1; }
    const line = T.car.boat ? null : wayRound(); if (line) { const r = drive(T.car, { x: p[0], z: p[2], yaw: T.car.yaw() }, line, (T.hands ||= {}), { pace: T.c.bot?.pace ?? 0.92, others: racers.filter((O) => O !== T && !O.gone && O.body).map((O) => { const q = at(O), u = O.body.linvel(); return { x: q[0], z: q[2], vx: u.x, vz: u.z }; }) }); if (!r.wrong || far > 40) return r; }
    const sharp = Math.abs(turn) > 0.5, slow = sharp && sp > 9 || far < 16 && Math.abs(turn) > 0.3 && sp > 13;
    return { move: [clamp(-turn * 2.2, -1, 1), slow ? 0 : sharp ? 0.55 : 1], a: slow && sp > 14 };
  }
  G.pilot = (dt = 1 / 60) => (G.player && (G.player.car || G.player.plane) && racers.includes(G.player) ? pilot(G.player, dt) : null);      // the same hands, for the player's car: how a race is driven in a check with no screen
  G.place = () => { if (!racers.length || !G.player) return null; if (G.race) return [G.race.place(), racers.filter((T) => !T.gone).length]; const mine = progress(G.player); return [1 + racers.filter((T) => T !== G.player && progress(T) > mine).length, racers.length]; };
  if (G.player?.walker) G.player.walker.onHit = (k, W) => strike(G.player, k, W);
  for (const T of walkers) if (T.walker.mover) T.walker.onBlow = (h) => blow(T, h);
  if (G.player?.walker?.mover) G.player.walker.onAim = () => { const F = foeOf(G.player, 2.9, 1.5, true), p = at(G.player), q = F && at(F); return F ? Math.atan2(q[0] - p[0], q[2] - p[2]) : null; };      // a blow turns to whoever is nearest ahead
  P.refresh?.();                                                  // ...and the walkers that were just made

  // ------------------------------------------------------------------------------------------------ what can happen
  // (aside: it is news of the game and not somebody's words, so a screen may show it as a notice: hud().aside)
  G.say = (text, seconds = 4, aside = '') => { if (!text) return; G.said = { text: String(text).slice(0, 600), until: G.time + seconds, ...(aside ? { aside } : {}) }; fx('say', null, { text: G.said.text }); };
  G.win = (reason = '') => { if (G.status !== 'playing') return; G.status = 'won'; G.reason = reason; fx('win', null, { reason }); };
  G.lose = (reason = '') => { if (G.status !== 'playing') return; G.status = 'lost'; G.reason = reason; fx('lose', null, { reason }); };
  G.add = (n, T) => { if (!n) return; G.score += n; fx('score', T, { n, score: G.score }); };
  function respawn() {
    const T = G.player, c = G.checkpoint; if (!T || !c) return;
    if (T.surf) G.surf.back(T); else if (T.slope) G.slope.back(T); else if (T.wing || T.swim) { T.wing = T.swim = null; T.walker.surf = false; T.walker.place(c.pos[0], c.pos[1] + 0.05, c.pos[2], c.yaw); } else if (T.inside) G.inside.leave(T, c.pos); if (T.surf || T.slope) { /* out beyond the break again, or at the top */ } else if (T.mount) G.riding.back(T, c); else if (T.walker) T.walker.place(c.pos[0], c.pos[1] + 0.05, c.pos[2], c.yaw); else if (T.car) T.car.place(c.pos[0], c.pos[1], c.pos[2], c.yaw); else if (T.plane) T.plane.place(c.pos[0], c.pos[1], c.pos[2], c.yaw); else if (T.body) { T.body.setTranslation({ x: c.pos[0], y: c.pos[1] + 0.3, z: c.pos[2] }, true); T.body.setLinvel({ x: 0, y: 0, z: 0 }, true); T.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    if (T.maxHp) T.hp = T.maxHp; T.safe = 1.5; fx('respawn', T);
  }
  function fell(T, up = false, off = false) {                                       // the player is down: a life goes, or the game does (off: they left the world)
    G.turns?.stop(3); if (!up && !off && T.walker?.limp?.fall({ stay: Infinity })) { fx('down', T); T.safe = 9; G.floored = 1.9; return; }      // (who goes limp is seen to fall)
    if (T.walker?.mover && !up) { fx('down', T); T.walker.takes('fall'); T.safe = 9; G.floored = 1.9; return; }      // one who fights is seen to go down first
    if (!up) fx('down', T); else T.walker.up(); if (T.walker?.limp?.on) T.walker.limp.end();
    if ((rules.lives | 0) > 0) { G.lives--; if (G.lives <= 0) { G.lose('No lives left'); return; } }
    respawn();
  }
  // fights played in turns, for a world that asks for them (turns.js)
  G.turns = rules.turns && G.player?.walker ? createTurns(G, { host, rnd, at, radius, thingOf, bodyOf: (T) => bodyOf(T), bots, bolts, fx, hurt: (T, n, from) => G.hurt(T, n, from) }) : null;
  G.hurt = (T, n, from) => {
    if (!T || T.gone || T.hp == null || n <= 0 || T.safe > 0 || G.status !== 'playing') return false;
    if (from && from === G.player && G.balance) n = G.balance.hurts(T, n); T.hp -= n; T.asleep = false; if (T.calm) T.calm.hears = 0; fx('hurt', T, { n, hp: Math.max(0, T.hp) });
    if (T === G.player) { T.safe = 0.9; if (T.hp <= 0) fell(T); return true; }
    if (T.hp <= 0) { const h = T.c.health; if (T.walker?.mover || T.walker?.limp?.able()) lay(T, from); else take(T, 'defeated'); G.add(h.points | 0, T); fx('defeat', T); G.balance?.downed(T); if (h.counts) { G.left--; G.defeated++; } if (DOES.includes(h.then)) setOff(h.then, h.thing, T); if (h.counts) cleared(); }      // (what its defeat sets off comes before the count is read: it may bring the next foe)
    return true;
  };
  // One who fought goes down where they stood, lies there a while, and is gone. Out of the game from the first moment.
  const fallen = [], towards = (T, O) => { if (!O) return null; const p = at(T), q = at(O); return Math.atan2(q[0] - p[0], q[2] - p[2]); };
  function lay(T, from) { T.gone = true; T.why = 'defeated'; const O = from && from.walker, w = O ? O.yaw : 0; if (T.walker.limp?.fall({ stay: Infinity, push: O && !T.walker.limp.on ? [Math.sin(w) * 110, 30, Math.cos(w) * 110] : null })) { fallen.push({ T, t: 0 }); return; } T.walker.takes('fall', towards(T, from)); T.walker.body.body.setEnabled(false); fallen.push({ T, t: 0 }); }
  const layStill = (dt) => { for (let i = fallen.length - 1; i >= 0; i--) { const F = fallen[i], W = F.T.walker; if (W.limp?.on) { W.step(dt, [0, 0], 0, false, false); if ((F.t += dt) > 6) { host.show(F.T, false); W.limp.end(); W.body.body.setEnabled(false); fallen.splice(i, 1); } continue; } const go = W.mover.step(dt), c = Math.cos(W.yaw), s = Math.sin(W.yaw); W.px = W.x; W.py = W.y; W.pz = W.z; W.x += go.x * c + go.z * s; W.z += go.z * c - go.x * s; W.amp = 0; if ((F.t += dt) > 6) { host.show(F.T, false); fallen.splice(i, 1); } } };
  // whoever draws the world is told what was struck, and where (the near side of it, at the height of the blow): sparks, splinters
  const struck = (T, by, nx, nz, y) => { if (!host.fx) return; const p = at(T), r = radius(T), h = clamp(y, p[1] + 0.08, p[1] + Math.max(0.1, T.size[1] - 0.05)), q = at(by), hit = P.ray([q[0], h, q[2]], [nx, 0, nz], 6, bodyOf(by), true); host.fx('struck', T, { by, at: hit && thingOf(hit.owner) === T ? hit.point : [p[0] - nx * r, h, p[2] - nz * r] }); };
  // A blow of the hand or the foot, at the moment it lands. High ones go over somebody who is low; one met by a guard is worth a quarter.
  function blow(S, h) {
    if (G.turns?.on) { G.turns.landed(S, h); return; }
    const H = S.walker, tall = S.size[1] / 1.75, dmg = h.power * (S.c.fight?.power ?? 1); let n = 0;
    for (const T of things.values()) {
      if (T === S || T.gone || (T.walker && T.walker.down)) continue; if (S !== G.player && T !== G.player && T.walker && S.c.bot?.foe !== 'anyone') continue;      // (those on one side do not hit each other)
      const p = at(T), dx = p[0] - H.x, dz = p[2] - H.z, d = Math.hypot(dx, dz), rad = radius(T); if (d - rad > h.reach * tall || p[1] - H.y > 1.9 || p[1] + T.size[1] < H.y - 0.2 || (d > rad + 0.3 && Math.abs(angDiff(Math.atan2(dx, dz), H.yaw)) > 0.8 + Math.atan2(rad, d))) continue;
      const nx = d > 0.05 ? dx / d : Math.sin(H.yaw), nz = d > 0.05 ? dz / d : Math.cos(H.yaw), W = T.walker, M = W?.mover;
      if (M && M.low() && h.high === 'high') { fx('miss', S, { by: T.e.name }); continue; }
      if (M && M.guarding() && Math.abs(angDiff(Math.atan2(-dx, -dz), W.yaw)) < 1.3) { G.hurt(T, dmg * 0.25, S); H.mover.hold(0.09); M.hold(0.05); fx('block', T, { of: h.limb }); if (T === G.player) G.balance?.turned(S); n++; continue; }
      struck(T, S, nx, nz, H.y + (h.high === 'low' ? 0.35 : h.high === 'high' ? 1.45 : 1) * tall);
      if (T.body && T.body.isDynamic()) { const m = T.body.mass(), J = Math.min(m, 42) * (2.4 + h.power * 1.5); T.body.applyImpulse({ x: nx * J, y: J * 0.3, z: nz * J }, true); n++; }
      if (T.hp != null && G.hurt(T, dmg, S)) { n++; const held = 0.05 + 0.025 * h.power; H.mover.hold(held); if (M) { M.hold(held); if (!T.gone && !W.down) {      // nobody can be kept helpless: after two blows in a row that stopped them, a lighter one no longer does, and they answer
          T.shaken = (T.shaken || []).filter((t) => G.time - t < 1.7); if (h.power < 3 && T.shaken.length >= 2) { T.cool = 0; T.shaken.length = 0; } else { T.shaken.push(G.time); if (h.power < 3 || !W.limp?.fall({ push: [nx * 60 * h.power, 50, nz * 60 * h.power], part: h.high === 'high' ? 'head' : 'chest' })) W.takes(h.power >= 3 ? 'reel' : 'flinch', Math.atan2(-dx, -dz)); } } } else if (W && !T.gone) W.knock(nx * (2 + h.power), 2, nz * (2 + h.power), 0.3); }
    }
    G.hits = (G.hits || 0) + n; fx('strike', S, { n, limb: h.limb });
  }
  // the staff: whatever stands in its arc is knocked away, as hard as its mass allows, and hurt if it can be
  function strike(S, k, W) {
    if (G.turns?.on) { G.turns.landed(S, {}); return; }
    const H = S.walker, fxn = Math.sin(H.yaw), fzn = Math.cos(H.yaw); let n = 0;
    for (const T of things.values()) {
      if (T === S || T.gone) continue;
      const p = at(T), dx = p[0] - H.x, dz = p[2] - H.z, d = Math.hypot(dx, dz), rad = radius(T);
      if (d - rad > W.reach[k] || p[1] - H.y > 2.3 || p[1] + T.size[1] < H.y - 0.3) continue;
      if (d > rad + 0.35 && Math.abs(angDiff(Math.atan2(dx, dz), H.yaw)) > W.arc[k] / 2 + Math.atan2(rad, d)) continue;
      if (T.spar && S.spar && G.spar.meets(T, S, k) === 'block') { struck(T, S, d > 0.05 ? dx / d : fxn, d > 0.05 ? dz / d : fzn, H.y + 1.1); n++; continue; }      // (turned aside: spar.js)
      const nx = d > 0.05 ? dx / d : fxn, nz = d > 0.05 ? dz / d : fzn, ix = nx * 0.55 + fxn * 0.45, iz = nz * 0.55 + fzn * 0.45; struck(T, S, nx, nz, H.y + 0.95);
      if (T.body && T.body.isDynamic()) {
        const m = T.body.mass(), J = Math.min(m, 42) * W.kb[k] * 2.5;
        T.body.applyImpulse({ x: ix * J, y: J * (0.30 + 0.2 * rnd()), z: iz * J }, true);
        const tq = Math.min(m, 42) * 0.12 * W.kb[k] * Math.min(1, rad * 2 + 0.2); T.body.applyTorqueImpulse({ x: (rnd() - 0.5) * tq, y: (rnd() - 0.5) * tq, z: (rnd() - 0.5) * tq }, true); n++;
      } else if (T.walker) T.walker.knock(ix * W.kb[k] * 2.2, 2.5, iz * W.kb[k] * 2.2, 0.35);
      if (T.hp != null) { G.hurt(T, k === 2 ? 2 : 1, S); n++; }
    }
    G.hits = (G.hits || 0) + n; fx('strike', S, { n });
  }
  // ---- shooting. A bolt is a point that flies straight and is spent on the first thing it meets.
  const bodyOf = (T) => (T.walker ? T.walker.body.body : T.body) || null;
  // whoever a fighter would go for: the nearest other with Health who walks, within reach (and, if asked, within a cone off its nose).
  // any: whatever has Health and stands as a figure or counts towards the goal will do (what the player may aim at: a straw mark as well as a fighter)
  function foeOf(T, reach, cone = null, any = false) {
    const p = at(T), yaw = T.walker ? T.walker.yaw : 0; let best = null, bd = reach;
    for (const O of healths) { if (O === T || O.gone || O.hp <= 0 || !(O.walker || (any && (O.c.health.counts || O.e.kind.startsWith('figure:'))))) continue; const q = at(O), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz);
      if (d >= bd || Math.abs(q[1] - p[1]) > 4 || (cone != null && Math.abs(angDiff(Math.atan2(dx, dz), yaw)) > cone)) continue; best = O; bd = d; }
    return best;
  }
  // whoever stands before the player in a fight with hands and feet, for the camera
  let faced = null;      // who that was last, so that what is left of them is still shown for a moment when it is nothing
  const foeNow = () => { const T = G.player; if (!T?.walker?.mover || T.gone) return null; const F = G.status === 'playing' ? foeOf(T, 6) : null; if (F) faced = { F, t: G.time }; return faced && (F || (faced.F.hp <= 0 && G.time - faced.t < 1.4)) ? { id: faced.F.id, name: faced.F.e.name || '', hp: Math.max(0, faced.F.hp), max: faced.F.maxHp } : null; };
  G.facing = () => { const T = G.player; if (G.turns?.on || G.status !== 'playing' || !T?.walker?.mover || T.gone) return null; const F = foeOf(T, 5.5); return F ? at(F) : null; };
  function fire(T, tx, ty, tz) {
    const s = T.c.shoot; if (G.time - T.shotAt < s.every) return false; T.shotAt = G.time; const p = at(T), oy = p[1] + T.size[1] * 0.62; let dx = tx - p[0], dy = ty - oy, dz = tz - p[2]; const d = Math.hypot(dx, dy, dz) || 1, off = (rnd() - 0.5) * 2 * s.spread * RAD, c = Math.cos(off), sn = Math.sin(off);
    dx /= d; dy /= d; dz /= d; const vx = dx * c - dz * sn, vz = dz * c + dx * sn, r = radius(T) + 0.35; bolts.push({ pos: [p[0] + vx * r, oy, p[2] + vz * r], vel: [vx * s.speed, dy * s.speed, vz * s.speed], left: s.range / s.speed, by: T, damage: s.damage, looks: s.looks });
    fx('shot', T, { pos: [p[0] + vx * r, oy, p[2] + vz * r] }); return true;
  }
  // ---- a car with a mind (mind/driver.js): it is shown what its teacher does, and drives by what it has learned as far as that is trusted
  const pEye = new Float64Array(6);
  const eyeOf = (T, out) => { const g = T.done == null ? gateAt(T.gate) : null; if (!g) return null; const p = at(T); return see(out, angDiff(Math.atan2(g[0] - p[0], g[2] - p[2]), T.car.yaw()), T.car.speed, T.car.top, Math.hypot(g[0] - p[0], g[2] - p[2])); };
  // The pilot sits beside it with a second wheel. While the car is going the right way the mind drives, as far as it is trusted;
  // when it has lost its way (the gate behind it, or hardly moving) the pilot takes the wheel for a few seconds, and gives it back.
  function drivenBy(T) {
    const M = T.mind, eye = eyeOf(T, M.eye); if (!eye) return; const sp = Math.abs(T.car.speed), turn = eye[0] * Math.PI;
    T.slow = sp < 2.5 && G.time > 3 ? (T.slow || 0) + 1 / 60 : 0; if (T.back > 0 || Math.abs(turn) > 1.35 || T.slow > 1.2) { T.lost = 2.5; T.slow = 0; M.saves = (M.saves || 0) + (T.lost0 ? 0 : 1); }
    T.lost0 = T.lost > 0; if (T.lost > 0) { T.lost -= 1 / 60; M.hands = 0; if (T.back <= 0 && T.c.mind.learns === 'pilot') M.watch(eye, T.intent.move[0], T.intent.move[1]); return; }
    if (T.c.mind.learns === 'pilot') M.watch(eye, T.intent.move[0], T.intent.move[1]);
    const k = M.trust < 0.25 ? 0 : M.trust; M.hands = k; if (k > 0) { const m = M.drive(eye); T.intent = { move: [T.intent.move[0] + (m[0] - T.intent.move[0]) * k, T.intent.move[1] + (m[1] - T.intent.move[1]) * k], a: k < 0.5 && T.intent.a }; }
  }
  G.minds = () => minds.map((T) => ({ id: T.id, name: T.e.name, learns: T.c.mind.learns, trust: T.mind.trust, hands: T.mind.hands || 0, saves: T.mind.saves || 0, steps: T.mind.mind.steps, lessons: T.mind.lessons, backend: T.mind.backend }));
  // what each mind learned in this game, as text to keep in the world (only those that learned something worth keeping)
  G.keep = () => { const out = {}; for (const T of minds) if (T.mind.mind.steps - T.mind.was >= 40) out[T.id] = T.mind.dump(); return out; };
  // ---- a settlement: raise a building where the ground is tapped. Returns true, or why not (which is also said on screen)
  // (yaw not given: it faces the first building, as houses face the middle of a village)
  G.build = (kind, x, z, yaw = null) => { if (!G.town || G.status !== 'playing') return 'Nothing is being built here'; const y = host.terrain ? host.terrain.heightAt(x, z) : 0, r = G.town.build(kind, [x, y, z]), c = G.town.buildings[0]; if (yaw == null) yaw = c && r !== c ? Math.atan2(c.pos[0] - x, c.pos[2] - z) : 0; if (typeof r === 'string') { G.say(r, 2.6); return r; } r.yaw = yaw; host.spawn?.({ kind, pos: [x, y, z], yaw }); fx('build', null, { kind, pos: [x, y, z] }); return true; };

  // ---- a sling: where it points, what it would throw, and the throwing
  // The mouth is above and a little ahead of the thing itself. turn: radians off the way it faces; draw: 0.2 to 1 of its full speed.
  const mouth = (T) => { const p = at(T), s = T.sling, yaw = s.yaw0 + s.turn; return [p[0] + Math.sin(yaw) * 0.5, p[1] + T.size[1] + 0.25, p[2] + Math.cos(yaw) * 0.5]; };
  const fling = (T) => { const s = T.sling, c = T.c.sling, yaw = s.yaw0 + s.turn, v = c.speed * s.draw, up = c.lift * RAD; return [Math.sin(yaw) * Math.cos(up) * v, Math.sin(up) * v, Math.cos(yaw) * Math.cos(up) * v]; };
  function letFly(T) {
    const s = T.sling, c = T.c.sling; if (G.status !== 'playing' || s.left <= 0 || s.ball || G.time - s.at < 0.4 || !host.launch) return false;
    s.ball = host.launch({ radius: c.ball, mass: c.mass, pos: mouth(T), vel: fling(T) }); if (!s.ball) return false;
    s.left--; s.at = G.time; s.still = 0; s.burst = false; fx('throw', T, { left: s.left }); return true;
  }
  // once in each flight the ball can be made to burst: it all but stops, and shoves whatever is near it outwards (and a little up).
  // Light things are not thrown further than heavy ones are shoved: the push is by weight up to 4 kg and no more after.
  function burst(T) {
    const s = T.sling, c = T.c.sling; if (G.status !== 'playing' || !s.ball || s.burst || !(c.burst > 0)) return false; s.burst = true;
    const b = s.ball.body, p = b.translation(), R = 2.6;
    for (const O of things.values()) { if (O.gone || O === T || !O.body || !O.body.isDynamic()) continue; const q = at(O), dx = q[0] - p.x, dy = q[1] + O.size[1] / 2 - p.y, dz = q[2] - p.z, d = Math.hypot(dx, dy, dz); if (d > R) continue;
      const J = c.burst * (1 - d / R) * Math.min(1, O.body.mass() / 4), hd = Math.hypot(dx, dz), out = hd > 0.02 ? 0.85 / hd : 0; O.body.applyImpulse({ x: dx * out * J, y: 0.5 * J, z: dz * out * J }, true); }      // outwards along the ground and a little up, wherever the ball was: a burst overhead scatters what is under it
    const v = b.linvel(); b.setLinvel({ x: v.x * 0.25, y: Math.min(v.y, 0) * 0.25, z: v.z * 0.25 }, true); fx('burst', T, { pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] }); return true;
  }
  G.slingOf = (T) => (T && T.sling ? { origin: mouth(T), speed: T.c.sling.speed, lift: T.c.sling.lift * RAD, yaw0: T.sling.yaw0, turn: T.sling.turn, draw: T.sling.draw, left: T.sling.left, flying: !!T.sling.ball, ball: T.sling.ball ? (() => { const p = T.sling.ball.body.translation(); return [p.x, p.y, p.z]; })() : null, burst: T.c.sling.burst > 0 && !!T.sling.ball && !T.sling.burst } : null);
  // the path a throw would take through empty air, for whoever draws it: points a tenth of a second apart until it comes down
  G.aim = () => { const T = G.player; if (!T || !T.sling || T.sling.ball || T.sling.left <= 0 || G.status !== 'playing') return null; const o = mouth(T), v = fling(T), g = P.world.gravity.y, out = []; for (let i = 1; i <= 30; i++) { const t = i * 0.1, y = o[1] + v[1] * t + 0.5 * g * t * t; out.push([o[0] + v[0] * t, y, o[2] + v[2] * t]); if (y < at(T)[1] - 3) break; } return out; };
  // ---- someone who answers (voice.js). A person with a persona can be answered where the host has a voice to give them: the
  // player's words go to it with who the person is, how the game stands and what the two have said; what comes back is said.
  // The game does not wait: it goes on, and an answer that comes after the game has moved on is dropped.
  G.turn = 0; G.asks = 0; G.asking = null; G.with = null; let voiceRun = 0;      // (with: whoever the player is in talk with, until they walk off)
  const canVoice = () => !!host.voice && (host.canVoice ? !!host.canVoice() : true);
  const near = (T) => { const P1 = G.player; if (!T || T.gone || !P1 || P1.gone) return false; const p = at(P1), q = at(T); return Math.hypot(q[0] - p[0], q[2] - p[2]) < T.c.talk.reach * 1.6 + 0.5; };
  const partner = () => { const T = G.with; return T && G.status === 'playing' && String(T.c.talk.persona || '').trim() && canVoice() && near(T) ? T : null; };
  const about = (T) => {
    const h = G.hud(), facts = [];
    if (quest && quest.length) { for (let i = 0; i < G.step && i < quest.length; i++) facts.push(`Already done: ${quest[i].text}`); if (quest[G.step]) facts.push(`The player's task now: ${quest[G.step].text}`); }
    else if (h.goal === 'collect') facts.push(`The aim: reach a score of ${h.target}. The score now: ${h.score}`);
    else if (h.goal === 'clear') facts.push(`The aim: defeat every foe. Still standing: ${h.remaining}`);
    else if (h.goal === 'survive') facts.push('The aim: last until the time runs out');
    else if (h.goal === 'reach') facts.push('The aim: reach the place that ends the game');
    else if (h.goal === 'race') facts.push('The aim: win the race');
    else if (h.goal === 'grow') facts.push('The aim: build the settlement into a town');
    if (h.left != null) facts.push(`Time left: ${Math.ceil(h.left)} seconds`);
    if (h.hp != null) facts.push(`The player's health: ${h.hp} of ${h.maxHp}`);
    if (h.has) facts.push(`The player carries: ${h.has.join(', ')}`);
    for (const f of G.folk?.facts(T) || []) facts.push(f);
    if (h.rules) facts.push(`On the screen just now: ${h.rules.map((r) => `${r.label} ${r.text}`).join(', ')}`);
    const others = talks.filter((o) => o !== T && !o.gone && o.e.name).slice(0, 8).map((o) => o.e.name + (o.e.p && o.e.p.role ? ` (${o.e.p.role})` : ''));
    if (others.length) facts.push(`Others here who can be spoken to: ${others.join(', ')}`);
    return { name: T.e.name, role: T.e.p && T.e.p.role, persona: T.c.talk.persona, says: T.c.talk.says, title: h.title || doc.name, brief: h.brief, facts, heard: T.heard };
  };
  // The one thing someone can do for the player (talk.does). What it is, in words Claude can be given; whether the talk has to earn
  // it (a condition is written, they have a persona, and there is a voice to judge); and the doing of it, once.
  const taskOf = (T) => { const k = T.c.talk, d = k.does || 'nothing'; if (T.c.calm) return T.gone ? null : { does: 'lay down what you hold against the player, and go to your rest', when: String(k.when || '').trim() || 'the player has spoken to you kindly, or truly enough to be believed' }; if (d === 'nothing' || T.did || later(T)) return null; const what = String(k.thing || '').trim();
    const does = d === 'gives score' ? `give the player something worth ${k.amount} to their score` : d === 'heals' ? `mend the player's hurts (${k.amount} health)` : d === 'takes away' ? (what ? `take away, or open, the ${what}` : null) : d === 'brings' ? (what ? `make the ${what} appear` : null) : d === 'sets going' ? (what ? `set the ${what} moving` : null) : d === 'wins the game' ? 'declare the player\'s errand done, which ends the game as won' : null;
    return does ? { does, when: String(k.when || '').trim() } : null; };
  const sent = (T, when) => quest.some((s, i) => when(i) && s.need === 'talk' && lower(s.name) === lower(T.e.name)), later = (T) => !!T.life && !!quest && sent(T, (i) => i > G.step) && !sent(T, (i) => i <= G.step);      // (somebody with a life of their own is met before the quest sends anyone to them: what they do for the player waits until then)
  const judged = (T) => { const t = taskOf(T); return !!t && !!t.when && !!String(T.c.talk.persona || '').trim() && canVoice(); };
  const act = (T) => { const k = T.c.talk; if (T.c.calm) return calm.rest(T, 'talked'); if (T.did || !taskOf(T)) return false; T.did = true;
    if (k.does === 'gives score') G.add(k.amount, T); else if (k.does === 'heals') { const P1 = G.player; if (P1 && P1.maxHp) P1.hp = Math.min(P1.maxHp, P1.hp + k.amount); }
    else if (DOES.includes(k.does)) setOff(k.does, k.thing, T, false);
    else if (k.does === 'wins the game') G.win(`${T.e.name || 'They'} let you through`);
    fx('did', T, { does: k.does }); return true; };
  // the player's answer to whoever they are speaking with. -> true if it was taken
  G.ask = (text) => {
    const T = partner(), words = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, VOICE.ask);
    if (!T || G.asking || !words || G.asks >= VOICE.asks) return false;
    const run = ++voiceRun, ctl = typeof AbortController === 'function' ? new AbortController() : null;
    G.asking = { T, text: words, ctl, at: G.time }; G.asks++; G.talked = G.time; G.said = { text: '\u2026', until: G.time + 46, waiting: true }; fx('ask', T, { text: words });
    const done = (raw) => {
      if (run !== voiceRun || !G.asking) return; G.asking = null; if (G.status !== 'playing') return;
      const they = tidyReply(raw, T.e.name);
      if (they && earned(raw) && judged(T)) act(T);      // the talk has earned what they had to give
      if (they) { T.heard.push({ you: words, they }); if (T.heard.length > VOICE.keep) T.heard.shift(); G.say(they, readTime(they)); if (T.walker) T.walker.emote = 'talk'; fx('answer', T, { text: they }); }
      else { G.asks--; G.say(T.c.talk.says, 5); fx('answer', T, { text: null }); }      // nothing fit to say came back: their own line, and the turn is not counted
    };
    let asked = null; try { asked = host.voice({ messages: voiceMessages({ ...about(T), task: judged(T) ? taskOf(T) : null }, words), signal: ctl ? ctl.signal : undefined, who: T.e.name }); } catch { asked = null; }
    Promise.resolve(asked).then((r) => done(typeof r === 'string' ? r : r && typeof r.text === 'string' ? r.text : null), () => done(null));
    return true;
  };
  // stop listening for an answer (play has ended, or it has taken too long)
  G.hush = () => { voiceRun++; const a = G.asking; G.asking = null; if (a) { try { a.ctl?.abort(); } catch { /* nothing to stop */ } if (G.said && G.said.waiting) G.said = null; } };
  // whoever the player is close enough to speak with: the nearest who talks, within their reach
  const beside = () => { const P1 = G.player; if (!P1 || P1.gone || !talks.length) return null; const p = at(P1); let best = null, bd = 1e9; for (const T of talks) { if (T.gone || !calm.hears(T)) continue; const q = at(T), d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d < T.c.talk.reach && d < bd) { bd = d; best = T; } } return best; };
  // a press of a button, as opposed to holding it: talk to whoever is near, or else swing
  // a button of the game's own maker on the screen (play/screen.js): it does to the thing of that name what a Trigger would
  G.order = (does, thing) => (G.status === 'playing' && DOES.includes(does) ? setOff(does, thing, G.player || null) : 0);
  // what a thing picked up gives; and the bag: what is kept, and what becomes of one that is used
  const gives = (k, T = null) => { if (k.give === 'score') G.add(k.amount, T); else if (k.give === 'health') { if (G.player?.maxHp) G.player.hp = Math.min(G.player.maxHp, G.player.hp + k.amount); } else if (k.give === 'time') G.bonus = (G.bonus || 0) + k.amount; };
  const usable = (k) => !!k && k.keep && (k.give !== 'nothing' || DOES.includes(k.then));
  G.bag = () => [...carried].filter(([, v]) => v.n > 0).map(([nm, v]) => ({ name: v.name, n: v.n, picture: kept.get(nm)?.picture || '', can: usable(kept.get(nm)) }));
  G.use = (name) => {
    const nm = lower(name), h = carried.get(nm), k = kept.get(nm); if (G.status !== 'playing' || !G.player || G.player.gone) return false; if (!h || h.n < 1) { G.say(`You have no ${String(name).trim()}.`, 2.5); return false; }
    if (!usable(k)) { G.say(wanted.has(nm) ? `${h.name}: it will be of use where something needs it.` : `${h.name}: nothing happens.`, 2.8); return false; }
    if (k.give === 'health' && k.then === 'nothing' && G.player.maxHp && G.player.hp >= G.player.maxHp) { G.say('You are not hurt.', 2.2); return false; }
    h.n--; gives(k, null); fx('used', G.player, { thing: h.name }); if (DOES.includes(k.then)) setOff(k.then, k.thing, G.player); return true;
  };
  G.press = (name) => {
    if (G.status !== 'playing' || !G.player) return;
    if (G.turns?.on) { if (name === 'a') G.turns.act(); return; }
    if (name === 'a') {
      if (G.player.sling) { if (G.player.sling.ball) burst(G.player); else letFly(G.player); return; }
      const best = beside();
      if (best && best === G.with && !G.asking && partner() === best) { G.turn++; G.talked = G.time; fx('answer-wanted', best); return; }      // pressed again beside the one just spoken to: the player would like to answer
      if (best) { const words = G.folk?.line(best) || best.c.talk.says; G.say(words, best.life ? readTime(words) : 5); fx('talk', best); if (best.walker) best.walker.emote = 'talk'; G.talked = G.time; G.spoke = best; G.with = best; if (!judged(best)) act(best); return; }      // (with nobody to judge, or nothing to earn, what they do is done on being spoken to)
      if (!G.turns) G.player.walker?.strike();      // (where fights are played in turns nobody hits out between them)
    }
  };

  // ------------------------------------------------------------------------------------------------ one step
  const calm = G.calm = createCalm(G, { list, host, at, fx, setOff: (...a) => setOff(...a), DOES, gone: (T) => { const h = T.c.health; if (!h) return; G.add(h.points | 0, T); if (h.counts && T.hp > 0) { G.left--; G.defeated++; } if (DOES.includes(h.then)) setOff(h.then, h.thing, T); if (h.counts) cleared(); } });      // (gone to their rest counts as a defeat)
  let was = { a: false, b: false }; const fallY = rules.fall ?? -14, sea = host.terrain?.water ?? null;
  G.fixed = (dt) => {
    if (G.water) { if (G.water.wakes && G.player) { const p = at(G.player); G.water.wakes.follow(p[0], p[2]); } if (sea0.t != null) sea0.t += dt; G.water.step(dt, sea0.now()); } G.soft?.step(dt); layStill(dt); if (G.status !== 'playing') { G.turns?.stop(); G.after += dt; for (const T of cars) if (!T.gone && !T.car.boat) T.car.step(dt, 0, 0, true); G.surf?.step(dt, null, false); for (const T of walkers) if (!T.gone && !T.mount && !T.inside && !T.surf) { T.walker.wary = false; T.walker.step(dt, [0, 0], 0, false, false); } G.riding?.rest(dt); return; }
    G.time += dt; if (G.floored > 0 && (G.floored -= dt) <= 0) { G.floored = 0; fell(G.player, true); if (G.status !== 'playing') return; }
    const hands = host.input?.() || { move: [0, 0], a: false, b: false, camYaw: 0 }, held = !!G.raising?.takes(), inp = G.taps ? { ...hands, a: false, b: false } : held ? { ...hands, b: false } : hands, g = P.world.gravity.y; G.raising?.step(dt, hands, was); G.taps?.step(dt, hands, was);      // (with a building in hand the second button puts it away, and does nothing else)
    if (G.with && !G.asking && !near(G.with)) G.with = null;      // walked off: the talk is over
    if (G.race && !G.race.dressed) { G.race.dressed = true; const e = G.race.event, V = []; if (e.weather) V.push(['look.weather', e.weather], ['look.weatherAmount', e.amount ?? 0.6]); if (e.hour != null) V.push(['hour', e.hour]); if (V.length) G.alters.again(null, V, e.hour ?? G.hour, G.day); }      // (an event has its own hour and weather)
    clockOn(dt); G.alters.step(dt);      // the day goes on, and what changes the world changes it
    if (G.asking && G.time - G.asking.at > 45) { const T = G.asking.T; G.hush(); G.asks--; G.say(T.c.talk.says, 5); }      // no answer came
    if (G.said && G.time > G.said.until) G.said = null;

    // -- timers: after a while, and then again every so often if they are set to
    for (const T of timers) {
      const k = T.c.timer, s = T.timer; if (T.gone || !s.on || s.done || G.status !== 'playing' || G.turns?.on) continue; s.t += dt;      // (a clock does not run while a fight is being played in turns)
      if (s.t + 1e-9 < k.after + s.n * k.every) continue;
      s.n++; const round = k.round && (k.times | 0) > 0, nth = round ? (s.n - 1) % (k.times | 0) + 1 : s.n; if (!(k.every > 0) || (!round && (k.times | 0) > 0 && s.n >= (k.times | 0))) s.done = true;
      fx('timer', T, { n: nth }); rule(T, k, nth);
    }
    // -- things that move by themselves
    for (const T of movers) {
      const m = T.c.mover, cyc = 2 * (m.seconds + m.pause); if (!T.going) { T.delta = null; continue; }      // one that waits, or has gone its once
      T.clock = m.once ? Math.min(m.seconds, T.clock + dt) : (T.clock + dt) % cyc;
      const u = wayOf(m, T.clock);
      const x = T.from[0] + m.to[0] * u, y = T.from[1] + m.to[1] * u, z = T.from[2] + m.to[2] * u;
      T.delta = [x - T.last[0], y - T.last[1], z - T.last[2]]; T.last = [x, y, z]; T.body.setNextKinematicTranslation({ x, y, z });
      if (m.once && T.clock >= m.seconds) { T.going = false; T.arrived = true; fx('stop', T); }
    }
    // -- what moves with the music: a thing is lifted and let down again, somebody who walks hops as the beat comes (a lamp is the picture's: G.pulse)
    if (beats.length) { const c = G.beat(); for (const T of beats) { if (T.gone || T.c.beat.does !== 'hop') continue; const p = pulseOf(T, c); if (T.hop0) T.body.setNextKinematicTranslation({ x: T.hop0[0], y: T.hop0[1] + 0.1 * T.c.beat.much * p.now, z: T.hop0[2] }); else if (T.walker && p.fresh && T.walker.body.grounded && T.walker.air <= 0 && !T.mount && !T.inside && T !== G.player) { T.walker.vy = 2 + 1.6 * Math.min(2, T.c.beat.much); T.walker.air = 0.18; } } }
    for (const T of spins) {
      const s = T.c.spin, a = AX[s.axis] || AX.y; T.angle += s.speed * RAD * dt; const h = T.angle / 2, sn = Math.sin(h);
      T.body.setNextKinematicRotation(qmul(T.q0, { x: a[0] * sn, y: a[1] * sn, z: a[2] * sn, w: Math.cos(h) }));
    }

    for (const T of works) if (!T.gone) T.works.step(dt);      // (the pieces of a model that turn: pieces.js)

    // -- slings: the player turns one and draws it; a thrown ball is watched until it lies still (or has been long enough gone)
    for (const T of slings) {
      const s = T.sling;
      if (T === G.player && !s.ball) { s.turn = clamp(s.turn - inp.move[0] * 0.9 * dt, -1.25, 1.25); s.draw = clamp(s.draw + inp.move[1] * 0.45 * dt, 0.2, 1); }
      if (s.ball) { const v = s.ball.body.linvel(), p = s.ball.body.translation(), slow = Math.hypot(v.x, v.y, v.z) < 0.35; s.still = slow ? s.still + dt : 0; if (s.still > 0.5 || G.time - s.at > 2.8 || p.y < fallY) { s.ball = null; s.rest = G.time; } }      // (it stays in the world where it lies; the sling is free again)
      else if (T === G.player && s.left <= 0 && G.left > 0 && rules.goal === 'clear' && G.time - (s.rest ?? s.at) > 3.5) G.lose('Out of throws');      // (a moment is given for what is still falling to fall)
    }

    // -- bots make up their minds
    const pp = G.player && !G.player.gone ? at(G.player) : null, inTurns = !!G.turns?.step(dt, inp); if (inTurns && inp.b && !was.b) G.turns.end();
    if (!inTurns) G.spar?.step(dt, inp); if (G.balance) { if (inp.a && !was.a) G.balance.close(); G.balance.step(dt); }
    if (!inTurns) for (const T of bots) {
      if (T.gone) continue; if (T.asleep || T.calm?.hears > 0) { T.intent = null; continue; } if (T.spar && G.spar.busy(T)) { T.cool -= dt; T.intent = null; continue; } if (G.balance?.broken(T)) { T.intent = null; continue; } const b = T.c.bot, p = at(T); T.cool -= dt; T.think -= dt; let want = null, fast = false;
      if (T.car || T.plane) { T.intent = b.mode === 'race' ? pilot(T, dt) : { move: [0, 0], a: !T.plane }; if (T.mind && T.car && b.mode === 'race' && !G.race) drivenBy(T); continue; }
      const F = b.foe === 'anyone' ? foeOf(T, b.sight) : G.player && !G.player.gone ? G.player : null, fp = F ? at(F) : null, fd = fp ? Math.hypot(fp[0] - p[0], fp[2] - p[2]) : Infinity, seen = !!fp && !(G.turns && b.damage > 0) && fd < b.sight && Math.abs(fp[1] - p[1]) < 3, gun = T.c.shoot || null;
      if ((b.mode === 'chase' || b.mode === 'guard') && seen) { want = G.balance?.place(T, F) || fp; fast = true; }
      else if (b.mode === 'patrol') { if (!T.goal || Math.hypot(T.goal[0] - p[0], T.goal[2] - p[2]) < 0.5) { T.leg = !T.leg; T.goal = T.leg ? [T.home[0] + Math.sin(T.yaw0) * b.range, 0, T.home[2] + Math.cos(T.yaw0) * b.range] : T.home; } want = T.goal; }
      else if (b.mode === 'guard') want = Math.hypot(T.home[0] - p[0], T.home[2] - p[2]) > 0.6 ? T.home : null;
      else { if (T.think <= 0) { T.think = 2 + rnd() * 3; const a = rnd() * 6.2832, r = rnd() * b.range; T.goal = rnd() < 0.3 ? null : [T.home[0] + Math.sin(a) * r, 0, T.home[2] + Math.cos(a) * r]; } want = T.goal && Math.hypot(T.goal[0] - p[0], T.goal[2] - p[2]) > 0.4 ? T.goal : null; }
      if (G.ring && Math.hypot(p[0] - G.ring.x, p[2] - G.ring.z) > G.ring.r - 4) { want = [G.ring.x, 0, G.ring.z]; fast = true; }      // the ring comes first: nobody stays outside it to fight
      let mx = 0, mz = 0;
      if (want) { const dx = want[0] - p[0], dz = want[2] - p[2], d = Math.hypot(dx, dz) || 1, mine = want === fp, stop = mine ? (gun ? gun.range * 0.6 : radius(T) + radius(F) + (T.c.fight ? 0.55 : T.spar && F.spar ? 0.75 : 0.25)) : 0.3;
        if (d > stop) { const k = (fast ? 1 : 0.45) / d; mx = dx * k; mz = dz * k; }
        else if (mine && gun) { const side = Math.sin(G.time * 0.8 + T.home[0] * 3.1) > 0 ? 1 : -1, back = d < 6 ? -0.5 : 0; mx = (-dz * side * 0.4 + dx * back) / d; mz = (dx * side * 0.4 + dz * back) / d; } }      // a shooter keeps its distance, and does not stand still to be shot
      // Round what stands in the way. A look ahead at chest height; if something solid is there that is not who it is going for
      // (nor another walker: a crowd does not go round itself), it turns to whichever side is clear and holds that for a moment.
      if (T.walker && (mx || mz) && !(T.c.walk && T.c.walk.lane === 'side')) {      // (one kept to a lane has nowhere to turn to)
        const sp = Math.hypot(mx, mz), dx = mx / sp, dz = mz / sp, body = T.walker.body && T.walker.body.body;
        const blocked = (x, z, len) => { const h = P.ray([p[0], p[1] + 0.55, p[2]], [x, 0, z], len, body, true); if (!h) return false; const O = thingOf(h.owner); return !(O && (O === F || O.walker)); };
        if (T.round && G.time < T.round.until) { mx = T.round.x * sp; mz = T.round.z * sp; }
        else if (G.time >= (T.lookAt || 0)) { T.lookAt = G.time + 0.12; T.round = null;
          if (blocked(dx, dz, 1.3)) { const first = T.side || (T.home[0] + T.home[2] > 0 ? 1 : -1);
            look: for (const a of [0.6, 1.1, 1.6, 2.2]) for (const sg of [first, -first]) { const c = Math.cos(a * sg), sn = Math.sin(a * sg), x = dx * c - dz * sn, z = dx * sn + dz * c;
              if (!blocked(x, z, 2.0)) { T.round = { x, z, until: G.time + 0.5 }; T.side = sg; mx = x * sp; mz = z * sp; break look; } } }
          else T.side = 0; }
      }
      T.intent = { move: [mx, -mz], a: false, b: false, camYaw: 0 }; const waits = !!G.balance && seen && !G.balance.may(T); if (T.poised && T.walker && !T.walker.mover) T.walker.face = waits && fd < 7 ? Math.atan2(fp[0] - p[0], fp[2] - p[2]) : null;
      if (gun && T.walker) T.walker.face = seen && fd < gun.range ? Math.atan2(fp[0] - p[0], fp[2] - p[2]) : null;
      if (gun && seen && fd < gun.range * 0.95 && G.time - T.shotAt >= gun.every && (!T.walker || Math.abs(angDiff(T.walker.face, T.walker.yaw)) < 0.4)) { const ey = p[1] + T.size[1] * 0.62, tx = fp[0] - p[0], ty = fp[1] + F.size[1] * 0.55 - ey, tz = fp[2] - p[2], tl = Math.hypot(tx, ty, tz) || 1, hit = P.ray([p[0], ey, p[2]], [tx / tl, ty / tl, tz / tl], tl, bodyOf(T), true);
        if (!hit || thingOf(hit.owner) === F) fire(T, fp[0], fp[1] + F.size[1] * 0.55, fp[2]); }                       // it fires when nothing stands between
      // One who fights: faces its foe with the guard up, picks a move for the distance, and sees a blow coming as well as its skill allows
      if (T.walker?.mover) { const W = T.walker, there = seen && !F.walker?.down, skill = T.c.fight.skill; W.wary = there && fd < 5; W.face = W.wary && W.st === 'free' ? Math.atan2(fp[0] - p[0], fp[2] - p[2]) : null;
        if (there && W.free()) { const Mv = F.walker?.mover, yaw = Math.atan2(fp[0] - p[0], fp[2] - p[2]);
          if (Mv && Mv.busy() && fd < 2.4 && T.saw !== Mv.count && Mv.due() < 0.38) { T.saw = Mv.count; if (rnd() < skill) { W.do(rnd() < 0.55 ? 'duck' : 'block', { aim: yaw, rate: 1.5 }); T.cool = Math.max(T.cool, 0.4); } }
          if (W.st === 'free' && T.cool <= 0 && b.damage > 0 && !waits && G.time - (G.lastBlow ?? -9) > 0.55) { const r = rnd(), far = fd - radius(T) - radius(F), move = far < 0.75 ? (r < 0.4 ? 'hook' : r < 0.7 ? 'overhand' : r < 0.92 ? 'crescent' : 'spin') : far < 2.1 && far > 1.2 && r < 0.5 ? 'flying' : null;
            if (move) { W.do(move, { aim: yaw }); T.cool = b.every * (0.7 + 0.6 * rnd()); G.lastBlow = G.time; G.balance?.took(T); if (rnd() < skill && COMBO.includes(move)) W.more = true; } } }
        continue; }
      if (T.spar && F?.spar) { if (seen && b.damage > 0 && T.cool <= 0 && !waits && fd < G.spar.reach(T, F) && !F.walker?.down && G.spar.begin(T, F)) { T.cool = b.every * (0.8 + 0.4 * rnd()); G.balance?.took(T); } continue; }      // (one whose blows are seen coming)
      if (seen && b.damage > 0 && T.cool <= 0 && !waits && fd < radius(T) + radius(F) + 0.75) { G.balance?.took(T);      // close enough to land a blow
        T.cool = b.every; if (T.walker) { T.walker.st = 'attack'; T.walker.t = 0; T.walker.dur = 0.4; T.walker.combo = 0; T.walker.hitDone = true; }
        if (G.hurt(F, b.damage, T) && F.walker && !F.gone) { const dx = fp[0] - p[0], dz = fp[2] - p[2], d = Math.hypot(dx, dz) || 1; F.walker.knock(dx / d * 5, 3, dz / d * 5, 0.3); }
      }
    }

    // -- those who can be rung or talked to rest; and the people who live here, about their day
    const stepped = !!G.spar && inp.b && !was.b && !inTurns && G.spar.aside(inp); if (G.player?.c.bell && inp.b && !was.b && !stepped && !inTurns && !G.player.gone && !G.player.mount) calm.ring(G.player); if (calm.any) calm.step(dt); G.folk?.step(dt); G.echo?.step(dt);
    // -- the player who shoots: while the button is held, at whoever is nearest ahead, or straight ahead. And who builds: a wall, at the press.
    const me = G.player && !G.player.gone ? G.player : null;
    if (me && me.c.shoot && me.walker && !G.turns) { const sh = me.c.shoot, W = me.walker, p = at(me);      // held: it turns to whoever is nearest ahead and keeps facing them, whichever way it walks
      if (!inp.a) { me.mark = null; W.face = null; }
      else { if (me.mark && (me.mark.gone || me.mark.hp <= 0 || Math.hypot(at(me.mark)[0] - p[0], at(me.mark)[2] - p[2]) > sh.range * 1.15)) me.mark = null; if (!me.mark) me.mark = foeOf(me, sh.range, sh.aim, true) || foeOf(me, sh.range * 0.5, null, true);
        const f = me.mark; if (f) { const q = at(f); W.face = Math.atan2(q[0] - p[0], q[2] - p[2]); if (Math.abs(angDiff(W.face, W.yaw)) < 0.35) fire(me, q[0], q[1] + f.size[1] * 0.55, q[2]); } else { W.face = null; fire(me, p[0] + Math.sin(W.yaw) * 10, p[1] + me.size[1] * 0.62, p[2] + Math.cos(W.yaw) * 10); } } }
    if (me && !inTurns && me.c.build && inp.b && !was.b && me.walls > 0 && host.raise) { const c = me.c.build, yaw = me.walker ? me.walker.yaw : 0, p = at(me), x = p[0] + Math.sin(yaw) * 1.7, z = p[2] + Math.cos(yaw) * 1.7, floor = P.ray([x, p[1] + 1.2, z], [0, -1, 0], 5, bodyOf(me), true);      // it stands on whatever is under the spot: the ground, a slab, a container top; over nothing, it is not raised
      if (floor) { host.raise({ pos: [x, floor.point[1], z], yaw, size: [c.width, c.height, 0.22] }); me.walls--; fx('build', me, { left: me.walls, pos: [x, floor.point[1], z] }); } }
    // -- two who fight keep at arm's length: closer than that and both are eased apart (or a kick would pass through whoever it is meant for)
    for (let i = 0; i < walkers.length; i++) { const A = walkers[i]; if (A.gone || !A.walker.mover || A.walker.down) continue;
      for (let j = i + 1; j < walkers.length; j++) { const B = walkers[j]; if (B.gone || !B.walker.mover || B.walker.down) continue; const a = A.walker, b = B.walker, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), want = 0.55 * (A.size[1] + B.size[1]) / 2 + 0.05; if (d >= want || d < 1e-4) continue;
        const v = Math.min(2.6, (want - d) * 9) / 2, x = dx / d * v, z = dz / d * v; a.shove = [(a.shove?.[0] || 0) - x, (a.shove?.[1] || 0) - z]; b.shove = [(b.shove?.[0] || 0) + x, (b.shove?.[1] || 0) + z]; } }
    // -- everyone who walks or rolls goes where they mean to (whoever is on an animal goes where it does)
    G.riding?.step(dt, inTurns ? null : inp, was); G.surf?.step(dt, inp); G.slope?.step(dt, inp); G.air?.step(dt, inp); G.deep?.step(dt, inp); if (G.inside) { if (inp.b && !was.b && !inTurns) G.inside.right(); G.inside.step(inTurns ? null : inp); }
    for (const T of walkers) {
      if (T.gone || T.mount || T.inside || T.adrift || T.rests || T.surf || T.slope || T.wing || T.swim) continue; const W = T.walker, i = T === G.player && !inTurns ? inp : T.intent || { move: [0, 0], a: false, b: false, camYaw: 0 };
      const under = P.ray([W.x, W.y + 0.3, W.z], [0, -1, 0], 0.55, W.body.body, true), on = under && thingOf(under.owner); if (on && on.delta) W.carry = { d: on.delta, top: under.point[1] };      // what it stands on carries it
      if (T === G.player && W.mover && !inTurns) { const p = at(T); W.wary = bots.some((O) => !O.gone && !O.asleep && O.c.health && Math.hypot(at(O)[0] - p[0], at(O)[2] - p[2]) < 5); if (inp.b && !was.b && !T.c.build && !G.turns && (W.free() || (W.st === 'move' && W.mover.ripe()))) W.do('duck', { rate: 1.35 }); }
      W.step(dt, i.move, i.camYaw || 0, T === G.player && !T.c.shoot && !G.turns ? i.a && !(G.talked != null && G.time - G.talked < 0.4) : false, (T === G.player && T.c.build) || W.mover ? false : i.b);
    }
    for (const T of cars) {
      if (T.gone) continue; const i = T === G.player ? inp : T.intent || { move: [0, 0], a: true };
      if (T === G.player && minds.length && racers.includes(T) && T.car.speed > 2) { const eye = eyeOf(T, pEye); if (eye) for (const M of minds) if (!M.gone && M.c.mind.learns === 'player') M.mind.watch(eye, i.move[0], i.move[1]); }      // whoever learns from the player sees what the player does (going forwards, braking too: backing out of a wall is not a lesson)
      if (!T.car.boat && cars.length > 1) sheltered(T, dt);
      if (G.race?.holds(T)) { T.car.step(dt, 0, i.move[0], true); T.car.revs = Math.max(T.car.revs, Math.max(0, i.move[1]) * 0.55); continue; }      // (on the grid, with the brake on: the engine may be heard)
      T.car.step(dt, i.move[1], i.move[0], !!i.a);
      if (T === G.player && inp.b && !was.b) rescue(T);
      // does it need helping back? It lies on its side, or has been asked to go for a while and does not
      if (T === G.player && !T.car.boat) { T.asked = Math.abs(i.move[1]) > 0.5 && Math.abs(T.car.speed) < 0.7 && G.time > 2 ? (T.asked || 0) + dt : Math.max(0, (T.asked || 0) - dt * 3); T.needs = T.asked > 1.6 || T.car.up < 0.45; }
    }
    G.inside?.carry();
    for (const T of planes) {
      if (T.gone) continue; const i = T === G.player ? inp : T.intent || { move: [0, 0] }, k = T.c.fly.invert ? -1 : 1;
      T.plane.step(dt, i.move[0], i.move[1] * k, !!i.a, !!i.b);
      const p = at(T), floor = host.terrain ? Math.max(host.terrain.heightAt(p[0], p[2]), levelAt(host.terrain, p[0], p[2]) ?? -1e9) : 0;
      if (G.time > 0.5 && (T.plane.crashed || p[1] < floor + 0.15)) {      // it flew into something
        fx('crash', T);
        if (T === G.player) fell(T); else { const c = racers.includes(T) && T.gate > 0 ? gateAt(T.gate - 1) : T.e.pos, to = racers.includes(T) ? gateAt(T.gate) : null; T.plane.place(c[0], c[1], c[2], to ? Math.atan2(to[0] - c[0], to[2] - c[2]) : T.plane.yaw); }
      }
    }
    for (const T of rollers) {
      if (T.gone) continue; const r = T.c.roll, i = T === G.player ? inp : T.intent || { move: [0, 0], camYaw: 0 }, m = T.body.mass(), v = T.body.linvel();
      const cy = Math.cos(i.camYaw || 0), sy = Math.sin(i.camYaw || 0), wx = cy * i.move[0] - sy * i.move[1], wz = -sy * i.move[0] - cy * i.move[1], mag = Math.hypot(wx, wz);
      if (mag > 0.02) { const along = (v.x * wx + v.z * wz) / mag; if (along < r.top) T.body.applyImpulse({ x: wx * r.push * m * dt, y: 0, z: wz * r.push * m * dt }, true); }
      if (i.b && !was.b && r.jump > 0 && T === G.player) { const p = at(T), hit = P.ray([p[0], p[1] + T.size[1] / 2, p[2]], [0, -1, 0], T.size[1] / 2 + 0.12, T.body, true); if (hit) { T.body.applyImpulse({ x: 0, y: m * r.jump, z: 0 }, true); fx('jump', T); } }
    }
    for (const T of healths) if (T.safe > 0) T.safe -= dt;

    // -- who met what
    const reachOf = (T, p) => { const q = at(T); return Math.hypot(q[0] - p[0], q[1] + T.size[1] / 2 - p[1], q[2] - p[2]); };
    // (nothing is taken through a wall: what stands more than a hand's length before the thing, seen from the player's eyes, is in the way)
    const walled = (T, p) => { const q = at(T), v = [q[0] - p[0], q[1] + T.size[1] / 2 - (p[1] + 0.5), q[2] - p[2]], l = Math.hypot(v[0], v[1], v[2]); if (l < 0.5) return false; const hit = host.P.ray([p[0], p[1] + 0.5, p[2]], v.map((n) => n / l), l - 0.35, bodyOf(G.player), true); return !!hit && thingOf(hit.owner) !== T && !thingOf(hit.owner)?.c?.pickup; };
    if (pp) {
      const c = [pp[0], pp[1] + G.player.size[1] / 2, pp[2]];
      for (const T of pickups) {
        if (T.gone) { if (T.why === 'picked' && T.back > 0 && (T.back -= dt) <= 0) { T.gone = false; T.why = null; host.show(T, true); } continue; }
        const k = T.c.pickup; if (reachOf(T, c) > k.reach + radius(G.player) || walled(T, c)) continue;
        if (!k.keep && k.give === 'health' && k.then === 'nothing' && G.player.maxHp && G.player.hp >= G.player.maxHp && !(quest && quest[G.step]?.need === 'take' && lower(quest[G.step].name) === lower(T.e.name))) continue;      // (nobody unhurt uses up what heals: it is still there when it is needed)
        if (!k.keep) gives(k, T); if (T.e.kind === 'item:pearl') G.deep?.pearl(G.player);
        fx('pickup', T, { give: k.keep ? 'nothing' : k.give, n: k.amount, ...(k.keep ? { kept: String(T.e.name || 'Thing').trim() } : {}) }); take(T, 'picked'); T.back = k.respawn;
        const nm = lower(T.e.name || (k.keep ? 'Thing' : '')); if (nm) { G.taken.add(nm); if (wanted.has(nm) || k.keep) { const h = carried.get(nm) || { name: String(T.e.name || 'Thing').trim(), n: 0 }; h.n++; carried.set(nm, h); } }      // what a trigger needs is carried: a key
        if (!k.keep && DOES.includes(k.then)) setOff(k.then, k.thing, T);
      }
    }
    for (const T of triggers) {
      if (T.gone || (T.fired && T.c.trigger.once)) continue; const t = T.c.trigger, q = at(T), mid = [q[0], q[1] + T.size[1] / 2, q[2]];
      const near = (O) => { const p = at(O); return Math.hypot(p[0] - mid[0], p[1] + O.size[1] / 2 - mid[1], p[2] - mid[2]) < t.reach + radius(O) * 0.5; };
      const who = t.who === 'player' ? (G.player && !G.player.gone ? [G.player] : []) : [...things.values()].filter((O) => O !== T && !O.gone && (O.walker || O.steed || (O.body && O.body.isDynamic())));
      for (const O of who) {
        const inside = near(O), wasIn = T.inside.has(O.id); if (inside === wasIn) continue; if (!inside) { T.inside.delete(O.id); continue; }
        T.inside.add(O.id);
        if (lower(t.needs)) {                                     // it wants something the player must be carrying, and uses it up: a key
          if (O !== G.player) continue; const h = carried.get(lower(t.needs));
          if (!h || h.n < 1) { G.say(String(t.locked || '').trim() || `You need the ${String(t.needs).trim()}.`, 3.5, 'locked'); fx('locked', T, { needs: String(t.needs).trim() }); continue; }
          h.n--; fx('used', T, { thing: h.name });
        }
        T.fired = true; fx('trigger', T, { action: t.action, by: O.id });
        if (t.action === 'win') G.win(t.text || 'You made it'); else if (t.action === 'lose') G.lose(t.text || ''); else if (t.action === 'score') G.add(t.amount, T); else if (t.action === 'say') G.say(t.text);
        else if (DOES.includes(t.action)) { setOff(t.action, t.thing, T); if (t.text) G.say(t.text, 3.5); }
        else if (t.action === 'hurt') G.hurt(O, t.amount, T);
        else if (t.action === 'teleport') { if (O.walker) O.walker.place(t.to[0], t.to[1], t.to[2]); else O.body?.setTranslation({ x: t.to[0], y: t.to[1], z: t.to[2] }, true); }
        else if (t.action === 'checkpoint' && O === G.player && !racers.includes(O)) {      // (in a race the gates themselves are where a racer comes back to: see below)
          G.checkpoint = { pos: [q[0], q[1], q[2]], yaw: O.walker ? O.walker.yaw : O.car ? O.car.yaw() : 0 }; if (t.text) G.say(t.text, 2.5, 'checkpoint');
        }
        if (t.once) break;
      }
    }
    if (G.race) G.race.step(dt);
    // -- the race: each racer takes the gates in order; the last gate of the last lap is the finish
    for (const T of racers) {
      if (T.gone || T.done != null || !checks.length) continue; const g = gateAt(T.gate), p = at(T), C = checks[T.gate];
      if (Math.hypot(g[0] - p[0], g[1] - p[1] - T.size[1] / 2, g[2] - p[2]) > C.c.trigger.reach + radius(T) * 0.5) continue;
      if (T === G.player && G.began == null && T.gate === 0) G.began = G.time; T.gate++; fx('gate', T, { n: T.gate, of: checks.length });
      if (T === G.player) { const to = gateAt(T.gate % checks.length); G.checkpoint = { pos: [g[0], T.plane ? g[1] - T.size[1] / 2 : at(C)[1], g[2]], yaw: to ? Math.atan2(to[0] - g[0], to[2] - g[2]) : 0 }; }      // whoever crashes or leaves the road starts again from the last gate, pointing at the next
      if (T.gate >= checks.length) { T.gate = 0; T.lap++; { const from = T.lapFrom ?? (T === G.player ? G.began && rules.clock === 'at the first gate' ? G.began : 0 : 0); T.lapLast = G.time - from; T.lapBest = Math.min(T.lapBest ?? Infinity, T.lapLast); T.lapFrom = G.time; } fx('lap', T, { lap: T.lap, time: +G.time.toFixed(2), took: +T.lapLast.toFixed(2), best: T.lapBest === T.lapLast && T.lap > 1 }); if (T.lap >= G.target) { T.done = G.time; const nth = racers.filter((O) => O.done != null).length; fx('finish', T, { place: nth, time: +G.time.toFixed(2) });
        if (T === G.player) { const word = ['1st', '2nd', '3rd'][nth - 1] || nth + 'th'; if (nth === 1) G.win(racers.length > 1 ? `First of ${racers.length}, in ${spent().toFixed(1)} s` : `Finished in ${spent().toFixed(1)} s`); else G.lose(`Finished ${word} of ${racers.length}`); } } }
    }
    for (const T of hazards) {
      if (T.gone) continue; const h = T.c.hazard, q = at(T);
      for (const O of healths) {
        if (O === T || O.gone || O.safe > 0) continue; const p = at(O), dx = p[0] - q[0], dz = p[2] - q[2], d = Math.hypot(dx, dz);
        const hit = h.reach > 0 ? Math.hypot(dx, p[1] + O.size[1] / 2 - q[1] - T.size[1] / 2, dz) < h.reach + radius(O) * 0.5 : d < (radius(T) + radius(O)) * 0.92 && p[1] < q[1] + T.size[1] + 0.15 && p[1] + O.size[1] > q[1] - 0.15;
        if (!hit) continue;
        if (G.hurt(O, h.damage, T) && h.knock > 0) { const k = h.knock / (d || 1); if (O.walker) O.walker.knock(dx * k, h.knock * 0.6, dz * k, 0.3); else if (O.body?.isDynamic()) { const m = O.body.mass(); O.body.applyImpulse({ x: dx * k * m, y: h.knock * 0.5 * m, z: dz * k * m }, true); } }
      }
    }
    // -- hard knocks: a sudden change of speed is a blow, and a blow hard enough hurts
    for (const T of healths) {
      if (T.gone || !T.pv) continue; const v = T.body.linvel(), J = T.body.mass() * Math.hypot(v.x - T.pv[0], v.y - T.pv[1], v.z - T.pv[2]); T.pv[0] = v.x; T.pv[1] = v.y; T.pv[2] = v.z;
      if (G.time > 0.25 && J >= T.c.health.breakAt) { T.safe = 0; G.hurt(T, Math.min(50, Math.floor(J / T.c.health.breakAt)), null); }
    }
    // -- whatever leaves the world
    for (const T of things.values()) {
      if (T.gone || T.surf || T.slope || T.wing || T.swim || !(T.walker || (T.body && T.body.isDynamic()))) continue; const p = at(T);
      if (T.car && T !== G.player && racers.includes(T) && p[1] < fallY) { const c = T.gate > 0 ? at(checks[T.gate - 1]) : T.start, to = gateAt(T.gate); T.car.place(c[0], c[1], c[2], to ? Math.atan2(to[0] - c[0], to[2] - c[2]) : T.yaw0); continue; }      // a racing bot that leaves the road is put back on it
      if (T === G.player) { if (p[1] < fallY || (sea != null && !(T.c.swim && G.deep) && p[1] < sea - 1.1 - (T.car?.boat ? 2 + G.water.waves.crest : 0))) fell(T, false, true); continue; } if (p[1] > -14) continue;      // off the world, or out of their depth
      if (T.hp != null) { T.safe = 0; G.hurt(T, T.hp, null); } else if (p[1] < -40) take(T, 'fell');
    }
    // -- the rules
    // -- bolts fly, and are spent on the first thing they meet
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i], sp = Math.hypot(b.vel[0], b.vel[1], b.vel[2]) || 1, d = [b.vel[0] / sp, b.vel[1] / sp, b.vel[2] / sp], f = b.fate; if (f && G.turns.flies(b, dt)) { bolts.splice(i, 1); continue; }
      const hit = f && f.lands ? null : P.ray(b.pos, d, sp * dt, bodyOf(b.by), true, !f);      // (one shot in a turn was settled as it was sent: it passes whoever it misses, and is stopped by whatever hides them)
      if (hit) { const O = thingOf(hit.owner); if (O && O !== b.by) host.fx?.('struck', O, { by: b.by, at: hit.point }); if (O && O !== b.by && O.hp != null) { if (G.hurt(O, b.damage, b.by) && O.walker && !O.gone) O.walker.knock(d[0] * 2.5, 1.2, d[2] * 2.5, 0.15); } else if (O && O.body && O.body.isDynamic()) O.body.applyImpulse({ x: d[0] * 1.5, y: 0.3, z: d[2] * 1.5 }, true); fx('thud', null, { pos: hit.point }); bolts.splice(i, 1); continue; }
      b.pos[0] += b.vel[0] * dt; b.pos[1] += b.vel[1] * dt; b.pos[2] += b.vel[2] * dt; b.left -= dt; if (b.left <= 0) bolts.splice(i, 1); }
    // -- the ring closes, and bites whoever is outside it once a second
    if (G.ring) { const z = zone.c.zone; ringNow();
      ringTick += dt; if (ringTick >= 1) { ringTick -= 1; if (z.hurt > 0) for (const T of healths) { if (T.gone || !T.walker) continue; const p = at(T); if (Math.hypot(p[0] - G.ring.x, p[2] - G.ring.z) > G.ring.r) { T.safe = 0; G.hurt(T, z.hurt, null); } } } }
    // -- a settlement lives a little: people eat, work, come and go
    if (G.town) for (const e of G.town.step(dt)) { if (e.type === 'won') G.win('The valley has its town'); else { fx(e.type, null, e); if (e.type === 'stage' && G.town.state().next) G.say(`${e.name}. ${G.town.state().next.text}.`, 6); } }
    const limit = rules.time > 0 ? rules.time + (G.bonus || 0) : 0;
    if (rules.goal === 'collect' && G.target > 0 && G.score >= G.target) G.win('All collected');
    if (quest) {
      const s = quest[G.step]; let done = !s;
      if (s && s.need === 'talk') done = !!G.spoke && named(s.name).includes(G.spoke);
      else if (s && s.need === 'take') done = G.taken.has(lower(s.name));
      else if (s && s.need === 'reach') done = !!pp && named(s.name).some((T) => { if (T.c.trigger) return T.fired; if (T.gone) return false; const q = at(T);      // (a thing with a Trigger is reached when the trigger has gone off: a plate stepped on, a gate unlocked)
        return Math.hypot(q[0] - pp[0], q[2] - pp[2]) < radius(T) + radius(G.player) + 1.2 && Math.abs(q[1] - pp[1]) < Math.max(3, T.size[1]); });
      else if (s && s.need === 'collect') done = G.score >= s.n;
      else if (s && s.need === 'clear') done = s.name ? foesOf(s).every((T) => T.gone && (T.why === 'defeated' || T.why === 'calmed')) : s.n ? G.defeated >= s.n : G.left <= 0;
      else if (s && s.need === 'build') done = named(s.name).some((T) => !!T.raised);
      else if (s && s.need === 'wait') done = G.time - G.stepAt >= s.n;
      else if (s && s.need === 'surf') done = !!G.surf && G.surf.feat(s.what, s.n, G.stepAt || 0);
      G.spoke = null;                                             // (only a word had while the step was the one to do counts)
      if (done && s) { G.step++; G.stepAt = G.time; fx('step', null, { n: G.step, of: quest.length, text: s.text }); if (G.step >= quest.length) G.win((rules.title ? 'The quest is done' : 'Quest complete') + (quest.some((q) => q.need === 'surf') ? G.surf?.tale(G.player) || '' : '')); }
      else if (!quest.length) G.win('Quest complete');
    }
    if (limit && G.time >= limit) { if (rules.goal === 'survive') G.win('You lasted'); else if (rules.goal === 'heat' || rules.goal === 'session') { if (!G.surf?.busy()) { G.surf?.settle(); G.slope?.settle(); const n = G.score.toLocaleString('en'), need = G.target ? G.target.toLocaleString('en') : '', won = G.score >= G.target, what = rules.goal === 'heat' ? `${n} from your best two waves` : `${n} points`, said = `${what}${!need ? '' : won ? `, and it took ${need}` : rules.goal === 'heat' ? `, of the ${need} it takes` : ` of the ${need} it takes`}${G.surf?.tale(G.player) || ''}`; if (won) G.win(said); else G.lose(said); } } else G.lose('Out of time'); }
    was = { a: !!hands.a, b: !!hands.b };
  };

  // what a screen should show
  // The beat. Where music with a beat is heard, its own clock (host.clock: the loudspeaker's); where nothing is heard (a check, a game played without a page), one counted from the game's own
  // time at the tempo the world's music has. { bpm, perBar, beat: counted from the start, bar, at: 0..1 through the bar }, or null where the world has no music to be on the beat of.
  { const snd = host.doc.settings.sound || {}, score = snd.music === 'score' ? host.doc.score : null, bpm = score ? score.bpm : (STYLES[snd.music] || (snd.music === 'score' ? STYLES.calm : null))?.bpm || 0, per = score ? beatsInBar(score) : 4;
    G.beat = () => { const c = host.clock?.(); if (c) return c; if (!bpm || snd.track) return null; const beat = G.time * bpm / 60, bars = beat / per; return { bpm, perBar: per, beat, bar: Math.floor(bars), at: bars - Math.floor(bars), counted: true }; }; }
  G.quest = quest; G.terrain = host.terrain || null;      // (for whoever plays it without eyes: tools/playtest.mjs)
  // how far the player still has to go, when what they were last told is to reach something: metres over the ground to the nearest thing of that name
  G.lead = () => leadOf({ step: quest && quest[G.step], list, player: G.player, defeated: G.defeated });      // (or, where that still waits to be brought, to whatever brings it: lead.js)
  // how far it is to what the step in hand needs: who is to be spoken with, where to go, the nearest thing still to gather or defeat
  const wayNow = () => { const s = quest && quest[G.step], P1 = G.player; if (!s || !P1 || P1.gone) return null; const p = at(P1); let best = Infinity;
    const pool = s.need === 'reach' || s.need === 'talk' || s.need === 'take' ? named(s.name) : s.need === 'clear' ? (s.name ? foesOf(s) : healths.filter((T) => T.c.health.counts && T !== P1)) : s.need === 'collect' ? pickups.filter((T) => T.c.pickup.give === 'score') : s.need === 'build' ? list.filter((T) => T.c.yard) : [];
    const W = G.folk?.ways, reached = W?.ready && pool.length > 1 ? pool.filter((T) => !T.gone && W.same(p[0], p[2], at(T)[0], at(T)[2])) : [];      // (of several, one that can be walked to, where that is known)
    for (const T of reached.length ? reached : pool) { if (T.gone) continue; const q = at(T); best = Math.min(best, Math.hypot(q[0] - p[0], q[2] - p[2])); } if (!isFinite(best)) for (const T of G.lead()) { const q = at(T); best = Math.min(best, Math.hypot(q[0] - p[0], q[2] - p[2])); } return isFinite(best) ? best : null; };
  G.mark = () => (G.player && G.player.mark && !G.player.mark.gone ? G.player.mark : null);      // whoever the player is aiming at, for a mark to be drawn over
  const turnButtons = () => { const s = G.turns.state(), a = s && s.acts.find((o) => o.on); return { a: a && a.can ? a.label : null, b: s && s.ready ? 'End turn' : null }; };
  G.hud = () => {
    const P1 = G.player, limit = rules.time > 0 ? rules.time + (G.bonus || 0) : 0;
    // (over: when to say so. A fight is let finish: whoever took the last blow goes down first.)
    return { status: G.status, over: G.status !== 'playing' && (!G.player?.walker?.mover || G.after > 1.7), reason: G.reason, goal: rules.goal || 'none', title: rules.title || '', brief: rules.brief || '', score: G.score, target: rules.goal === 'collect' ? G.target : 0, time: rules.goal === 'race' ? spent() : G.time, left: limit ? Math.max(0, limit - G.time) : null,
      lives: (rules.lives | 0) > 0 ? G.lives : null, hp: P1 && P1.maxHp ? Math.max(0, P1.hp) : null, maxHp: P1 && P1.maxHp ? P1.maxHp : null, remaining: rules.goal === 'clear' ? G.left : null,
      lap: rules.goal === 'race' && P1 && racers.includes(P1) ? G.race ? [Math.min(P1.lap + 1, G.target), G.target, 0, 0] : [Math.min(P1.lap + 1, G.target), G.target, P1.gate, checks.length] : null, race: G.race?.view() || null, place: rules.goal === 'race' ? G.place() : null, laps: G.race ? null : rules.goal === 'race' && P1 && racers.includes(P1) && G.target > 1 ? { now: P1.done != null ? P1.lapLast : G.time - (P1.lapFrom ?? (rules.clock === 'at the first gate' ? G.began ?? G.time : 0)), last: P1.lapLast ?? null, best: P1.lapBest ?? null } : null, wheel: P1?.car && !P1.car.boat ? { gears: P1.car.gears, hand: P1.car.hand, gear: P1.car.gear, revs: P1.car.revs, slide: P1.car.slide, on: P1.car.wheels.find((w) => w.contact)?.on.kind || null, needs: !!P1.needs } : null, speed: P1 && P1.car ? Math.abs(P1.car.speed) * 3.6 : P1 && P1.plane ? P1.plane.speed * 3.6 : null, alt: P1 && P1.plane ? at(P1)[1] - (host.terrain ? Math.max(host.terrain.heightAt(at(P1)[0], at(P1)[2]), host.terrain.water ?? -1e9) : 0) : null,
      // the rules that have a label: how long a timer still has, how far a counter has got ([{ label, text }], or null)
      rules: (() => { const l = [];
        for (const T of timers) { const k = T.c.timer, s = T.timer, name = String(k.label || '').trim(); if (!name || T.gone || !s.on || s.done) continue; const left = Math.max(0, Math.ceil(k.after + s.n * k.every - s.t)); l.push({ label: name, text: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }); }
        for (const T of counters) { const k = T.c.counter, name = String(k.label || '').trim(); if (!name || T.gone || T.tally.done) continue; l.push({ label: name, text: `${T.tally.n} of ${k.count | 0}` }); }
        return l.length ? l : null; })(),
      throws: P1 && P1.sling ? P1.sling.left : null, walls: P1 && P1.c.build ? P1.walls : null, has: (() => { const l = [...carried.values()].filter((v) => v.n > 0).map((v) => (v.n > 1 ? `${v.name} \u00d7${v.n}` : v.name)); return l.length ? l : null; })(),
      bag: G.bag(),
      ring: G.ring ? { r: G.ring.r, in: G.ring.in, closing: G.ring.closing, out: !!(P1 && !P1.gone && Math.hypot(at(P1)[0] - G.ring.x, at(P1)[2] - G.ring.z) > G.ring.r) } : null,
      town: G.town ? G.town.state() : null, menu: G.town ? buildMenu(G.town) : null, mind: minds.length ? { name: minds[0].e.name, trust: minds[0].mind.trust, lessons: minds[0].mind.lessons } : null,
      quest: quest && quest.length ? { n: Math.min(G.step + 1, quest.length), of: quest.length, text: quest[G.step] ? quest[G.step].text : '' } : null, way: wayNow(), say: G.said ? G.said.text : null, high: !!P1?.surf, aside: G.said?.aside || null, talk: (() => { const T = partner(); return T ? { id: T.id, name: T.e.name || 'them', waiting: !!G.asking, turn: G.turn, left: VOICE.asks - G.asks } : null; })(), jump: !!(P1 && ((P1.walker && P1.walker.jump > 0) || (P1.c.roll && P1.c.roll.jump > 0))), armed: !!(P1 && P1.walker && P1.walker.armed), act: talks.length > 0,
      turns: G.turns ? G.turns.state() : null,      // a fight that is being played in turns (turns.js)
      foe: G.turns?.on ? null : foeNow() || G.spar?.foe() || null,      // whoever stands before the player in a fight, and how much is left of them
      // what the two buttons do just now, for whoever draws them
      buttons: G.turns?.on ? turnButtons() : G.turns ? { a: (() => { const T = beside(); return T ? (T === partner() && !G.asking ? 'Answer' : 'Talk') : talks.length ? 'Talk' : null; })(), b: P1?.walker?.jump > 0 ? 'Jump' : null } : { a: P1 && P1.c.shoot ? 'Shoot' : P1 && P1.sling ? (P1.sling.ball ? (P1.c.sling.burst > 0 && !P1.sling.burst ? 'Burst' : null) : P1.sling.left > 0 ? 'Throw' : null) : P1 && P1.car ? (P1.car.boat ? 'Slow' : 'Brake') : P1 && P1.plane ? 'Boost' : (() => { const T = beside(); return T ? (T === partner() && !G.asking ? 'Answer' : 'Talk') : null; })() || (P1 && P1.walker && ((P1.walker.armed && blows) || P1.walker.mover) ? 'Strike' : P1 && P1.walker?.limp?.o.dive && P1.walker.limp.able() ? 'Dive' : talks.length ? 'Talk' : null), b: P1 && P1.c.build ? (P1.walls > 0 ? 'Wall' : null) : P1 && P1.car ? 'Reset' : P1 && P1.plane ? 'Slow' : P1?.walker?.mover ? 'Duck' : calm.can(P1) ? 'Ring' : P1 && ((P1.walker && P1.walker.jump > 0) || (P1.c.roll && P1.c.roll.jump > 0)) ? 'Jump' : null } };
  };
  // where the camera should look: the player, or nothing
  G.focus = () => { const T = G.turns?.focus() || G.player; if (!T || T.gone) return null; if (T.walker) return { walker: T.walker };
    if (T.sling) { const s = T.sling, o = mouth(T); if (s.ball) { const b = s.ball.body.translation(), v = s.ball.body.linvel(); return { pos: [b.x, b.y, b.z], vel: [v.x * 0.15, v.y * 0.15, v.z * 0.15], h: 0.6, yaw: s.yaw0 + s.turn, air: true }; } return { pos: o, vel: [0, 0, 0], h: 0.4, yaw: s.yaw0 + s.turn, air: false }; } const p = at(T), v = T.body.linvel(); return { pos: p, vel: [v.x, v.y, v.z], h: T.size[1], car: T.car && !T.car.boat ? T.car : null, yaw: T.car ? T.car.yaw() : T.plane ? T.plane.yaw : null, air: !!T.plane }; };
  // the gate the player is to take next, for whoever draws the way
  G.nextGate = () => (G.player && racers.includes(G.player) && G.player.done == null ? checks[G.player.gate] || null : null);
  // What moves with the music (the behaviour "beat"). pulseOf(T, clock) -> { now: 0..1, how much of its last pulse is left; fresh: it has just come }. A pulse is a beat, a bar's first beat, or a note of one part
  // of the score; it dies away in a fifth of a second. G.pulse(id) -> what a lamp's light is multiplied by just now (engine/scene.js asks, for the picture)
  const partTimes = new Map(), timesOf = (part) => { if (!partTimes.has(part)) { const sc = host.doc.settings.sound?.music === 'score' ? host.doc.score : null, i = sc ? partOf(sc, part) : -1, n = i >= 0 ? sc.parts[i].notes : [], ts = []; for (let k = 0; k + 3 < n.length; k += 4) ts.push(n[k] / Q); partTimes.set(part, { i, ts: [...new Set(ts)].sort((a, b) => a - b), loop: sc ? Math.max(1, sc.bars | 0) * beatsInBar(sc) : 0 }); } return partTimes.get(part); };
  const pulses = new WeakMap(), pulseOf = (T, c) => { const b = T.c.beat; let out = pulses.get(T); if (!out) pulses.set(T, out = { now: 0, fresh: false, n: -1 }); if (!c) { out.now = 0; out.fresh = false; return out; } const spb = 60 / (c.bpm || 120); let n, since;
    if (b.on === 'part') { const P = timesOf(b.part || ''); if (!P.ts.length || !P.loop) { out.now = 0; out.fresh = false; return out; } const here = ((c.beat % P.loop) + P.loop) % P.loop; let lo = 0, hi = P.ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (P.ts[m] <= here + 1e-6) lo = m + 1; else hi = m; } const k = lo - 1; n = Math.floor(c.beat / P.loop) * P.ts.length + k; since = k < 0 ? here + P.loop - P.ts[P.ts.length - 1] : here - P.ts[k]; }
    else { const per = b.on === 'bar' ? c.perBar || 4 : 1; n = Math.floor(c.beat / per + 1e-6); since = c.beat - n * per; }
    out.fresh = n !== out.n && out.n !== -1 && since * spb < 0.2; out.n = n; out.now = c.beat < 0 ? 0 : Math.exp(-Math.max(0, since) * spb / 0.2);
    if (b.on === 'part' && !G.layer(timesOf(b.part || '').i)) { out.now = 0; out.fresh = false; }      // (a part that is silent just now, a layer that has not come in, moves nothing: what is not heard is not seen)
    return out; };
  // parts of the music that come and go with the game (play/layers.js): one number for each part of the score, for the mixer (audio/gamesound.js) and for what moves with a part
  { const sc = host.doc.settings.sound?.music === 'score' ? host.doc.score : null, L = sc ? createLayers(G, sc, { limit: rules.time > 0 ? rules.time : 0 }) : null; G.layers = () => (L ? L.now() : null); G.layer = (i) => (L && i >= 0 ? L.of(i) : 1); }
  G.pulse = (id) => { const T = things.get(id); if (!T || !T.c.beat || T.c.beat.does !== 'glow' || G.status !== 'playing') return 1; return 1 + T.c.beat.much * pulseOf(T, G.beat()).now; };
  // (a song to tap along with: the two buttons are the two hands of whoever drums, and do nothing else while it lasts. play/taps.js)
  G.taps = rules.goal === 'song' ? createTaps(G, host, { ...(list.find((T) => T.c.taps)?.c.taps || {}), fx, delay: host.late?.() || 0 }) : null; if (G.taps) { const said = G.hud; G.hud = () => { const h = said(); h.taps = G.taps.hud(); h.buttons = { a: 'Low', b: 'High' }; return h; }; }      // (on a page its own two wide pads stand for the two buttons: studio/ui/tapshud.js)
  G.balance = createBalance(G, { bots, at, fx, radius, rules }); if (G.balance) { const said = G.hud; G.hud = () => { const h = said(); if (h.status === 'playing' && G.balance.target()) h.buttons = { ...h.buttons, a: 'Finish it' }; if (h.foe) Object.assign(h.foe, G.balance.show(h.foe.id)); return h; }; }      // (a foe out of balance can be finished: balance.js)
  G.spar = createSpar(G, { list, at, fx, rnd, radius }); if (G.spar) { const said = G.hud; G.hud = () => { const h = said(); if (h.status === 'playing' && G.spar.danger()) h.buttons = { ...h.buttons, b: 'Step aside' }; return h; }; }      // (fights with sticks, whose blows are seen coming)
  { const heard = fxHeard; G.folk = createLives(G, { list, host, at, fx, rnd, doc, P, named }); if (G.folk) heard.push((name, T, d) => G.folk.heard(name, T, d)); G.echo = createEcho(G, { at, fx, high: (x, z) => G.folk?.ways.high(x, z) ?? host.terrain?.heightAt(x, z) ?? 0 }); if (G.echo) heard.push((name, T, d) => G.echo.heard(name, T, d)); for (const T of alters) if (!T.c.alter.waits && !T.gone) G.alters.start(T); const hush = G.hush; G.hush = () => { hush(); G.folk?.hush(); }; createProgress(G, { list, carried, at, doc, host, fx, rules, racers }); if (G.ring) { const goOn = G.goOn; G.goOn = (S) => { const went = goOn(S); if (went) ringNow(); return went; }; } }      // (whoever lives here, what changes from the start; and where one is in it can be kept, and gone on from)
  if (list.some((T) => T.steed)) G.riding = createRiding(G, { list, at, fx, rnd, doc, P, thingOf, gateAt, checks, racers, fallY, talking: () => !!beside() });      // (last: it wraps the buttons, the hud and the focus)
  if (G.taps) G.keeper?.('song', { never: true, keep: () => null, back() {} });      // (a song is a minute or two long: it is not kept, and begins again. play/progress.js)
  if (sea0?.waves.breaks && list.some((T) => T.c.surf && T.walker)) G.surf = createSurfing(G, { list, at, fx, sea: sea0, terrain: host.terrain, rules, mine: host.mine || null, place: doc.meta?.name || doc.settings?.game?.title || '', teach: list.some((T) => T === G.player && T.c.surf?.teach) });      // (somebody who surfs, where waves break)
  if (watery(host.terrain) && list.some((T) => T.c.swim && T.walker)) G.deep = createSwimming(G, { list, at, fx, P, terrain: host.terrain, sea: sea0 || host.sea || null });      // (somebody who can swim, in a land with water: play/swim.js)
  if (list.some((T) => T.c.wing && T.walker)) G.air = createFlying(G, { list, at, fx, P, terrain: host.terrain, water: host.terrain?.water ?? null, wind: [0.5 * (doc.settings.look?.wind ?? 1), -2 * (doc.settings.look?.wind ?? 1)].map((v) => v * 0.7) });      // (somebody with a wing: play/air.js)
  if (list.some((T) => T.c.snowboard && T.walker)) G.slope = createSloping(G, { list, things, at, fx, P, terrain: host.terrain, rules });      // (somebody on a snowboard: play/slope.js)
  if (list.some((T) => T.c.enter && T.car)) G.inside = createEntering(G, { list, at, fx, P, host, talking: () => !!beside() });      // (a car or a boat that can be got into)
  if (list.some((T) => T.c.yard)) G.raising = createRaising(G, { list, host, at, fx, doc, P, named, setOff });      // (what the player may put up: outermost, so that what they have in hand is asked first)
  return G;
}
