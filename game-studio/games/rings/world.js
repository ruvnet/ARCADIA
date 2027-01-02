// Island rings: take a seaplane up a channel between two islands, round the head of the western one, and home over its hills, through
// eleven rings in order. A template: the land is a ground setting (a strait, carved by rain), the rings are rings with a checkpoint
// trigger, the aeroplane has the Flies behaviour. The course asks the land where the channel runs and how high everything on
// the way is, so another seed is another course.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

const LAND = { type: 'meadow', land: 'strait', size: 900, relief: 64, scale: 190, level: 24, seed: 9, water: true, erosion: 1, gullies: 32, ridges: 0.6, detail: 5, grass: 16000, grassTall: 0.8 };

export function ringsWorld(cat) {
  const store = createStore(newWorld('Island rings'), cat), ops = [], r1 = (v) => +v.toFixed(1), DEG = 180 / Math.PI, has = (kind) => !!cat.kinds[kind], add = (kind, pos, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: pos.map(r1), ...o } }); };
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(LAND).map(([k, v]) => ['ground.' + k, v])), 'water.sea': 'wind', 'water.swell': 0.3, 'water.swellLength': 70, 'water.swellDirection': 320, 'water.height': 0.5, 'water.length': 16, 'water.direction': 20, 'water.chop': 0.5, 'water.foam': 0.5, 'water.clear': 7, 'water.colour': [0.08, 0.33, 0.36], 'game.goal': 'race', 'game.target': 1, 'game.lives': 3, 'game.title': 'Island rings',
    'game.brief': 'Fly through the rings in order. The stick banks and climbs; Boost on the straights. Mind the cliffs.', 'camera.mode': 'chase', 'camera.dist': 17, 'camera.pitch': 13, hour: 14.7, 'look.fog': 0.00065, 'look.dof': 0.1, 'look.clouds': 0.46, 'look.warmth': 0.12, 'look.split': 0.28, 'look.contrast': 1.05, 'look.bloom': 0.24, 'look.skyLight': 1.2, 'look.wind': 1.2,
    'sound.music': 'flight', 'sound.tune': 3, 'sound.air': 'wind', 'sound.airVolume': 0.4 })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const T = createTerrain(LAND), W = T.water, floor = (x, z) => Math.max(T.heightAt(x, z), W), at = (s, z) => { const [cx, w] = T.places.channel(z); return [cx + s * w, z]; };

  // -- the course: in from the sea, up the channel, round the head of the island, and home over the hills to the strip. Each ring sits as high over whatever lies
  // on the way to it as it is told to: [where, how high over that, how far to either side of the way is looked at]
  const R = 6.5, plan = [[at(0, -300), 15], [at(0.24, -205), 19], [at(-0.22, -112), 13], [at(0.1, -20), 24], [at(-0.2, 74), 14], [at(0.22, 168), 20], [at(0, 262), 28], [[at(0, 330)[0] - 120, 366], 34], [[-96, 318], 30], [[-150, 176], 26], [[-44, 66], 24]];
  let from = [at(0, -410)[0], -410]; const course = plan.map(([[x, z], up]) => { let top = -1e9; const l = Math.hypot(x - from[0], z - from[1]), nx = -(z - from[1]) / l, nz = (x - from[0]) / l; for (let u = 0.35; u <= 1.001; u += 0.05) for (const k of [-9, 0, 9]) top = Math.max(top, floor(from[0] + (x - from[0]) * u + nx * k, from[1] + (z - from[1]) * u + nz * k)); from = [x, z]; return [x, z, top + up]; });
  add(has('asset:gen_seaplane') ? 'asset:gen_seaplane' : 'vehicle:plane', [at(0, -410)[0], W + 24, -410], { name: 'Your aeroplane', c: { player: {}, fly: {} } });
  course.forEach(([x, z, y], i) => { const n = course[Math.min(course.length - 1, i + 1)], p = course[Math.max(0, i - 1)], yaw = i ? Math.atan2(n[0] - p[0], n[1] - p[1]) : 0;
    add('item:ring', [x, y - R - 0.5, z], { name: i === course.length - 1 ? 'Last ring' : 'Ring ' + (i + 1), rot: [0, r1(yaw * DEG), 0], p: { radius: R, color: i === course.length - 1 ? [0.95, 0.95, 1.0] : [1.0, 0.78, 0.25] }, c: { trigger: { action: 'checkpoint', reach: R + 1.8, once: false } } }); });

  // -- where one flies from: a strip in the level middle of the island, its sheds, and the hamlet by the cove
  const land = (kind, x, z, yaw, o = {}) => add(kind, [x, T.heightAt(x, z) + (o.up || 0), z], { rot: [0, yaw, 0], ...o, up: undefined });
  add('build:slab', [0, 0, 0], { name: 'Airstrip', locked: true, rot: [0, 20, 0], p: { size: [13, 40], bay: 6, border: true } });
  land('house:shed', -14.5, 1, 110, { name: 'Hangar', p: { manner: 'red', width: 11, depth: 14, height: 4.6, seed: 4, lit: 1 } }); land('house:shed', -12, 17, 100, { name: 'Boat shed', p: { manner: 'tar', width: 7, depth: 9, seed: 8, lit: 1 } }); add('item:flag', [9.5, 0, 14], { name: 'Windsock', p: { height: 5, color: [0.95, 0.5, 0.15] }, c: {} });
  for (const [x, z, yaw, seed, manner] of [[14.5, -16, -70, 3, 'white'], [5, -21, -20, 9, 'slate'], [-20, -13, 60, 14, 'thatch'], [16.5, 2.5, -100, 21, 'slate']]) land('house:cottage', x, z, yaw, { name: 'Cottage', p: { manner, seed, lit: 1 } });
  add('asset:drum', [-5.6, 0, 9]); add('asset:drum', [-5.2, 0, 9.6]); add('asset:pallet', [-6.6, 0, 6], { rot: [0, 12, 0] }); for (const [sx, sz] of [[-7, -19], [7, -19], [-7, 19], [7, 19]]) add('asset:cone', [sx * 0.94 + sz * 0.342, 0, sz * 0.94 - sx * 0.342]);
  ops.push({ op: 'add', entity: { ...cast(cat, 'dockhand', { role: 'carpenter', hue: 2, act: 'wave' }), pos: [7.8, 0, -1], name: 'Ground crew', rot: [0, -70, 0] } });
  // farms on the slopes, wherever it is level enough for one
  { let n = 0; for (let i = 0; n < 9 && i < 300; i++) { const a = i * 2.39996, r = 46 + i * 1.05, x = Math.cos(a) * r - 40, z = Math.sin(a) * r * 1.5, y = T.heightAt(x, z); if (y < W + 5 || T.normalAt(x, z, 7)[1] < 0.965 || course.some(([u, v]) => Math.hypot(x - u, z - v) < 14)) continue; add(n % 3 === 2 ? 'house:storehouse' : 'house:farmhouse', [x, y, z], { name: 'Farm', rot: [0, r1((i * 47) % 360), 0], p: { seed: i + 1, lit: 1 } }); n++; } }

  // -- the water: boats under way or at their moorings, a tug, and a light on the cliffs at either mouth
  const moored = { float: { ballast: 0.9, moored: 4 } }; [[0.5, -240, 30, [0.64, 0.25, 0.15]], [-0.45, -150, 200, [0.91, 0.87, 0.77]], [0.4, -40, 80, [0.24, 0.40, 0.55]], [-0.1, 30, 130, [0.91, 0.87, 0.77]], [0.45, 120, 10, [0.70, 0.52, 0.18]], [-0.4, 220, 260, [0.64, 0.25, 0.15]]].forEach(([s, z, yaw, cloth]) => { const [x] = at(s, z); if (W - T.heightAt(x, z) > 1.5) add('vehicle:boat', [x, W - 0.23, z], { name: 'Boat', rot: [0, yaw, 0], scale: 1.5, p: { driver: 'nobody', trim: cloth.map((v) => v * 0.9) }, c: { sail: { cloth, wind: 0.1 }, ...moored } }); });
  { const [x] = at(-0.5, -4); if (W - T.heightAt(x, -4) > 1.5) add('asset:gen_tug', [x, W - 1.3, -4], { name: 'Tug', rot: [0, 12, 0], c: moored }); }
  for (const [z0, z1, name] of [[-330, -210, 'South light'], [230, 330, 'North light']]) { let best = null; for (let z = z0; z <= z1; z += 6) { const [cx, w] = T.places.channel(z); for (const side of [-1, 1]) for (let k = 0; k < 60; k += 5) { const x = cx + side * (w + k), y = T.heightAt(x, z), n = T.normalAt(x, z, 6)[1], v = Math.min(y, 40) - k * 0.25; if (y > W + 6 && n > 0.76 && (!best || v > best.v)) best = { x, z, y, v }; } } if (best) add('asset:gen_lighthouse', [best.x, best.y - 1, best.z], { name, scale: 1.7, locked: true }); }
  add('nature:belt', [-40, 0, 0], { name: 'Woods', locked: true, p: { inner: 34, outer: 240, far: 260, trees: 80, boulders: 60, shrubs: 260, flowers: 60, farTrees: 560, seed: 12 } });
  store.apply(ops, { label: 'Raise the islands' });
  store.doc.meta.notes = 'A flying course of eleven rings. The aeroplane cannot stall; touching the ground, the sea or a tree trunk is a crash and costs a life. The channel, the cliffs and the ring heights all follow the land: change ground.seed and the course is another one.';
  return store.doc;
}
