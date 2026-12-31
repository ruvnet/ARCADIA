// The high pasture: rolling land with a stream, tall summer grass, a path mown through it to a hut, a dry-stone wall and a few big old trees.
// It is here to show grass that is grass (engine/grass): it moves in the wind, gives way to whoever walks through, is mown, trodden and left to grow wild
// (settings.look.grass "blades", and the strokes laid on it below, which are the ones the studio's brush makes and the ones to ask for in chat). And there
// is a small game that could not be played without it: a girl ran through the long grass this morning and lost three things in it, and where she ran it
// still lies flat. Follow the trail, find a bell, a hat and a flute, and take them up the mown path to the hut.
// The trees are grown ones where this studio has them (kinds "tree:..."), else the ones on the Plants shelf; a horse stands in its place when there is one to be had.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

// ---- made for this world from simple shapes (engine/model)
// a length of dry-stone wall: four courses of stones, no two alike, and a row on edge along the top. chance: a small sum that gives the same stones every time
function stones() {
  let s = 7; const chance = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }, out = [], GREY = ['#8f8b80', '#9d988c', '#7d7a71', '#a39c8a', '#86886f'], one = (x, y, z, w, h, d, turn, tip) => out.push({ id: 's' + (out.length + 1), kind: 'box', p: { size: [w, h, d].map((v) => +v.toFixed(3)), round: 0.035 }, pos: [+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)], rot: [+(tip || 0).toFixed(1), +turn.toFixed(1), +((chance() - 0.5) * 7).toFixed(1)], color: GREY[Math.floor(chance() * GREY.length)], finish: 'stone' });
  for (let c = 0; c < 4; c++) { const h = 0.23 - c * 0.012, y = c * 0.205 + 0.09; for (let x = -1.5 - chance() * 0.2; x < 1.45;) { const w = 0.26 + chance() * 0.3; one(x + w / 2, y + (chance() - 0.5) * 0.03, (chance() - 0.5) * 0.05, w, h * (0.92 + chance() * 0.16), 0.52 - c * 0.05 + chance() * 0.05, (chance() - 0.5) * 9); x += w * 0.95; } }
  for (let x = -1.46; x < 1.46;) { const w = 0.10 + chance() * 0.07; one(x + w / 2, 0.93 + chance() * 0.03, 0, w, 0.24 + chance() * 0.07, 0.36, (chance() - 0.5) * 8, (chance() - 0.5) * 10); x += w * 1.02; } return out;
}
const MODELS = {
  drystone: { schema: 'arcadia.model/1', name: 'Dry-stone wall', settings: { detail: 0.08, collider: 'box' }, shapes: stones() },
  bell: { schema: 'arcadia.model/1', name: 'Bell', settings: { detail: 0.011, collider: 'box' }, shapes: [
    { id: 's1', name: 'Bell', kind: 'lathe', p: { points: [[0.012, 0.15], [0.05, 0.148], [0.062, 0.12], [0.07, 0.05], [0.09, 0.004], [0.084, 0], [0.062, 0.05], [0.052, 0.12]], smooth: true }, pos: [0, 0, 0], color: '#c9973a', finish: 'metal' },
    { id: 's2', name: 'Loop', kind: 'torus', p: { radius: 0.028, tube: 0.0095 }, pos: [0, 0.172, 0], rot: [90, 0, 0], color: '#a87b2c', finish: 'metal' }, { id: 's3', name: 'Strap', kind: 'torus', p: { radius: 0.085, tube: 0.011 }, pos: [0, 0.262, 0], rot: [90, 0, 0], color: '#8c2f22', finish: 'fabric' } ] },
  hat: { schema: 'arcadia.model/1', name: 'Hat', settings: { detail: 0.017, collider: 'box' }, shapes: [
    { id: 's1', name: 'Brim', kind: 'lathe', p: { points: [[0.0, 0.03], [0.10, 0.03], [0.17, 0.018], [0.235, 0.0], [0.232, 0.014], [0.16, 0.036], [0.115, 0.05], [0.105, 0.115], [0.06, 0.15], [0.0, 0.156]], smooth: true }, color: '#dcbc6a', finish: 'fabric' },
    { id: 's2', name: 'Ribbon', kind: 'torus', p: { radius: 0.112, tube: 0.011 }, pos: [0, 0.066, 0], color: '#b3352a', finish: 'fabric' } ] },
  flute: { schema: 'arcadia.model/1', name: 'Flute', settings: { detail: 0.007, collider: 'box' }, shapes: [
    { id: 's1', name: 'Pipe', kind: 'cylinder', p: { radius: 0.0135, height: 0.40, round: 0.003 }, pos: [0, 0.016, 0], rot: [0, 0, 90], color: '#c08a45', finish: 'wood' },
    ...[-0.13, -0.02, 0.02, 0.055, 0.09, 0.13].map((x, i) => ({ id: 's' + (i + 2), name: i ? 'Stop' : 'Mouth', kind: 'ball', p: { radius: i ? 0.0045 : 0.006 }, pos: [x, 0.029, 0], color: '#2c1c10', finish: 'matte' })),
    ...[-0.19, 0.19].map((x, i) => ({ id: 's' + (i + 8), name: 'Binding', kind: 'cylinder', p: { radius: 0.0155, height: 0.02 }, pos: [x, 0.016, 0], rot: [0, 0, 90], color: '#7a241b', finish: 'fabric' })) ] },
};

