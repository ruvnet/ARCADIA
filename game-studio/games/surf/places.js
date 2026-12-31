// More places to surf, each with a wave of another kind and something of its own to do there. They are all the land "bay" (a beach in a long bow, a headland to its north, the open sea
// to the east), with another seed, another height of land, another hour and other water; what differs most is the wave (engine/surf/kinds.js: WAVES) and how it is laid across the bay.
//
//   The long point   a long wall from the end of the headland right across the bay, late in the afternoon      a trick run: points against the clock
//   Glass reef       a short, hollow wave over a reef, at noon, in clear water                                  a list: five things to do, one after another
//   Town beach       two peaks that break both ways before a seafront, with four others in the water            a trick run
//   Last light       low, slow rollers at sunset, on a long board                                               a heat with time to spare
//
// How a wave is laid: where whoever rides it sets off, and where they are to end up. The place where a wave breaks runs along its crest at `peel` while the wave itself goes on at about
// 5.6 m/s for each root of a metre it is high; so the pocket crosses the water at an angle to both, and it is that line which is drawn here from one place to another (layOf).
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';
import { WAVES } from '../../engine/surf/kinds.js';

const BASE = {
  'ground.type': 'meadow', 'ground.land': 'bay', 'ground.size': 620, 'ground.vista': 300, 'ground.relief': 34, 'ground.scale': 92, 'ground.level': 14, 'ground.seed': 3, 'ground.water': true, 'ground.erosion': 0.8, 'ground.gullies': 22, 'ground.ridges': 0.6, 'ground.detail': 5, 'ground.grass': 24000, 'ground.grassTall': 1.1, 'ground.mix': 'dune',
  'water.height': 0.12, 'water.length': 4, 'water.direction': 90, 'water.chop': 0.35, 'water.foam': 0.3, 'water.clear': 14, 'water.colour': [0.03, 0.34, 0.36],
  'look.fog': 0.0007, 'look.clouds': 0.3, 'look.warmth': 0.04, 'look.split': 0.2, 'look.contrast': 1.04, 'look.dof': 0, 'look.bloom': 0.15, 'look.wind': 1.2, 'look.grass': 'blades', 'look.trees': 'grown',
  'camera.mode': 'follow', 'camera.dist': 9, 'camera.pitch': 14, 'camera.yaw': 300, 'game.goal': 'heat', 'game.target': 7, 'game.time': 180, 'game.fall': -30,
  'sound.music': 'flight', 'sound.tune': 3, 'sound.musicVolume': 0.35, 'sound.air': 'water', 'sound.airVolume': 0.8,
};
const DEG = 180 / Math.PI, r2 = (v) => +v.toFixed(2);
// a wave of this kind laid so that its pocket runs from one place to another: which way it has to be turned, and how far along its crest it has to break
export const layOf = (kind, p, from, to) => { const d = { ...WAVES[kind]?.[2], ...p }, H = d.height ?? 1.8, V = d.peel ?? 5.5, c = 5.6 * Math.sqrt(H), hand = d.side === 'left' ? -1 : 1, dx = to[0] - from[0], dz = to[1] - from[1], far = Math.hypot(dx, dz); return { rot: r2((Math.atan2(dx, dz) + hand * Math.atan2(V, c)) * DEG), length: Math.round(far * V / Math.hypot(V, c)) }; };

