// A settlement that grows: the rules of a small building game, with no screen and no physics in them. There are people, three
// things they need (food, wood, stone), and buildings that house them, employ them or store what they make. The player builds;
// the settlement does the rest, and passes through stages (hamlet, village, town) as it meets what each asks.
// game.js runs this when the world's goal is "grow"; this file can be run and tested alone.
//   const T = createSettlement({ stock: { food, wood, stone }, people, buildings: [{ kind, pos }], stages, about: [{ pos, name }] })      about: what else stands there and counts only for how near and how far
//   T.step(dt) -> [events]        T.canBuild(kind, pos) -> true | 'why not'        T.build(kind, pos) -> the building | 'why not'
//   T.state() -> { food, wood, stone, cap, people, homes, jobs, idle, stage, next: { text, done: [..] }, rates: { food, wood, stone } }
// Amounts are per second. A worker in a field feeds about five people.

// what each kind of building costs and does. homes: people it houses; jobs: people it employs; makes: per worker per second;
// lifts: every building that makes that thing makes this much more (once for each kind of lifter); holds: room in every store
export const WORKS = {
  'hamlet:house': { name: 'House', cost: { wood: 12 }, homes: 4, note: 'Room for four people.' },
  'hamlet:field': { name: 'Field', cost: { wood: 6 }, jobs: 2, makes: { food: 0.3 }, note: 'Two people grow food.' },
  'hamlet:workshop': { name: 'Woodshop', cost: { wood: 10 }, jobs: 2, makes: { wood: 0.22 }, note: 'Two people cut wood.' },
  'hamlet:mine': { name: 'Quarry', cost: { wood: 30 }, jobs: 3, makes: { stone: 0.16 }, note: 'Three people cut stone.' },
  'hamlet:store': { name: 'Storehouse', cost: { wood: 20 }, holds: 100, note: 'Room for a hundred more of everything.' },
  'hamlet:mill': { name: 'Mill', cost: { wood: 30, stone: 10 }, jobs: 2, lifts: { food: 0.5 }, note: 'Every field grows half as much again.' },
  'hamlet:kiln': { name: 'Kiln', cost: { wood: 24, stone: 12 }, jobs: 1, lifts: { stone: 0.5, wood: 0.25 }, note: 'Quarries and woodshops make more.' },
  'hamlet:market': { name: 'Market', cost: { wood: 40, stone: 24 }, jobs: 2, homes: 2, draws: 1, note: 'People come to live near a market: they arrive twice as fast.' },
  'hamlet:shrine': { name: 'Shrine', cost: { wood: 60, stone: 50 }, note: 'What makes a town of a village.' },
  'hamlet:teahouse': { name: 'Teahouse', cost: { wood: 30, stone: 6 }, jobs: 1, homes: 2, note: 'Somewhere to sit. Room for two.' },
};
export const GOODS = ['food', 'wood', 'stone'];
// the stages, in order: what the settlement is called, and what the next one asks
export const STAGES = [
  { name: 'Hamlet', ask: { people: 10 }, text: 'Reach ten people' },
  { name: 'Village', ask: { people: 18, has: 'hamlet:mill' }, text: 'Reach eighteen people and build a mill' },
  { name: 'Town', ask: { people: 28, has: 'hamlet:shrine' }, text: 'Reach twenty-eight people and build a shrine' },
  { name: 'Kawabe', ask: null, text: 'The valley has its town' },
];
const EATS = 0.06, BASE_ROOM = 60, REACH = 46, NEAR = 5;        // food a person eats a second; room with no store; how far from the rest one may build; how close two may stand

