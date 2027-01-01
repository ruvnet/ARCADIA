// The long road: five letters to bring to five gates before the light goes, along three kilometres and a half of country road. The country itself is
// made by rules as one comes to it (land.js); this file holds only what the game needs: who drives, who hands out the letters, the gates, and the hour.
import { newWorld, createStore } from '../../engine/world.js';
import { longroad, GATES } from './land.js';

const SEED = 1;
// Two places are kept for those who are still to come: whatever is not in this build yet has a stand-in that does the same.
const VAN = ['asset:gen_van', 'vehicle:car'], COURIER = ['figure:courier', 'figure:villager'];
const NAMES = [['The field gate', 'The rice farmer has her letter. Down to the river now, and over the bridge.'], ['The mill gate', 'One for the miller. The road climbs into the woods from here.'], ['The tea house gate', 'The tea house has its letter. On up, to the pass.'], ['The pass gate', 'The keeper of the beacon has his. It is all downhill now, to the upper village.'], ['The bell gate', 'The last one.']];
const CLOTH = [[0.72, 0.30, 0.16], [0.22, 0.38, 0.48], [0.46, 0.50, 0.26], [0.62, 0.24, 0.30], [0.80, 0.60, 0.22]];

export function longroadWorld(cat) {
  const store = createStore(newWorld('The long road'), cat), L = longroad(SEED), ops = [], DEG = 180 / Math.PI, r2 = (v) => +v.toFixed(2), first = (list) => list.find((k) => cat.kinds[k]) || list.at(-1);
  const add = (kind, s, side, o = {}) => { const p = L.at(s, side), { turn = 0, up = 0, y, ...rest } = o; ops.push({ op: 'add', entity: { kind, pos: [r2(p.x), r2((y ?? L.terrain.heightAt(p.x, p.z)) + up), r2(p.z)], rot: [0, r2(p.yaw * DEG + turn), 0], ...rest } }); };
  for (const [k, v] of Object.entries({
    'world.source': 'long road', 'world.seed': SEED, 'world.reach': 352, 'world.clock': 15, hour: 16.35, 'ground.type': 'meadow', 'ground.grass': 26000, 'ground.grassTall': 1.15, 'ground.mix': 'meadow', 'ground.season': 'autumn', 'look.grass': 'blades', 'look.trees': 'grown',
    'game.goal': 'collect', 'game.target': GATES.length, 'game.time': 360, 'game.title': 'The long road', 'game.brief': 'Five letters for five gates, and the light is going. Drive through each gate; the grass beside the road holds you less than the road does.', 'game.fall': -30,
    'camera.mode': 'chase', 'camera.dist': 9.5, 'camera.pitch': 9, 'camera.fov': 46, 'look.fog': 0.00062, 'look.motion': 0.5, 'look.contrast': 1.05, 'look.shadowFar': 34, 'look.hazeLight': 0.5, 'look.mist': 0.008, 'look.mistTop': 6, 'look.dof': 0.12, 'look.clouds': 0.42, 'look.ranges': 0.55, 'look.sunHaze': 0.35, 'look.saturation': 1.04, 'look.wind': 1,
    'sound.music': 'village', 'sound.tune': 5, 'sound.air': 'meadow',
  })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  add(first(VAN), 30, 1.1, { name: 'The van', up: 0.05, ...(cat.kinds['asset:gen_van'] ? {} : { p: { color: [0.30, 0.42, 0.36], trim: [0.86, 0.82, 0.70] } }), c: { player: {}, drive: { top: 19, power: 7, grip: 1.15, drives: 'front' } } });
  add(first(COURIER), 37, 4.1, { name: 'The courier', turn: -130, c: { talk: { says: 'Five letters, five gates. The mill, the tea house, the pass: they are all on this road. Be there before dark.', reach: 6 } } });
  GATES.forEach((s, i) => {
    const g = L.at(s); add('road:gate', s, 0, { name: NAMES[i][0], y: g.y - 0.05, p: { width: 7.4, height: 4.4, color: CLOTH[i] }, c: { trigger: { action: 'score', amount: 1, reach: 5.5, once: true } } });
    add('road:sign', s + 6, 5.6, { name: NAMES[i][0] + ', the post', turn: 180, p: { arms: 1, seed: i + 1 }, c: { trigger: { action: 'checkpoint', reach: 9, once: true, text: NAMES[i][1] } } });
  });
  store.apply(ops, { label: 'The long road' }); return store.doc;
}