function place(cat, P) {
  const SET = { ...BASE, ...P.settings }, store = createStore(newWorld(SET['game.title']), cat), ops = [], ground = Object.fromEntries(Object.entries(SET).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v])), T = createTerrain(ground), W = T.water, has = (kind) => !!cat.kinds[kind];
  const put = (kind, x, y, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(y), r2(z)], ...o } }); }, land = (kind, x, z, o = {}) => { const { up = 0, ...rest } = o; put(kind, x, T.heightAt(x, z) + up, z, rest); };
  for (const [k, v] of Object.entries(SET)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const { shore, cape } = T.places, [ax, az] = cape.from, [bx, bz] = cape.to, along = (u, off = 0) => { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); return [ax + dx * u - dz / l * off, az + dz * u + dx / l * off]; };      // (a place on the headland: how far out along its back, and how many metres to its side that looks into the bay)
  const sand = (z, t) => [shore(z) - t, z], on = (kind, z, t, o) => { const [x, y] = sand(z, t); land(kind, x, y, o); }, face = (x, z, to) => r2(Math.atan2(to[0] - x, to[1] - z) * DEG);
  const X = { cat, T, W, put, land, along, sand, on, face, shore, tip: [bx, bz], has };

  // -- the waves
  const breaks = P.breaks(X).map((b) => { const lay = b.to ? layOf(b.kind.slice(12), b.p, b.at, b.to) : { rot: b.rot, length: b.p?.length }; put(b.kind, b.at[0], W, b.at[1], { name: b.name, rot: [0, lay.rot, 0], p: { ...b.p, ...(lay.length ? { length: lay.length } : {}) } }); return { ...b, ...lay }; });
  // -- whoever is played, and the others: each set down in the water by the wave that is to be theirs
  const who = has('figure:surfer') && cat.kinds['figure:surfer'].person ? { kind: 'figure:surfer', p: {} } : cast(cat, 'surfer', { role: 'plain', hue: 5 }), can = cat.kinds[who.kind]?.params || {};
  P.riders.forEach(([name, board, bold, cloth, tall, at = 0, more, spot], i) => { const b = breaks[at], yaw = b.rot / DEG, inn = spot ? spot[0] : -3, by = spot ? spot[1] : 2 + i * 3, x = b.at[0] + Math.sin(yaw) * inn + Math.cos(yaw) * by, z = b.at[1] + Math.cos(yaw) * inn - Math.sin(yaw) * by;      // (spot: metres towards the shore, and along the break, from where it begins, and how far they are turned from facing the sea; else just beyond it)
    ops.push({ op: 'add', entity: { kind: who.kind, name, pos: [r2(x), W, r2(z)], rot: [0, r2(b.rot + 180 + (spot?.[2] || 0)), 0], p: { ...who.p, ...(cloth && can.cloth ? { cloth } : {}), ...(tall && can.tall ? { tall } : {}) }, c: i ? { walk: {}, surf: { board, bold, help: 1, ...more } } : { player: {}, walk: {}, surf: { board, teach: true, help: bold, ...more } } } }); });
  P.dress(X, breaks);
  put('nature:belt', 0, 0, 0, { name: 'Scrub and stones', locked: true, p: { inner: 18, outer: 150, far: 210, trees: 6, boulders: 26, shrubs: 120, flowers: 60, farTrees: 40, seed: SET['ground.seed'] + 2, ...P.belt } });
  store.apply(ops, { label: SET['game.title'] }); store.doc.meta.notes = P.notes; return store.doc;
}
// what several of them have: people on the sand who look out at the water, boards stood in it, houses behind the dunes
const people = (X, list, look) => { for (const [id, z, t, act] of list) { const c = cast(X.cat, id, { role: 'plain', hue: z | 0, act }), [x] = X.sand(z, t); X.on(c.kind, z, t, { name: X.cat.kinds[c.kind]?.label || 'Somebody', rot: [0, X.face(x, z, look), 0], p: c.p, body: 'fixed' }); } };
const boards = (X, list) => list.forEach(([board, z, t, color, stripe, yaw, lies]) => X.on('prop:surfboard', z, t, { name: 'Board', rot: [0, yaw, 0], p: { board, color, stripe, ...(lies ? { lies: 'on the ground' } : {}) } }));
const houses = (X, list) => list.forEach(([kind, x, z, yaw, p]) => X.land(kind, x, z, { name: X.cat.kinds[kind]?.label || 'House', rot: [0, yaw, 0], body: 'fixed', p }));
const trees = (X, list) => list.forEach(([kind, x, z, seed, more], i) => X.land(kind, x, z, { rot: [0, i * 73 % 360, 0], p: { seed, ...more } }));

