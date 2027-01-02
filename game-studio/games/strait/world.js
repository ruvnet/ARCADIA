// The strait: a race for small sailing boats, once round a channel between two islands, late in the day. It is here for the land and
// the water (docs/LAND.md): slopes carved as if by ten thousand years of rain (ground.erosion), a sea with waves that everything in it
// rides on (water.*), the Sails behaviour, buoys that stand on their ballast and stay on their chains (Floats). The course is laid
// out by the land itself: it asks the terrain where the channel runs, so another seed is another course.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

export const STRAIT = {
  'ground.type': 'meadow', 'ground.land': 'strait', 'ground.size': 640, 'ground.relief': 54, 'ground.scale': 150, 'ground.level': 14, 'ground.seed': 5, 'ground.water': true, 'ground.erosion': 1, 'ground.gullies': 28, 'ground.ridges': 0.65, 'ground.detail': 5, 'ground.grass': 15000, 'ground.grassTall': 0.7,
  'water.sea': 'wind', 'water.swell': 0.25, 'water.swellLength': 48, 'water.swellDirection': 340, 'water.height': 0.6, 'water.length': 17, 'water.direction': 18, 'water.chop': 0.55, 'water.foam': 0.55, 'water.clear': 7, 'water.colour': [0.06, 0.23, 0.25],
  hour: 16.4, 'look.fog': 0.0005, 'look.clouds': 0.42, 'look.warmth': 0.14, 'look.split': 0.3, 'look.contrast': 1.05, 'look.dof': 0.1, 'look.bloom': 0.5, 'look.wind': 1.3,
  'camera.mode': 'chase', 'camera.dist': 11, 'camera.pitch': 8, 'game.goal': 'race', 'game.target': 1, 'game.title': 'The strait', 'game.brief': 'Once round the channel, through the gates, ahead of the other two. Push forward to fill the sail, lean to steer. Mind the rocks.', 'game.fall': -30,
  'sound.music': 'flight', 'sound.tune': 5, 'sound.musicVolume': 0.5, 'sound.air': 'water',
};
// a can buoy: it stands because most of its weight is in its foot
export const BUOY = (color, band) => ({ schema: 'arcadia.model/1', name: 'Buoy', settings: { detail: 0.045, collider: 'hull', mass: 95 }, shapes: [
  { id: 's1', name: 'Can', kind: 'lathe', p: { points: [[0.12, 0], [0.42, 0.12], [0.46, 0.45], [0.44, 0.78], [0.2, 0.98], [0.09, 1.35], [0.08, 1.62]] }, pos: [0, 0.81, 0], color, finish: 'gloss' },
  { id: 's2', name: 'Band', kind: 'cylinder', p: { radius: 0.6, height: 0.2 }, pos: [0, 0.64, 0], op: 'paint', color: band, finish: 'gloss' },
  { id: 's3', name: 'Top mark', kind: 'ball', p: { radius: 0.15 }, pos: [0, 1.72, 0], color: band, finish: 'gloss' },
] });
export const LIGHTHOUSE = { schema: 'arcadia.model/1', name: 'Lighthouse', settings: { detail: 0.13, collider: 'hull', mass: 200000 }, shapes: [
  { id: 's1', name: 'Tower', kind: 'lathe', p: { points: [[3.25, 0], [3.1, 0.7], [2.55, 1.0], [1.95, 6], [1.62, 11.4], [1.95, 11.9], [2.1, 12.3], [0.2, 12.3]] }, pos: [0, 6.15, 0], color: '#efe9dc', finish: 'stone' },
  { id: 's2', name: 'Red band', kind: 'cylinder', p: { radius: 3, height: 2.6 }, pos: [0, 7.4, 0], op: 'paint', color: '#a5342a', finish: 'stone' },
  { id: 's3', name: 'Lantern', kind: 'cylinder', p: { radius: 1.05, height: 2.0 }, pos: [0, 13.3, 0], color: '#ffe2a0', finish: 'glow' },
  { id: 's4', name: 'Frame', kind: 'prism', p: { sides: 8, radius: 1.16, height: 0.3 }, pos: [0, 12.5, 0], color: '#2d3034', finish: 'metal' },
  { id: 's5', name: 'Cap', kind: 'cone', p: { radius: 1.45, top: 0.12, height: 1.35 }, pos: [0, 14.95, 0], color: '#7f2a22', finish: 'metal' },
  { id: 's6', name: 'Ball', kind: 'ball', p: { radius: 0.24 }, pos: [0, 15.8, 0], color: '#2d3034', finish: 'metal' },
  { id: 's7', name: 'Door', kind: 'box', p: { size: [1.0, 1.9, 0.6] }, pos: [0, 1.95, 2.45], op: 'paint', color: '#7f2a22', finish: 'wood' },
] };