export function createSettlement(o = {}) {
  const stages = o.stages || STAGES, T = { buildings: [], people: Math.max(1, o.people | 0 || 4), stage: 0, time: 0, won: false }, has = { food: 30, wood: 40, stone: 0, ...(o.stock || {}) };
  let grow = 0, starve = 0, rates = { food: 0, wood: 0, stone: 0 }, sums = null;
  const tally = () => { let homes = 0, jobs = 0, stores = 0, draws = 0; const lift = { food: 0, wood: 0, stone: 0 }, lifters = new Set();
    for (const b of T.buildings) { const w = WORKS[b.kind]; if (!w) continue; homes += w.homes || 0; jobs += w.jobs || 0; if (w.holds) stores++; draws += w.draws || 0; if (w.lifts && !lifters.has(b.kind)) { lifters.add(b.kind); for (const g in w.lifts) lift[g] += w.lifts[g]; } }
    return (sums = { homes, jobs, cap: BASE_ROOM + 100 * stores, draws, lift }); };
  for (const b of o.buildings || []) if (WORKS[b.kind]) T.buildings.push({ kind: b.kind, pos: [b.pos[0], b.pos[1] || 0, b.pos[2]], id: b.id || null, ...(b.own ? { own: true } : {}) });      // (own: whoever asks sees for themselves that nothing stands in it)
  tally();
  const count = (kind) => T.buildings.filter((b) => b.kind === kind).length;
  const met = (ask) => !ask || (T.people >= (ask.people || 0) && (!ask.has || count(ask.has) > 0));
  T.count = count;
  // why a building cannot go there, or true. pos [x, y, z]. o.dry(x, z): is the ground there fit to build on (not water, not a cliff)
  T.canBuild = (kind, pos) => { const w = WORKS[kind]; if (!w) return 'That is not something a settlement builds'; if (T.won) return 'The town is finished';
    for (const g in w.cost) if (has[g] < w.cost[g]) return `Not enough ${g}: it costs ${w.cost[g]} and there is ${Math.floor(has[g])}`;
    if (!pos) return true; if (o.dry && !o.dry(pos[0], pos[2])) return 'Nothing can be built there'; let near = Infinity;
    for (const b of T.buildings) { const d = Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]); if (d < NEAR && !b.own) return 'Too close to the ' + (WORKS[b.kind]?.name || 'building').toLowerCase(); near = Math.min(near, d); }
    for (const b of o.about || []) near = Math.min(near, Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]));
    if (T.buildings.length && near > REACH) return 'Too far from the settlement'; return true; };
  T.build = (kind, pos, id = null) => { const ok = T.canBuild(kind, pos); if (ok !== true) return ok; const w = WORKS[kind]; for (const g in w.cost) has[g] -= w.cost[g]; const b = { kind, pos: [pos[0], pos[1] || 0, pos[2]], id }; T.buildings.push(b); tally(); return b; };
  // a second (or part of one) passes. Returns what happened: [{ type: 'arrive' | 'leave' | 'stage' | 'won', ... }]
  // who works where, and what that makes in a second, less what is eaten
  const work = () => { const s = sums, made = { food: 0, wood: 0, stone: 0 }; let idle = T.people; for (const b of T.buildings) { const w = WORKS[b.kind]; if (!w || !w.jobs) continue; const n = Math.min(w.jobs, idle); idle -= n; b.staff = n; if (w.makes) for (const g in w.makes) made[g] += w.makes[g] * n * (1 + s.lift[g]); } made.food -= T.people * EATS; return made; };
  T.step = (dt) => { const out = []; if (T.won || !(dt > 0)) return out; T.time += dt; const s = sums, made = rates = work(); for (const g of GOODS) has[g] = Math.max(0, Math.min(s.cap, has[g] + made[g] * dt));
    // people come while there is room and food to spare, and go when there is nothing to eat
    if (has.food <= 0 && made.food < 0) { starve += dt; grow = 0; if (starve >= 6 && T.people > 1) { starve = 0; T.people--; out.push({ type: 'leave', people: T.people }); } }
    else { starve = 0; if (T.people < s.homes && has.food >= 8 + T.people) { grow += dt * (1 + s.draws); if (grow >= 7) { grow = 0; T.people++; out.push({ type: 'arrive', people: T.people }); } } else grow = 0; }
    while (stages[T.stage].ask && met(stages[T.stage].ask)) { T.stage++; out.push({ type: 'stage', stage: T.stage, name: stages[T.stage].name }); if (!stages[T.stage].ask) { T.won = true; out.push({ type: 'won', name: stages[T.stage].name, time: T.time }); } }
    return out; };
  T.state = () => { const s = sums, st = stages[T.stage], ask = st.ask; return { food: has.food, wood: has.wood, stone: has.stone, cap: s.cap, people: T.people, homes: s.homes, jobs: s.jobs, idle: Math.max(0, T.people - s.jobs), stage: st.name, stageIndex: T.stage, won: T.won,
    next: ask ? { text: st.text, people: [T.people, ask.people || 0], has: ask.has ? [WORKS[ask.has].name, count(ask.has) > 0] : null } : null, rates: { ...rates }, buildings: T.buildings.length }; };
  T.has = has;
  // kept, and gone on from (progress.js). What was built since comes back as a list, for whoever puts it up again: [{ kind, pos, yaw }]
  const first = T.buildings.length; T.keep = () => ({ has: GOODS.map((g) => Math.round(has[g] * 100) / 100), people: T.people, stage: T.stage, time: Math.round(T.time * 100) / 100, grow, starve, built: T.buildings.slice(first).map((b) => [b.kind, ...b.pos.map((v) => Math.round(v * 1000) / 1000), Math.round((b.yaw || 0) * 1000) / 1000]) });
  T.back = (S) => { GOODS.forEach((g, i) => { has[g] = S.has[i]; }); Object.assign(T, { people: S.people, stage: Math.min(S.stage, stages.length - 1), time: S.time }); grow = S.grow; starve = S.starve; T.buildings.length = first; const out = S.built.filter((b) => WORKS[b[0]]).map(([kind, x, y, z, yaw]) => ({ kind, pos: [x, y, z], yaw })); for (const b of out) T.buildings.push({ ...b, id: null }); tally(); rates = work(); return out; };      // (and what it makes is said from the first picture on)
  return T;
}
// what can be built just now, for a row of buttons: [{ kind, name, cost: 'wood 12', can, why, note }]
export function buildMenu(T) { return Object.entries(WORKS).map(([kind, w]) => { const ok = T.canBuild(kind, null); return { kind, name: w.name, cost: Object.entries(w.cost).map(([g, n]) => `${g} ${n}`).join(', '), can: ok === true, why: ok === true ? '' : ok, note: w.note }; }); }
