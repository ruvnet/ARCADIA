// Lifeboat: a gale, a coaster on the rocks at the weather side of an island, her people in five rafts that drift before the sea. You take the lifeboat out round the head, go alongside each,
// and bring them home. It is here for the sea that wind raises (docs/LAND.md, engine/land/ocean.js): steep grey water with foam on it that stays, a swell through it from another quarter, and
// wakes that are made by the boats and not drawn. Everything lies where the land lets it: the shore is asked for, so another seed is another coast.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';
import { BUOY, LIGHTHOUSE } from '../strait/world.js';

export const LIFEBOAT = {
  'ground.type': 'meadow', 'ground.land': 'island', 'ground.size': 520, 'ground.relief': 34, 'ground.deep': 14, 'ground.scale': 120, 'ground.level': 16, 'ground.seed': 21, 'ground.water': true, 'ground.erosion': 1, 'ground.gullies': 24, 'ground.ridges': 0.7, 'ground.detail': 5, 'ground.grass': 9000, 'ground.grassTall': 0.5,
  'water.sea': 'wind', 'water.height': 2.7, 'water.length': 46, 'water.direction': 96, 'water.chop': 1, 'water.foam': 1.25, 'water.spread': 0.05, 'water.swell': 1.2, 'water.swellLength': 120, 'water.swellDirection': 150, 'water.clear': 5, 'water.colour': [0.08, 0.22, 0.26],
  hour: 17.3, 'look.fog': 0.001, 'look.clouds': 0.8, 'look.warmth': 0.1, 'look.split': 0.3, 'look.contrast': 1.06, 'look.dof': 0, 'look.bloom': 0.5, 'look.wind': 2.2, 'look.weather': 'rain', 'look.weatherAmount': 0.25,
  'camera.mode': 'chase', 'camera.dist': 15, 'camera.pitch': 11,
  'game.goal': 'quest', 'game.quest': 'collect 5 | Five rafts are adrift on the far side. Steer for the orange smoke and go alongside\nreach Harbour | Take them home, to the harbour', 'game.time': 360, 'game.title': 'Lifeboat', 'game.fall': -30,
  'game.brief': 'A ship is on the rocks on the weather side, and her people are in five rafts. Take the boat out round the head, and bring them all home. Meet the big seas with your bow.',
  'sound.music': 'flight', 'sound.tune': 9, 'sound.musicVolume': 0.4, 'sound.air': 'water',
};
const S = (id, name, kind, p, pos, color, o = {}) => ({ id, name, kind, p, pos, color, finish: 'paint', ...o });
// a life raft: two tubes, one on the other, and a tent over them with a door
const RAFT = { schema: 'arcadia.model/1', name: 'Life raft', settings: { detail: 0.07, collider: 'hull', mass: 210 }, shapes: [
  S('s1', 'Lower tube', 'torus', { radius: 1.22, tube: 0.27 }, [0, 0.27, 0], '#23272b', { finish: 'matte' }), S('s2', 'Upper tube', 'torus', { radius: 1.18, tube: 0.25 }, [0, 0.68, 0], '#d8541c', { finish: 'matte' }), S('s3', 'Floor', 'cylinder', { radius: 1.2, height: 0.12 }, [0, 0.2, 0], '#23272b', { finish: 'matte' }),
  S('s4', 'Tent', 'ellipsoid', { size: [2.5, 2.3, 2.5] }, [0, 0.8, 0], '#e8641f', { finish: 'fabric' }), S('s5', 'Door', 'box', { size: [0.95, 0.85, 1.2] }, [0, 1.15, 1.15], '#1c1f22', { op: 'cut' }), S('s6', 'Band', 'box', { size: [3, 0.12, 3] }, [0, 1.32, 0], '#dfe3df', { op: 'paint' }),
] };
// a small coaster, sixty years old: a long low hull with a hold, her wheelhouse aft
const SHIP = { schema: 'arcadia.model/1', name: 'Coaster', settings: { detail: 0.3, collider: 'hull', mass: 400000 }, shapes: [
  S('s1', 'Hull', 'extrude', { points: [[-3.9, -17], [3.9, -17], [4.3, -12], [4.3, 8], [3.2, 14], [0.25, 19], [-0.25, 19], [-3.2, 14], [-4.3, 8], [-4.3, -12]], depth: 4.6, round: 0.25 }, [0, 2.3, 0], '#2a3137', { rot: [90, 0, 0] }),
  S('s2', 'Boot top', 'box', { size: [12, 1.7, 42] }, [0, 0.55, 0], '#7c2f22', { op: 'paint' }), S('s3', 'Hold', 'box', { size: [5.6, 2.2, 15] }, [0, 4.5, 1], '#3a2f28', { op: 'cut' }), S('s4', 'Hatch', 'box', { size: [5.9, 0.5, 7] }, [0, 4.75, 5], '#6d6a5c'),
  S('s5', 'Forecastle', 'extrude', { points: [[-3.1, 0], [3.1, 0], [0.2, 5], [-0.2, 5]], depth: 1.4, round: 0.1 }, [0, 5.2, 13.2], '#2a3137', { rot: [90, 0, 0] }), S('s6', 'House', 'box', { size: [6.4, 2.6, 6.4] }, [0, 5.9, -12.2], '#d9d5c6'), S('s7', 'Wheelhouse', 'box', { size: [5.2, 2.3, 3.6] }, [0, 8.3, -11], '#d9d5c6'),
  S('s8', 'Windows', 'box', { size: [5.6, 0.8, 3.9] }, [0, 8.6, -11], '#20282e', { op: 'paint', finish: 'gloss' }), S('s9', 'Funnel', 'cylinder', { radius: 0.85, height: 3 }, [0, 8.6, -14], '#a5342a'), S('s10', 'Funnel top', 'cylinder', { radius: 1, height: 0.7 }, [0, 9.8, -14], '#1e2022', { op: 'paint' }),
  S('s11', 'Mast', 'cylinder', { radius: 0.16, height: 11 }, [0, 9.5, 9.5], '#c9a25a'), S('s12', 'Derrick', 'cylinder', { radius: 0.12, height: 10 }, [0, 8.2, 5.4], '#c9a25a', { rot: [58, 0, 0] }),
] };

