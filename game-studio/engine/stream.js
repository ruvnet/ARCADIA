// A big world in pieces. What lies within reach of whoever is played has its picture and its body; what is further off is let go, and
// comes back as it was left. The world is cut into squares of 64 metres for it. A square is made before it is needed (LEAD metres before it
// comes within reach, the nearest and those ahead first), a little of it in each picture, never more than a few milliseconds; and it
// is let go only when it is a whole square beyond reach, so that somebody walking to and fro on a border sets nothing going.
//
// Two kinds of world go this way. One is a world like any other with a reach (its setting world.reach): what is in its file is there, and what
// is plain scenery is put away and fetched back (parking). The other is a country made by rules (world.source, engine/sources.js): nothing of it
// is in the file; for a square it is asked what stands there, and answers the same every time. Its ground comes in tiles (engine/tiles.js).
//
// The game does not notice. Whoever is played, whoever acts, whatever has a behaviour or is named by one is never put away, and round each of
// those that move the world stands as well (KEEP). So a run without a screen (play/headless.js) ends the same with this and without.
//
//   const Q = createSquares({ make(ix, iz) -> [steps], drop(square), patient });     square: { ix, iz, key, made: [what the steps gave] }      patient: nothing is made in haste, however late it is (woods at the horizon)
//   Q.update(centres, going, most)      centres: [{ x, z, r }]; going: { x, z } m/s; most: ms -> ms spent.      Q.fill(centres): all of it now
//   const W = createStream(host, { settings, manifest, factor })     what a world needs of all this, for the scene and for a run without a screen
//   host: { thing(t) -> handle, left(handle) -> how it stands now or null, gone(handle), ground(ix, iz) -> handle, bare(handle), away(id), back(id), at(id) -> [x, z, r, asleep], plants?(ix, iz), unplant?(handle), quilt? }
//   W.update(dt)   W.fill()   W.dispose()   W.stats { on, reach, squares, coming, things, away, plants, tiles, made, ms, worst }
import { KIT } from './kit.js';
import { sourceOf } from './sources.js';

export const WAIT = Symbol('not there yet'), SQUARE = 64, LEAD = 40, KEEP = 48, SOLID = 104;      // SOLID: how far the ground itself has to be there to be driven on
const key = (ix, iz) => ix + ',' + iz;
// from a place to the nearest point of a square
export const apart = (x, z, ix, iz) => Math.hypot(Math.max(ix * SQUARE - x, 0, x - (ix + 1) * SQUARE), Math.max(iz * SQUARE - z, 0, z - (iz + 1) * SQUARE));
const now = () => performance.now();

export function createSquares(o) {
  const here = new Map(), S = { here, coming: 0, made: 0, twice: 0 }; let queue = [], doing = null, at = [];
  const near = (ix, iz, more) => at.some((c) => apart(c.x, c.z, ix, iz) <= c.r + more);
  // is it due already (within reach itself), and how soon does it matter: nearer first, and what lies ahead before what lies behind
  const rank = (q, going) => { let best = 1e9; for (const c of at) { const d = apart(c.x, c.z, q.ix, q.iz) - c.r; if (d < best) best = d; } const c = at[0], x = (q.ix + 0.5) * SQUARE - c.x, z = (q.iz + 0.5) * SQUARE - c.z, l = Math.hypot(x, z) || 1; q.due = best; return apart(c.x, c.z, q.ix, q.iz) - (x * going.x + z * going.z) / l * 2.5; };
  function plan(centres, going) {
    at = centres; const want = [], seen = new Set();
    for (const c of at) { const r = c.r + LEAD, a = Math.floor((c.x - r) / SQUARE), b = Math.floor((c.x + r) / SQUARE), e = Math.floor((c.z - r) / SQUARE), f = Math.floor((c.z + r) / SQUARE); for (let iz = e; iz <= f; iz++) for (let ix = a; ix <= b; ix++) { const k = key(ix, iz); if (seen.has(k) || here.has(k) || (doing && doing.key === k) || apart(c.x, c.z, ix, iz) > r) continue; seen.add(k); want.push({ ix, iz, key: k, made: [] }); } }
    for (const q of want) q.rank = rank(q, going); want.sort((a, b) => a.rank - b.rank); queue = want; if (doing) rank(doing, going);
    for (const [k, q] of here) if (!near(q.ix, q.iz, SQUARE)) { here.delete(k); o.drop(q); }
    if (doing && !near(doing.ix, doing.iz, SQUARE)) { o.drop(doing); doing = null; } S.coming = queue.length + (doing ? 1 : 0);
  }
  // one step of the square that is being made; true when there was something to do
  function step() {
    if (!doing) { doing = queue.shift(); if (!doing) return false; doing.steps = [...o.make(doing.ix, doing.iz)]; doing.i = 0; S.made++; if (here.has(doing.key)) S.twice++; }
    const q = doing; if (q.i < q.steps.length) { const m = q.steps[q.i](!S.now); if (m === WAIT) { o.soon?.(queue); return false; } q.i++; if (m != null) q.made.push(m); } if (q.i >= q.steps.length) { q.steps = null; here.set(q.key, q); doing = null; } S.coming = queue.length + (doing ? 1 : 0); return true;
  }
  let last = null;
  S.update = (centres, going = { x: 0, z: 0 }, most = 3) => {
    const t0 = now(), moved = !last || last.length !== centres.length || centres.some((c, i) => Math.abs(c.x - last[i].x) + Math.abs(c.z - last[i].z) > 3 || c.r !== last[i].r); if (moved) { plan(centres, going); last = centres.map((c) => ({ ...c })); }
    // (what is within reach already and not there is made whatever it takes: nobody drives into nothing)
    while (S.coming && (now() - t0 < most || !o.patient && (doing ? doing.due : queue[0].due) <= 0)) if (!step()) break; return now() - t0;
  };
  S.filling = function* (centres) { plan(centres, { x: 0, z: 0 }); last = centres.map((c) => ({ ...c })); S.now = true; try { while (step()) yield S.coming; } finally { S.now = false; } };
  S.fill = (centres) => { for (const _ of S.filling(centres)); };
  // what stands in a box [x0, z0, x1, z1], or (null) everywhere, is let go and made anew
  S.again = (b) => { for (const [k, q] of here) if (!b || (q.ix * SQUARE < b[2] && (q.ix + 1) * SQUARE > b[0] && q.iz * SQUARE < b[3] && (q.iz + 1) * SQUARE > b[1])) { here.delete(k); o.drop(q); } if (doing) { o.drop(doing); doing = null; } last = null; };
  S.clear = () => { for (const q of here.values()) o.drop(q); if (doing) o.drop(doing); here.clear(); queue = []; doing = null; last = null; S.coming = 0; };
  return S;
}