// ------------------------------------------------------------------------------------------------ The long point
const POINT = {
  settings: { 'ground.seed': 8, 'ground.relief': 42, 'ground.scale': 100, hour: 15.6, 'look.clouds': 0.2, 'look.warmth': 0.1, 'look.contrast': 1.05, 'water.colour': [0.03, 0.30, 0.40], 'water.clear': 16, 'sound.tune': 5,
    'game.goal': 'session', 'game.target': 40000, 'game.time': 180, 'game.goals': 'surf long 120 | Ride 120 metres on one wave\nsurf lip | Turn hard off the lip\nsurf combo 8000 | Join tricks worth 8,000 points\nsurf spin 360 | Turn right round in the air and land it\nsurf points 80000 | Make 80,000 points', 'game.next': 'town', 'game.title': 'The long point', 'game.brief': 'Three minutes on a long wave, late in the afternoon. Every trick counts, and tricks joined together count many times over. 40,000 points and the afternoon is yours.' },
  breaks: (X) => [{ kind: 'water:break-point', name: 'The point', at: [X.tip[0] - 12, X.tip[1] + 38], to: [X.shore(150) + 62, 150], p: { side: 'left', dolphins: 3, whales: 0, birds: 10, seed: 6, blown: 0.6 } }],
  riders: [['You', 'short', 0.8], ['Noa', 'fish', 0.85, [0.85, 0.45, 0.12], 1.02], ['Ines', 'long', 0.55, [0.50, 0.26, 0.58], 0.96]],
  dress(X, [wave]) {
    { const [x, z] = X.along(0.88, 3); X.land('house:tower', x, z, { name: 'The watch tower', body: 'fixed', rot: [0, 30, 0], p: { seed: 4, manner: 'old', storeys: 3 } }); }
    [[0.97, -2, 2, 85, 0.9], [0.93, 6, 3, 90, 1.0], [0.78, 7, 1, 75, 0.85], [0.66, 10, 2, 90, 1.0], [0.52, 15, 3, 95, 1.05], [0.40, 12, 1, 80, 0.95], [0.26, 22, 2, 95, 1.1], [0.15, 9, 3, 80, 1.0]].forEach(([u, off, seed, age, size], i) => { const [x, z] = X.along(u, off); X.land('tree:blackpine', x, z, { name: 'Pine', rot: [0, i * 67 % 360, 0], p: { seed, age, size } }); });
    [[1.03, 12, 3.0, 3], [1.06, 2, 2.4, 8], [0.96, 22, 2.6, 11], [0.84, 28, 2.0, 2], [0.70, 34, 2.8, 7], [0.56, 40, 2.2, 14]].forEach(([u, off, r, seed]) => { const [x, z] = X.along(u, off), y = X.T.heightAt(x, z); if (y < X.W + 1.5) X.put('plant:boulder', x, Math.max(y - r * 0.25, X.W - r * 1.05), z, { name: 'Rock', p: { radius: r, seed } }); });
    const look = wave.at; X.on('asset:gen_van', 70, 30, { name: 'The van', rot: [0, 250, 0], body: 'fixed', p: { paint: [0.80, 0.62, 0.22] } }); X.on('prop:signpost', 58, 24, { name: 'Sign', rot: [0, 80, 0] }); X.on('prop:bench', 84, 16, { name: 'Bench', rot: [0, 96, 0] });
    boards(X, [['short', 66, 22, [0.95, 0.93, 0.86], [0.20, 0.45, 0.60], 60], ['fish', 68, 22.5, [0.96, 0.78, 0.30], [0.94, 0.92, 0.86], 48], ['long', 74, 12, [0.92, 0.90, 0.84], [0.80, 0.30, 0.18], 30, true]]);
    people(X, [['courier', 80, 12, 'idle'], ['weaver', 86, 13.5, 'talk'], ['dockhand', 88, 12.4, 'listen'], ['farmer', 130, 8, 'idle']], look);
    houses(X, [['house:cottage', -36, 40, 84, { seed: 5, manner: 'slate' }], ['house:cottage', -44, 92, 98, { seed: 8, manner: 'white' }], ['house:shed', -12, 70, 90, { manner: 'tar', seed: 2, width: 5.2, depth: 7.4 }]]);
    trees(X, [['tree:oak', -54, 60, 1], ['tree:oak', -52, 112, 2], ['tree:birch', -28, 56, 1], ['tree:blackpine', -16, 118, 2], ['tree:oak', -64, 20, 3]]);
    X.put('vehicle:boat', X.tip[0] + 70, X.W - 0.23, X.tip[1] + 150, { name: 'Coming home', rot: [0, 250, 0], p: { color: [0.30, 0.22, 0.16] }, c: { sail: { cloth: [0.86, 0.80, 0.66] }, float: { moored: 5 } } });
  },
  notes: 'Surfing for points. The thing called The point is a long point wave: it begins to break off the end of the headland and its pocket runs right across the bay to the middle of the beach. settings.game.goal is session: settings.game.target points before settings.game.time is up. Noa and Ines surf it too.',
};