// the smoke a raft burns so as to be seen, thick and orange and blown flat; and what comes out of the ship
const BLOWN = { from: 'disc', most: 260, spread: 12, gravity: -0.05, drag: 0.5, swirl: 0.5, swirlSize: 3, look: 'puff', turn: [6, 24], wear: 0.8, vary: 0.1, soft: 0.8 };
const FLARE = { name: 'Orange smoke', layers: [{ ...BLOWN, name: 'Smoke', size: [0.2, 0, 0.2], rate: 26, life: [6, 9], speed: [2.2, 3.4], wind: 0.5, big: [0.5, 0.8], grow: [0.9, 5.5, 10], color0: [1, 0.58, 0.08], color1: [1, 0.63, 0.14], color2: [0.96, 0.7, 0.36], cover: 0.72, fade: [0.03, 0.7] }] };
const BURNING = { name: 'Oil smoke', layers: [{ ...BLOWN, name: 'Smoke', size: [1.2, 0, 1.2], rate: 18, life: [9, 14], speed: [2.4, 3.6], wind: 0.6, big: [1.4, 2.2], grow: [0.9, 5, 9], color0: [0.08, 0.08, 0.09], color1: [0.14, 0.14, 0.15], color2: [0.30, 0.30, 0.31], cover: 0.6, fade: [0.05, 0.75] }] };

