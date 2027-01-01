// The life of a world: what its things give off, its weather, its ponds and what swims and flies there. A world document says what there is (a thing's "Gives
// off", look.weather, the kinds water:, effect: and creature:); this makes it, moves it with the things it belongs to, and joins it up: a stone that falls into a
// pond throws a splash and rings and sends the koi off, rain draws rings on the water, a sliding wheel raises dust, people's breath shows in the cold.
//
//   const L = createLife(E, S, store)      made by the scene (scene.js), which tells it:
//   L.land(ground)  the ground was built      L.build(e, node), L.drop(node)  a thing came, went or changed      L.settings(look, over, may)  over: seconds in which another weather comes; may: the kinds that may      L.clear()
//   L.fx(name, T, data)  the game says something happened      L.ripple(x, z, strength), also E.ripple: the water was touched there
//   L.ponds, L.shoals      by the id of what they are in the document
import { KIT } from './kit.js';
import { eulerQuat } from './math.js';
import { RECIPES, ECHO, GLINT_GOLD, GLINT_RED, SHED, weatherLayers } from './parts/recipes.js';
import { landHome } from './creatures/home.js';
import { BASIN } from './parts/kinds.js';
import { WILD } from './creatures/wilds.js';

const RAD = Math.PI / 180;

export function createLife(E, S, store) {
  const L = { ponds: new Map(), basins: new Map(), flows: new Map(), shoals: new Map(), giving: new Map(), tier: E.tier, whitened: 0, drops: [] }, P = E.parts, may = (id) => E.tech.on(id), playing = () => S.mode === 'play'; let landDirty = false, ground = null, mods = null, wanted = 0;
  // what draws water and animals is fetched only when a world has some
  const need = () => (mods ||= Promise.all([import('./render/pond.js'), import('./creatures/shoal.js'), import('./render/underwater.js'), import('./render/trough.js'), import('./render/tank.js'), import('./render/flow.js'), import('./creatures/company.js'), import('./creatures/wild.js'), import('./deep/life.js')]).then((all) => { mods.is = Object.assign({}, ...all); return mods.is; }));
  const recipeOf = (id) => store.doc.particles?.[id] || RECIPES[id] || null;

  // ------------------------------------------------------------------------------------------------ what a thing gives off
  const sizeOf = (id) => S.sizeOf(id);
  function give(e, node) {
    stopGiving(e.id); const c = e.c?.emit; if (!c || e.hidden) return; const r = recipeOf(c.recipe); if (!r) return; const s = sizeOf(e.id), low = c.from === 'foot' ? 0 : c.from === 'middle' ? s[1] / 2 : s[1], up = (/^(effect|creature):/.test(e.kind) ? (KIT[e.kind]?.body === 'none' ? 0 : s[1]) : low) + (c.up || 0);
    const own = e.kind === 'water:fall' ? { up: c.up || 0, k: (c.size ?? 1) * e.p.height / 2, amount: (c.amount ?? 1) * Math.min(4, e.p.width / 1.2 / Math.max(0.5, e.p.height / 2)) } : null;      // (a waterfall's water is as high as its rock, and as much as it is wide)
    L.giving.set(e.id, { id: e.id, node, c, up, k: c.size ?? 1, r, em: null, was: null, rests: 0, amount: c.amount ?? 1, ...own });
  }
  function stopGiving(id) { const g = L.giving.get(id); if (g) { g.em?.stop(); L.giving.delete(id); } }
  const v3 = [0, 0, 0], q4 = [0, 0, 0, 1], turned = (q, x, y, z) => { const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx]; };
  // where a thing is just now, `up` metres over its foot, and which way it is turned
  function stand(n, up, out = v3, q = q4) {
    const ent = n.ent, H = n.hero || n.fig; if (ent) { const o = turned(ent.quat, 0, up, 0); out[0] = ent.pos.x + o[0]; out[1] = ent.pos.y + o[1]; out[2] = ent.pos.z + o[2]; q[0] = ent.quat.x; q[1] = ent.quat.y; q[2] = ent.quat.z; q[3] = ent.quat.w; return out; }
    const e = store.get(n.id), x = H?.x ?? e?.pos[0] ?? 0, y = H?.y ?? e?.pos[1] ?? 0, z = H?.z ?? e?.pos[2] ?? 0, yaw = H?.yaw ?? (e?.rot[1] || 0) * RAD; out[0] = x; out[1] = y + up; out[2] = z; q[0] = 0; q[1] = Math.sin(yaw / 2); q[2] = 0; q[3] = Math.cos(yaw / 2); return out;
  }
  function giveOff(g, dt) {
    const n = S.nodes.get(g.id); if (!n) return; const T = playing() ? S.game?.things.get(g.id) : null, shown = (n.ent?.quiet ? !store.get(g.id)?.hidden : !(n.ent?.hidden || n.fig?.hidden || n.hero?.hidden)) && !(T && T.gone), when = g.c.when || 'always', p = stand(n, g.up), at = [p[0], p[1], p[2]];
    let on = shown; if (when === 'at dusk') on &&= (E.night || 0) > 0.25 || E.hour < 6 || E.hour > 18; else if (when === 'once set going') on &&= !playing() || (T && (T.lit || T.going || T.asleep === false && !!T.c.bot)); else if (when === 'while moving') { const w = g.was, sp = w && dt > 0 ? Math.hypot(at[0] - w[0], at[1] - w[1], at[2] - w[2]) / dt : 0; g.fast = (g.fast || 0) + (Math.min(sp, 40) - (g.fast || 0)) * Math.min(1, dt * 8); on &&= g.fast > 0.25; } else if (when !== 'always') on = false;
    g.was = at; if (!on) { if (g.em) { g.em.stop(); g.em = null; } return; }
    if (!g.em) g.em = P.add(g.r, { at, q: q4.slice(), k: g.k, amount: g.amount, tint: g.c.tint && (g.c.tint[0] !== 1 || g.c.tint[1] !== 1 || g.c.tint[2] !== 1) ? g.c.tint : null, seed: seedOf(g.id) }); if (!g.em) return;
    g.em.at[0] = at[0]; g.em.at[1] = at[1]; g.em.at[2] = at[2]; if (g.em.q) for (let i = 0; i < 4; i++) g.em.q[i] = q4[i];
  }
  const seedOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 99991; };
  // the same, once: when something is struck, lands, is taken or breaks
  const once = (id, moment, at, more = {}) => { const g = L.giving.get(id); if (!g || g.c.when !== moment) return; const n = S.nodes.get(id); if (!at && !n) return; P.burst(g.r, at || stand(n, g.up).slice(), { k: g.k, amount: g.c.amount ?? 1, ...more }); };
  // a thing that was falling, and is not any more, has landed: a body by its speed, whoever walks by their feet
  function hasLanded(g) { const n = S.nodes.get(g.id), H = n?.hero || (n?.fig?.x != null ? n.fig : null), b = n?.ent?.body, vy = H ? (H.grounded ? 0 : H.vy || 0) : b && !n.ent.fixed ? b.linvel().y : 0, was = g.fell || 0; g.fell = Math.min(0, vy); if (was < -1.2 && vy > was * 0.4) once(g.id, 'when it lands', stand(n, 0.02).slice()); }

  // one of the world's own recipes was changed: whatever gives it off begins again with it
  L.recipe = (id) => { for (const g of [...L.giving.values()]) if (g.c.recipe === id) { const e = store.get(g.id); if (e && S.nodes.has(g.id)) give(e, S.nodes.get(g.id)); } for (const e of store.list()) if (e.c?.emit?.recipe === id && !L.giving.has(e.id) && S.nodes.has(e.id)) give(e, S.nodes.get(e.id)); };

  // ------------------------------------------------------------------------------------------------ water
  const pondList = () => [...L.ponds.values()]; const pondAt = (x, z) => pondList().find((p) => p.holds(x, z)) || null;
  // the water was touched at (x, z): 1 is a stone the size of a fist
  let ringsLeft = 0; L.ripple = E.ripple = (x, z, strength = 0.2) => { const p = pondAt(x, z); if (p) return p.stir(x, z, strength); if (E.sea?.ripple) return E.sea.ripple(x, z, strength); const T = E.terrain; if (T?.water == null || T.heightAt(x, z) >= T.water || ringsLeft <= 0) return false; ringsLeft--; P.burst('ripples', [x, T.water + 0.01, z], { k: 0.35 + 0.9 * Math.sqrt(strength) }); return true; };
  P.ring = (x, z, s) => { if (ringsLeft-- > 0) L.ripple(x, z, s); };
  function dropPond(id) { const p = L.ponds.get(id); if (!p) return; p.dispose(); L.ponds.delete(id); landDirty = true; const left = []; for (const [k, s] of [...L.shoals]) if (s.pond === p) { dropShoal(k); left.push(k); } queueMicrotask(() => { for (const k of left) if (S.nodes.has(k) && store.get(k) && !L.shoals.has(k) && !L.ponds.has(id)) animals(store.get(k)); }); }      // (what can live without it goes on elsewhere)
  async function pond(e) {
    dropPond(e.id); if (e.hidden || !KIT[e.kind]) return; const me = ++wanted, M = mods?.is || await need(); if (me && store.get(e.id) !== e || !S.nodes.has(e.id) || L.ponds.has(e.id)) return;
    const o = M.createPond(E, { ...e.p, x: e.pos[0], y: e.pos[1], z: e.pos[2], yaw: e.rot[1] * RAD, color: e.p.water }); o.id = e.id; o.yaw = e.rot[1] * RAD; o.of = e; L.ponds.set(e.id, o); landDirty = true; for (const x of store.list()) if (x.kind.startsWith('creature:') && !L.shoals.has(x.id)) animals(x);
  }
  // a basin of water: moved drop by drop where the graphics card can, else as a sheet that rises and slops
  const drops = () => E.backend === 'webgpu' && !E.SOFT && (E.tier === 'high' || E.tier === 'ultra') && may('particlewater');
  function dropBasin(id) { const b = L.basins.get(id); if (b) { b.dispose(); L.basins.delete(id); } }
  async function basin(e) {
    dropBasin(e.id); if (e.hidden) return; const M = mods?.is || await need(); if (store.get(e.id) !== e || !S.nodes.has(e.id) || L.basins.has(e.id)) return; const fine = drops(), T = (fine ? M.createTank : M.createTrough)(E, { x: e.pos[0], y: e.pos[1] + BASIN.foot, z: e.pos[2], yaw: e.rot[1] * RAD, size: e.p.size, wall: BASIN.wall, fill: e.p.fill, pour: e.p.pour });
    T.fine = fine; T.reach = Math.hypot(e.p.size[0], e.p.size[2]) / 2 + 0.4; T.at = e.pos; T.high = e.pos[1] + BASIN.foot + e.p.size[1] + 0.6; L.basins.set(e.id, T);
  }
  // what flows over a patch: mist, ink, tall grass
  function dropFlow(id) { const f = L.flows.get(id); if (f) { f.dispose(); L.flows.delete(id); } }
  async function flow(e) {
    dropFlow(e.id); const c = e.c?.fluid; if (!c || e.hidden || !may('flow')) return; const M = mods?.is || await need(); if (store.get(e.id) !== e || !S.nodes.has(e.id) || L.flows.has(e.id)) return; const p = c.look === 'ink' ? pondAt(e.pos[0], e.pos[2]) || pondList().find((q) => Math.hypot(q.home.x - e.pos[0], q.home.z - e.pos[2]) < q.home.reach + 1) || null : null, H = S.heightAt(e.pos[0], e.pos[2]);
    const f = M.createFlow(E, { look: c.look === 'tall grass' ? 'grass' : c.look, x: p ? p.home.x : e.pos[0], y: p ? p.level - 0.05 : Math.max(e.pos[1], H) + (c.look === 'ink' ? 0.012 : 0), z: p ? p.home.z : e.pos[2], yaw: p ? 0 : e.rot[1] * RAD, size: p ? [p.home.reach * 2, p.home.reach * 2] : c.size, height: c.height, amount: c.amount, color: c.color, seed: seedOf(e.id), pond: p }); f.of = e.id; f.pond = p; f.inks = 0; L.flows.set(e.id, f);
  }
  // who stirs it: people, whatever moves, and in a pond the fish
  function movers(f) {
    const out = []; for (const n of S.nodes.values()) { const H = n.hero || (n.fig?.x != null ? n.fig : null); if (H && !H.hidden && !f.pond) out.push([H.x, H.z, H.vx || 0, H.vz || 0, 0.36]); } for (const e of bodies()) { if (out.length > 23) break; const p = e.body.translation(), v = e.body.linvel(), s = e.def?.size || [0.4, 0.4, 0.4]; if (f.holds(p.x, p.z) && p.y < 1.6) out.push([p.x, p.z, v.x, v.z, Math.max(0.2, Math.max(s[0], s[2]) * 0.55 * (e.scale || 1))]); }
    if (f.pond) for (const g of L.shoals.values()) if (g.pond === f.pond) for (const k of g.mind.fish || []) { const s = Math.sin(k.yaw) * k.speed, c = Math.cos(k.yaw) * k.speed; out.push([k.x - Math.sin(k.yaw) * k.size * 0.3, k.z - Math.cos(k.yaw) * k.size * 0.3, s, c, k.size * 0.3]); } return out;
  }
  // whatever moves near a basin, as balls that push its water
  function touching(T) { const out = []; for (const e of bodies()) { const p = e.body.translation(); if (Math.hypot(p.x - T.at[0], p.z - T.at[2]) > T.reach + 0.5 || p.y > T.high) continue; const v = e.body.linvel(), s = e.def?.size || [0.4, 0.4, 0.4], k = e.scale || 1; out.push([p.x, p.y + s[1] * k / 2, p.z, Math.cbrt(s[0] * s[1] * s[2]) * k * 0.56, v.x, v.y, v.z]); if (out.length > 5) break; }
    for (const n of S.nodes.values()) { const H = n.hero; if (H && Math.hypot(H.x - T.at[0], H.z - T.at[2]) < T.reach + 0.4) out.push([H.x, H.y + 0.5, H.z, 0.24, H.vx, 0, H.vz]); } return out.slice(0, 6); }
  // the ground under every pond: cut out of the picture, and (where the land is level) out of the ground that things stand on
  function cutLand() { landDirty = false; const M = mods?.is, all = pondList(); P.ponds = all; if (M) M.cutGround(E, all); if (ground?.body && (!E.terrain || E.terrain.flat) && (all.length || ground.sunk)) { ground.sunk = all.length > 0; E.P.sink(ground.body, ground.half, all.map((p) => ({ x: p.home.x, z: p.home.z, yaw: p.yaw, y: p.ground, rim: p.home.rim, depth: Math.min(0.85, p.depth), reach: p.home.reach }))); P.cover?.forget(); } }
  L.land = (g) => { ground = g ? { body: g.body, half: (store.doc.settings.ground.size || 240) / 2 + 60, sunk: false } : null; landDirty ||= L.ponds.size > 0; };

  // ------------------------------------------------------------------------------------------------ animals
  const livesIn = (kind) => kind.startsWith('creature:') || (kind.startsWith('sea:') && !!KIT[kind]?.animal); let swimmers = [];
  function dropShoal(id) { const s = L.shoals.get(id); if (s) { s.dispose(); L.shoals.delete(id); } }
  async function animals(e) {
    dropShoal(e.id); if (e.hidden) return; const M = mods?.is || await need(); if (store.get(e.id) !== e || !S.nodes.has(e.id) || L.shoals.has(e.id)) return; const [x, , z] = e.pos;
    if (e.kind.startsWith('sea:')) { const T = E.terrain; if (T?.water == null || T.heightAt(x, z) > T.water - 1.5) return; const s = M.createSealife(E, e.kind, { x, y: e.pos[1], z, bed: (a, b) => S.heightAt(a, b), top: () => E.terrain?.water ?? 0, near: () => swimmers }, { ...e.p, seed: (e.p.seed | 0) + 1 }); s.id = e.id; L.shoals.set(e.id, s); return; }      // (what lives under the sea: deep/life.js)
    const all = pondList(); let near = null, d = 6; for (const p of all) { const m = -p.home.room(x, z); if (m < d) { d = m; near = p; } }
    const T = E.terrain, wet = T && T.water != null && T.heightAt(x, z) < T.water - 0.25, home = near ? near.home : wet ? landHome(T, { x, z, range: 14, need: 0.4 }) : null, kind = e.kind.slice(9);
    if (WILD[kind]) { const s = M.createWild(E, kind, { x, y: e.pos[1], z, ground: (a, b) => S.heightAt(a, b), surface: (a, b) => P.waterAt(a, b), night: () => E.night || 0, blocked: footprints(e) }, { ...e.p, seed: (e.p.seed | 0) + 1, base: E.base || '' }); if (s) { s.id = e.id; s.mind.caught = null; L.shoals.set(e.id, s); } return; }
    if (kind !== 'koi') { const s = M.createFlock(E, kind, { x, y: e.pos[1], z, home, pads: near?.pads || [], ground: (a, b) => (near && near.holds(a, b) ? near.home.bed(a, b) : S.heightAt(a, b)), surface: (a, b) => (near && near.holds(a, b) ? near.surface(a, b) : P.waterAt(a, b)), ripple: (a, b, k) => L.ripple(a, b, k), splash: (a, b, k) => { const w = P.waterAt(a, b); if (w > -1e8 && may('spray')) P.burst('splash', [a, w + 0.005, b], { k }); } }, { ...e.p, seed: (e.p.seed | 0) + 1, water: near ? near.water : null }); if (s) { s.pond = near; s.id = e.id; if (s.mind.caught !== undefined || kind === 'heron') s.mind.caught = (a, b) => L.scare(a, b, 0.4); L.shoals.set(e.id, s); } return; }
    if (!home) return;      // (no water here: nothing swims, and the mark stays to be seen)
    const water = near ? near.water : (L.landWater ||= M.createUnderwater(E, { level: T.water, clarity: 0.6 })), s = M.createShoal(E, home, { count: e.p.count, seed: (e.p.seed | 0) + 1, size: [e.p.length * 0.74, e.p.length * 1.16], variety: e.p.variety, tame: e.p.tame, water }); s.pond = near; s.id = e.id; s.mind.stir = (a, b, k) => L.ripple(a, b, k); L.shoals.set(e.id, s);
  }

  // ------------------------------------------------------------------------------------------------ told by the scene
  // what an animal walks round: the ground that what stands about takes up, near its own place. Looked at anew every few seconds, since a world is changed while it is made
  function footprints(of) {
    let list = null, at = -1e9; const reach = (of.p.range || 8) * 4 + 16;
    const look = () => { list = []; for (const n of S.nodes.values()) { const e = store.get(n.id); if (!e || e.hidden || n.hero || n.fig || e.id === of.id || /^(creature|effect|mark|water|animal|nature|figure):/.test(e.kind) || e.kind === 'tree:wood') continue; const s = (n.ent?.def || n.def)?.size, k = e.scale || 1; if (!s || s[1] * k < 0.35 || Math.max(s[0], s[2]) * k > 40) continue; const dx = e.pos[0] - of.pos[0], dz = e.pos[2] - of.pos[2]; if (Math.hypot(dx, dz) > reach + Math.max(s[0], s[2]) * k) continue; const y = (e.rot?.[1] || 0) * RAD, tree = /^tree:/.test(e.kind); list.push([e.pos[0], e.pos[2], Math.cos(y), Math.sin(y), tree ? 0.3 : s[0] * k / 2, tree ? 0.3 : s[2] * k / 2]); } };
    return (x, z, r = 0.35) => { const now = performance.now(); if (!list || now - at > 4000) { at = now; look(); } for (const [a, b, c, s, w, d] of list) { const dx = x - a, dz = z - b; if (Math.abs(dx * c - dz * s) < w + r && Math.abs(dx * s + dz * c) < d + r) return true; } return false; };
  }
  L.build = (e, node) => { give(e, node); flow(e); if (e.kind === 'water:pond') pond(e); else if (e.kind === 'water:basin') basin(e); else if (livesIn(e.kind)) animals(e); mark(node); };
  L.drop = (node) => { stopGiving(node.id); dropFlow(node.id); if (node.kind === 'water:pond') dropPond(node.id); else if (node.kind === 'water:basin') dropBasin(node.id); else if (livesIn(node.kind)) dropShoal(node.id); };
  // a mark that only shows where something is put is not part of the picture in play
  const mark = (n) => { const k = KIT[n.kind]; if (n.ent && (k?.animal || k?.marks || ((k?.effect || k?.flows) && k.body === 'none') || (k?.group === 'Effects' && store.get(n.id)?.p?.rim === 'none'))) { n.ent.quiet = playing(); if (playing()) n.ent.hidden = true; } };
  L.clear = () => { for (const id of [...L.giving.keys()]) stopGiving(id); for (const id of [...L.ponds.keys()]) dropPond(id); for (const id of [...L.basins.keys()]) dropBasin(id); for (const id of [...L.flows.keys()]) dropFlow(id); for (const id of [...L.shoals.keys()]) dropShoal(id); L.landWater?.dispose(); L.landWater = null; P.clear(); L.air = L.expects = null; L.whitened = 0; if (E.weather) E.weather.white = E.weather.wet = 0; L.wet.clear(); L.breath.clear(); };
  // over: another weather comes, and this one goes, over so many seconds (a world that changes while it is played); more or less of the same is only that, and is not begun anew
  L.settings = (k, over = 0, kinds = '') => {
    if (kinds !== (L.expects || '')) { L.expects = kinds; P.expect(kinds.split(' ').flatMap((f) => weatherLayers(f, 1))); } L.own = k.snow || 0; const kind = k.weather || 'clear', much = k.weatherAmount ?? 0.5, key = `${kind}|${much}`; if (key === L.air) return; const same = over && L.air != null && kind === L.kind; L.air = key; L.kind = kind; L.much = much; if (same && (kind === 'clear' || P.airs(much))) return;
    const room = over ? Math.min(1, much * 1.6 + 0.1) : much; P.air(kind === 'clear' || !may('weather') ? null : weatherLayers(kind, room), over ? { over, much, room } : undefined);      // (room: some to spare, for when it comes down harder)
  };

  // ------------------------------------------------------------------------------------------------ things that go into the water and come out of it
  L.wet = new Map(); L.breath = new Map();
  const bodies = () => { const out = []; for (const e of E.entities) if (e.body && !e.fixed && e.solid && !e.hidden) out.push(e); return out; };
  function touchWater(dt) {
    const ps = pondList(), T = E.terrain, sea = T && T.water != null; if (!ps.length && !sea) return; const seen = new Set();
    const cross = (key, x, y, z, h, vy, size, light) => { seen.add(key); const lev = P.waterAt(x, z), under = lev > -1e8 && y < lev && y + h > lev - 6, was = L.wet.get(key); if (was === undefined) { L.wet.set(key, under); return under ? lev : null; } if (under && !was && vy < -0.7) { const s = Math.min(3, size * 2.2 * Math.sqrt(-vy)); if (may('spray')) P.burst('splash', [x, lev + 0.005, z], { k: Math.min(1.8, 0.35 + 0.5 * s) }); L.ripple(x, z, s); L.scare(x, z, s); } else if (under !== was && under) { L.ripple(x, z, 0.4); L.scare(x, z, 0.3); } L.wet.set(key, under); return under ? lev : null; void light; };
    for (const e of bodies()) { const b = e.body, p = b.translation(), v = b.linvel(), s = e.def?.size || [0.5, 0.5, 0.5], k = e.scale || 1; cross(e, p.x, p.y, p.z, s[1] * k, v.y, Math.cbrt(s[0] * s[1] * s[2]) * k); }
    for (const n of S.nodes.values()) { const H = n.hero || (n.fig?.x != null ? n.fig : null); if (!H || H.hidden || H.surf) continue; const lev = cross(H, H.x, H.y, H.z, 1.7, H.vy || 0, 0.7), sp = Math.hypot(H.vx || 0, H.vz || 0); if (lev != null && H.y > lev - 1.6 && (H.wade = (H.wade || 0) - dt * (0.6 + sp)) <= 0) { H.wade = 0.24; L.ripple(H.x + (Math.random() - 0.5) * 0.2, H.z + (Math.random() - 0.5) * 0.2, sp > 0.3 ? 0.35 : 0.05); if (sp > 0.8) { L.scare(H.x, H.z, 0.5); if (may('spray') && sp > 2.2) P.burst('splash', [H.x, lev + 0.005, H.z], { k: 0.42 }); } } }
    for (const k of L.wet.keys()) if (!seen.has(k)) L.wet.delete(k);
  }
  L.scare = (x, z, s = 1) => { for (const g of L.shoals.values()) g.mind.scare?.(x, z, s); };
  L.feed = (x, z, n = 8) => { let any = false; for (const g of L.shoals.values()) if (g.mind.feed && g.mind.home.room(x, z) > -0.3) { g.mind.feed(x, z, n); any = true; } return any; };
  // whoever is played and stands quietly at a pond for a while throws a handful of crumbs on the water, and the fish come for them
  let quiet = 0; function feedThem(dt) { const H = S.game?.player?.walker; if (!H || !L.shoals.size || Math.hypot(H.vx, H.vz) > 0.2) { quiet = 0; return; } let p = null, near = 1.1; for (const q of L.ponds.values()) { const m = -q.home.room(H.x, H.z); if (m < near && m > -0.4) { near = m; p = q; } } if (!p) { quiet = 0; return; } if ((quiet += dt) < 2.2) return; quiet = -5.5; const w = p.home.away(H.x, H.z), yaw = Math.atan2(w[0], w[1]), x = H.x + w[0] * (near + 0.75), z = H.z + w[1] * (near + 0.75); if (may('particles')) P.burst('crumbs', [H.x + w[0] * 0.3, H.y + 0.95, H.z + w[1] * 0.3], { q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] }); L.crumbs = { x, z, t: 0.7 }; }
  const landCrumbs = (dt) => { const c = L.crumbs; if (c && (c.t -= dt) <= 0) { L.crumbs = null; L.feed(c.x, c.z, 9); } };
  // what floats is held up by the water it pushes aside, and slowed by it (each step of the physics)
  E.onFixed((dt) => { if (!playing() || !L.ponds.size) return; const g = Math.abs(E.P.world.gravity.y); for (const e of bodies()) { const b = e.body; if (b.isSleeping()) continue; const p = b.translation(), w = pondAt(p.x, p.z); if (!w) continue; const s = e.def?.size || [0.5, 0.5, 0.5], k = e.scale || 1, h = s[1] * k, sub = Math.min(1, Math.max(0, (w.surface(p.x, p.z) - p.y) / h)); if (sub <= 0) continue; const m = b.mass(), V = s[0] * s[1] * s[2] * k * k * k * 0.6, v = b.linvel(), up = Math.min(3 * m * g, 1000 * V * g * sub), slow = Math.exp(-dt * 2.6 * sub); b.setLinvel({ x: v.x * slow, y: (v.y + up / m * dt) * slow, z: v.z * slow }, true); const a = b.angvel(); b.setAngvel({ x: a.x * slow, y: a.y * slow, z: a.z * slow }, true); } });

  // ------------------------------------------------------------------------------------------------ what feet and wheels raise, and breath in the cold
  const EARTH = { meadow: [0.55, 0.46, 0.32], sand: [0.82, 0.72, 0.52], snow: [0.95, 0.97, 1], concrete: [0.62, 0.6, 0.57] };
  const DUST = { grass: [0.5, 0.44, 0.3], dirt: [0.62, 0.52, 0.38], gravel: [0.68, 0.65, 0.6], sand: [0.82, 0.72, 0.52], mud: [0.36, 0.29, 0.21], snow: [0.95, 0.97, 1] };
  function onFoot(dt) {
    const g = store.doc.settings.ground.type, tint = EARTH[g] || EARTH.meadow, much = g === 'sand' || g === 'snow' ? 1 : g === 'concrete' ? 0.35 : 0.5, wet = L.kind === 'rain' && L.much > 0.1;
    for (const n of S.nodes.values()) { const H = n.hero; if (!H || H.hidden || H.st == null) continue; const sp = Math.hypot(H.vx, H.vz), stepped = H.stepT > (H.lastStep ?? 0) + 0.05, landed = H.grounded && H.flew > 0.35, dry = !(P.waterAt(H.x, H.z) > H.y); H.lastStep = H.stepT; H.flew = H.grounded ? 0 : (H.flew || 0) + dt; if (!dry || E.place) continue; if (!wet && ((stepped && sp > 3.2) || landed)) P.burst('dust', [H.x - Math.sin(H.yaw) * 0.1, H.y + 0.03, H.z - Math.cos(H.yaw) * 0.1], { k: landed ? 1.5 : 0.7, amount: much * (landed ? 2 : 0.7), tint: tint.map((v, i) => v / [0.72, 0.67, 0.59][i]) }); else if (wet && stepped && sp > 2 && may('spray')) P.burst('splash', [H.x, H.y + 0.01, H.z], { k: 0.24 }); }
    // wheels: smoke where rubber burns on a hard road, earth and dust where they run or spin on loose ground, spray in the wet; and what they leave behind them (render/skids.js)
    for (const T of S.game?.things.values() || []) { const C = T.car; if (!C || C.boat || T.gone || !T.body) continue; const v = T.body.linvel(), sp = Math.hypot(v.x, v.z); C.dusty ||= [0, 0, 0, 0]; C.wheels.forEach((W, i) => {
      E.skids.mark(T.id + i, W, Math.min(0.3, W.r * 0.55)); if (!W.contact) return; const on = W.on || {}, damp = wet || on.wet, hard = !on.loose, give = damp ? (sp > 5 ? 0.35 + sp * 0.02 : 0) + W.skid : hard ? Math.max(0, W.skid - 0.3) * 1.5 : W.skid * 1.3 + (W.front ? 0 : Math.max(0, sp - 6) * 0.045);
      if ((C.dusty[i] += give * dt * 11) < 1) return; C.dusty[i] = 0; const c = DUST[on.kind] || tint; P.burst(damp ? 'splash' : 'dust', [W.x, W.y + 0.08, W.z], damp ? { k: 0.45, vel: [v.x * 0.3, 0.4, v.z * 0.3] } : hard ? { k: 2.6, amount: 0.5 + W.skid * 0.6, vel: [v.x * 0.3, 0.5, v.z * 0.3], tint: [1.12, 1.22, 1.5] } : { k: 1.7 + W.skid, amount: 0.35 + 0.6 * W.skid + (on.kind === 'sand' || on.kind === 'snow' ? 0.4 : 0), vel: [v.x * 0.22, 0.4, v.z * 0.22], tint: c.map((q, j) => q / [0.72, 0.67, 0.59][j]) }); }); }
  }
  function breathe(dt) {
    const cold = (E.look.snow || 0) > 0.25 || store.doc.settings.ground.type === 'snow' || L.kind === 'snow'; if (!cold || !may('particles')) return; const cm = E.three.camera.matrixWorld.elements, eye = [cm[12], cm[13], cm[14]];
    for (const n of S.nodes.values()) { const H = n.hero || n.fig, head = H?.body3?.head?.(); if (!head || H.hidden) continue; if (Math.hypot(head[0] - eye[0], head[2] - eye[2]) > 14) continue; let t = L.breath.get(n.id) ?? (seedOf(n.id) % 100) / 30; const sp = Math.hypot(H.vx || 0, H.vz || 0); if ((t -= dt * (1 + sp * 0.25)) <= 0) { t = 3.4 + (seedOf(n.id) % 7) * 0.1; const yaw = H.yaw ?? (store.get(n.id)?.rot[1] || 0) * RAD, s = Math.sin(yaw), c = Math.cos(yaw); P.burst('breath', [head[0] + s * 0.13, head[1] - 0.16, head[2] + c * 0.13], { q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], vel: [(H.vx || 0) * 0.7, 0, (H.vz || 0) * 0.7] }); } L.breath.set(n.id, t); }
  }

  // Snow lies thicker the longer it falls, and thaws when it stops; rain wets, and dries off. E.weather says how far that has gone, for whoever draws leaves,
  // bark, stone or cloth: { kind, amount, white, wet }, the last two from 0 to 1. The whiteness is also put into the look, so whatever takes snow takes this.
  E.weather = { kind: 'clear', amount: 0, white: 0, wet: 0 };
  function weathered(dt) {
    const W = E.weather, on = may('weather') ? L.kind || 'clear' : 'clear', own = L.own ?? (store.doc.settings.look.snow || 0), much = L.much ?? 0.5; W.kind = on; W.amount = on === 'clear' ? 0 : much;
    L.whitened = on === 'snow' ? Math.min(0.85, L.whitened + dt * 0.024 * much) : Math.max(0, L.whitened - dt * (on === 'rain' ? 0.12 : 0.05)); if (on === 'snow' || L.whitened > 0 || W.white > own) E.look.snow = Math.max(own, L.whitened); W.white = Math.max(own, L.whitened);
    W.wet = on === 'rain' ? Math.min(0.4 + 0.6 * much, W.wet + dt * 0.05 * (0.4 + much)) : Math.max(0, W.wet - dt * 0.012);
  }

  // ------------------------------------------------------------------------------------------------ what the game says
  const calmEyes = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  L.fx = (name, T, data) => {
    if (name === 'slow') { if (!calmEyes?.matches && !E.capturing) E.slow = { k: data.k, t: data.t }; return; }
    if (name === 'wind' && T && may('particles')) { const q = S.game?.at?.(T); if (q) P.burst(data?.hard ? GLINT_RED : GLINT_GOLD, [q[0], q[1] + (T.size?.[1] || 1.7) * 0.92, q[2]]); return; }
    if ((name === 'broken' || name === 'finisher') && T && may('particles')) { const q = S.game?.at?.(T); if (q) { P.burst(name === 'broken' ? GLINT_GOLD : 'sparks', [q[0], q[1] + (T.size?.[1] || 1.7) * 0.6, q[2]], { k: 1.6 }); if (name === 'finisher') P.burst(SHED, [q[0], q[1] + 0.9, q[2]]); } return; }
    if (!may('particles')) return; const p = T ? S.game?.at?.(T) : null, id = T?.id;
    if (name === 'pickup' && id) once(id, 'when taken', p); else if (name === 'defeat' && id) once(id, 'when broken', p);
    else if (name === 'struck' && id) { const at = data?.at || p; once(id, 'when struck', at); if (!L.giving.get(id) && at && !T.walker) { const m = made(T); if (m === 'metal') P.burst('sparks', at, { k: 0.8 }); else if (m === 'wood') P.burst('splinters', at, { k: 0.8 }); else if (m === 'stone') P.burst('chips', at, { k: 0.8 }); } }
    else if (name === 'echo' && data?.way) L.echo = { way: data.way, i: 0, t: 0 };
    else if (name === 'win' && S.game?.player) { const q = S.game.at(S.game.player); if (q) for (const s of [-1, 1]) P.burst('confetti', [q[0] + s * 1.6, q[1] + 0.2, q[2]]); }
  };
  const made = (T) => { const m = T.e.p?.mat || T.def?.mat || ''; if (/metal|steel|iron/.test(m)) return 'metal'; if (/wood/.test(m)) return 'wood'; if (/stone|concrete|brick/.test(m)) return 'stone'; const n = `${T.e.kind} ${T.e.name || ''}`; return /pallet|crate|fence|plank|barrel|bench/i.test(n) ? 'wood' : /car|can\b|tin|lantern|bell|sign/i.test(n) ? 'metal' : /rock|stone|slab|wall|jizo|toro/i.test(n) ? 'stone' : ''; };

  // the echo of a bell runs from one place to the next (play/echo.js)
  const echoes = (dt) => { const Q = L.echo; if (!Q) return; for (Q.t += dt; Q.t > 0 && Q.i < Q.way.length; Q.t -= 0.075) { const [x, y, z] = Q.way[Q.i++]; P.burst(ECHO, [x, y + 0.3, z]); } if (Q.i >= Q.way.length) L.echo = null; };

  // so far from whoever looks that a fish is smaller than a point of the picture: what lives there rests, and is not drawn (in play; in the studio a world may be looked at from anywhere)
  const REST = 120, away = (e) => { if (!e || !playing()) return false; const m = E.three.camera.matrixWorld.elements; return Math.hypot(e.pos[0] - m[12], e.pos[1] - m[13], e.pos[2] - m[14]) > REST; };

  // ------------------------------------------------------------------------------------------------ each frame
  E.onUpdate((dt) => {
    if (E.benched) return; if (E.tier !== L.tier) { L.tier = E.tier; for (const id of [...L.flows.keys()]) flow(store.get(id)); for (const e of store.list()) if (e.kind === 'water:pond' && S.nodes.has(e.id)) pond(e); else if (e.kind === 'water:basin' && S.nodes.has(e.id)) basin(e); else if (e.kind.startsWith('creature:') && S.nodes.has(e.id)) animals(e); }
    if (landDirty) cutLand(); ringsLeft = 6; const run = E.paused ? 0 : dt;
    for (const g of L.giving.values()) { giveOff(g, run); if (run > 0 && g.c.when === 'when it lands' && playing()) hasLanded(g); }
    for (const p of L.ponds.values()) p.update(away(p.of) ? 0 : run); L.landWater?.update(); for (const [id, b] of L.basins) { if (b.fine !== drops()) { basin(store.get(id)); continue; } b.step(run, touching(b)); }
    for (const [id, f] of L.flows) { f.group.visible = may('flow'); if (!f.group.visible || (run > 0 && away(store.get(id)))) continue; f.step(run, movers(f)); if (f.look === 'ink' && run > 0) { f.trail(run); } }
    // who stands by the water: the koi come to them
    if (L.shoals.size) { swimmers = []; for (const n of S.nodes.values()) { const H = n.hero || (n.fig?.x != null ? n.fig : null); if (H && !H.hidden && H.y < (E.waterY ?? -1e9)) swimmers.push([H.x, H.y + 0.7, H.z, 1.9]); } const by = []; for (const n of S.nodes.values()) { const H = n.hero || n.fig; if (H && !H.hidden) { const e = store.get(n.id); by.push([H.x ?? e.pos[0], H.z ?? e.pos[2], Math.hypot(H.vx || 0, H.vz || 0) < 0.6 ? 1 : 0]); } } for (const b of bodies()) { const s = b.def?.size; if (!s || s[0] * s[2] < 1) continue; const v = b.body.linvel(); if (v.x * v.x + v.z * v.z > 6) { const p = b.body.translation(); by.push([p.x, p.z, 0]); } } for (const [id, s] of L.shoals) { if (!may('creatures') || away(store.get(id))) { s.hide(); continue; } s.mind.visitors = by; if (run > 0) for (let t = run; t > 1e-4; t -= 1 / 40) s.step(Math.min(t, 1 / 40)); s.draw(P.hurry); } }
    if (run > 0 && playing()) { feedThem(run); landCrumbs(run); echoes(run); }
    if (run > 0) { touchWater(run); if (playing() && may('particles')) onFoot(run); breathe(run); }
    weathered(run);
  });
  E.onDraw(() => { for (const b of L.basins.values()) if (!E.benched) b.draw(); });
  void eulerQuat; return L;
}
