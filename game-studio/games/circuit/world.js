// Quayside circuit: three laps round a road between a harbour and the fields behind it, against three other cars. A template: the track
// is a road like any other (road:way: a line of places) with gates on it, and the cars are cars with the Drives behaviour and (for
// the rivals) a bot. The land is level ground beside the sea (ground.land coast).
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { cast } from '../cast.js';
import { harbour, COL } from '../harbour.js';

const LAND = { type: 'meadow', land: 'coast', size: 560, relief: 30, scale: 90, level: 29, seed: 23, water: true, erosion: 1, gullies: 26, ridges: 0.5, detail: 5, grass: 26000, grassTall: 0.75, mix: 'meadow' };

// the middle of the road, as a closed loop of points [x, z]; the start line is at the origin and the cars set off towards +z
const LOOP = [[0, 0], [0, 45], [-12, 78], [-45, 92], [-85, 86], [-108, 60], [-112, 22], [-92, -2], [-112, -28], [-104, -62], [-70, -80], [-28, -74], [-4, -46]];
const HALF = 7;                                                  // half the road's width

// a smooth closed curve through the points (Catmull-Rom), sampled about every `step` metres: [{ x, z, yaw }]
function course(pts, step) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n], len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(1, Math.round(len / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3), df = (a, b, c, d) => 0.5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t2);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]), yaw: Math.atan2(df(p0[0], p1[0], p2[0], p3[0]), df(p0[1], p1[1], p2[1], p3[1])) }); }
  }
  return out;
}

