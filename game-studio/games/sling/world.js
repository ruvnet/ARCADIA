// Yard sling: a sling at one end of a farmyard, five stacks at the other, and a cone or a sign on each to knock down.
// Everything stacked is a SimReady model at the size and weight its maker gave it (a carton under a kilogram, a crate three, a
// tyre seventeen, a pallet fifty), so each stack falls the way the real things would, and a throw that scatters cartons only
// rocks a pallet. A template: the sling is a thing with the Throws behaviour; a target is anything whose Health "counts" and
// breaks at a knock; winning is clearing them, losing is running out of throws.
import { newWorld, createStore } from '../../engine/world.js';

export function slingWorld(cat) {
  const store = createStore(newWorld('Yard sling'), cat), ops = [], r3 = (v) => +v.toFixed(3);
  const size = (id) => cat.kinds['asset:' + id].size, add = (kind, pos, o = {}) => ops.push({ op: 'add', entity: { kind, pos: pos.map(r3), ...o } });
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 200, 'ground.grass': 24000, 'ground.mix': 'meadow', 'ground.grassTall': 0.8, 'look.grass': 'blades', 'look.trees': 'grown', hour: 8.6, 'look.fog': 0.0024, 'look.dof': 0.18, 'look.bloom': 0.45, 'look.warmth': 0.14, 'look.split': 0.25, 'look.skyLight': 1.35, 'look.clouds': 0.4, 'look.ranges': 0.5, 'camera.mode': 'chase', 'camera.dist': 8.4, 'camera.pitch': 17, 'sound.music': 'yard', 'sound.tune': 2, 'sound.air': 'yard',
    'game.goal': 'clear', 'game.title': 'Yard sling', 'game.brief': 'Left and right turn the sling, up and down draw it. Throw, and press again in flight to burst the ball. Knock down every cone and sign.' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const has = (kind) => !!cat.kinds[kind], put = (kind, x, z, yaw = 0, o = {}) => { if (has(kind)) add(kind, [x, o.y || 0, z], { rot: [0, yaw, 0], body: 'fixed', ...o, y: undefined }); };
  add('build:slab', [0, 0, -5], { name: 'Cobbled yard', locked: true, p: { size: [20, 26], bay: 0, border: false, mat: 'cobbles' } });
  add('mark:hatch', [0, 0, 5.9], { name: 'Throwing line', p: { size: [5, 0.7], stripe: 0.16, gap: 0.5 } });
  add('item:sling', [0, 0, 5], { name: 'Sling', rot: [0, 180, 0], c: { player: {}, sling: { throws: 8, speed: 22, lift: 22, burst: 12, bonus: 50, ball: 0.2, mass: 6 } } });

  // what is to be knocked down, and a column of things each resting on the last (a hair of air between, so nothing starts overlapped)
  const TARGET = { health: { hp: 1, breakAt: 2.4, counts: true, points: 100 } }, G = 0.002;
  const target = (id, pos, yaw = 0) => add('asset:' + id, pos, { name: id === 'cone' ? 'Cone' : 'Sign', rot: [0, yaw, 0], c: TARGET });
  const column = (x, z, ids, yaw = 0, y0 = 0) => { let y = y0; for (const id of ids) { add('asset:' + id, [x, y, z], { rot: [0, yaw, 0] }); y += size(id)[1] + G; } return y; };

  // 1 -- nearest: two tyres laid flat with a sign stood on them (a tyre's origin is at its rim, so it is placed by that)
  { const tw = size('tire')[2], tr = size('tire')[0] / 2, x = -1.9, z = -1.6; for (let i = 0; i < 2; i++) add('asset:tire', [x, tw / 2 + 0.001 + i * (tw + 0.004), z - tr], { rot: [90, 0, 0] }); target('wetsign', [x, 2 * tw + 0.01, z], 30); }
  // 2 -- left: a tower of cartons on a pallet
  { const x = -4.6, z = -4.4; add('asset:pallet', [x, 0, z], { rot: [0, 12, 0] }); target('cone', [x, column(x, z, ['box_a', 'box_b', 'box_cube'], 12, size('pallet')[1] + G), z]); }
  // 3 -- right: a pyramid of flat cartons
  { const x = 4.4, z = -5.2, w = size('box_c')[0] + 0.012, h = size('box_c')[1] + G; for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) add('asset:box_c', [x + (i - (2 - row) / 2) * w, row * h, z], { rot: [0, row % 2 ? 2 : -2, 0] }); target('cone', [x, 3 * h, z]); }
  // 4 -- middle: two legs of cartons, crates laid across them, a flat carton for a lid and the cone on that
  { const x = 0, z = -8.2, top = column(x - 0.32, z, ['box_b', 'box_b']); column(x + 0.32, z, ['box_b', 'box_b']); add('asset:crate', [x, top, z - 0.05]); add('asset:crate', [x, top + size('crate')[1] + G, z + 0.05], { rot: [0, 4, 0] });
    target('cone', [x, column(x, z, ['box_c'], 0, top + 2 * (size('crate')[1] + G)), z]); }
  // 5 -- far: four plastic drums, two and two, a flat carton across them and a sign on top
  { const x = 3.1, z = -11, d = size('drum'), dx = d[0] / 2 + 0.01; let top = 0; for (const sx of [-1, 1]) top = column(x + sx * dx, z, ['drum', 'drum']); target('wetsign', [x, column(x, z, ['box_c'], 0, top), z], -20); }

  // what else is about: things a ball can come off, and the farm the yard belongs to: a barn at its end, house and store to either side, a dry wall round it
  add('asset:bucket', [-3.3, 0, -1.2]); add('asset:trashcan', [7.6, 0, -8.5], { rot: [0, 20, 0] }); add('asset:drum', [-7.4, 0, -9.6]); add('asset:drum', [-7.75, 0, -9.3]); add('asset:pallet', [7.2, 0, -1.5], { rot: [0, 80, 0] }); add('asset:pallet', [7.2, size('pallet')[1] + G, -1.5], { rot: [0, 86, 0] });
  put('house:shed', 0, -21.4, 0, { name: 'Barn', p: { manner: 'red', width: 9.6, depth: 12, height: 4, seed: 12, lit: 1, wear: 0.3 } });
  put('house:farmhouse', -18.4, -7.4, 90, { name: 'Farmhouse', p: { manner: 'white', seed: 6, lit: 1 } }); put('house:storehouse', 15.4, -13.6, -90, { name: 'Store', p: { manner: 'boards', seed: 3, lit: 1 } }); put('house:well', 13.4, -3.4, 0, { name: 'Well' });
  put('asset:gen_cart', -9.0, -13.6, 60, { name: 'Cart' }); put('asset:gen_tractor', 8.4, -14.6, -25, { name: 'Tractor', c: {} }); put('asset:gen_barrels', -8.6, 2.8, 10, { name: 'Barrels' }); put('prop:sacks', 8.8, -5.2, 100, { name: 'Sacks' }); put('prop:pots', -9.2, -4.6, 0, { name: 'Pots' }); put('asset:gen_scarecrow', 16.5, 7.5, 210, { name: 'Scarecrow' });
  for (const [x, z, yaw] of [[7.9, 2.6, 80], [-8.8, -1.6, 95]]) for (let l = 0; l < 3; l++) for (const k of l === 1 ? [-0.51, 0.51] : [-1.02, 0, 1.02].slice(l ? 1 : 0, l ? 2 : 3)) { const c = Math.cos(yaw * Math.PI / 180), q = Math.sin(yaw * Math.PI / 180); put('item:bale', x + c * k, z - q * k, yaw, { y: l * 0.44, name: 'Bale of straw' }); }
  for (const [x, z, yaw, length] of [[-11.2, 5, 90, 8], [11.2, 5, 90, 8], [-11.2, -14.6, 90, 7], [11.4, -7.8, 90, 5], [-7.4, 10.2, 0, 7], [7.4, 10.2, 0, 7]]) put('road:wall', x, z, yaw, { y: -0.06, name: 'Dry wall', p: { length, seed: Math.round(x + z + 40) } });
  for (const [kind, x, z, seed, s2] of [['tree:oak', -15.5, 5.5, 2, 1], ['tree:cherry', 14.6, 2.2, 1, 0.9], ['tree:maple', -13.6, -20.5, 3, 1], ['tree:birch', 12.5, -23.5, 1, 1.1], ['tree:birch', 15.2, -21.4, 2, 0.95]]) put(kind, x, z, seed * 70, { p: { seed, size: s2 } });
  put('nature:belt', 0, -5, 0, { name: 'Meadow', locked: true, p: { inner: 30, outer: 74, far: 120, trees: 26, boulders: 12, shrubs: 80, flowers: 260, farTrees: 90, seed: 5 } });
  store.apply(ops, { label: 'Set up the yard' });
  store.doc.meta.notes = 'A slingshot game on real props. Each cone or sign is a target: Health with "counts" on and "breaks at" set low, so a knock or a fall does for it. Build your own stacks: anything can be a target, and the sling\'s Throws behaviour sets how many balls, how fast, and how hard the burst is.';
  return store.doc;
}
