// The sample room: twelve materials put together from blocks (engine/blocks/starters.js), each on a panel, a ball and a step, round a court one can walk in. None of them came as a picture: the world holds
// their graphs, two kilobytes each, and whoever plays it draws them once. Select a panel, open what it is made of, and change it.
import { newWorld, createStore } from '../../engine/world.js';
import { STARTERS } from '../../engine/blocks/starters.js';
const r2 = (v) => Math.round(v * 100) / 100, RAD = Math.PI / 180;
export function samplesWorld(cat) {
  const store = createStore(newWorld('The sample room'), cat), ops = [], add = (kind, pos, o = {}) => { if (cat.kinds[kind]) ops.push({ op: 'add', entity: { kind, pos: pos.map(r2), ...o } }); };
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 160, hour: 9.4, 'look.trees': 'grown', 'look.fog': 0.006, 'look.bloom': 0.35, 'look.contrast': 1.08, 'look.vignette': 0.25, 'camera.mode': 'follow', 'camera.dist': 5.5, 'camera.pitch': 12, 'camera.fov': 46, 'game.goal': 'none', 'game.title': 'The sample room', 'game.brief': 'Twelve materials made of blocks. Walk round and look at them closely; in the studio, select one and open its blocks.', 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  for (const s of STARTERS) ops.push({ op: 'set', id: 'world', path: 'materials.' + s.id, value: { name: s.name, tile: s.tile, blocks: s.blocks } });
  // the court is laid with one of them
  const UP = 0.08; add('shape:cylinder', [0, 0, 0], { name: 'The court', body: 'fixed', locked: true, p: { radius: 11, height: UP, mat: 'mat:setts' } }); add('nature:belt', [0, 0, 0], { name: 'The wood', p: { inner: 17, outer: 40 } });
  STARTERS.forEach((s, i) => {
    const a = (i + 0.5) * 30, at = (r, side = 0) => [Math.sin(a * RAD) * r + Math.cos(a * RAD) * side, UP, Math.cos(a * RAD) * r - Math.sin(a * RAD) * side], mat = 'mat:' + s.id;
    add('shape:box', at(9), { name: s.name, body: 'fixed', rot: [0, r2(a), 0], p: { size: [3.2, 2.7, 0.3], mat } }); add('shape:box', at(8.35), { name: `${s.name}, a step`, body: 'fixed', rot: [0, r2(a), 0], p: { size: [3.2, 0.3, 1], mat } });
    const c = at(6.7, 1.2); add('shape:cylinder', c, { name: 'Plinth', body: 'fixed', p: { radius: 0.34, height: 0.62, color: [0.32, 0.33, 0.33], mat: 'stone' } }); add('shape:ball', [c[0], UP + 0.62, c[2]], { name: `${s.name}, a ball`, body: 'fixed', p: { radius: 0.46, mat } });
  });
  add('figure:wayfarer', [0, 0.1, 0.4], { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 3.2, jump: 1.1 } } });
  store.apply(ops, { label: 'The sample room' }); return store.doc;
}
