// Two worlds written as maths (engine/field): Driftstone, five islands in the air with bridges between them, and The hall without end, a floor and a row of columns said once and repeated for ever.
// What can be walked on, what is seen and what throws a shadow all come from the same few lines; the trees, the lamps, the bells and whoever walks here are Arcadia's own things among it.
import { newWorld, createStore } from '../../engine/world.js';
import { parseField } from '../../engine/field/text.js';
import { solidOf } from '../../engine/field/eval.js';

const r2 = (v) => Math.round(v * 100) / 100, DEG = 180 / Math.PI;
const LOOKS = 'look turf color #8ba44a #40602a size 0.6 over rock 0.62\nlook rock color #8d8478 #4a453f size 1.6';
// an island: a body of rock, a root hanging under it, and its top planed off so that one can walk there
const island = (r, seed, more = '') => `${LOOKS}
egg ${r2(r)} ${r2(r * 0.52)} ${r2(r * 0.86)} rough ${r2(r * 0.17)} ${r2(r * 0.42)} as rock
cone ${r2(r * 0.66)} ${r2(r * 1.15)} ${r2(r * 0.10)} at ${seed % 3 - 1} ${r2(-r * 0.62)} 0 turn 180 ${seed * 40} 0 rough ${r2(r * 0.13)} ${r2(r * 0.24)} blend ${r2(r * 0.28)} as rock
cut box ${r2(r * 3)} ${r2(r)} ${r2(r * 3)} at 0 ${r2(r * 0.68)} 0 rough 0.35 ${r2(r * 0.7)} blend ${r2(r * 0.12)}
${more}`;
export const ISLES = [
  { name: 'The landing', at: [0, 0, 0], r: 13, page: island(13, 1, 'egg 1.6 1.2 1.3 at -6 2.2 3 rough 0.3 1.2 blend 0.5 as rock\negg 1 0.8 1.2 at -4.4 2 4.6 rough 0.25 0.9 blend 0.4 as rock') },
  { name: 'The needle\u2019s eye', at: [27, 4.5, -17], r: 10, page: island(10, 2, 'arch 7 6.4 2.4 1.7 at 0 4.2 -1.5 turn 28 rough 0.5 1.8 blend 0.9 as rock') },
  { name: 'The hollow', at: [22, 11, -48], r: 14, page: island(14, 3, 'egg 7.5 5.2 7 at 1 4 -3 rough 1.2 3.4 blend 2 as rock\ncut capsule 2.1 26 at 1 4 -3 turn 90 24 0 blend 0.7 rough 0.35 1.4 as earth\ncut egg 3.6 2.4 3.6 at 1 4.2 -3 blend 0.6 as earth') },
  { name: 'The bell garden', at: [-13, 17, -55], r: 12, page: island(12, 4) },
  { name: 'The far stone', at: [-26, 9, -22], r: 8, page: island(8, 5, 'group at 0 2 0\n  octa 1.5 stretch 0.55 2.1 0.55 ring 5 3.6 vary 0.5 as crystal\nend\nlook crystal color #7fd6d8 #2f7f96 rough 0.12 size 0.5 glow 0.25 plain') },
];
const TEMPLE = `group ring 10 4.6
  cylinder 0.34 4.4 at 0 2.4 0 round 0.05 as marble
  box 1 0.3 1 at 0 0.15 0 round 0.04 as marble
  box 0.95 0.28 0.95 at 0 4.62 0 round 0.04 as marble
end
torus 4.6 0.46 at 0 5 0 stretch 1 0.8 1 as marble
cylinder 5.6 0.36 at 0 0.02 0 round 0.05 blend 0.06 as marble
group
  ball 5 stretch 1 0.62 1 shell 0.34 at 0 5.1 0 as marble
  cut box 14 6 14 at 0 2.2 0
  cut cylinder 1.7 4 at 0 8.2 0 as marble
end`;
const cut = (a, b, ra, rb) => { const d = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l]; return [[a[0] + u[0] * ra, a[1], a[2] + u[1] * ra], [b[0] - u[0] * rb, b[1], b[2] - u[1] * rb]]; };
// a bridge: a deck of planks with a hand rail to either side, sagging a little in its middle
const bridge = (long) => { const n = Math.round(long / 0.62); return `box 1.9 0.22 ${r2(long)} as wood
cut box 3 0.12 0.07 at 0 0.11 0 every 0 0 0.62 times 1 1 ${n} as wood
cylinder 0.06 1.05 at 0.95 0.6 0 every 0 0 2.48 times 1 1 ${Math.max(2, Math.round(long / 2.48))} mirror x as wood
capsule 0.055 ${r2(long)} at 0.95 1.12 0 turn 90 0 0 mirror x as rope
look rope color #c9a870 #8f7043 rough 1 size 0.12`; };