export function circuitWorld(cat) {
  const store = createStore(newWorld('Quayside circuit'), cat), ops = [], add = (kind, pos, o = {}) => ops.push({ op: 'add', entity: { kind, pos, ...o } }), r2 = (v) => +v.toFixed(2), DEG = 180 / Math.PI;
  for (const [k, v] of Object.entries({ 'game.goal': 'race', 'game.target': 3, 'game.title': 'Quayside circuit', 'game.brief': 'Three laps through the gates against three others. Brake before a bend, not in it; close behind another car you are faster.',
    'camera.mode': 'chase', 'camera.dist': 10, 'camera.pitch': 13, ...Object.fromEntries(Object.entries(LAND).map(([k, v]) => ['ground.' + k, v])), 'look.grass': 'blades', 'look.trees': 'grown', 'water.sea': 'wind', 'water.height': 0.3, 'water.length': 11, 'water.direction': 60, 'water.chop': 0.5, 'water.foam': 0.45, 'water.clear': 6, 'water.colour': [0.06, 0.27, 0.31],
    hour: 9.3, 'look.dof': 0.2, 'look.fog': 0.0013, 'look.hazeHigh': 0.3, 'look.motion': 0.5, 'look.contrast': 1.06, 'look.saturation': 0.92, 'look.vignette': 0.28, 'look.shadowFar': 34, 'look.clouds': 0.42, 'look.warmth': 0.1, 'look.split': 0.24, 'look.skyLight': 1.25, 'look.bloom': 0.4, 'look.wind': 1.1, 'sound.music': 'race', 'sound.tune': 2, 'sound.air': 'none' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const C = course(LOOP, 3), N = C.length, side = (c, d) => [r2(c.x - Math.cos(c.yaw) * d), r2(c.z + Math.sin(c.yaw) * d)];      // a point d metres to the right of the road's middle (negative: left)

  // -- the cars: yours on the front row, three rivals behind
  // (old racing cars where this build has them, each in a paint of its own; else cars put together from boxes)
  const old = !!cat.kinds['asset:gen_racer'], CAR = old ? 'asset:gen_racer' : 'vehicle:car', wears = (color) => (old ? { paint: color } : { color, trim: [0.12, 0.12, 0.13] });
  add(CAR, [-3, 0, 2], { name: 'Your car', p: old ? { paint: [0.72, 0.13, 0.09] } : {}, c: { player: {}, drive: { top: 29, ...(old ? { power: 9.5, grip: 1, drives: 'rear' } : {}) } } });
  const rivals = [['Blue car', [0.13, 0.27, 0.56], [3, 0, -5], 26.5], ['Yellow car', [0.80, 0.58, 0.10], [-3, 0, -12], 27.5], ['White car', [0.84, 0.83, 0.78], [3, 0, -19], 25.5]];
  // (the white car has a mind: it watches how you drive, and drives more and more that way itself as what it has learned earns trust)
  for (const [name, color, pos, top] of rivals) add(CAR, pos, { name, p: wears(color), c: { drive: { top, power: 8.5, ...(old ? { grip: 1, drives: 'rear' } : {}) }, bot: { mode: 'race', pace: { 'Yellow car': 0.95, 'Blue car': 0.91, 'White car': 0.88 }[name] }, ...(name === 'White car' ? { mind: { learns: 'player' } } : {}) } });

  // -- the gates, in the order they are to be taken; the last one is the finish line, just behind the grid
  const gateAt = [8, 20, 31, 44, 56, 68, 78, 88, 100, 112, 124, N - 9].map((i) => C[Math.min(N - 1, Math.round(i * N / 133))]);
  gateAt.forEach((c, i) => add('item:gate', [r2(c.x), 0, r2(c.z)], { name: i === gateAt.length - 1 ? 'Finish line' : 'Gate ' + (i + 1), rot: [0, r2(c.yaw * DEG), 0], p: { width: HALF * 2 + 3, height: 4.8, color: i === gateAt.length - 1 ? [0.92, 0.92, 0.9] : [0.95, 0.62, 0.16] }, c: { trigger: { action: 'checkpoint', reach: HALF + 1.5, once: false } } }));

  // -- the road itself, with its lines and kerbs, and cones and tyres on the outside of every bend
  add('road:way', [0, 0, 0], { name: 'The track', locked: true, p: { line: LOOP, width: HALF * 2, closed: true, lines: true, kerbs: true, mat: 'asphalt' } });
  for (let i = 0; i < N; i += 3) {
    const a = C[i], b = C[(i + 3) % N]; let turn = b.yaw - a.yaw; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    if (Math.abs(turn) < 0.07) continue; const p = side(a, (turn > 0 ? 1 : -1) * (HALF + 1.2));                // turning left (yaw rising): the outside is the right
    add(i % 2 ? 'asset:cone' : 'asset:tire', [p[0], 0, p[1]], i % 2 ? {} : { rot: [90, r2(a.yaw * DEG), 0], pos: [p[0], 0.13, p[1]] });
  }
  add('mark:hatch', [0, 0, -3.2], { name: 'Start grid', p: { size: [HALF * 2 - 1, 1.2], stripe: 0.3, gap: 0.3, color: [0.9, 0.9, 0.88] } });

  // ---- round it: the quay on the one side, the fields on the other
  const T = createTerrain(LAND), W = T.water, has = (kind) => !!cat.kinds[kind], still = (kind, [x, y, z], o = {}) => { if (has(kind)) add(kind, [r2(x), r2(y), r2(z)], { body: 'fixed', locked: true, ...o }); }, { crane, hang, stack, bollard } = harbour(still);
  // -- the quay: dressed stone along the level shore, bollards, two cranes, sheds with their doors to the road, and what waits for a ship
  still('shape:box', [28.4, -7, 1], { name: 'Quay', p: { size: [5.2, 7.06, 196], color: [0.62, 0.60, 0.55], mat: 'flagstones' } }); still('shape:box', [30.7, 0.05, 1], { name: 'Kerb', p: { size: [0.6, 0.24, 196], color: [0.70, 0.67, 0.61], mat: 'stone' } }); still('build:slab', [18.6, 0, 1], { name: 'Paving', body: 'none', p: { size: [15.2, 190], bay: 0, border: false, mat: 'cobbles' } });
  for (let z = -88; z <= 94; z += 14) bollard(30.0, 0.05, z);
  { const [x, y] = crane(21.8, -50, 1, 40, 12.5); hang(x, y, -50, 7.2, COL.yellow, { to: [0, 1.6, 0], seconds: 7, pause: 1.5 }); crane(21.8, 66, 1, 52, 12); }
  for (const [z, manner, seed, width] of [[-80, 'tar', 5, 8.6], [-68.5, 'red', 11, 8], [42, 'blue', 14, 8.4], [52.5, 'red', 23, 7.6], [82, 'grey', 31, 8.2]]) still('house:shed', [19.6, 0, z], { name: 'Shed', rot: [0, -90, 0], p: { manner, seed, width, depth: 10, height: 3.8, lit: 1, wear: 0.4 } });
  stack(18.6, -38.5, 'blue', 'yellow'); stack(18.8, -35.6, 'red'); stack(19.0, 31.6, 'teal', 'white'); stack(18.8, 28.6, 'grey', 'red'); stack(19.1, 74.6, 'green'); stack(19.4, -59, 'white', 'teal');
  for (const z of [-28, -14, 0, 14, 28]) still('asset:gen_streetlamp', [19.8, 0, z], { rot: [0, 180, 0] }); for (const [i, z] of [[0, -22], [1, -8], [2, 20]]) still('item:flag', [12.4, 0, z], { name: 'Pennant', body: 'none', p: { height: 5.4, color: [COL.red, COL.yellow, COL.blue][i].map((v) => Math.min(1, v * 1.35)) } });
  // -- the harbour: a tug alongside, boats at their moorings, a light on the headland
  const lie = (kind, x, z, yaw, o = {}, sink = 0) => { if (has(kind) && W - T.heightAt(x, z) > 1.3) add(kind, [r2(x), r2(W - sink), r2(z)], { rot: [0, yaw, 0], ...o }); }, moored = (m) => ({ float: { ballast: 0.9, moored: m } });
  lie('asset:gen_tug', 35.6, -10, 4, { name: 'Tug', c: moored(1.4) }, 1.3); lie('asset:gen_seaplane', 58, 34, 200, { name: 'Seaplane', c: moored(3) }, 0.5); lie('asset:gen_dinghy', 33.6, 22, 8, { name: 'Dinghy', c: moored(1) }, 0.3);
  for (const [x, z, yaw, cloth] of [[70, -40, 40, [0.64, 0.25, 0.15]], [96, 12, 160, [0.91, 0.87, 0.77]], [62, 84, 20, [0.24, 0.40, 0.55]], [128, 70, 80, [0.70, 0.52, 0.18]]]) lie('vehicle:boat', x, z, yaw, { name: 'Boat at its mooring', p: { trim: cloth.map((v) => v * 0.9), driver: 'nobody' }, c: { sail: { cloth, wind: 0.1 }, ...moored(3) } }, 0.23);
  { let best = null; for (let z = 150; z <= 250; z += 5) for (let x = -20; x <= 70; x += 5) { const y = T.heightAt(x, z), sea = T.heightAt(x + 22, z) < W, v = y - Math.abs(z - 190) * 0.03; if (y > W + 4 && sea && T.normalAt(x, z, 6)[1] > 0.8 && (!best || v > best.v)) best = { x, z, y, v }; } if (best) still('asset:gen_lighthouse', [best.x, best.y - 0.8, best.z], { name: 'Light on the headland', scale: 1.4 }); }
  // -- the fields: a farm in the middle of the track, dry walls and fences along it, trees one can tell the bends by
  still('house:farmhouse', [-50, 0, 34], { name: 'Farmhouse', rot: [0, 150, 0], p: { manner: 'white', seed: 6, lit: 1 } }); still('house:storehouse', [-37, 0, 40], { name: 'Store', rot: [0, 200, 0], p: { manner: 'boards', seed: 3, lit: 1 } }); still('house:shed', [-63, 0, 24], { name: 'Barn', rot: [0, 100, 0], p: { manner: 'red', width: 9, depth: 12, height: 4, seed: 12, lit: 1 } }); still('house:well', [-43, 0, 24], { name: 'Well' }); still('asset:gen_tractor', [-55, 0, 14], { name: 'Tractor', rot: [0, 60, 0], c: {} }); still('asset:gen_scarecrow', [-30, 0, 8], { name: 'Scarecrow', rot: [0, 120, 0] }); still('house:cottage', [-40, 0, -34], { name: 'Cottage', rot: [0, 40, 0], p: { manner: 'thatch', seed: 9, lit: 1 } });
  const clear = (x, z, m) => C.every((c) => Math.hypot(c.x - x, c.z - z) > HALF + m); { let s = 11, n = 0; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, KINDS = ['tree:oak', 'tree:birch', 'tree:maple', 'tree:oak', 'tree:spruce', 'tree:birch', 'tree:cherry'], had = [[-50, 34, 12], [-37, 40, 8], [-63, 24, 11], [-43, 24, 4], [-40, -34, 9], [-55, 14, 5]]; for (let i = 0; n < 34 && i < 900; i++) { const x = -132 + 142 * R(), z = -98 + 200 * R(); if (!clear(x, z, 5.5) || had.some(([u, v, k]) => Math.hypot(u - x, v - z) < k)) continue; had.push([x, z, 9]); still(KINDS[n % KINDS.length], [x, 0, z], { rot: [0, Math.round(R() * 360), 0], p: { seed: 1 + n % 3, size: r2(0.8 + R() * 0.35) } }); n++; } }
  for (const [i, off, kind] of [[24, 11, 'road:wall'], [27, 11, 'road:wall'], [66, -11, 'road:fence'], [70, -11, 'road:fence'], [104, 11, 'road:wall'], [108, 11, 'road:wall'], [140, -11, 'road:fence'], [144, -11, 'road:fence']]) { const c = C[i % N], [x, z] = side(c, off); if (clear(x, z, 1.5)) still(kind, [x, -0.05, z], { rot: [0, r2(c.yaw * DEG + 90), 0], p: { length: kind === 'road:wall' ? 7 : 8, seed: i } }); }
  still('nature:belt', [-50, 0, 0], { name: 'Woods on the hills', p: { inner: 122, outer: 205, far: 218, trees: 70, boulders: 30, shrubs: 160, flowers: 60, farTrees: 240, seed: 14 } });
  // (a barrel on each pallet where this build has barrels; two drums where it has not)
  for (const [x, z] of [[11, 4], [11, 9], [12, 14], [11, -10]]) { add('asset:pallet', [x, 0, z], { rot: [0, (x * z * 7) % 30 - 15, 0] }); if (cat.kinds['asset:barrel']) add('asset:barrel', [x, 0.211, z], { rot: [0, (x * z * 13) % 360, 0] }); else { add('asset:drum', [x + 0.2, 0.21, z + 0.1]); add('asset:drum', [x - 0.3, 0.21, z - 0.2]); } }
  // -- the pit side of the start straight, and screens round the bends: models of NVIDIA's, each left out if this build does not have it
  const A = (id) => cat.kinds['asset:' + id], put = (id, x, y, z, yaw = 0, o = {}) => { if (A(id)) add('asset:' + id, [r2(x), r2(y), r2(z)], { rot: [0, r2(yaw), 0], ...o }); };
  for (let i = 0; i < 8; i++) put('fence', 8.7, 0, -27 + i * 1.5, 90);                                   // a pit wall of safety fence before the line
  for (let i = 0; i < 8; i++) put('post', 8.5, 0, 5 + i * 3, i * 47);                                    // and posts after it (they stop short of the first bend's tyres)
  put('floorsign', 9.6, 0, -30.5, 200); put('floorsign', 9.4, 0, 44, 20); put('rollladder', 17.6, 0, -2.4, -90); put('stepladder', 13.2, 0, -9.6, 40); put('woodcrate', 12.6, 0, -13.4, 10); put('woodcrate', 12.62, 0.19, -13.38, 24); put('drum', 13.3, 0, -13.2); put('drum', 13.62, 0, -13.05, 70); put('bicycle', 18.5, 0, 6.5, 100); put('tricycle', 18.2, 0, 8.6, 80);
  // a rack of tyres: the rack is bolted down, the tyres lie in stacks on both of its shelves
  if (A('rack') && A('rack').decks && A('tire')) { const rx = 15.2, rz = -4, tr = A('tire').size[0] / 2, tw = A('tire').size[2]; put('rack', rx, 0, rz, 90, { name: 'Tyre rack', body: 'fixed' });
    A('rack').decks.forEach((d, level) => { for (let k = -1; k <= 1; k++) for (let i = 0; i < (level ? 1 : 2) + (k === 0 ? 1 : 0); i++) add('asset:tire', [r2(rx - tr), r2(d.y + 0.002 + i * (tw + 0.002) + tw / 2), r2(rz - k * 1.15)], { rot: [90, 90, 0] }); }); }
  // screens on the outside of the tighter bends, set along the road and well back from it
  for (let i = 4; i < N; i += 7) { const a = C[i], b = C[(i + 3) % N]; let turn = b.yaw - a.yaw; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    if (Math.abs(turn) < 0.16) continue; const p = side(a, (turn > 0 ? 1 : -1) * (HALF + 3.4)); put('barrier', p[0], 0, p[1], a.yaw * DEG - 90); }
  // the pit: a camper van, somebody who waves the flag, and a few who came to watch; sandbags where a car that misses the bend would go
  put('gen_van', 17.6, 0, -13.5, -78, { c: {} }); for (const [who, x, z, yaw, act, name] of [['dockhand', 9.4, -5.2, -90, 'wave', 'Flag'], ['racer', 13.6, -11.4, -60, 'talk', 'Spare driver'], ['courier', 10.6, 6.8, -100, 'cheer', 'Spectator'], ['tenant', 10.9, 8.1, -80, 'cheer', 'Spectator'], ['weaver', 10.5, 11.6, -95, 'idle', 'Spectator']]) { const c = cast(cat, who, { act }); if (c.kind !== 'figure:villager') add(c.kind, [x, 0, z], { name, rot: [0, yaw, 0], p: c.p }); }
  for (let i = 9; i < N; i += 11) { const a = C[i], b = C[(i + 3) % N]; let turn = b.yaw - a.yaw; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI; if (Math.abs(turn) < 0.2) continue; const p = side(a, (turn > 0 ? 1 : -1) * (HALF + 5.2)); put('gen_barricade', p[0], 0, p[1], a.yaw * DEG + (turn > 0 ? 90 : -90), { body: 'fixed' }); }
  store.apply(ops, { label: 'Lay out the circuit' });
  store.doc.meta.notes = 'A circuit of about 520 m, on a road whose line can be moved (its line is the places it goes through). Gates are taken in order; the last is the finish line. The rivals are cars with a racing bot: change their top speed to change how hard the race is. The white car also has a Mind (a small ruv-FANN network): it learns to drive from whoever plays, and what it learned can be kept in the world.';
  return store.doc;
}
