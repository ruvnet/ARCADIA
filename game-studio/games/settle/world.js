// Kawabe settlement: a river valley, a house, a field and four people. The player builds (houses, fields, a woodshop, a quarry,
// a mill, a shrine) and the valley fills: a hamlet becomes a village and then a town. The rules are in engine/play/settle.js;
// what is here is only where it starts. There is nobody to walk as: the view roams, and a tap on the ground raises what was chosen.
// A template: start richer or poorer (the game settings), put the first buildings elsewhere, or turn the valley into an island.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

export function settleWorld(cat) {
  const store = createStore(newWorld('Kawabe settlement'), cat), ops = [], r1 = (v) => +v.toFixed(1);
  const ground = { type: 'meadow', size: 360, grass: 20000, land: 'valley', relief: 14, scale: 80, level: 48, seed: 4, water: true };
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(ground).map(([k, v]) => ['ground.' + k, v])), hour: 10.4, 'look.fog': 0.003, 'look.dof': 0.1, 'look.bloom': 0.5,
    'camera.mode': 'top', 'camera.dist': 66, 'camera.pitch': 58, 'camera.yaw': 24, 'game.goal': 'grow', 'game.people': 4, 'game.food': 30, 'game.wood': 40, 'game.stone': 0, 'game.title': 'Kawabe settlement',
    'game.brief': 'Choose a building, then tap the ground to raise it. Feed your people and house them, and the valley will fill.', 'sound.music': 'village', 'sound.tune': 3, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const T = createTerrain(ground), add = (kind, x, z, o = {}) => ops.push({ op: 'add', entity: { kind, pos: [r1(x), r1(T.heightAt(x, z) + (o.up || 0)), r1(z)], ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'up')) } });
  // what is there on the first morning: a bell on its frame, one house, one field, the great tree, and a way down to the river
  add('hamlet:bellhouse', 0, -6, { name: 'Bell house' }); add('hamlet:greattree', 3, 12, { name: 'The great tree', locked: true });
  add('hamlet:house', -9, 2, { name: 'First house', rot: [0, 90, 0] }); add('hamlet:field', 12, 4, { name: 'First field' });
  for (const [x, z] of [[-3, 0], [4, -2], [-4, 9]]) add('hamlet:lantern', x, z); add('hamlet:waymark', 2.5, 22, { name: 'Waymark', rot: [0, 180, 0] }); add('hamlet:jizo', 8, 17, { rot: [0, 200, 0] });
  // the four who came first
  const folk = (who, x, z, o) => { const c = cast(cat, who, o.p); add(c.kind, x, z, { ...o, p: c.p }); };
  folk('fisherman', -6.5, 3.5, { name: 'Elder Sato', rot: [0, 100, 0], p: { role: 'elder', act: 'idle' } }); folk('farmer', 10.5, 6.5, { name: 'Jun', rot: [0, 250, 0], p: { role: 'farmer', hue: 2, act: 'forage' } });
  folk('weaver', 1.6, -3.4, { name: 'Aiko', rot: [0, 20, 0], p: { role: 'weaver', hue: 3, act: 'talk' } }); folk('child', -1.4, 6, { name: 'Mei', rot: [0, 200, 0], p: { role: 'child', hue: 4, act: 'wave' } });
  store.apply(ops, { label: 'Found the settlement' });
  store.doc.meta.notes = 'A building game. The goal "grow" runs the settlement\u2019s rules (people, food, wood, stone, stages). Whatever hamlet buildings stand here at the start count: begin with a mill and the valley starts further on.';
  return store.doc;
}