export function straitWorld(cat) {
  const store = createStore(newWorld('The strait'), cat), ops = [], ground = Object.fromEntries(Object.entries(STRAIT).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v])), T = createTerrain(ground), W = T.water, DEG = 180 / Math.PI, r2 = (v) => +v.toFixed(2), has = (kind) => !!cat.kinds[kind] || kind.startsWith('model:');
  const put = (kind, x, y, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(y), r2(z)], ...o } }); }, land = (kind, x, z, o = {}) => put(kind, x, T.heightAt(x, z) + (o.up || 0), z, { ...o, up: undefined });
  for (const [k, v] of Object.entries(STRAIT)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  for (const [id, m] of [['buoy-red', BUOY('#b23a2c', '#efe6d2')], ['buoy-green', BUOY('#2f7a55', '#efe6d2')], ['lighthouse', LIGHTHOUSE]]) ops.push({ op: 'set', id: 'world', path: 'models.' + id, value: m });
  // a point of the channel: z along it, s across it (-1 the west shore, 0 the middle, 1 the east shore)
  const at = (s, z) => { const [cx, w] = T.places.channel(z); return [cx + s * w, z]; };

  // -- the boats: yours, and two that race it, on a line across the lane they set off along
  const LANE = 0.34, boat = (s, z, name, cloth, sail, c, color, driver = 'auto') => { const [x] = at(s, z); put('vehicle:boat', x, W - 0.23, z, { name, rot: [0, 0, 0], p: { color, trim: cloth.map((v) => v * 0.92), ...(cat.kinds['vehicle:boat'].params.driver?.options.includes(driver) ? { driver } : {}) }, c: { sail: { cloth, ...sail }, ...c } }); };
  boat(LANE, -34, 'Your boat', [0.91, 0.87, 0.77], { top: 7.6 }, { player: {} }, [0.55, 0.37, 0.22]);
  boat(LANE - 0.12, -40, 'Rust sail', [0.64, 0.25, 0.15], { top: 6.7 }, { bot: { mode: 'race' } }, [0.23, 0.27, 0.33], 'dockhand'); boat(LANE + 0.12, -40, 'Blue sail', [0.24, 0.40, 0.55], { top: 7.0 }, { bot: { mode: 'race' } }, [0.78, 0.76, 0.70], 'courier');

  // -- the gates: up the east side, round the north end, down the west side, round the south end, and home
  const course = [[LANE, 20], [LANE, 78], [LANE, 138], [LANE * 0.9, 196], [0, 232], [-LANE * 0.9, 190], [-LANE, 128], [-LANE, 66], [-LANE, 6], [-LANE, -56], [-LANE, -118], [-LANE * 0.9, -176], [0, -212], [LANE * 0.9, -172], [LANE, -108], [LANE, -50]].map(([s, z]) => at(s, z)), n = course.length;
  course.forEach(([x, z], i) => { const a = course[(i + n - 1) % n], b = course[(i + 1) % n], last = i === n - 1; put('item:gate', x, W - 3, z, { name: last ? 'Finish' : 'Gate ' + (i + 1), rot: [0, r2(Math.atan2(b[0] - a[0], b[1] - a[1]) * DEG), 0], p: { width: 15, height: 8.2, color: last ? [0.92, 0.92, 0.88] : [0.93, 0.56, 0.14] }, c: { trigger: { action: 'checkpoint', reach: 10.5, once: false } } }); });

  // -- rocks in the middle of the channel, a buoy to either side of each; and more under the shores
  [[0.02, 48, 5.2, 3], [-0.03, 108, 4.4, 8], [0.05, 166, 3.6, 5], [0, -20, 4, 11], [0.04, -84, 5, 2], [-0.04, -146, 4.2, 7]].forEach(([s, z, r, seed], i) => { const [x] = at(s, z); put('plant:boulder', x, W - r * 0.62, z, { name: 'Rock', p: { radius: r, seed } }); if (i % 2 === 0) put('plant:boulder', x + r * 1.1, W - r * 0.42, z - r * 0.9, { name: 'Rock', p: { radius: r2(r * 0.5), seed: seed + 20 } });
    put('model:buoy-red', x - r * 1.5 - 3, W - 0.5, z + 2, { name: 'Red buoy', c: { float: { ballast: 0.95, moored: 4 } } }); if (i % 2) put('model:buoy-green', x + r * 1.5 + 3, W - 0.5, z - 2, { name: 'Green buoy', c: { float: { ballast: 0.95, moored: 4 } } }); });
  for (const [s, z, r, seed] of [[0.72, 34, 3, 14], [0.78, 96, 3.6, 15], [-0.74, 92, 3.2, 16], [-0.8, 150, 2.6, 17], [0.74, -70, 3.4, 18], [-0.76, -92, 3, 19], [0.8, -140, 2.8, 21], [-0.7, -30, 2.4, 22]]) { const [x] = at(s, z); if (W - T.heightAt(x, z) > 0.5) put('plant:boulder', x, Math.max(T.heightAt(x, z) - 0.4, W - r * 0.8), z, { name: 'Rock', p: { radius: r, seed } }); }

  // -- the lighthouse: on the high ground nearest the northern mouth, on the west side
  { let best = null; for (let z = 120; z <= 215; z += 5) { const [cx, w] = T.places.channel(z); for (let d = 0; d < 60; d += 4) { const x = cx - w - d, y = T.heightAt(x, z), n1 = T.normalAt(x, z, 4)[1], v = y - d * 0.35 + (n1 > 0.9 ? 6 : 0); if (y > 6 && n1 > 0.8 && (!best || v > best.v)) best = { x, z, y, v }; } } if (best) put('model:lighthouse', best.x, best.y - 0.8, best.z, { name: 'Lighthouse', body: 'fixed', rot: [0, 110, 0] }); }

  // -- the cove: a pier out from the beach, a boat lying off it, what has fallen in, and someone to see you off
  let shore = 14; while (shore < 60 && T.heightAt(shore, 0) > W + 0.25) shore++; const len = 22, x0 = shore - 3, deck = W + 0.95;
  put('shape:box', x0 + len / 2, deck - 0.16, 0, { name: 'Pier', body: 'fixed', p: { size: [len, 0.16, 2.2], color: [0.47, 0.36, 0.25], mat: 'wood' } });
  for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) { const x = x0 + 1 + i * (len - 2) / 5, y = Math.min(T.heightAt(x, s) - 0.5, W - 0.5); put('shape:cylinder', x, y, s * 0.98, { name: 'Pile', body: 'fixed', p: { radius: 0.11, height: r2(deck - y + (i === 5 ? 0.9 : 0.35)), color: [0.33, 0.26, 0.19], mat: 'wood' } }); }
  const end = x0 + len; { const e = { name: 'Tender', rot: [0, 74, 0], p: { color: [0.32, 0.42, 0.40], trim: [0.80, 0.77, 0.68], ...(cat.kinds['vehicle:boat'].params.driver ? { driver: 'nobody' } : {}) }, c: { sail: { mast: 0 } } }; put('vehicle:boat', end - 4, W - 0.23, 3.1, e); }
  for (const [kind, x, z, yaw] of [['asset:woodcrate', end + 5, -5, 20], ['asset:barrel', end + 8, 6, 0], ['asset:woodcrate', end + 12, 1, 70], ['asset:barrel', end + 16, -8, 40], ['asset:pallet', end + 10, -11, 15], ['asset:tire', end + 3, 9, 0]]) put(kind, x, kind === 'asset:tire' ? W + 0.1 : W - 0.1, z, { rot: [0, yaw, 0], ...(kind === 'asset:tire' ? { rot: [90, 0, 0] } : {}) });
  put('shape:box', end + 18, W - 0.35, 5, { name: 'Sea chest', rot: [0, 33, 0], p: { size: [0.9, 0.6, 0.6], color: [0.52, 0.36, 0.22], mat: 'wood' } });
  put('asset:woodcrate', x0 + 2.4, deck, 0.5, { rot: [0, 12, 0], body: 'fixed' }); put('asset:barrel', x0 + 4.2, deck, -0.55, { body: 'fixed' }); { const { kind, p } = cast(cat, 'fisherman', { role: 'merchant', hue: 3, act: 'wave' }); put(kind, end - 2.2, deck, -0.2, { name: 'Harbour hand', rot: [0, 80, 0], p }); }
  land('hamlet:workshop', -2, -6, { name: 'Boat shed', rot: [0, 90, 0] }); land('hamlet:lantern', shore - 5, 2.6, {});
  put('nature:belt', 0, 0, 0, { name: 'Scrub and stones', locked: true, p: { inner: 15, outer: 170, far: 180, trees: 7, boulders: 60, shrubs: 170, flowers: 12, farTrees: 0, seed: 9 } });
  store.apply(ops, { label: 'The strait' });
  store.doc.meta.notes = 'A race for sailing boats, once round a channel of about 900 m. The land is carved (ground.erosion) and the sea has waves (water.*): change either and the course follows, since it was laid out by asking the terrain where the channel runs. The rivals are boats with a racing bot: change their top speed to change how hard the race is. The buoys float on ballast and are moored; everything loose rides the waves.';
  return store.doc;
}