// ------------------------------------------------------------------------------------------------ Glass reef
const REEF = {
  settings: { 'ground.seed': 12, 'ground.relief': 14, 'ground.scale': 84, 'ground.grass': 14000, hour: 11.8, 'look.clouds': 0.12, 'look.warmth': 0.02, 'look.contrast': 1.06, 'water.colour': [0.02, 0.52, 0.50], 'water.clear': 30, 'water.chop': 0.25, 'sound.tune': 8,
    'game.goal': 'quest', 'game.time': 300, 'game.goals': 'surf tube 3 | Stay under the lip for 3 seconds\nsurf snap | Snap at the top of the wave\nsurf spin 180 | Turn half round in the air and land it\nsurf grab | Take hold of the board in the air\nsurf tube 5 | Stay under the lip for 5 seconds', 'game.next': 'bank', 'game.title': 'Glass reef', 'game.brief': 'Five things to do over the reef at noon, one after another, and five minutes to do them in. The wave is short, fast and hollow, and most of them happen under its lip.',
    'game.quest': 'surf wave | Ride a wave to its end\nsurf tube 2 | Get under the lip and stay there for two seconds\nsurf air | Fly off the lip and land it\nsurf tube 4 | Four seconds under the lip\nsurf combo 12000 | Join tricks worth 12,000 points' },
  breaks: () => [{ kind: 'water:break-reef', name: 'The reef', at: [238, 16], to: [134, 62], p: { side: 'left', dolphins: 2, whales: 1, birds: 8, seed: 3 } }],
  riders: [['You', 'short', 0.8], ['Tane', 'short', 0.95, [0.10, 0.10, 0.12], 1.04]],
  dress(X, [wave]) {
    // the reef shows: heads of rock that stand up from the bottom to just over the water, to seaward of where the wave first stands up (the water is five metres deep there, and clear: they go all the way down)
    [[20, -16, 3.4, 2], [30, -2, 3.0, 5], [22, 12, 3.2, 9], [36, -26, 2.8, 12], [42, 10, 2.6, 4]].forEach(([dx, dz, r, seed]) => { const x = wave.at[0] + dx, z = wave.at[1] + dz, bed = X.T.heightAt(x, z); const R = Math.max(r, (X.W + 0.9 - bed) * 0.6); X.put('plant:boulder', x, X.W + 0.9 - R, z, { name: 'Reef', p: { radius: r2(R), seed } }); });
    X.on('hamlet:pier', 96, -2, { name: 'Jetty', rot: [0, 90, 0], body: 'fixed', p: { length: 14, drop: 3 } }); { const [x] = X.sand(102, -17); X.put('asset:gen_dinghy', x, X.W - 0.1, 102, { name: 'Dinghy', rot: [0, 200, 0], p: X.cat.kinds['asset:gen_dinghy']?.params.driver ? { driver: 'nobody' } : {}, c: { float: { moored: 3 } } }); }
    houses(X, [['house:shed', X.shore(70) - 26, 70, 92, { manner: 'blue', seed: 3, width: 4.2, depth: 5.2, height: 2.8 }], ['house:shed', X.shore(84) - 27, 84, 86, { manner: 'red', seed: 6, width: 4.2, depth: 5.2, height: 2.8 }], ['house:shed', X.shore(120) - 30, 120, 96, { manner: 'grey', seed: 9, width: 5, depth: 6.4, height: 3 }]]);
    boards(X, [['short', 72, 12, [0.95, 0.94, 0.90], [0.10, 0.55, 0.55], 64], ['short', 73.6, 12.6, [0.20, 0.22, 0.26], [0.92, 0.90, 0.84], 52], ['fish', 86, 10, [0.93, 0.60, 0.28], [0.96, 0.94, 0.88], 40, true]]);
    people(X, [['weaver', 78, 9, 'idle'], ['fisherman', 97, 2.5, 'idle'], ['reed', 80, 10, 'talk']], wave.at);
    for (const [x, z, many, long, wide, seed, species] of [[-30, 60, 26, 90, 44, 4, 'camphor'], [-22, 130, 18, 70, 36, 7, 'camphor'], [-50, -10, 14, 60, 40, 2, 'mixed']]) X.land('tree:wood', x, z, { name: 'Trees', rot: [0, 0, 0], body: 'fixed', p: { species, many, area: [long, wide], gap: 5, kinds: 2, age: 70, ages: 0.35, seed } });
    trees(X, [['tree:bamboo', X.shore(60) - 34, 60, 1], ['tree:bamboo', X.shore(92) - 36, 92, 2], ['tree:fern', X.shore(76) - 30, 76, 1], ['tree:fern', X.shore(112) - 33, 112, 2], ['tree:camphor', X.shore(100) - 44, 100, 3, { age: 80 }], ['tree:bamboo', X.shore(132) - 38, 132, 3]]);
    { const [x, z] = X.along(0.92, 2); X.land('tree:camphor', x, z, { name: 'The old tree', rot: [0, 20, 0], p: { seed: 5, age: 140, size: 1.1 } }); }
  },
  belt: { trees: 10, boulders: 14, shrubs: 160, flowers: 90 },
  notes: 'Surfing in clear water at noon. The thing called The reef is a hollow reef wave: short and fast, with room under its lip, and rocks awash where it first stands up. settings.game.goal is quest, and settings.game.quest is a list of things to do on a wave, one a line (surf wave, surf tube 2, surf air, surf combo 12000, each with what the player is told after a bar); settings.game.time is how long there is for all of it. Tane surfs it too.',
};