export function driftWorld(cat) {
  const store = createStore(newWorld('Driftstone'), cat), ops = [], add = (kind, pos, o = {}) => { if (cat.kinds[kind]) ops.push({ op: 'add', entity: { kind, pos: pos.map(r2), ...o } }); };
  for (const [k, v] of Object.entries({ 'ground.type': 'none', 'ground.size': 400, hour: 8.3, 'look.fog': 0.0048, 'look.hazeHigh': 0.75, 'look.hazeLight': 1.2, 'look.clouds': 0.5, 'look.sunHaze': 0.7, 'look.bloom': 0.6, 'look.contrast': 1.1, 'look.saturation': 0.9, 'look.split': 0.35, 'look.vignette': 0.28, 'look.dof': 0.15, 'look.shadowFar': 34, 'look.trees': 'grown', 'camera.mode': 'follow', 'camera.dist': 8.5, 'camera.pitch': 20, 'camera.fov': 44,
    'game.goal': 'collect', 'game.fall': -34, 'game.lives': 0, 'game.title': 'Driftstone', 'game.brief': 'Five islands in the air, and not one of them is made of triangles: they are a page of maths. Twelve stars are lying about on them.', 'sound.music': 'village', 'sound.tune': 6, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const S = ISLES.map((I) => solidOf(parseField(I.page))), top = (i, x, z) => { const h = S[i].under(x, z, 30, -20); return h === null ? null : ISLES[i].at[1] + h; }, on = (i, x, z, up = 0) => [ISLES[i].at[0] + x, (top(i, x, z) ?? ISLES[i].at[1]) + up, ISLES[i].at[2] + z];
  ISLES.forEach((I) => add('math:shape', I.at, { name: I.name, locked: true, body: 'fixed', p: { page: I.page } }));
  // the bridges, from a little inside one edge to a little inside the other
  const spans = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]; for (const [a, b] of spans) {
    const A = ISLES[a], B = ISLES[b], edge = (i, to) => { const d = [to[0] - ISLES[i].at[0], to[2] - ISLES[i].at[2]], l = Math.hypot(...d); let last = 0; for (let s = 2; s < ISLES[i].r * 1.2; s += 0.25) { const h = S[i].under(d[0] / l * s, d[1] / l * s, 30, -20); if (h === null || h < ISLES[i].r * 0.10) break; last = s; } return last - 0.9; }, ra = edge(a, B.at), rb = edge(b, A.at), [p, q] = cut(A.at, B.at, ra, rb); p[1] = (top(a, p[0] - A.at[0], p[2] - A.at[2]) ?? A.at[1]) - 0.04; q[1] = (top(b, q[0] - B.at[0], q[2] - B.at[2]) ?? B.at[1]) - 0.04;
    const flat = Math.hypot(q[0] - p[0], q[2] - p[2]), long = Math.hypot(flat, q[1] - p[1]) + 0.9; add('math:shape', [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], { name: 'Bridge', locked: true, body: 'fixed', rot: [r2(-Math.atan2(q[1] - p[1], flat) * DEG), r2(Math.atan2(q[0] - p[0], q[2] - p[2]) * DEG), 0], p: { page: bridge(long) } }); }
  add('math:shape', on(3, 0, -1, -0.12), { name: 'The temple', locked: true, body: 'fixed', p: { page: TEMPLE } });
  // what grows here
  for (const [i, x, z, kind, s] of [[0, 7, -3, 'tree:oak', 0.62], [0, -8, -4.5, 'tree:birch', 0.8], [0, 9.6, -0.6, 'tree:birch', 0.7], [1, -5, 3.4, 'tree:maple', 0.6], [1, 5.6, 2.6, 'tree:blackpine', 0.6], [2, -8, 5, 'tree:blackpine', 0.8], [2, 9, 5.4, 'tree:maple', 0.6], [3, 8, 4, 'tree:cherry', 0.8], [3, -7.6, 4.6, 'tree:cherry', 0.75], [3, 7.6, -5.2, 'tree:cherry', 0.7], [4, -4.6, -2.4, 'tree:birch', 0.6]]) if (top(i, x, z) !== null) add(kind, on(i, x, z, -0.1), { name: 'Tree', body: 'fixed', rot: [0, r2(x * 47 % 360), 0], scale: s, p: { seed: 1 + (Math.abs(Math.round(x + z)) % 3) } });
  // twelve stars, and whoever is to find them
  for (const [i, x, z, up] of [[0, 8.4, 4, 0.9], [0, -9, 1, 0.9], [1, 0.6, -2.4, null], [1, -4.2, -5, 0.9], [2, 1, -3, null], [2, -9, 0, 0.9], [2, 7.6, 7, 0.9], [3, 0, -1, 1.2], [3, -6, -6, 0.9], [4, 0, 0, 0.9], [4, 4.4, 3, 0.9], [2, 4, 8.6, 0.9]]) { const p = up === null ? [ISLES[i].at[0] + x, ISLES[i].at[1] + (S[i].under(x, z, 4.2, -20) ?? 2) + 0.9, ISLES[i].at[2] + z] : on(i, x, z, up); add('item:star', p, { name: 'Star' }); }
  add('figure:wayfarer', on(0, 0, 5, 0.02), { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5, jump: 1.3 } } });
  store.apply(ops, { label: 'Driftstone' }); return store.doc;
}

