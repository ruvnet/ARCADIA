// The workshop: a floor of things that were modelled rather than found. Every one of them is a model of this world (doc.models):
// a short list of shapes joined, cut and blended, which the studio turns into a mesh and a collider. Open one and change it.
import { newWorld, createStore } from '../../engine/world.js';
import { sample } from '../../engine/model/index.js';
import { built } from '../../engine/models.js';

// what stands where: [sample, model id, x, z, yaw, the model it stands on (if any), fixed]
const FLOOR = [
  ['mushroomHouse', 'mushroom-house', -5.2, -3.6, 25, 0, true], ['tree', 'tree', -8.0, -4.6, 0, 0, true], ['rocket', 'rocket', 5.4, -3.8, -20], ['car', 'car', 0.4, -4.4, 68],
  ['crate', 'crate', -2.4, -0.6, 12], ['chest', 'chest', 2.9, -0.9, -24], ['robot', 'robot', 4.6, 0.9, -150], ['creature', 'fox', -4.4, 1.5, 120],
  ['lowTable', 'low-table', 0.2, 1.3, 0], ['chair', 'chair', 0.3, 2.35, 180], ['trafficCone', 'cone', 2.2, 2.6, 0], ['sword', 'sword', -1.7, 2.3, 30, 0, true],
  ['mug', 'mug', -0.12, 1.25, 40, 'low-table'], ['potion', 'potion', 0.36, 1.38, 0, 'low-table'],
];

export function workshopWorld(cat) {
  const store = createStore(newWorld('The workshop'), cat), ops = [];
  for (const [name, id] of FLOOR) ops.push({ op: 'set', id: 'world', path: 'models.' + id, value: sample(name) });
  for (const [k, v] of Object.entries({ hour: 15.6, 'ground.size': 200, 'ground.grass': 9000, 'look.dof': 0.5, 'camera.dist': 8, 'camera.pitch': 22, 'sound.air': 'none' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  ops.push({ op: 'add', entity: { kind: 'build:slab', pos: [0, 0, -1], p: { size: [22, 13], bay: 5.5, border: false } } });
  ops.push({ op: 'add', entity: { kind: 'nature:belt', pos: [0, 0, 0], p: { inner: 17, outer: 44 } } });
  const top = (id) => (id ? +(built(sample(FLOOR.find((f) => f[1] === id)[0])).bounds.max[1] + 0.001).toFixed(4) : 0);      // as tall as that model was built, and a hair
  for (const [, id, x, z, yaw, on, fixed] of FLOOR) ops.push({ op: 'add', entity: { kind: 'model:' + id, pos: [x, top(on), z], rot: [0, yaw, 0], ...(fixed ? { body: 'fixed' } : {}) } });
  ops.push({ op: 'add', entity: { kind: 'figure:wayfarer', pos: [0, 0, 5.2], rot: [0, 180, 0] } });
  store.apply(ops, { label: 'The workshop' });
  return store.doc;
}