// ------------------------------------------------------------------------------------------------ Town beach
const TOWN = {
  settings: { 'ground.seed': 5, 'ground.relief': 16, 'ground.scale': 92, hour: 9.4, 'look.clouds': 0.58, 'look.warmth': 0, 'look.contrast': 1.02, 'water.colour': [0.05, 0.30, 0.33], 'water.clear': 10, 'water.chop': 0.45, 'sound.tune': 2,
    'game.goal': 'session', 'game.target': 30000, 'game.time': 150, 'game.goals': 'surf birds | Fly through the birds\nsurf dolphin | Fly when a dolphin does\nsurf grab | Take hold of the board in the air\nsurf score 8 | Ride a wave worth 8\nsurf points 60000 | Make 60,000 points', 'game.next': 'reef', 'game.title': 'Town beach', 'game.brief': 'Two and a half minutes at the town\u2019s own peaks, with half the town in the water. The waves break both ways, and often. 30,000 points wins it.' },
  breaks: (X) => [{ kind: 'water:break-peak', name: 'First peak', at: [X.shore(36) + 80, 36], rot: -90, p: { dolphins: 2, birds: 12, seed: 2 } }, { kind: 'water:break-peak', name: 'Second peak', at: [X.shore(124) + 90, 124], rot: -90, p: { height: 1.5, period: 9, seed: 7 } }],
  riders: [['You', 'short', 0.8], ['Kai', 'fish', 0.85, [0.78, 0.24, 0.16], 1.05], ['Lena', 'long', 0.45, [0.85, 0.72, 0.15], 0.95], ['Mo', 'long', 0.5, [0.20, 0.52, 0.30], 0.95, 1], ['Rui', 'short', 0.9, [0.75, 0.80, 0.86], 1.0, 1]],
  dress(X, [a, b]) {
    // the front: a terrace of houses and shops that look out to sea, a walk before them with lamps and benches, stalls, and flags where it is safe to swim
    const front = (z, t) => [X.shore(z) - t, z]; let n = 0;
    for (let z = 6; z <= 150; z += 7.2, n++) { if (n % 7 === 4) { z += 3; continue; } const [x] = front(z, 52 + 2 * Math.sin(n * 1.7)), shop = n % 3 === 1; X.land(shop ? 'house:shop' : n % 5 === 2 ? 'house:brickhouse' : 'house:townhouse', x, z, { name: shop ? 'Shop' : 'House', rot: [0, 90, 0], body: 'fixed', p: { seed: 3 + n, manner: shop ? ['old', 'white', 'green'][n % 3] : n % 5 === 2 ? ['red', 'stock', 'painted'][n % 3] : ['white', 'old', 'red', 'dark'][n % 4], storeys: 2 + (n % 4 === 0 ? 1 : 0), beside: 'both' } }); }
    for (let z = 12; z <= 148; z += 19) { X.on('prop:lamppost', z, 39, { name: 'Lamp', rot: [0, 90, 0], body: 'fixed', p: { seed: z | 0 } }); if ((z | 0) % 2) X.on('prop:bench', z + 6, 37.5, { name: 'Bench', rot: [0, 96, 0] }); }
    X.on('asset:gen_stall', 58, 36, { name: 'Stall', rot: [0, 90, 0], body: 'fixed' }); X.on('asset:gen_stall', 104, 36.5, { name: 'Stall', rot: [0, 86, 0], body: 'fixed' }); X.on('prop:signpost', 80, 35, { name: 'Sign', rot: [0, 80, 0] });
    for (const [z, color] of [[20, [0.90, 0.16, 0.14]], [56, [0.95, 0.80, 0.12]], [96, [0.95, 0.80, 0.12]], [142, [0.90, 0.16, 0.14]]]) X.on('item:flag', z, 6, { name: 'Flag', body: 'fixed', p: { height: 3, color } });
    X.on('hamlet:pier', 84, -2, { name: 'The pier', rot: [0, 90, 0], body: 'fixed', p: { length: 14, drop: 3 } });
    boards(X, [['short', 30, 14, [0.95, 0.93, 0.86], [0.86, 0.32, 0.16], 62], ['long', 32, 14.6, [0.96, 0.78, 0.30], [0.94, 0.92, 0.86], 50], ['fish', 44, 11, [0.38, 0.66, 0.64], [0.95, 0.94, 0.90], 71, true], ['long', 110, 12, [0.93, 0.92, 0.88], [0.10, 0.42, 0.52], 80], ['short', 118, 13, [0.90, 0.45, 0.32], [0.97, 0.90, 0.72], 30], ['fish', 126, 9, [0.22, 0.24, 0.30], [0.90, 0.88, 0.80], 44, true]]);
    people(X, [['dockhand', 26, 10, 'wave'], ['weaver', 34, 9.2, 'talk'], ['reed', 36.5, 10.5, 'listen'], ['courier', 60, 30, 'idle'], ['merchant', 59, 33.5, 'talk'], ['farmer', 72, 8, 'idle'], ['child', 90, 6, 'wave'], ['cook', 105, 33.5, 'idle'], ['fisherman', 86, 1.5, 'idle'], ['dancer', 122, 11, 'talk'], ['scout', 124.5, 10.2, 'listen'], ['porter', 140, 30, 'idle']], [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2]);
    trees(X, [['tree:maple', X.shore(4) - 44, 4, 1], ['tree:maple', X.shore(50) - 43, 50, 2], ['tree:maple', X.shore(98) - 43, 98, 3], ['tree:maple', X.shore(152) - 44, 152, 1], ['tree:oak', -70, 30, 2], ['tree:oak', -64, 120, 1]]);
    X.put('vehicle:boat', a.at[0] + 120, X.W - 0.23, 90, { name: 'Out past the peaks', rot: [0, 10, 0], p: { color: [0.20, 0.34, 0.46] }, c: { sail: { cloth: [0.92, 0.90, 0.84] }, float: { moored: 5 } } });
  },
  belt: { inner: 24, trees: 4, boulders: 10, shrubs: 70, flowers: 40 },
  notes: 'Surfing for points before a seafront. First peak and Second peak are beach peaks: each breaks to both sides of where it stands, over and over. Everybody waits at the peak they are nearest to and shares its waves with whoever else is there; paddle along the beach to change. settings.game.goal is session: settings.game.target points before settings.game.time is up.',
};