const GROUND = { type: 'meadow', size: 300, land: 'valley', relief: 16, scale: 48, level: 12, seed: 3, water: true, grass: 32000, grassTall: 1.45, mix: 'meadow', season: 'summer' };
// where things are: the way up to the hut; the way she ran, and what she dropped on it
const HUT = [-28, -29], PATH = [[2, 20], [0, 11], [-4, 3], [-6.5, -7], [-13, -14], [-20, -20], [-25, -25.5]], RAN = [[5.5, 12], [10, 7], [13.5, 0], [11.5, -7], [15, -13], [9.5, -19.5], [1, -22], [-5, -28.5], [-10, -34], [-15, -38]];

export function pastureWorld(cat) {
  const store = createStore(newWorld('The high pasture'), cat), T = createTerrain(GROUND), ops = [], r2 = (v) => +v.toFixed(2);
  const has = (kind) => !!cat.kinds[kind] || kind.startsWith('model:'), add = (kind, x, z, o = {}) => { if (!has(kind)) return false; const { up = 0, ...rest } = o; ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(T.heightAt(x, z) + up), r2(z)], ...rest } }); return true; }, groom = (value) => ops.push({ op: 'set', id: 'world', path: 'groom', value });
  const quest = ['talk Hana | Speak with the girl at the edge of the long grass', 'take Bell | Follow the way she ran, where the grass lies flat, and find the bell', 'take Hat | Go on along the trail to her hat', 'take Flute | Follow it to where she sat down and played', 'talk Genzo | Take them up the mown path to her grandfather, at the hut'].join('\n');
  for (const [id, model] of Object.entries(MODELS)) ops.push({ op: 'set', id: 'world', path: 'models.' + id, value: model });
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(GROUND).map(([k, v]) => ['ground.' + k, v])), hour: 16.4, 'look.grass': 'blades', 'look.wind': 1.5, 'look.fog': 0.0024, 'look.bloom': 0.5,
    'camera.mode': 'follow', 'camera.dist': 7.4, 'camera.pitch': 17, 'camera.card': '0.1 2 25, 2.5 1.3 10, 48', 'game.goal': 'quest', 'game.quest': quest, 'game.lives': 0, 'game.title': 'The high pasture',
    'game.brief': 'A girl ran through the long grass this morning and lost three things in it. Where she ran, it still lies flat.', 'sound.music': 'village', 'sound.tune': 11, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- the grass: let wild where nobody goes, mown up to the hut and round it, and flat where she ran, sat and dropped things
  for (const [at, wide] of [[[9, -9], 30], [[-15, 4], 22], [[-3, -30], 24]]) groom({ do: 'grow', at, wide, much: 0.55 });
  groom({ do: 'mow', at: HUT, wide: 14, tall: 0.05 }); groom({ do: 'mow', along: PATH, wide: 2.4, tall: 0.05 });
  groom({ do: 'tread', along: RAN, wide: 1.1 }); for (const [x, z] of [RAN[3], RAN[7], RAN[9]]) groom({ do: 'tread', at: [x, z], wide: 2.8 });

  // -- the hut, and what stands about it
  if (!add('hamlet:teahouse', HUT[0], HUT[1], { name: 'Hut', rot: [0, 45, 0] })) add('hamlet:house', HUT[0], HUT[1], { name: 'Hut', rot: [0, 45, 0] });
  add('hamlet:lantern', -22.6, -26.8, {}); add('hamlet:stones', -34, -21, {}); add('hamlet:waymark', 4.2, 17.4, { name: 'Waymark', rot: [0, 190, 0] });
  // a dry-stone wall along the top of the pasture, following the land, with a gap to go through
  const WALL = [[-30, 17], [-33.5, 6], [-36, -6], [-39, -17], [-41.5, -29]]; let k = 0; for (let i = 0; i + 1 < WALL.length; i++) { const [ax, az] = WALL[i], [bx, bz] = WALL[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 2.95), yaw = Math.round(Math.atan2(bx - ax, bz - az) * 180 / Math.PI + 90) % 180; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; if (++k === 7) continue; add('model:drystone', ax + (bx - ax) * t, az + (bz - az) * t, { name: 'Wall', up: -0.08, body: 'fixed', rot: [0, k % 2 || yaw > 0 ? yaw : yaw + 180, 0] }); } }
  // big old trees, each by itself, as they stand in a pasture
  const tree = (own, plant, x, z, size, seed) => add(own, x, z, { name: 'Old tree', p: { size, seed, season: 'summer' } }) || add(plant, x, z, { name: 'Old tree', p: { scale: size * 1.75, seed } });
  tree('tree:oak', 'plant:oak', -18, 6, 1.1, 12); tree('tree:oak', 'plant:oak', 5, -36, 1.15, 31); tree('tree:oak', 'plant:oak', -31, -42, 1.05, 7); tree('tree:birch', 'plant:oak', 17, 10, 0.95, 5); tree('tree:birch', 'plant:oak', -46, 3, 1, 19);
  for (const [x, z, r] of [[-15.9, -38.9, 0.42], [16.5, -5, 0.8], [-24, 13, 1.1], [-9.5, -20.5, 0.7]]) add('plant:boulder', x, z, { up: -0.12, p: { radius: r } });
  add('nature:belt', 0, -8, { name: 'The wood beyond', p: { inner: 74, outer: 128, far: 210, trees: 30, boulders: 8, shrubs: 40, flowers: 0, farTrees: 150, seed: 21 } });
  add('hamlet:deer', -47, -38, { rot: [0, 120, 0] }); add('animal:horse', -14, -3.5, { name: 'Horse', rot: [0, 130, 0] });

  // -- what was lost
  const lost = (id, name, i, dx, dz, up, scale) => add('model:' + id, RAN[i][0] + dx, RAN[i][1] + dz, { name, up, scale, body: 'none', rot: [0, 35 * i, 0], c: { pickup: { give: 'nothing', reach: 1.5 } } }); lost('bell', 'Bell', 3, 0.2, -0.2, 0.05, 1.7); lost('hat', 'Hat', 7, -0.1, -0.3, 0.12, 1.35); lost('flute', 'Flute', 9, -0.3, 0.4, 0.10, 1.7);

  // -- the people
  add('figure:wayfarer', 2, 20, { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 4.6 } } });
  const folk = (who, x, z, o) => { const c = cast(cat, who, o.p); add(c.kind, x, z, { ...o, p: c.p }); };
  folk('child', 4.6, 14.6, { name: 'Hana', rot: [0, -25, 0], p: { role: 'child', hue: 4, act: 'wave' }, c: { talk: {
    says: 'I ran all through the long grass this morning, and I have lost Grandfather\u2019s bell, and my hat, and my flute. You can still see where I went. Will you look?', reach: 3,
    persona: 'Hana, nine years old, who spends the summer in the high pasture with her grandfather Genzo. This morning she ran through the long grass with his cow bell, dropped it, then her straw hat, and sat down by a stone at the far side to play her flute, and left that too. She is out of breath, sorry about the bell, and proud of how far she ran. She knows the grass lies flat where she went, that the bell comes first, then the hat, then the flute, and that Genzo is at the hut up the mown path.' } } });
  folk('fisherman', -23.6, -28.4, { name: 'Genzo', rot: [0, 60, 0], p: { role: 'elder', hue: 1, act: 'idle' }, c: { talk: {
    says: 'My bell! And her hat, and the flute. The grass keeps nothing for long, but it does show you the way. Sit down, the kettle is on.', reach: 3,
    persona: 'Genzo, who has brought his animals up to this pasture every summer for fifty years. He mows the path to the hut himself and leaves the rest long until the seed has fallen. Slow to speak, dry, fond of his granddaughter Hana. He is pleased to have the bell back, for the old cow follows no other. He likes to be asked about grass, weather and walls.' } } });
  store.apply(ops, { label: 'Lay out the pasture' }); store.doc.meta.notes = 'Grass is drawn as blades here. What was mown, trodden and left to grow is kept in the world as strokes; more can be laid on with the brush under Place, Grass, or asked for in chat ("mow a path from the gate to the stream").';
  return store.doc;
}
