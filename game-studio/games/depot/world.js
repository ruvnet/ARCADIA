// The depot: a place stocked with nothing but NVIDIA's SimReady models, each at the size and mass its maker gave it. Racks along
// the back wall with cartons on their shelves, a lane marked off with posts, lockers, a corner to sit in, and things that roll.
// Everything is set down where it rests (GAP above what carries it), so the place opens with nothing moving.
// A model that this build does not have is simply left out, so the world is the same shape whatever the catalogue holds.
import { newWorld, createStore } from '../../engine/world.js';
import { rng } from '../../engine/math.js';

export function depotWorld(cat) {
  const store = createStore(newWorld('The depot'), cat), ops = [], R = rng(11), GAP = 0.002, r = (v) => +v.toFixed(3);
  const A = (id) => cat.kinds['asset:' + id], H = (id) => (A(id) ? A(id).size[1] : 0);
  const add = (kind, pos, o = {}) => ops.push({ op: 'add', entity: { kind, pos: pos.map(r), ...o } });
  const put = (id, x, y, z, yaw = 0, o = {}) => { if (A(id)) add('asset:' + id, [x, y, z], { rot: [0, r(yaw), 0], ...o }); return A(id) ? y + A(id).size[1] + GAP : y; };      // -> the height of its top, to stack on

  add('build:slab', [0, 0, 0], { p: { size: [30, 22], bay: 5, border: true } });
  add('build:wall', [0, 0, -10.85], { name: 'Back wall', p: { size: [30, 4.4, 0.3] } });
  add('build:wall', [-14.85, 0, 0], { name: 'Side wall', rot: [0, 90, 0], p: { size: [22, 4.4, 0.3] } });
  add('mark:hatch', [0, 0, 8.6], { name: 'Keep clear', p: { size: [8, 2.4], stripe: 0.16, gap: 0.5 } });
  add('nature:belt', [0, 0, 0], { name: 'Meadow belt', p: { inner: 24, outer: 50, far: 150, trees: 22, boulders: 12, shrubs: 90, flowers: 280, farTrees: 120, seed: 4 } });
  add('figure:wayfarer', [0, 0, 7.4], { name: 'Wayfarer', rot: [0, 180, 0] });

  // three racks against the back wall, bolted down, with cartons and crates on both shelves
  const rack = A('rack'), decks = (rack && rack.decks) || [], load = ['box_a', 'box_b', 'box_c', 'box_cube', 'box_blue', 'crate', 'woodcrate', 'box_b', 'box_a', 'box_cube'];
  [-9.6, -5.4, -1.2].forEach((rx, n) => {
    if (!rack) return; const rz = -9.55; put('rack', rx, 0, rz, 0, { name: 'Rack ' + 'ABC'[n], body: 'fixed' });
    decks.forEach((d, level) => { let x = rx + d.x[0] + 0.12, k = (n * 3 + level * 5) % load.length;
      while (true) { const id = load[k % load.length]; k++; const a = A(id); if (!a) continue; const w = Math.max(a.size[0], a.size[2]) + 0.05 + R() * 0.12; if (x + w > rx + d.x[1] - 0.1) break;
        const z = rz + (R() - 0.5) * 0.5, top = put(id, x + w / 2, d.y + GAP, z, (R() - 0.5) * 14);
        if (level === 0 && a.size[1] < 0.45 && R() < 0.6) put(id, x + w / 2 + (R() - 0.5) * 0.04, top, z + (R() - 0.5) * 0.04, (R() - 0.5) * 20);      // some are two high
        x += w + (level ? 0.25 + R() * 0.5 : 0); } });
  });
  put('rollladder', 2.6, 0, -8.3, 180); put('stepladder', -13.3, 0, -8.9, 20);

  // the lane: posts in a line, pallets of drums and barrels, the stacker, signs
  for (let i = 0; i < 7; i++) put('post', -6 + i * 2, 0, 1.7, R() * 360);
  const hP = H('pallet') + GAP; let top = 0;
  top = put('pallet', 5.2, 0, -4.2); put('pallet', 5.2, top, -4.2, 2); top += hP;
  put('barrel', 4.9, top, -4.35); put('barrel', 5.55, top, -4.05, 40); if (!A('barrel')) { put('drum', 4.95, top, -4.3); put('drum', 5.3, top, -4.3, 1); put('drum', 5.12, top, -4.0, 2); }
  top = put('pallet', 7.3, 0, -4.1, 4); put('woodcrate', 7.1, top, -4.2, 6); put('crate', 7.65, top, -3.95, -10);
  top = put('pallet', 9.6, 0, -3.3, -8); put('stove', 9.6, top, -3.3, 82);
  put('forklift', 3.2, 0, -1.6, 35); put('floorsign', -2.2, 0, 4.4, 15); put('floorsign', 6.4, 0, 0.6, -30); put('wetsign', 1.4, 0, 2.9, 0.5);
  // tyres lying in a stack (turned onto its side, the model's origin is at the rim), and one standing, ready to roll
  if (A('tire')) { const tr = A('tire').size[0] / 2, tw = A('tire').size[2]; for (let i = 0; i < 3; i++) add('asset:tire', [9.6, i * (tw + GAP) + tw / 2 + 0.001, -6.4 - tr], { rot: [90, 0, 0] }); put('tire', 11.1, 0, -5.9, 20); }
  // the open side: barriers with their screens, and a run of fence along the edge
  for (let i = 0; i < 3; i++) put('barrier', -7.5 + i * 2.1, 0, 10.2, (R() - 0.5) * 6);
  for (let i = 0; i < 5; i++) put('fence', 14.3, 0, -8 + i * 1.5, 90);
  // lockers against the side wall, wheels beside them
  for (let i = 0; i < 3; i++) put('locker', -13.95, 0, -4.2 + i * 0.72, 90);
  put('bicycle', -12.9, 0, 0.2, 80); put('tricycle', -13.1, 0, 1.9, 60); put('trashcan', -14.0, 0, -1.6, 90); put('bucket', -13.6, 0, -6.0, 0);

  // a desk of sorts: two side tables against the wall, a monitor on one, a toaster and a mug on the other, a chair drawn up
  const sH = H('sidetable'); if (sH) { put('sidetable', -14.35, 0, 5.5, 90); put('sidetable', -14.35, 0, 6.12, 90); put('monitor', -14.38, sH + GAP, 5.5, 90); put('toaster', -14.36, sH + GAP, 6.02, 75); put('mug', -14.2, sH + GAP, 6.3, 40); put('padchair', -13.45, 0, 5.6, -90); }
  // somewhere to sit: a coffee table set with small things, chairs and stools round it, and things that roll
  const cx = 9.8, cz = 6.4, cH = H('coffeetable');
  if (cH) { put('coffeetable', cx, 0, cz, 0); const y = cH + GAP;
    put('mug', cx - 0.42, y, cz - 0.1, 30); put('mug', cx - 0.3, y, cz + 0.16, 200); put('cake', cx, y, cz + 0.05); put('apple', cx + 0.2, y, cz - 0.15); put('orange', cx + 0.3, y, cz + 0.12); put('rubiks', cx + 0.45, y, cz - 0.05, 20);
    put('baseball', cx - 0.15, y, cz - 0.2); for (let i = 0; i < 5; i++) put('marble', cx + 0.05 + (i % 3) * 0.05, y, cz + 0.2 + (i > 2 ? 0.05 : 0));
    put('woodchair', cx - 1.25, 0, cz, 90); put('padchair', cx + 1.3, 0, cz + 0.1, -90); put('stool', cx - 0.2, 0, cz + 0.95, 0); put('stool', cx + 0.4, 0, cz - 0.95, 30); put('sidetable', cx + 1.5, 0, cz - 1.3, 0); }
  put('baseball', 2.2, 0, 5.2); put('baseball', -3.4, 0, 6.1);

  ops.push({ op: 'set', id: 'world', path: 'settings.sound.air', value: 'yard' });
  // on the grass beside it, a van and a tractor to get into (play/enter.js)
  if (A('gen_van')) add('asset:gen_van', [18.2, 0, 8.4], { name: 'Camper van', rot: [0, -100, 0], c: { drive: { top: 17, power: 5, grip: 0.95, turn: 0.9, drives: 'front' }, enter: {} } });
  if (A('gen_tractor')) add('asset:gen_tractor', [18.6, 0, 3.6], { name: 'Tractor', rot: [0, -82, 0], c: { drive: { top: 7, power: 7, grip: 1.3 }, enter: { reach: 1.4 } } });
  store.apply(ops, { label: 'Stock the depot' });
  store.doc.meta.notes = 'A depot stocked with NVIDIA SimReady models. Everything in it has the size and mass its maker gave it.';
  return store.doc;
}
