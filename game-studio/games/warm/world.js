// Leaf fall: an autumn mountain, a wing, and the air that rises off the warm clearings below. Nine stars hang over the woods, two of them higher than the top one starts from. An original place.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
const r2 = (v) => Math.round(v * 100) / 100;
export const WARM = { ground: { land: 'slope', size: 1000, relief: 84, scale: 90, seed: 33, level: 0, vista: 1400, water: false, type: 'meadow', grass: 16000, grassTall: 0.6, mix: 'steppe', season: 'autumn' } };
export function warmWorld(cat) {
  const g = WARM.ground, T = createTerrain(g), half = g.size / 2, run = T.places.run, h = (x, z) => T.faceAt(x, z), Z = (s) => half - s * g.size, store = createStore(newWorld('Leaf fall'), cat), ops = [], set = (path, value) => ops.push({ op: 'set', id: 'world', path: 'settings.' + path, value }), add = (kind, x, z, e = {}) => { const { up = 0, at, ...rest } = e; ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(at ?? h(x, z) + up), r2(z)], ...rest } }); };
  for (const [k, v] of Object.entries(g)) set('ground.' + k, v);
  for (const [k, v] of Object.entries({ hour: 14.9, 'look.autumn': 1, 'look.trees': 'grown', 'look.fog': 0.0013, 'look.ranges': 0.9, 'look.clouds': 0.3, 'look.wind': 0.9, 'look.sunHaze': 0.9, 'look.keyLight': 1.25, 'look.skyLight': 1.1, 'look.exposure': 1.08, 'look.contrast': 1.1, 'look.warmth': 0.12, 'look.saturation': 1.02, 'look.bloom': 0.45, 'look.shadowFar': 70, 'look.vignette': 0.3, 'camera.mode': 'follow', 'camera.dist': 6.5, 'camera.pitch': 12, 'camera.yaw': 0, 'camera.fov': 54, 'sound.music': 'drift', 'sound.tune': 6, 'sound.musicVolume': 0.45, 'sound.air': 'wind',
    'game.title': 'Leaf fall', 'game.brief': 'Run, jump, and press the same button again in the air: the wing opens. Where leaves turn, the air goes up.', 'game.goal': 'quest', 'game.quest': 'collect 9 | Nine stars hang over the woods. Fly through them\nreach Landing field | Come down on the field, at the arch' })) set(k, v);
  // the top: a jetty of planks out over the edge
  const [x0, z0] = T.places.top, y0 = h(x0, z0 - 2.9) - 0.02, edge = z0 - 17; for (let i = 0; i < 9; i++) add('shape:box', x0, z0 - 4 - i * 1.9, { name: 'Jetty', at: y0 - 0.06, body: 'fixed', p: { size: [3.2, 0.14, 1.86], color: [0.40, 0.29, 0.19], mat: 'wood' } });
  for (const s of [-1, 1]) for (let i = 1; i < 9; i += 2) { const z = z0 - 4 - i * 1.9, low = h(x0 + s * 1.5, z), tall = y0 - 0.05 - low; if (tall > 0.4) add('shape:cylinder', x0 + s * 1.45, z, { name: 'Post', at: low - 0.3, body: 'fixed', p: { radius: 0.11, height: r2(Math.min(20, tall + 0.3)), color: [0.33, 0.24, 0.16], mat: 'wood' } }); }
  add('figure:wayfarer', x0, z0 + 1, { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.6, jump: 1.3 }, wing: {} } });
  // warm air: over clearings beside the run, where the sun lies on them
  const warm = [[0.20, 46, 20, 120, 4.5], [0.38, -52, 22, 120, 5], [0.57, 40, 22, 110, 4.5], [0.74, -44, 20, 95, 4]], at = ([s, side]) => [run(Z(s))[0] + side, Z(s)]; for (const w of warm) { const [x, z] = at(w); add('air:warm', x, z, { name: 'Warm air', p: { wide: w[2], high: w[3], strong: w[4] } }); }
  // the stars: along the way down, and over the warm air, higher than one comes to without it
  const star = (x, z, up) => add('item:star', x, z, { name: 'Star', up, scale: 2.8, c: { pickup: { give: 'score', amount: 1, reach: 10 } } }), by = (s, side, up) => star(run(Z(s))[0] + side, Z(s), up); by(0.13, 4, 17); { const [x, z] = at(warm[0]); star(x, z, 97); } by(0.30, 0, 48); { const [x, z] = at(warm[1]); star(x, z, 96); } by(0.47, 10, 46); { const [x, z] = at(warm[2]); star(x - 4, z, 88); } by(0.66, -12, 40); { const [x, z] = at(warm[3]); star(x, z, 74); } by(0.84, 0, 26);
  // the field at the foot
  const [xf, zf] = T.places.foot; add('slope:finish', xf, zf, { name: 'Landing field', rot: [0, 180, 0], p: { wide: 12, high: 5 } }); add('shape:throw', xf + 3, zf + 1, { name: 'Blanket', p: { size: [1.8, 1.4], color: [0.70, 0.16, 0.09] } });
  // woods to either side, turned; thin where the air rises
  let n = 0; for (let s = 0.10; s < 0.97; s += 0.06) for (const q of [-1, 1]) { const z = Z(s), [cx, w] = run(z), wide = 96, x = cx + q * (w * 1.25 + wide / 2 + 4), open = warm.some((v) => { const [a, b] = at(v); return Math.abs(b - z) < 34 && Math.abs(a - x) < 60; }); add('tree:wood', x, z, { name: 'Wood', p: { species: n % 3 === 1 ? 'spruce' : 'mixed', many: open ? 12 : 34, area: [wide, 62], gap: 6, clear: open ? 20 : 0, kinds: 2, age: 60, season: 'autumn', seed: 11 + (n++ % 4) } }); }
  add('creature:eagle', at(warm[1])[0], at(warm[1])[1], { name: 'Eagle', p: { count: 2, range: 40, aloft: 1 } });
  set('camera.card', `${r2(x0 + 5)} ${r2(y0 + 4.5)} ${r2(z0 + 6)}, ${r2(x0 - 4)} ${r2(y0 - 10)} ${r2(edge - 60)}, 56`); store.apply(ops, { label: 'Leaf fall' }); return store.doc;
}