export const HALL = `# a floor, a column and a hole in the roof, each said once
look floor color #3f9391 #1f5f63 rough 0.16 size 0.6 tiles
look stone color #ded8cb #9d968a rough 0.5 size 2.2 veins
ground as floor
group every 8 0 8
  cylinder 0.62 7.4 at 0 3.9 0 as stone
  box 1.8 0.5 1.8 at 0 0.2 0 round 0.08 blend 0.12 as stone
  box 1.9 0.5 1.9 at 0 7.4 0 round 0.06 blend 0.5 as stone
end
group at 0 8.1 0
  box 4000 0.9 4000 as concrete
  cut box 4.6 3 4.6 every 8 0 8 at 4 0 4 as concrete
end
group at 4 0 4 every 24 0 24
  cylinder 2.6 0.5 at 0 0.2 0 round 0.1 as stone
  cut cylinder 2.2 0.5 at 0 0.35 0 as floor
end`;
export function hallWorld(cat) {
  const store = createStore(newWorld('The hall without end'), cat), ops = [], add = (kind, pos, o = {}) => { if (cat.kinds[kind]) ops.push({ op: 'add', entity: { kind, pos, ...o } }); };
  for (const [k, v] of Object.entries({ 'ground.type': 'none', hour: 9.6, 'look.fog': 0.014, 'look.hazeLight': 0.9, 'look.hazeHigh': 0.3, 'look.clouds': 0.25, 'look.bloom': 0.6, 'look.contrast': 1.14, 'look.saturation': 0.88, 'look.split': 0.4, 'look.vignette': 0.34, 'look.dof': 0.2, 'look.shadowFar': 30, 'camera.mode': 'follow', 'camera.dist': 7, 'camera.pitch': 11, 'camera.fov': 50, 'game.goal': 'collect', 'game.fall': -6, 'game.title': 'The hall without end', 'game.brief': 'Fifteen lines of maths, and it goes on for ever. Seven lights have been set down in it; every column looks like the last.', 'sound.music': 'village', 'sound.tune': 9, 'sound.air': 'none' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  add('math:shape', [0, 0, 0], { name: 'The hall', locked: true, body: 'fixed', p: { page: HALL, reach: 180, walk: 112 } });
  for (const [x, z] of [[4, 28], [-28, 12], [20, -20], [-20, -36], [44, 4], [-44, -12], [12, 44]]) add('item:star', [x, 1.2, z], { name: 'Light' });
  add('figure:wayfarer', [0, 0.02, 12], { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.4, jump: 1.2 } } });
  store.apply(ops, { label: 'The hall without end' }); return store.doc;
}
