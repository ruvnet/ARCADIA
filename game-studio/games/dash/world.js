// Dockside dash: a side-on run along the tops of shipping containers, out along a mole in a sea channel. Jump the gaps, ride the
// lifts, mind the spikes and the still one, take the coins, reach the flag. A template: every piece is an ordinary thing with
// ordinary behaviours, so the level can be rebuilt in the studio or by asking.
// The run goes along x and is seen from the side, so what makes the picture lies behind it: the harbour on the mole (sheds, stacks,
// two cranes at work), boats at their moorings, and the channel between its shores with a light at the narrows.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { cast } from '../cast.js';
import { harbour, COL, TOP, LEN } from '../harbour.js';

const LAND = { type: 'meadow', land: 'strait', size: 560, relief: 46, scale: 130, level: 12, seed: 7, water: true, erosion: 1, gullies: 26, ridges: 0.6, detail: 5, grass: 12000, grassTall: 0.8, mix: 'alpine' };
const X0 = 30, Z0 = 8, RISE = 1.75;                              // where the run begins on that land, and how high the mole stands over the water

export function dashWorld(cat) {
  const T = createTerrain(LAND), W = T.water, H = +(W + RISE).toFixed(3), r2 = (v) => +v.toFixed(3), has = (kind) => !!cat.kinds[kind] || kind.startsWith('model:');
  const store = createStore(newWorld('Dockside dash'), cat), ops = [], place = (kind, pos, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: pos.map(r2), ...o } }); };
  const add = (kind, [x, y, z], o) => place(kind, [x + X0, y + H, z + Z0], o);      // (everything on the mole is measured from the start of the run)
  const set = (path, value) => ops.push({ op: 'set', id: 'world', path: 'settings.' + path, value });
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(LAND).map(([k, v]) => ['ground.' + k, v])), 'look.grass': 'blades', 'water.sea': 'wind', 'water.height': 0.22, 'water.length': 9, 'water.direction': 30, 'water.chop': 0.5, 'water.foam': 0.4, 'water.clear': 6, 'water.colour': [0.05, 0.20, 0.24],
    'game.goal': 'reach', 'game.lives': 3, 'game.fall': r2(H + 1.2), 'game.title': 'Dockside dash', 'game.brief': 'Run the container tops to the flag. Fall, and you start from the last blue pennant.',
    'camera.mode': 'side', 'camera.dist': 19, 'camera.pitch': 8, hour: 7.7, 'look.dof': 0.35, 'look.fog': 0.0012, 'look.clouds': 0.4, 'look.warmth': 0.16, 'look.split': 0.3, 'look.contrast': 1.04, 'look.bloom': 0.5, 'look.skyLight': 1.6, 'look.exposure': 1.14, 'look.wind': 1,
    'sound.music': 'arcade', 'sound.tune': 4, 'sound.air': 'water', 'sound.airVolume': 0.4 })) set(k, v);
  const box = (x, level, color, name) => add('build:container', [x, level * TOP, 0], { name: name || 'Container', p: { color: COL[color] } });      // a container the run goes over; x is its middle
  const coins = (x0, y, n, step = 1) => { for (let i = 0; i < n; i++) add('item:coin', [x0 + i * step, y, 0]); };
  // a checkpoint: a blue pennant beside the lane (a gate would stand across it)
  const mark = (x, y, name) => add('item:flag', [x, y, -0.85], { name, p: { height: 2.3, color: [0.22, 0.46, 0.86] }, c: { trigger: { action: 'checkpoint', reach: 1.9, once: false, text: 'Checkpoint' } } });
  const arc = (x0, y, span, rise, n) => { for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; add('item:coin', [x0 + u * span, y + rise * 4 * u * (1 - u), 0]); } };

  // -- the start: two containers end to end, a few cartons to shove through
  box(3, 0, 'red', 'First container'); box(3 + LEN + 0.02, 0, 'teal');
  add('figure:wayfarer', [0.9, TOP, 0], { name: 'Runner', rot: [0, 90, 0], c: { player: {}, walk: { pace: 5.6, jump: 8, lane: 'side' }, health: { hp: 3 } } });
  coins(2.5, TOP, 4); add('asset:box_a', [7.6, TOP, 0]); add('asset:box_b', [7.6, TOP + 0.52, 0.02]); add('asset:box_c', [8.3, TOP, -0.05]);
  coins(9.2, TOP, 3);
  // -- a gap, then spikes to clear
  const g1 = 3 + LEN * 1.5 + 2.4; box(g1 + LEN / 2, 0, 'yellow'); arc(3 + LEN * 1.5 + 0.1, TOP + 0.5, 2.2, 0.9, 3);
  add('item:spikes', [g1 + 3.0, TOP, 0], { p: { size: [1.2, 1.6] } }); arc(g1 + 2.0, TOP + 0.6, 2.0, 0.8, 3);
  // -- a raft across the wide gap
  const g2 = g1 + LEN; add('item:pad', [g2 + 1.7, TOP - 0.4, 0], { name: 'Raft', p: { size: [2.8, 0.4, 2.2], mat: 'wood', color: [0.50, 0.38, 0.26] }, c: { mover: { to: [4.4, 0, 0], seconds: 2.8, pause: 0.7 } } });
  coins(g2 + 2.2, TOP + 0.4, 4, 1.1);
  // -- the stack: a gate, two steps up, and a second storey with someone on it
  const s = g2 + 8.9; box(s + LEN / 2, 0, 'blue'); box(s + LEN * 1.5 + 0.02, 0, 'grey'); box(s + LEN * 1.5 + 0.02, 1, 'white', 'Upper container');
  mark(s + 1.2, TOP, 'First marker');
  add('item:pad', [s + 3.4, TOP, 0], { name: 'Step', p: { size: [1.5, 1.2, 2.2], mat: 'wood', color: [0.60, 0.45, 0.28] } }); add('item:pad', [s + 5.0, TOP, 0], { name: 'Step', p: { size: [1.5, 2.35, 2.2], mat: 'wood', color: [0.52, 0.39, 0.25] } });
  coins(s + 3.4, TOP + 1.2, 1); coins(s + 5.0, TOP + 2.35, 1);
  add('figure:still', [s + LEN * 1.5 + 1.2, TOP * 2, 0], { name: 'Still one', rot: [0, -90, 0], c: { walk: { pace: 1.8, lane: 'side' }, bot: { mode: 'patrol', range: 3.2, sight: 2.4, damage: 1, every: 1.4 }, health: { hp: 2, points: 5 } } });
  add('item:heart', [s + LEN * 2 - 0.6, TOP * 2, 0]);
  // -- down again, and a lift to the last roof
  const d = s + LEN * 2 + 2.3; box(d + LEN / 2, 0, 'green'); arc(s + LEN * 2 + 0.3, TOP * 2 + 0.2, 2.4, 0.4, 3);
  mark(d + 1.0, TOP, 'Second marker'); add('item:spikes', [d + 3.4, TOP, 0], { p: { size: [1.0, 1.6] } });
  const l = d + LEN; add('item:pad', [l + 1.5, TOP - 0.4, 0], { name: 'Lift', p: { size: [2.4, 0.4, 2.2], mat: 'metal', color: [0.42, 0.44, 0.47] }, c: { mover: { to: [0, TOP, 0], seconds: 2.4, pause: 1.0 } } });
  coins(l + 1.5, TOP + 0.6, 1); coins(l + 1.5, TOP + 1.9, 1);
  const e = l + 3.0; box(e + LEN / 2, 0, 'red'); box(e + LEN / 2, 1, 'yellow', 'Last container');
  add('item:gem', [e + 2.2, TOP * 2, 0]); add('item:gem', [e + 3.4, TOP * 2, 0]);
  add('item:flag', [e + 5.0, TOP * 2, -0.7], { name: 'Finish', p: { height: 2.8 } });

  // ---- what the run never touches: `still` things are part of the place, and locked so that nobody drags them by mistake
  const still = (kind, pos, o = {}) => add(kind, pos, { body: 'fixed', locked: true, ...o }), far = { x: e + 33 }, mid = (a, b) => (a + b) / 2;
  const { stack, crane, hang, bollard } = harbour(still);
  // -- the mole: dressed stone up to its kerb, flags on it, from the beach out into the channel
  const west = -34, east = far.x, back = -23, front = 5.2, deep = 11;
  still('shape:box', [mid(west, east), -deep, mid(back, front)], { name: 'The mole', p: { size: [east - west, deep, front - back], color: [0.62, 0.60, 0.55], mat: 'flagstones' } });
  for (const [z, w] of [[front - 0.32, 0.64], [back + 0.32, 0.64]]) still('shape:box', [mid(west, east), 0, z], { name: 'Kerb', p: { size: [east - west, 0.26, w], color: [0.70, 0.67, 0.61], mat: 'stone' } });
  still('shape:box', [east - 0.32, 0, mid(back, front)], { name: 'Kerb', p: { size: [0.64, 0.26, front - back - 1.28], color: [0.70, 0.67, 0.61], mat: 'stone' } });
  for (let x = -20; x < east; x += 11.5) for (const z of [front - 0.42, back + 0.42]) bollard(x, 0.24, z);
  // -- sheds with their gables to the run, and between them the view
  [[-11, 'tar', 5, 8.4], [24.5, 'red', 11, 8], [33.4, 'grey', 14, 7], [69, 'blue', 23, 8.6], [78.5, 'red', 31, 7.6]].forEach(([x, manner, seed, width]) => still('house:shed', [x, 0, -16.2], { name: 'Shed', p: { manner, seed, width, depth: 11, height: 3.6, lit: 1, wear: 0.4 } }));
  // -- stacks waiting for a ship
  stack(1.2, -7.2, 'blue', 'yellow'); stack(7.6, -7.4, 'green'); stack(15.8, -7.1, 'white', 'red', 'teal'); stack(41.5, -7.3, 'teal', 'grey'); stack(48.0, -7.1, 'red', 'blue', 'white'); stack(54.4, -7.4, 'yellow'); stack(62, -7.2, 'grey', 'green', 'red'); stack(74, -7.3, 'white');
  // -- two cranes on their legs; a box travels out over the water under one, and up and down under the other
  const [tx, ty] = crane(28.9, -9.6, 1, 34, 12.5);
  hang(tx, ty, -9.6, 5.9, COL.yellow, { to: [0, 1.5, 0], seconds: 7, pause: 1.5 }); crane(68, -9.8, -1, 46, 11);
  // -- lamps along the back of the run, and what a working quay leaves lying about
  for (const x of [-4.5, 12.4, 27.5, 38.2, 51.4, 59, 71]) still('asset:gen_streetlamp', [x, 0, -3.6], { rot: [0, 90, 0] });
  for (const [kind, x, z, yaw] of [['asset:gen_barrels', 10.6, 3.4, 20], ['asset:gen_cart', 20.4, 3.3, 78], ['prop:ropes', 27.2, 3.6, 0], ['prop:crates', 36.4, 3.3, 30], ['asset:gen_barrels', 45.6, 3.5, 140], ['prop:ropes', 53, 3.7, 60], ['prop:crates', 60.4, 3.4, 0], ['prop:barrel', 1.2, 3.5, 0], ['prop:sacks', 68.6, 3.4, 15], ['prop:crates', -7.6, -4.6, 10], ['asset:gen_cart', 45, -4.6, 100], ['prop:sacks', 20.6, -4.4, 0]]) still(kind, [x, 0, z], { rot: [0, yaw, 0] });
  for (const [x, z] of [[1.5, -4.3], [13.6, 3.6], [40, 3.6], [57, -4.4]]) { add('asset:pallet', [x, 0, z], { rot: [0, (x * 37) % 40 - 20, 0] }); add('asset:drum', [x + 1.1, 0, z + 0.2]); add('asset:cone', [x - 1.2, 0, z - 0.2]); }
  // -- people at work, who look up as you go by
  for (const [id, x, z, yaw, act] of [['dockhand', 22.6, 3.2, 200, 'wave'], ['fisherman', 49.4, 4.1, 0, 'idle'], ['courier', 34.8, -4.6, 20, 'wave'], ['dockhand', 64.6, 3.3, 170, 'idle'], ['fisherman', -8.6, 3.9, 10, 'idle']]) { const { kind, p } = cast(cat, id, { role: 'merchant', hue: 3, act }); add(kind, [x, 0, z], { name: id === 'fisherman' ? 'Old hand' : 'Docker', rot: [0, yaw, 0], p }); }

  // ---- the water: a tug and boats at their moorings, a seaplane, buoys; and a light where the channel narrows
  const lie = (kind, x, z, yaw, o = {}, sink = 0) => { const at = [x + X0, W - sink, z + Z0]; if (W - T.heightAt(at[0], at[2]) > 1.1) place(kind, at, { rot: [0, yaw, 0], ...o }); }, moored = (m, ballast = 0.9) => ({ float: { ballast, moored: m } });
  lie('asset:gen_tug', 14, -29, 82, { name: 'Tug', c: moored(1.5) }, 1.3); lie('asset:gen_seaplane', 46, -58, 128, { name: 'Seaplane', c: moored(2) }, 0.5); lie('asset:gen_dinghy', 57, -27, 96, { name: 'Dinghy', c: moored(1.2) }, 0.3); lie('asset:gen_dinghy', 24, 12, 80, { name: 'Dinghy', c: moored(1.2) }, 0.3);
  for (const [x, z, yaw, cloth] of [[74, -66, 40, [0.64, 0.25, 0.15]], [30, -96, 160, [0.91, 0.87, 0.77]], [92, -118, 20, [0.24, 0.40, 0.55]]]) lie('vehicle:boat', x, z, yaw, { name: 'Boat at its mooring', p: { color: [0.40, 0.30, 0.22], trim: cloth.map((v) => v * 0.9), driver: 'nobody' }, c: { sail: { cloth, wind: 0.1 }, ...moored(3) } }, 0.23);
  { let best = null; for (let z = -210; z <= -90; z += 6) { const [cx, w] = T.places.channel(z); for (const side of [-1, 1]) for (let k = 0; k < 40; k += 4) { const x = cx + side * (w + k), y = T.heightAt(x, z), n = T.normalAt(x, z, 5)[1], v = Math.min(y, 16) - k * 0.2 + (side > 0 ? 6 : 0) - Math.abs(z + 140) * 0.05; if (y > 4 && n > 0.72 && (!best || v > best.v)) best = { x, z, y, v }; } } if (best) place('asset:gen_lighthouse', [best.x, best.y - 0.7, best.z], { name: 'Light at the narrows', scale: 1.35, locked: true, rot: [0, 160, 0] }); }
  place('nature:belt', [0, 0, 0], { name: 'Scrub and stones', locked: true, p: { inner: 24, outer: 150, far: 170, trees: 26, boulders: 40, shrubs: 120, flowers: 10, farTrees: 40, seed: 4 } });

  store.apply(ops, { label: 'Build the dash' });
  store.doc.meta.notes = 'A side-on run along a mole. The runner has three hit points and three lives; falling to the quay costs a life. Blue pennants are checkpoints. The land is a sea channel (ground.land strait); everything on the mole is measured from the start of the run.';
  return store.doc;
}
