// First light: a heat of surfing in a bay under a headland, just after the sun has come up over the sea. The wind blows off the land, the swell comes in in sets, breaks off the end of the rock and peels
// away from it down the bay, so that the sun stands behind the wave. It is here for the waves (docs/SURF.md): the kind "Waves that break", the behaviour Surfs, the goal of a heat, and the land "bay", which
// tells this world where its water's edge is and where the headland runs, so that another seed is another bay with the same game in it.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

export const SURF = {
  'ground.type': 'meadow', 'ground.land': 'bay', 'ground.size': 620, 'ground.vista': 300, 'ground.relief': 34, 'ground.scale': 92, 'ground.level': 14, 'ground.seed': 3, 'ground.water': true, 'ground.erosion': 0.8, 'ground.gullies': 22, 'ground.ridges': 0.6, 'ground.detail': 5, 'ground.grass': 24000, 'ground.grassTall': 1.1, 'ground.mix': 'dune',
  'water.height': 0.12, 'water.length': 4, 'water.direction': 90, 'water.chop': 0.35, 'water.foam': 0.3, 'water.clear': 14, 'water.colour': [0.03, 0.34, 0.36],
  hour: 6.75, 'look.fog': 0.0007, 'look.clouds': 0.34, 'look.warmth': 0.06, 'look.split': 0.22, 'look.contrast': 1.04, 'look.dof': 0, 'look.bloom': 0.15, 'look.wind': 1.2, 'look.grass': 'blades', 'look.trees': 'grown',
  'camera.mode': 'follow', 'camera.dist': 9, 'camera.pitch': 14, 'camera.yaw': 300, 'game.goal': 'heat', 'game.target': 7, 'game.time': 180, 'game.goals': 'surf wave | Ride a wave to its end\nsurf snap | Snap at the top of the wave\nsurf score 6 | Ride a wave worth 6\nsurf air | Fly off the lip and land it\nsurf tube 1 | Stay under the lip for a second', 'game.next': 'dusk', 'game.title': 'First light', 'game.brief': 'Three minutes, and the best two waves count. Paddle for a wave, stand up, and ride it along: down for speed, up to the lip, down again.', 'game.fall': -30,
  'sound.music': 'flight', 'sound.tune': 3, 'sound.musicVolume': 0.35, 'sound.air': 'water', 'sound.airVolume': 0.8,
};

