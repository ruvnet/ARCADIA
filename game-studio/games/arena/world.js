// Meadow ring: last one standing. Seven come to an old watch post in the hills, with four farmsteads round it; a ring closes on the
// tower and whoever is outside it is hurt. Everyone shoots at whoever is nearest, the player can raise a wall for cover, and hearts
// lie about for those who go and get them. A template: every fighter is a thing with Health, Shoots and (for the others) Bot; the
// ring is the Ring behaviour on the flag in the middle. Give them more health, a faster ring, another place to fight.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { cast } from '../cast.js';

const LAND = { type: 'meadow', land: 'hills', size: 300, relief: 11, scale: 52, level: 13, seed: 12, mix: 'meadow', grass: 30000, grassTall: 0.95 };

export function arenaWorld(cat) {
  const T = createTerrain(LAND), store = createStore(newWorld('Meadow ring'), cat), ops = [], r2 = (v) => +v.toFixed(2), DEG = 180 / Math.PI, has = (kind) => !!cat.kinds[kind];
  const add = (kind, [x, y, z], o = {}) => { const k = typeof kind === 'string' ? { kind } : kind; if (has(k.kind)) ops.push({ op: 'add', entity: { ...k, pos: [r2(x), r2(T.heightAt(x, z) + y), r2(z)], ...o } }); };      // (y: over the ground there)
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(LAND).map(([k, v]) => ['ground.' + k, v])), hour: 16.9, 'look.grass': 'blades', 'look.trees': 'grown', 'look.fog': 0.0022, 'look.dof': 0.12, 'look.bloom': 0.5, 'look.clouds': 0.42, 'look.warmth': 0.12, 'look.split': 0.25, 'look.skyLight': 1.3, 'look.wind': 1.1, 'look.ranges': 0.5,
    'camera.mode': 'shoulder', 'camera.dist': 5.4, 'camera.pitch': 14, 'camera.fov': 46, 'camera.yaw': 0,
    'game.goal': 'clear', 'game.title': 'Meadow ring', 'game.brief': 'Last one standing. Hold the button to shoot at whoever is nearest ahead. Wall raises cover. Stay inside the ring.', 'sound.music': 'arcade', 'sound.tune': 9, 'sound.air': 'wind', 'sound.airVolume': 0.3 })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // the ring: it starts wide, waits, and closes on the flag
  add('item:flag', [0, 0, 0], { name: 'Ring centre', p: { height: 4.2 }, c: { zone: { radius: 62, to: 9, wait: 10, over: 60, hurt: 1 } } });
  const ring = (n, r, a0, each) => { for (let i = 0; i < n; i++) { const a = a0 + i * 2 * Math.PI / n; each(Math.sin(a) * r, Math.cos(a) * r, a, i); } }, taken = [[0, 0, 9]], fixed = { body: 'fixed' };
  // -- the watch post in the middle: a tower, what is left of its wall, sandbags in the gaps
  add('house:tower', [-4.6, 0, -4.2], { name: 'Watch tower', rot: [0, 40, 0], p: { storeys: 4, manner: 'old', seed: 3, lit: 1 } });
  ring(6, 11.5, 0.5, (x, z, a, i) => add('road:wall', [x, -0.12, z], { name: 'Old wall', rot: [0, a * DEG, 0], p: { length: 5.4, seed: i + 1 } }));
  ring(6, 11, 0.5 + Math.PI / 6, (x, z, a) => add('asset:gen_barricade', [x, -0.04, z], { name: 'Sandbags', rot: [0, a * DEG, 0], ...fixed })); ring(2, 4.6, 0.7, (x, z, a) => add('asset:gen_guardian', [x, 0, z], { name: 'Stone guardian', rot: [0, a * DEG, 0] }));
  // straw to hide behind: bales two by two and three high, those on top across the joint
  const stack = (x, z, yaw) => { const c = Math.cos(yaw / DEG), s = Math.sin(yaw / DEG); for (let l = 0; l < 3; l++) for (const k of l % 2 ? [-0.51, 0.51] : [-1.02, 0, 1.02]) add('item:bale', [x + c * k, l * 0.44 - 0.04, z - s * k], { name: 'Bale of straw', rot: [0, yaw, 0], ...fixed }); };
  // -- four farmsteads round it, one to each quarter, each with its own yard to hide in: [angle, how far out, what stands there: kind, along, out, turn, settings]
  const STEADS = [
    [45, 27, [['house:farmhouse', 0, 0, 180, { manner: 'earth', seed: 4, lit: 1 }], ['house:well', -5.6, -7.4, 20, {}], ['bales', 6.6, -5.2, 10], ['bales', 7.4, -2.6, 80], ['asset:gen_cart', 1.6, -7.8, 70, null, 0, fixed]]],
    [135, 28, [['house:cottage', 0, 0, 180, { manner: 'slate', seed: 7, lit: 1 }], ['asset:gen_woodshed', 6.8, -0.6, 170], ['prop:firewood', 5.4, -4.6, 0], ['road:wall', -6.6, -3.4, 90, { length: 6, seed: 4 }], ['prop:barrel', 2.6, -4.2, 0], ['asset:gen_scarecrow', -2.6, -9.5, 200, null, 0, fixed]]],
    [225, 27, [['house:storehouse', -3.4, 0, 180, { manner: 'white', seed: 2, lit: 1 }], ['house:storehouse', 4.0, 1.4, 160, { manner: 'black', seed: 5, lit: 1 }], ['prop:crates', 0.4, -4.4, 15], ['asset:gen_barrels', 5.8, -5.2, 60], ['prop:sacks', -4.6, -4.3, 0], ['asset:gen_cart', -7.6, -3.4, 10, null, 0, fixed]]],
    [315, 28, [['house:shed', 0, 1.6, 180, { manner: 'red', width: 7, depth: 8.6, seed: 9, lit: 1 }], ['bales', 5.6, -4.4, 90], ['bales', -5.6, -5.4, 20], ['asset:gen_tractor', -7.4, -0.6, 150, null, 0, { ...fixed, c: {} }], ['prop:ladder', 4.2, -2.8, 180]]],
  ];
  for (const [deg, r, what] of STEADS) { const a = deg / DEG, ox = Math.sin(a), oz = Math.cos(a), cx = ox * r, cz = oz * r; taken.push([cx, cz, 11]);      // (along: to the left as one looks at it from the middle; out: further out)
    for (const [kind, along, out, turn, p, lift = 0, o = {}] of what) { const x = cx + oz * along + ox * out, z = cz - ox * along + oz * out, yaw = (deg + turn) % 360; if (kind === 'bales') stack(x, z, yaw); else add(kind, [x, lift, z], { rot: [0, yaw, 0], ...(p ? { p } : {}), ...o }); }
    add('item:heart', [cx + ox * 7.6, 0, cz + oz * 7.6]); add('item:heart', [cx - ox * 10 + oz * 6, 0, cz - oz * 10 - ox * 6]); }
  // -- between them: dry walls across the way in, sandbags, boulders, trees to go from one to the next under
  ring(8, 41, Math.PI / 8, (x, z, a, i) => { add('road:wall', [x, -0.12, z], { name: 'Dry wall', rot: [0, a * DEG + (i % 2 ? 14 : -10), 0], p: { length: 5.2, seed: i + 11 } }); taken.push([x, z, 3]); });
  ring(4, 24, 0, (x, z, a) => { add('asset:gen_barricade', [x, -0.06, z], { name: 'Sandbags', rot: [0, a * DEG, 0], ...fixed }); taken.push([x, z, 2]); }); ring(8, 33, 0, (x, z, a, i) => { if (i % 2) return; add('plant:boulder', [x + 3, -0.1, z - 2], { rot: [0, a * 90, 0], p: { radius: 1.25, seed: i + 2 } }); taken.push([x + 3, z - 2, 3]); });
  { let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const KINDS = ['tree:oak', 'tree:maple', 'tree:birch', 'tree:birch', 'tree:cherry']; for (let n = 0, i = 0; n < 15 && i < 400; i++) { const a = R() * 6.2832, r = 15 + 46 * Math.sqrt(R()), x = Math.sin(a) * r, z = Math.cos(a) * r; if (taken.some(([u, v, k]) => Math.hypot(x - u, z - v) < k + 3.2) || T.normalAt(x, z, 2)[1] < 0.9 || (Math.abs(x) < 4 && z > 30)) continue; taken.push([x, z, 4]); add(KINDS[n % KINDS.length], [x, 0, z], { rot: [0, r2(R() * 360), 0], p: { seed: 1 + (n % 3), size: r2(0.8 + R() * 0.3) } }); n++; } }
  // hearts in the middle, for whoever dares
  ring(3, 5.6, 0.3, (x, z) => add('item:heart', [x, 0, z]));
  // the seven: the player to the south, six others round the edge
  const fighter = (hp) => ({ walk: { pace: 5.4 }, health: { hp, counts: true, points: 100 }, shoot: { damage: 1, every: 1.05, speed: 24, range: 24, spread: 4.5, aim: 0.5 }, bot: { mode: 'chase', sight: 38, foe: 'anyone', damage: 0, range: 30 } });
  add(cast(cat, 'champion', {}, 'figure:wayfarer'), [0, 0, 47], { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 6.2 }, health: { hp: 6 }, shoot: { damage: 1, every: 0.4, speed: 32, range: 28, spread: 1.5, aim: 0.7 }, build: { walls: 6 } } });
  const who = [['Aiko', 'weaver', 3, 'racer'], ['Daichi', 'smith', 1, 'brawler'], ['Jun', 'farmer', 2, 'scout'], ['Mei', 'merchant', 4, 'pilot'], ['Ren', 'elder', 5, 'swordsman'], ['Sora', 'farmer', 0, 'dockhand']];
  for (let i = 0; i < 6; i++) { const a = (i + 1) * 2 * Math.PI / 7; add(cast(cat, who[i][3], { role: who[i][1], hue: who[i][2] }), [Math.sin(a) * 47, 0, Math.cos(a) * 47], { name: who[i][0], rot: [0, r2(a * DEG + 180), 0], c: fighter(4) }); }      // seven places round the edge, one of them the player's
  add('nature:belt', [0, 0, 0], { name: 'The hills round it', locked: true, p: { inner: 64, outer: 104, far: 145, trees: 34, boulders: 14, shrubs: 90, flowers: 200, farTrees: 120, seed: 9 } });
  store.apply(ops, { label: 'Set out the ring' });
  store.doc.meta.notes = 'Last one standing. A fighter is Health + Shoots (+ Bot with foe "anyone" for the others). The Ring behaviour on the flag closes the play area. The Builds behaviour gives the player walls. Four farmsteads lie round a watch tower, one to each quarter.';
  return store.doc;
}