// ------------------------------------------------------------------------------------------------ Last light
const DUSK = {
  settings: { 'ground.seed': 9, 'ground.relief': 30, 'ground.scale': 92, hour: 17.75, 'look.living': 0.7, 'look.clouds': 0.42, 'look.warmth': 0.12, 'look.contrast': 1.03, 'look.bloom': 0.22, 'water.colour': [0.04, 0.25, 0.36], 'water.clear': 12, 'water.chop': 0.2, 'look.wind': 0.6, 'sound.tune': 6,
    'game.goal': 'heat', 'game.target': 8, 'game.time': 240, 'game.goals': 'surf wave | Ride a roller to its end\nsurf long 100 | Ride 100 metres on one wave\nsurf five | Walk to the nose and hang five\nsurf score 7 | Ride a wave worth 7\nsurf ten | Stay on the nose and hang ten', 'game.next': 'point', 'game.title': 'Last light', 'game.brief': 'Four minutes of slow, soft water as the sun goes down behind the land. A long board, long rides, and nothing to hurry for. Riding along the open face, hold Nose and walk to the front of the board. Your best two waves count.' },
  breaks: (X) => [{ kind: 'water:break-rollers', name: 'The rollers', at: [X.tip[0] - 14, X.tip[1] + 46], to: [X.shore(128) + 40, 128], p: { side: 'left', dolphins: 4, whales: 1, birds: 16, seed: 5 } }],
  riders: [['You', 'long', 1], ['Mo', 'long', 0.5, [0.20, 0.52, 0.30], 0.95], ['Ada', 'long', 0.6, [0.80, 0.78, 0.70], 1.0]],
  dress(X, [wave]) {
    { const [x, z] = X.along(0.90, 2); X.land('asset:gen_lighthouse', x, z, { name: 'The light', body: 'fixed', rot: [0, 40, 0], up: -0.4, scale: 1.4 }); }
    [[0.985, -3, 2, 80, 0.95], [0.94, -6, 1, 72, 0.85], [0.80, 6, 1, 70, 0.8], [0.62, 9, 3, 80, 1.0], [0.50, -2, 2, 60, 0.85], [0.36, 8, 1, 85, 1.0], [0.20, 5, 3, 75, 0.95]].forEach(([u, off, seed, age, size], i) => { const [x, z] = X.along(u, off); X.land('tree:blackpine', x, z, { name: 'Pine', rot: [0, i * 67 % 360, 0], p: { seed, age, size } }); });
    [[1.02, 14, 3.4, 3], [1.05, 3, 2.6, 8], [0.95, 24, 2.8, 11], [0.76, 33, 3.0, 7], [0.52, 43, 3.2, 15]].forEach(([u, off, r, seed]) => { const [x, z] = X.along(u, off), y = X.T.heightAt(x, z); if (y < X.W + 1.5) X.put('plant:boulder', x, Math.max(y - r * 0.25, X.W - r * 1.05), z, { name: 'Rock', p: { radius: r, seed } }); });
    // a fire on the sand with people round it, and lanterns stuck in the sand on the way up to the houses
    X.on('effect:campfire', 70, 12, { name: 'Fire' }); X.on('prop:bench', 72.8, 14.6, { name: 'Bench', rot: [0, 96, 0] }); X.on('prop:bench', 67.4, 14.2, { name: 'Bench', rot: [0, 80, 0] }); X.on('prop:firewood', 66, 16.5, { name: 'Firewood', rot: [0, 40, 0] });
    for (const [z, t] of [[62, 18], [60, 26], [58, 34], [78, 19], [80, 27]]) X.on('asset:gen_lantern', z, t, { name: 'Lantern', body: 'fixed' });
    people(X, [['dockhand', 73.5, 10.5, 'talk'], ['weaver', 70, 9, 'listen'], ['reed', 67.5, 10.6, 'listen'], ['cook', 71.6, 14, 'idle'], ['fisherman', 40, 3.5, 'idle'], ['courier', 100, 7, 'idle']], wave.at);
    boards(X, [['long', 58, 13, [0.96, 0.92, 0.82], [0.72, 0.26, 0.16], 62], ['long', 56.4, 13.6, [0.93, 0.92, 0.88], [0.10, 0.42, 0.52], 50], ['long', 84, 9, [0.90, 0.70, 0.36], [0.96, 0.94, 0.88], 30, true]]);
    houses(X, [['house:cottage', -34, 30, 78, { seed: 4, manner: 'white', lit: 1 }], ['house:cottage', -42, 62, 95, { seed: 7, manner: 'thatch', lit: 1 }], ['house:cottage', -36, 100, 104, { seed: 9, manner: 'slate', lit: 1 }], ['house:shed', -10, 66, 90, { manner: 'blue', seed: 3, width: 5.2, depth: 7.4 }]]);
    trees(X, [['tree:oak', -52, 44, 1], ['tree:oak', -50, 82, 2], ['tree:birch', -28, 48, 1], ['tree:birch', -25, 84, 2], ['tree:oak', -60, 116, 1], ['tree:blackpine', -14, 116, 2]]);
    X.on('effect:fireflies', 90, 30, { name: 'Fireflies' });
    X.put('vehicle:boat', X.tip[0] + 60, X.W - 0.23, X.tip[1] + 130, { name: 'Lying off', rot: [0, 200, 0], p: { color: [0.24, 0.30, 0.36] }, c: { sail: { cloth: [0.62, 0.30, 0.20] }, float: { moored: 5 } } });
  },
  notes: 'Surfing slow water at sunset. The thing called The rollers is low, soft and slow, and spills for a long way: its pocket runs from the end of the headland right across the bay. Whoever is played has a long board. settings.game.goal is heat: the best two waves have to come to settings.game.target. Mo and Ada surf it too.',
};