export function surfWorld(cat) {
  const store = createStore(newWorld('First light'), cat), ops = [], ground = Object.fromEntries(Object.entries(SURF).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v])), T = createTerrain(ground), W = T.water, r2 = (v) => +v.toFixed(2), has = (kind) => !!cat.kinds[kind];
  const put = (kind, x, y, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(y), r2(z)], ...o } }); }, land = (kind, x, z, o = {}) => { const { up = 0, ...rest } = o; put(kind, x, T.heightAt(x, z) + up, z, rest); };
  for (const [k, v] of Object.entries(SURF)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const { shore, cape } = T.places, [ax, az] = cape.from, [bx, bz] = cape.to, along = (u, off = 0) => { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); return [ax + dx * u - dz / l * off, az + dz * u + dx / l * off]; };      // (a place on the headland: how far out along its back, and how many metres to its side that looks into the bay)

  // -- the wave: it begins to break off the end of the headland and runs away from it down the bay. The first is small, and they grow from set to set
  const at = [bx - 5, bz + 75]; put('water:break', at[0], W, at[1], { name: 'The point', rot: [0, -94, 0], p: { height: 2.4, length: 86, side: 'left', peel: 6.6, character: 0.82, period: 11, waves: 4, lull: 9, vary: 0.35, build: 1, blown: 0.85, dolphins: 4, whales: 1, birds: 14, seed: 4 } });
  // -- you, in the water beyond it already
  const who = cat.kinds['figure:surfer']?.person ? { kind: 'figure:surfer', p: {} } : cat.kinds['figure:racer']?.person ? { kind: 'figure:racer', p: { cloth: [0.06, 0.15, 0.20] } } : cast(cat, 'surfer', { role: 'plain', hue: 5 }); ops.push({ op: 'add', entity: { kind: who.kind, name: 'You', pos: [r2(at[0] + 2), W, r2(at[1] + 4)], rot: [0, 90, 0], p: who.p, c: { player: {}, walk: {}, surf: { teach: true, help: 0.8 } } } });
  // -- two who are out here most mornings: they sit beside you, take the waves that are theirs, and leave every third to you alone
  [['Kai', 'fish', 0.85, [0.78, 0.24, 0.16], 1.05], ['Mo', 'long', 0.5, [0.20, 0.52, 0.30], 0.95]].forEach(([name, board, bold, cloth, tall], i) => ops.push({ op: 'add', entity: { kind: who.kind, name, pos: [r2(at[0] + 2), W, r2(at[1] + 9 + i * 4)], rot: [0, 90, 0], p: { ...who.p, ...(cat.kinds[who.kind]?.params.cloth ? { cloth } : {}), ...(cat.kinds[who.kind]?.params.tall ? { tall } : {}) }, c: { walk: {}, surf: { board, bold, help: 1 } } } }));

  // -- the headland: a light at its end, pines bent over by the wind along its back, rocks that have come down from it lying in the water
  { const [x, z] = along(0.90, 2); land('asset:gen_lighthouse', x, z, { name: 'The light', body: 'fixed', rot: [0, 40, 0], up: -0.4, scale: 1.4 }); }
  [[0.985, -3, 2, 80, 0.95], [0.962, 5, 3, 90, 1.05], [0.94, -6, 1, 72, 0.85], [0.80, 6, 1, 70, 0.8], [0.74, -4, 2, 90, 0.9], [0.62, 9, 3, 80, 1.0], [0.55, 14, 1, 95, 1.05], [0.50, -2, 2, 60, 0.85], [0.41, 17, 3, 100, 1.1], [0.36, 8, 1, 85, 1.0], [0.27, 22, 2, 95, 1.1], [0.20, 5, 3, 75, 0.95], [0.12, 26, 1, 90, 1.05]].forEach(([u, off, seed, age, size], i) => { const [x, z] = along(u, off); land('tree:blackpine', x, z, { name: 'Pine', rot: [0, i * 67 % 360, 0], p: { seed, age, size } }); });
  { const lie = -Math.atan2(bz - az, bx - ax) * 180 / Math.PI; for (const [u, off, many, long, wide, seed] of [[0.36, 0, 34, 118, 34, 4], [0.86, -7, 7, 34, 15, 8]]) { const [x, z] = along(u, off); land('tree:wood', x, z, { name: 'Pines', rot: [0, r2(lie), 0], body: 'fixed', p: { species: 'blackpine', many, area: [long, wide], gap: 5, kinds: 2, age: 78, ages: 0.35, seed } }); } }
  [[1.02, 14, 3.4, 3], [1.05, 3, 2.6, 8], [1.09, -8, 2.0, 5], [0.95, 24, 2.8, 11], [0.86, 29, 2.1, 2], [0.76, 33, 3.0, 7], [0.63, 37, 2.4, 14], [0.52, 43, 3.2, 15], [0.43, 47, 2.2, 16], [1.13, 9, 1.4, 19]].forEach(([u, off, r, seed]) => { const [x, z] = along(u, off), y = T.heightAt(x, z); if (y < W + 1.5) put('plant:boulder', x, Math.max(y - r * 0.25, W - r * 1.05), z, { name: 'Rock', p: { radius: r, seed } }); });

  // -- the beach: somebody has a fire going, boards stand in the sand, people have come down to watch
  const sand = (z, t) => [shore(z) - t, z], on = (kind, z, t, o) => { const [x, y] = sand(z, t); land(kind, x, y, o); }, sea = (z, t) => { const [x] = sand(z, t); return Math.atan2(at[0] - 70 - x, at[1] + 40 - z) * 180 / Math.PI; };
  on('effect:campfire', 74, 12, { name: 'Fire' }); on('prop:bench', 76.8, 14.6, { name: 'Bench', rot: [0, 96, 0] }); on('prop:firewood', 71, 16, { name: 'Firewood', rot: [0, 40, 0] });
  [['short', 62, 14, [0.95, 0.93, 0.86], [0.86, 0.32, 0.16], 62], ['long', 60.4, 14.6, [0.96, 0.78, 0.30], [0.94, 0.92, 0.86], 50], ['fish', 58.9, 14.2, [0.38, 0.66, 0.64], [0.95, 0.94, 0.90], 71], ['long', 95, 11, [0.93, 0.92, 0.88], [0.10, 0.42, 0.52], 80]].forEach(([board, z, t, color, stripe, yaw]) => on('prop:surfboard', z, t, { name: 'Board', rot: [0, yaw, 0], p: { board, color, stripe } }));
  on('prop:surfboard', 88, 8, { name: 'Board', rot: [0, 30, 0], p: { board: 'short', lies: 'on the ground', color: [0.90, 0.45, 0.32], stripe: [0.97, 0.90, 0.72] } });
  for (const [id, z, t, act] of [['dockhand', 78.5, 10, 'wave'], ['weaver', 74.5, 9.2, 'talk'], ['reed', 72, 10.5, 'listen'], ['fisherman', 40, 3.5, 'idle'], ['courier', 98, 7, 'idle'], ['farmer', 113, 9, 'idle']]) { const c = cast(cat, id, { role: 'plain', hue: z | 0, act }); on(c.kind, z, t, { name: cat.kinds[c.kind]?.label || 'Somebody', rot: [0, r2(sea(z, t)), 0], p: c.p, body: 'fixed' }); }
  put('vehicle:boat', bx + 62, W - 0.23, bz + 128, { name: 'Out early', rot: [0, 200, 0], p: { color: [0.24, 0.30, 0.36], ...(cat.kinds['vehicle:boat']?.params.driver?.options.includes('fisherman') ? { driver: 'fisherman' } : {}) }, c: { sail: { cloth: [0.62, 0.30, 0.20] }, float: { moored: 5 } } });

  // -- behind the dunes: a shed for the boards, three cottages, and trees that keep the wind off them
  const inland = (kind, x, z, o) => land(kind, x, z, { body: 'fixed', ...o }); inland('house:shed', -10, 62, { name: 'Board shed', rot: [0, 90, 0], p: { manner: 'blue', seed: 3, width: 5.2, depth: 7.4 } });
  [[-34, 26, 78, 4, 'white'], [-42, 58, 95, 7, 'thatch'], [-36, 96, 104, 9, 'white']].forEach(([x, z, yaw, seed, manner]) => inland('house:cottage', x, z, { name: 'Cottage', rot: [0, yaw, 0], p: { seed, manner } }));
  [['tree:oak', -52, 40, 1], ['tree:oak', -50, 78, 2], ['tree:birch', -28, 44, 1], ['tree:birch', -25, 80, 2], ['tree:oak', -60, 112, 1], ['tree:blackpine', -14, 112, 2], ['tree:blackpine', -18, 8, 3], ['tree:birch', -44, 118, 1]].forEach(([kind, x, z, seed], i) => land(kind, x, z, { rot: [0, i * 73 % 360, 0], p: { seed } }));
  put('nature:belt', 0, 0, 0, { name: 'Scrub and stones', locked: true, p: { inner: 18, outer: 150, far: 210, trees: 6, boulders: 26, shrubs: 120, flowers: 60, farTrees: 40, seed: 5 } });

  store.apply(ops, { label: 'First light' });
  store.doc.meta.notes = 'Surfing. The thing called The point is where the waves begin to break and which way they run from there; its height, its character (from crumbling to hollow) and its sets are its own settings. The land is a bay, and the wave stands where the headland ends, so another ground.seed makes another bay with the same game in it. The first set is small and teaches; settings.game.target is what the best two waves have to come to.';
  return store.doc;
}