// ---- what of a world's file may be put away: plain scenery, that nothing speaks of. Behaviours, people, whole places and wide things stay
export function parkable(doc) {
  const said = new Set(), tell = (v) => { if (typeof v === 'string') said.add(v.trim().toLowerCase()); else if (v && typeof v === 'object') Object.values(v).forEach(tell); }; for (const e of Object.values(doc.entities)) if (e.c) tell(e.c);
  const named = [...said].filter((t) => t.includes('{n}')).map((t) => new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{n\\\}/g, '\\d+') + '$'));
  return doc.order.filter((id) => { const e = doc.entities[id], n = (e.name || '').trim().toLowerCase(); return !e.hidden && !(e.c && Object.keys(e.c).length) && /^(asset|shape|build|mark|plant|model|item|hamlet):/.test(e.kind) && !(n && (said.has(n) || named.some((r) => r.test(n)))) && !said.has(id.toLowerCase()); });
}

export function createStream(host, o) {
  const w = o.settings.world || {}, factor = o.factor ?? 1, reach = (w.reach || 0) * factor, src = sourceOf(o.settings), S = { on: false, reach: 0, squares: 0, coming: 0, things: 0, away: 0, plants: 0, tiles: 0, made: 0, ms: 0, worst: 0 }, spent = []; if (!reach && !src) return null;
  const left = new Map(), forms = new Map(); let mine = null, solid = null, wood = null, player = null, time = 0, asked = 0, on = true;
  const R = reach || 320 * factor; S.reach = R;
  // ---- a country made by rules: its things (as entities, like those of a world's file), what grows there, and the ground to stand on
  if (src) {
    // (a house takes some milliseconds to be made, and there are many of a kind: what was made once is kept)
    const made = (t) => { const k = t.kind + JSON.stringify(t.p || {}); let m = forms.get(k); if (!m) { const K = KIT[t.kind], p = Object.fromEntries(Object.entries(K.params).map(([n, f]) => [n, t.p?.[n] ?? structuredClone(f.d)])); forms.set(k, m = K.make(p, {})); } return m; };
    mine = createSquares({
      make(ix, iz) { const k = key(ix, iz), was = left.get(k); return src.things(ix, iz).map((t, i) => () => { if (was?.has(i) && !was.get(i)) return null; S.things++; return { i, h: host.thing({ ...t, ...(t.made ? { made: t.made() } : KIT[t.kind] ? { made: made(t) } : {}) }, was?.get(i) || null) }; }); },
      drop(q) { let m = null; for (const { i, h } of q.made) { const l = host.left?.(h); if (l !== undefined) { m ||= new Map(left.get(q.key) || []); m.set(i, l); } host.gone(h); S.things--; } if (m) left.set(q.key, m); },
    });
    solid = createSquares({ make: (ix, iz) => [() => host.ground(ix, iz, src.terrain)], drop(q) { for (const h of q.made) host.bare(h); } });
    if (host.plants) wood = createSquares({ patient: true, soon(queue) { for (const q of queue.slice(0, 10)) src.ahead.plants(q.ix, q.iz); }, make: (ix, iz) => [(later) => { if (later && src.ahead && !src.ahead.dead && !src.ahead.plants(ix, iz)) return WAIT; const list = src.plants(ix, iz); if (!list || !list.length) return null; const h = host.plants(ix, iz, list); S.plants += list.length / 7; return { h, n: list.length / 7 }; }], drop(q) { for (const { h, n } of q.made) { host.unplant(h); S.plants -= n; } } });
  }
  // ---- a world's own file: which of its things are in, and which are put away
  const park = reach && !src ? parkable(o.doc).map((id) => ({ id, out: false })) : [];
  function parking(centres) {
    let away = 0; for (const p of park) { const a = host.at(p.id); if (!a) continue; const [x, z, r, still] = a; let d = 1e9; for (const c of centres) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - r - c.r);
      if (p.out) { if (d <= LEAD) { p.out = false; host.back(p.id); } } else if (d > SQUARE + LEAD && still) { p.out = true; host.away(p.id); } if (p.out) away++; } S.away = away;
  }
  const W = {
    stats: S, source: src, squares: mine, solid, wood, get on() { return on; },
    // who the world is there for: whoever is played, as far as the reach goes, and a little round everybody else who is up and about
    centres() { const a = host.centres(); player = a[0] || { x: 0, z: 0 }; return a; },
    update(dt) {
      const all = W.centres(); if (!all.length) return 0; const t0 = now(), going = { x: player.vx || 0, z: player.vz || 0 }; let most = host.budget ?? 3; time += dt;
      if (src) { const c = all.map((a, i) => ({ x: a.x, z: a.z, r: i ? Math.min(a.r ?? KEEP, KEEP) : on ? R : 1e4 }));
        most -= solid.update(all.map((a, i) => ({ x: a.x, z: a.z, r: i ? 24 : SOLID })), going, most); most -= mine.update(c, going, Math.max(0.3, most)); if (wood) most -= wood.update([{ x: player.x, z: player.z, r: src.sight * factor }], going, Math.max(0.3, most)); if (host.quilt) most -= host.quilt.update(player.x, player.z, Math.max(0.6, most)); }
      else if (time >= asked) { asked = time + 0.2; if (on) parking(all.map((a, i) => ({ x: a.x, z: a.z, r: i ? KEEP : R }))); }
      const ms = now() - t0; spent.push([time, ms]); while (spent.length && spent[0][0] < time - 1) spent.shift(); S.ms = spent.reduce((a, [, m]) => a + m, 0); S.worst = Math.max(...spent.map(([, m]) => m)); count(); return ms;
    },
    // (filling: the same in small pieces, for a page that somebody is looking at)
    fill() { for (const _ of W.filling()); },
    *filling() { const all = W.centres(); if (src?.ahead && wood && all[0]) { const p = all[0], r = Math.min(360, src.sight * factor), L = []; for (let j = Math.floor((p.z - r) / SQUARE); j <= (p.z + r) / SQUARE; j++) for (let i = Math.floor((p.x - r) / SQUARE); i <= (p.x + r) / SQUARE; i++) { const d = apart(p.x, p.z, i, j); if (d <= r + LEAD) L.push([d, i, j]); } L.sort((a, b) => b[0] - a[0]); for (const [, i, j] of L) src.ahead.plants(i, j); }      // (the furthest first: by the time the page comes to the woods it finds them there)
 if (!src) { parking(all.map((a, i) => ({ x: a.x, z: a.z, r: i ? KEEP : R }))); count(); return; } const p = all[0] || { x: 0, z: 0 }; yield* solid.filling(all.length ? all.map((a, i) => ({ x: a.x, z: a.z, r: i ? 24 : SOLID })) : [{ ...p, r: SOLID }]); yield* mine.filling([{ x: p.x, z: p.z, r: R }, ...all.slice(1).map((a) => ({ x: a.x, z: a.z, r: Math.min(a.r ?? KEEP, KEEP) }))]); if (wood) yield* wood.filling([{ x: p.x, z: p.z, r: Math.min(360, src.sight * factor) }]);      // (the woods near by at once, those at the horizon in the seconds after)
      if (host.quilt) { if (host.quilt.filling) yield* host.quilt.filling(p.x, p.z); else host.quilt.fill(p.x, p.z); } count(); },
    // the country has changed (its source says where: engine/lands/source.js). firm: the ground and what one stands on only, while a hand is still at it
    again(box, firm) { solid?.again(box); host.quilt?.again?.(box); if (firm) return; left.clear(); mine?.again(box); wood?.again(box); },
    // off: everything is there, as if there were no such thing as reach (a country made by rules has no end: of it only the reach can be let go)
    set(v) { on = !!v; if (!on) for (const p of park) if (p.out) { p.out = false; host.back(p.id); } asked = 0; count(); },
    dispose() { src?.end?.(); for (const q of [mine, solid, wood]) q?.clear(); host.quilt?.dispose(); for (const p of park) if (p.out) { p.out = false; host.back(p.id); } },
  };
  function count() { S.on = on; S.squares = mine ? mine.here.size : 0; S.coming = (mine?.coming || 0) + (solid?.coming || 0) + (wood?.coming || 0) + (host.quilt?.stats.coming || 0); S.tiles = host.quilt?.stats.tiles || 0; S.made = (mine?.made || 0); }
  return W;
}