// ------------------------------------------------------------------------------------------------ Thunder bank
const BANK = {
  settings: { 'ground.seed': 14, 'ground.relief': 46, 'ground.scale': 104, 'ground.deep': 16, hour: 8.3, 'look.clouds': 0.72, 'look.warmth': -0.03, 'look.contrast': 1.08, 'look.fog': 0.0012, 'look.wind': 2.2, 'water.colour': [0.03, 0.22, 0.27], 'water.clear': 9, 'water.height': 0.3, 'water.length': 7, 'water.chop': 0.5, 'water.foam': 0.45, 'sound.music': 'mist', 'sound.tune': 4, 'sound.airVolume': 0.9,
    'game.goal': 'heat', 'game.target': 9, 'game.time': 240, 'game.goals': 'surf wave | Ride a big wave to its end\nsurf sling | Let the rope sling you onto a wave\nsurf long 150 | Ride 150 metres on one wave\nsurf air | Fly off a big wave and land it\nsurf score 8 | Ride a wave worth 8', 'game.next': 'cove', 'game.title': 'Thunder bank', 'game.brief': 'Waves as high as a house, far out over a bank, on a cold bright morning. Nobody paddles into these: a ski tows you in. Hold Tow as the set comes, let go as the wave lifts you, and stay ahead of it. Your best two waves count.' },
  breaks: (X) => [{ kind: 'water:break-big', name: 'The bank', at: [X.tip[0] + 44, X.tip[1] + 62], to: [X.shore(170) + 88, 170], p: { side: 'left', dolphins: 0, whales: 1, birds: 14, seed: 9 } }],
  riders: [['You', 'short', 0.9, null, null, 0, { tow: true }]],
  dress(X, [wave]) {
    { const [x, z] = X.along(0.90, 2); X.land('asset:gen_lighthouse', x, z, { name: 'The light', body: 'fixed', rot: [0, 40, 0], up: -0.4, scale: 1.4 }); }
    // rocks awash off the end of the headland, to seaward of where the wave first stands up
    [[30, -44, 3.6, 3], [46, -30, 3.0, 6], [22, -62, 4.2, 8], [58, -52, 2.8, 11]].forEach(([dx, dz, r, seed]) => { const x = wave.at[0] + dx, z = wave.at[1] + dz, bed = X.T.heightAt(x, z), R = Math.max(r, (X.W + 1.1 - bed) * 0.55); X.put('plant:boulder', x, X.W + 1.1 - R, z, { name: 'Rock', p: { radius: r2(R), seed } }); });
    houses(X, [['house:shed', X.shore(96) - 28, 96, 90, { manner: 'grey', seed: 4, width: 5, depth: 6.4, height: 3 }], ['house:shed', X.shore(112) - 30, 112, 84, { manner: 'red', seed: 8, width: 4.2, depth: 5.2, height: 2.8 }]]);
    boards(X, [['short', 100, 11, [0.93, 0.92, 0.88], [0.86, 0.32, 0.16], 58], ['short', 101.8, 11.5, [0.16, 0.18, 0.22], [0.90, 0.84, 0.30], 44], ['long', 108, 9, [0.90, 0.88, 0.80], [0.12, 0.36, 0.50], 50, true]]);
    people(X, [['fisherman', 104, 6, 'idle'], ['weaver', 106, 7, 'talk'], ['reed', 99, 5, 'idle']], wave.at);
    [[0.80, 6, 1, 70, 0.9], [0.62, 9, 3, 80, 1.0], [0.46, -2, 2, 60, 0.85], [0.30, 8, 1, 85, 1.0]].forEach(([u, off, seed, age, size], i) => { const [x, z] = X.along(u, off); X.land('tree:blackpine', x, z, { name: 'Pine', rot: [0, i * 67 % 360, 0], p: { seed, age, size } }); });
    for (const [x, z, many, long, wide, seed] of [[-34, 70, 22, 90, 44, 3], [-26, 150, 16, 70, 36, 6]]) X.land('tree:wood', x, z, { name: 'Trees', rot: [0, 0, 0], body: 'fixed', p: { species: 'mixed', many, area: [long, wide], gap: 5, kinds: 2, age: 70, ages: 0.35, seed } });
  },
  belt: { trees: 8, boulders: 30, shrubs: 120, flowers: 30 },
  notes: 'Big waves, and a ski to get onto them. The thing called The bank is a wave five and a half metres high that breaks far out, where the water is deep (settings.ground.deep is 16: how deep this bay becomes; a wave fades where the water is shallower than nine tenths of its height). Whoever is played has Towed in on in their Surfs behaviour: a ski with a driver waits beside them, the action button held as a wave comes is its rope, and let go as the wave lifts them it leaves them on the wave at speed. settings.game.goal is heat: the best two waves count.',
};

