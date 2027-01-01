// The yard as a world document: the slab and its paint, the containers, the meadow round it, the wayfarer, and everything stocked.
import { newWorld, createStore } from '../../engine/world.js';
import { quatEuler } from '../../engine/math.js';
import { yardStock, START } from './stock.js';

export function yardWorld(cat) {
  const store = createStore(newWorld('The yard'), cat), r = (v) => +v.toFixed(4), ops = [], add = (kind, pos, o = {}) => ops.push({ op: 'add', entity: { kind, pos, ...o } });
  add('build:slab', [0, 0, 0], { p: { size: [24, 18], bay: 4, border: true } });
  add('mark:bays', [4.225, 0, -5.35], { p: { count: 3, width: 1.75, depth: 2.5 } });
  add('mark:hatch', [8.85, 0, -1.5], { name: 'Keep clear', p: { size: [5.3, 2.6], stripe: 0.16, gap: 0.5 } });
  add('build:container', [-7.6, 0, -11.2], { name: 'Red container', p: { color: [0.56, 0.23, 0.17] } });
  add('build:container', [-1.2, 0, -11.2], { name: 'Teal container', p: { color: [0.15, 0.37, 0.41] } });
  add('build:container', [5.3, 0, -11.3], { name: 'Yellow container', rot: [0, 1.7, 0], p: { color: [0.74, 0.56, 0.19] } });
  add('build:container', [-4.4, 2.591, -11.2], { name: 'White container', rot: [0, -1.1, 0], p: { color: [0.80, 0.78, 0.72] } });
  add('nature:belt', [0, 0, -3], { name: 'Meadow belt', p: { inner: 21, outer: 46, far: 150, trees: 20, boulders: 14, shrubs: 90, flowers: 320, farTrees: 130, seed: 1 } });
  add('figure:wayfarer', [START.x, 0, START.z], { name: 'Wayfarer', rot: [0, START.yaw * 180 / Math.PI, 0] });
  for (const s of yardStock((id) => cat.kinds['asset:' + id])) add('asset:' + s.kind, s.pos.map(r), { rot: quatEuler(s.quat).map((v) => +v.toFixed(2)) });
  // two to get into and drive, over the yard and the meadow round it (play/enter.js)
  if (cat.kinds['asset:gen_van']) add('asset:gen_van', [15.4, 0, 4.4], { name: 'Camper van', rot: [0, -112, 0], c: { drive: { top: 17, power: 5, grip: 0.95, turn: 0.9, drives: 'front' }, enter: {} } });
  if (cat.kinds['asset:gen_tractor']) add('asset:gen_tractor', [15.2, 0, -0.6], { name: 'Tractor', rot: [0, -84, 0], c: { drive: { top: 7, power: 7, grip: 1.3 }, enter: { reach: 1.4 } } });
  ops.push({ op: 'set', id: 'world', path: 'settings.sound.air', value: 'yard' });
  store.apply(ops, { label: 'Stock the yard' });
  store.doc.meta.notes = 'A loading yard at the edge of a meadow. Everything on it has the size and mass its maker gave it.';
  return store.doc;
}