export function lifeboatWorld(cat) {
  const store = createStore(newWorld('Lifeboat'), cat), ops = [], ground = Object.fromEntries(Object.entries(LIFEBOAT).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v])), T = createTerrain(ground), W = T.water, RAD = Math.PI / 180, r2 = (v) => +v.toFixed(2), has = (kind) => !!cat.kinds[kind] || kind.startsWith('model:');
  const put = (kind, x, y, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(y), r2(z)], ...o } }); }, land = (kind, x, z, o = {}) => put(kind, x, T.heightAt(x, z) + (o.up || 0), z, { ...o, up: undefined });
  for (const [k, v] of Object.entries(LIFEBOAT)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  for (const [id, m] of [['buoy-red', BUOY('#b23a2c', '#efe6d2')], ['lighthouse', LIGHTHOUSE], ['raft', RAFT], ['coaster', SHIP]]) ops.push({ op: 'set', id: 'world', path: 'models.' + id, value: m });
  ops.push({ op: 'set', id: 'world', path: 'particles.flare', value: FLARE }, { op: 'set', id: 'world', path: 'particles.burning', value: BURNING });
  // the shore, by the compass: a in degrees from east towards north; out: metres beyond the water's edge
  const edge = (a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); let r = 30; for (let q = 30; q < 420; q += 2) if (T.heightAt(c * q, s * q) > W - 0.1) r = q; return r; }, at = (a, out) => { const r = edge(a) + out; return [Math.cos(a * RAD) * r, Math.sin(a * RAD) * r]; }, deep = (x, z) => W - T.heightAt(x, z);

  // -- the harbour, on the lee side: a pier, a light at its end, somebody who waits
  const A = -14, [sx, sz] = at(A, 0), ux = Math.cos(A * RAD), uz = Math.sin(A * RAD), len = 26, deck = W + 1.9, along = (d, side = 0) => [sx + ux * d - uz * side, sz + uz * d + ux * side];
  { const [x, z] = along(len / 2 - 5); put('shape:box', x, deck - 0.2, z, { name: 'Pier', body: 'fixed', rot: [0, r2(-A), 0], p: { size: [len, 0.2, 2.6], color: [0.42, 0.33, 0.24], mat: 'wood' } }); }
  for (let i = 0; i < 6; i++) for (const s of [-1.15, 1.15]) { const [x, z] = along(-3 + i * 4.6, s), y = T.heightAt(x, z) - 0.5; put('shape:cylinder', x, y, z, { name: 'Pile', body: 'fixed', p: { radius: 0.15, height: r2(Math.max(0.6, deck + 0.5 - y)), color: [0.28, 0.23, 0.18], mat: 'wood' } }); }
  { const [x, z] = along(len - 7.2, 0.6); if (has('hamlet:lantern')) put('hamlet:lantern', x, deck, z, { name: 'Pier light' }); const q = along(len - 9.5, -0.4), { kind, p } = cast(cat, 'fisherman', { role: 'merchant', hue: 3, act: 'wave' }); put(kind, q[0], deck, q[1], { name: 'Harbour hand', rot: [0, r2(90 - A), 0], p }); }
  { const q = along(len + 9); put('model:buoy-red', q[0], W - 0.5, q[1], { name: 'Harbour', scale: 1.7, c: { float: { ballast: 0.95, moored: 4 } } }); }
  land('hamlet:workshop', sx - ux * 20 - uz * 5, sz - uz * 20 + ux * 5, { name: 'Boat shed', rot: [0, r2(-A), 0] });
  // -- the lifeboat, off the pier's end, her bow to the open sea; a second one that stays
  const boat = (d, side, name, color, o) => { const [x, z] = along(d, side); put('vehicle:boat', x, W - 0.3, z, { name, scale: 1.65, rot: [0, r2(90 - A - 30), 0], p: { color, trim: [0.90, 0.88, 0.82], ...(cat.kinds['vehicle:boat'].params.driver && o.driver ? { driver: o.driver } : {}) }, c: { sail: { by: 'engine', mast: 0, top: 11.5, power: 4.6, turn: 1.15, wind: 0 }, ...o.c } }); };
  boat(len + 2, 7, 'Lifeboat', [0.80, 0.25, 0.10], { c: { player: {} } }); boat(len - 12, 6, 'Reserve boat', [0.14, 0.24, 0.42], { driver: 'nobody', c: { float: { moored: 5 } } });

  // -- the ship, on the rocks at the weather side, lying over; what else stands there
  const WR = 186, [wx, wz] = at(WR, 34); put('model:coaster', wx, W - 2.6, wz, { name: 'The coaster', body: 'fixed', rot: [6, r2(WR - 60), 15], c: { emit: { recipe: 'burning', up: 7 } } });
  [[WR - 7, 22, 6, 4], [WR + 6, 26, 7, 9], [WR + 13, 40, 4.6, 12], [WR - 15, 44, 5, 15], [WR + 2, 62, 3.4, 3], [WR - 28, 30, 5.5, 18], [WR + 31, 26, 6, 23], [118, 24, 5, 27], [-112, 26, 5.4, 31], [70, 22, 4, 33], [-64, 24, 4.4, 35]].forEach(([a, out, r, seed]) => { const [x, z] = at(a, out); put('plant:boulder', x, Math.max(T.heightAt(x, z) - 1, W - r * 0.6), z, { name: 'Rock', p: { radius: r, seed } }); });

  // -- five rafts, drifting down the weather side: each on a long line, so that it stays where it can be found. Orange smoke stands over each
  [[146, 92], [168, 128], [194, 108], [214, 140], [238, 96]].forEach(([a, out], i) => { let d = out; while (d < out + 80 && deep(...at(a, d)) < 2.5) d += 8; const [x, z] = at(a, d); put('model:raft', x, W - 0.25, z, { name: `Raft ${i + 1}`, body: 'dynamic', rot: [0, i * 71, 0], c: { pickup: { give: 'score', amount: 1, reach: 6.5 }, float: { ballast: 0.9, moored: 7 }, emit: { recipe: 'flare', up: 1.8 } } }); });
  // what has washed off her
  [['asset:woodcrate', 176, 70], ['asset:barrel', 182, 84], ['asset:barrel', 201, 74], ['asset:woodcrate', 204, 92], ['asset:pallet', 190, 88], ['asset:woodcrate', 172, 96], ['asset:barrel', 222, 80]].forEach(([kind, a, out], i) => { const [x, z] = at(a, out); put(kind, x, W - 0.1, z, { rot: [0, i * 47, 0] }); });
  // the way round: two buoys off each head
  for (const [a, out] of [[38, 60], [92, 66], [-52, 60], [-100, 66]]) { const [x, z] = at(a, out); put('model:buoy-red', x, W - 0.5, z, { name: 'Buoy', scale: 1.5, c: { float: { ballast: 0.95, moored: 6 } } }); }
  // -- the light, on the highest ground towards the weather side
  { let best = null; for (let a = 90; a < 270; a += 6) for (let r = 20; r < 150; r += 6) { const x = Math.cos(a * RAD) * r, z = Math.sin(a * RAD) * r, y = T.heightAt(x, z), n1 = T.normalAt(x, z, 4)[1], v = y + r * 0.08; if (n1 > 0.8 && (!best || v > best.v)) best = { x, z, y, v }; } if (best) put('model:lighthouse', best.x, best.y - 0.8, best.z, { name: 'Lighthouse', body: 'fixed', rot: [0, 200, 0] }); }
  put('nature:belt', 0, 0, 0, { name: 'Scrub and stones', locked: true, p: { inner: 18, outer: 150, far: 160, trees: 4, boulders: 70, shrubs: 120, flowers: 0, farTrees: 0, seed: 5 } });
  store.apply(ops, { label: 'Lifeboat' });
  store.doc.meta.notes = 'A rescue in a gale. The sea is one that wind raises (water.sea "wind"): water.height and water.length are the wind\u2019s waves, water.swell the swell that runs through them from another quarter (water.swellDirection). Less of both makes an easier day. Each raft is a Pickup on a long mooring, with orange smoke; move them anywhere in deep water. The quest is two lines in the game\u2019s settings: fetch five, then reach the Harbour.';
  return store.doc;
}