// A ski of one's own: a cove with a bar across it where waves stand up one after another, and a peak nearer in; nobody surfs here.
const COVE = {
  settings: { 'ground.seed': 21, 'ground.relief': 22, 'ground.scale': 96, 'ground.deep': 9, hour: 10.4, 'look.clouds': 0.3, 'look.warmth': 0.03, 'look.contrast': 1.05, 'water.colour': [0.02, 0.40, 0.46], 'water.clear': 18, 'water.chop': 0.3, 'sound.music': 'flight', 'sound.tune': 6,
    'game.goal': 'session', 'game.target': 20000, 'game.time': 180, 'game.goals': 'surf air | Leave the water and land it\nsurf spin 360 | Spin right round in the air\nsurf flip | Go right over and land it\nsurf combo 10000 | Join tricks worth 10,000 points\nsurf points 50000 | Make 50,000 points', 'game.next': 'surf', 'game.title': 'Spray cove', 'game.brief': 'A ski of your own, a cove with waves standing up across it, and three minutes. Ride out at them and fly: spin it, flip it, roll it, and bring it down the way it left. Hold Hop as a wave comes to go higher. 20,000 points wins it.' },
  breaks: (X) => [{ kind: 'water:break', name: 'The bar', at: [X.shore(150) + 185, 150], rot: -90, p: { height: 2.3, length: 150, side: 'right', peel: 6.2, character: 0.45, period: 8, waves: 6, lull: 7, vary: 0.25, blown: 0.3, dolphins: 2, birds: 10, seed: 4 } },
    { kind: 'water:break-peak', name: 'The inside', at: [X.shore(238) + 88, 238], rot: -90, p: { height: 1.4, period: 7, seed: 9 } }],
  riders: [['You', 'short', 0.85, null, null, 0, { rides: 'ski' }, [116, 26, 42]], ['Sol', 'short', 0.9, [0.80, 0.30, 0.12], 1.0, 1, { rides: 'ski', stripe: [0.92, 0.72, 0.10] }, [34, 8]]],
  dress(X, [bar]) {
    // a slip and a shed where the skis are kept, people who watch from the sand, buoys that mark the way out past the bar
    houses(X, [['house:shed', X.shore(70) - 26, 70, 92, { manner: 'grey', seed: 6, width: 6.5, depth: 8, height: 3.2 }], ['house:shed', X.shore(96) - 30, 96, 86, { manner: 'red', seed: 3, width: 4.4, depth: 5.4, height: 2.8 }]]);
    people(X, [['fisherman', 76, 6, 'idle'], ['weaver', 80, 7, 'talk'], ['reed', 88, 5, 'idle'], ['fisherman', 120, 8, 'talk']], bar.at);
    trees(X, [['tree:blackpine', X.shore(30) - 40, 30, 3, { age: 70 }], ['tree:blackpine', X.shore(52) - 52, 52, 7, { age: 85 }], ['tree:blackpine', X.shore(130) - 44, 130, 5, { age: 60 }], ['tree:blackpine', X.shore(176) - 50, 176, 2, { age: 80 }]]);
  },
  belt: { trees: 8, boulders: 18, shrubs: 120, flowers: 50 },
  notes: 'A ski to ride, for points. Whoever has Surfs with Rides set to ski sits on a ski of their own, which goes by itself: the stick steers it and sets its pace, and off the face of a wave it flies. The thing called The bar is a line of waves that stand up one after another across the cove, six to a set; The inside is a smaller peak nearer the sand. settings.game.goal is session: settings.game.target points before settings.game.time is up. Sol rides a ski too, and is a bot. A wave only stands where the water is deeper than nine tenths of its height (settings.ground.deep).',
};

export const pointWorld = (cat) => place(cat, POINT), reefWorld = (cat) => place(cat, REEF), townWorld = (cat) => place(cat, TOWN), duskWorld = (cat) => place(cat, DUSK), bankWorld = (cat) => place(cat, BANK), coveWorld = (cat) => place(cat, COVE);
