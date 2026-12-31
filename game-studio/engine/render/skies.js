// Airs and cloudy skies to start from: each a name for a handful of settings (engine/world.js: look.air..., cloud.*), picked in one step
// of Undo. The studio shows them as rows of buttons (studio/sky.js); chat and an agent may set the same settings by hand. Nothing
// here knows about a renderer.
//
//   AIRS[id], SKIES[id] = { label, about, set: { path: value } }        skyOps(AIRS, id) -> the commands that pick it        worn(AIRS, settings) -> the id that is picked now, or ''
import { BLUE } from './airmodel.js';

const EARTH = { 'look.sky': 'air', 'look.airAmount': 1, 'look.airHaze': 1, 'look.airOzone': 1, 'look.airGround': 0.3, 'look.airFar': 3, 'look.airSun': 1, 'look.airTint': BLUE, 'look.airDust': [1, 1, 1], 'look.fog': 0 };
export const AIRS = {
  painted: { label: 'Painted', about: 'The sky as it was: painted by the hour, with the world\u2019s own fog.', set: { 'look.sky': 'clock', 'look.fog': 0.0052 } },
  clear: { label: 'Clear', about: 'A clean day on Earth: deep blue above, pale at the horizon, and one can see for miles.', set: EARTH },
  hazy: { label: 'Hazy', about: 'A warm, still day: white round the sun, and hills go pale one behind another.', set: { ...EARTH, 'look.airHaze': 12, 'look.airFar': 4, 'look.fog': 0.0003 } },
  dust: { label: 'Desert dust', about: 'Sand in the air: a yellow sky and a dim, soft sun.', set: { ...EARTH, 'look.airAmount': 0.5, 'look.airHaze': 28, 'look.airFar': 4, 'look.airGround': 0.5, 'look.airDust': [0.98, 0.88, 0.64], 'look.fog': 0.0004 } },
  thin: { label: 'Thin air', about: 'Very high up: a sky almost black at noon, hard light, nothing pale in the distance.', set: { ...EARTH, 'look.airAmount': 0.22, 'look.airHaze': 0.1, 'look.airOzone': 0.4, 'look.airFar': 1 } },
  other: { label: 'Another world', about: 'Rust above by day, and a blue sun going down.', set: { ...EARTH, 'look.airAmount': 1.3, 'look.airHaze': 4, 'look.airGround': 0.35, 'look.airFar': 3, 'look.airSun': 1.75, 'look.airTint': [1, 0.62, 0.42] } },
};
const CLOUD = { 'cloud.on': true, 'cloud.density': 1, 'cloud.detail': 0.6, 'cloud.speed': 8, 'cloud.shadow': 0.8 };
export const SKIES = {
  none: { label: 'None', about: 'No clouds with depth: the painted ones, if the sky is painted.', set: { 'cloud.on': false } },
  fair: { label: 'Fair', about: 'White heaps with flat undersides, and room between them.', set: { ...CLOUD, 'cloud.kind': 'fair', 'cloud.cover': 0.36, 'cloud.base': 900, 'cloud.thickness': 650, 'cloud.high': 0.25 } },
  broken: { label: 'Broken', about: 'A low sheet in pieces, with the sun coming and going.', set: { ...CLOUD, 'cloud.kind': 'deck', 'cloud.cover': 0.64, 'cloud.base': 1100, 'cloud.thickness': 420, 'cloud.high': 0.3 } },
  overcast: { label: 'Overcast', about: 'Closed from one horizon to the other: soft grey light and no shadows.', set: { ...CLOUD, 'cloud.kind': 'deck', 'cloud.cover': 1, 'cloud.base': 700, 'cloud.thickness': 700, 'cloud.high': 0, 'cloud.speed': 5 } },
  towering: { label: 'Towering', about: 'Tall heaps on a warm afternoon, dark beneath.', set: { ...CLOUD, 'cloud.kind': 'towering', 'cloud.cover': 0.3, 'cloud.base': 900, 'cloud.thickness': 3400, 'cloud.high': 0.3 } },
  storm: { label: 'Storm', about: 'A dark ceiling in rolls, moving fast.', set: { ...CLOUD, 'cloud.kind': 'storm', 'cloud.cover': 0.95, 'cloud.base': 600, 'cloud.thickness': 3200, 'cloud.density': 1.2, 'cloud.high': 0, 'cloud.speed': 18, 'cloud.shadow': 0.95 } },
};
const at = (o, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const skyOps = (table, id) => Object.entries((Object.hasOwn(table, id) ? table[id] : { set: {} }).set).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value }));
export const worn = (table, settings) => Object.keys(table).find((id) => Object.entries(table[id].set).every(([k, v]) => k === 'look.fog' || same(at(settings, k), v))) || '';      // (the fog is left out: it is the world's own to turn)

// What a world's settings ask of its sky, as the engine wants it (E.look): its own air, and its clouds with depth, or null.
// Rain and snow fall out of a sky that is closed for them: a ceiling, darker and faster the harder it comes down, whatever sky the world has in
// fine weather; and the distance goes grey with what is falling.
const ceiling = (s, own) => {
  const w = s.look.weather, much = w === 'rain' || w === 'snow' ? s.look.weatherAmount ?? 0.5 : 0; if (!(much > 0)) return {};
  const C = Object.fromEntries(Object.entries(SKIES[w === 'rain' && much > 0.7 ? 'storm' : 'overcast'].set).map(([k, v]) => [k.slice(6), v]));
  const clear = s.look.fog ?? 0, fog = Math.max(clear, Math.min(0.03, clear + (w === 'snow' ? 0.007 : 0.004) * much));
  return { cloud: { ...s.cloud, ...own, ...C, on: true, seed: s.ground.seed, cover: Math.max(own?.cover ?? 0, Math.min(1, 0.84 + 0.32 * much)), fog: fog - clear }, fog };      // (cloud.fog: as much of it as comes with what falls)
};
export const skyLook = (s) => {
  const k = s.look, cloud = s.cloud?.on ? { ...s.cloud, seed: s.ground.seed } : null;
  return { air: k.sky === 'air' ? { amount: k.airAmount, haze: k.airHaze, ozone: k.airOzone, ground: k.airGround, far: k.airFar, sun: k.airSun, tint: k.airTint, dust: k.airDust } : null, cloud, ...ceiling(s, cloud) };
};
// What the land T (terrain.js) is like where it ends, for a sky that carries it on to the horizon (air.js): its colour there, as light, how
// far off that is, whether it is water, and how high it lies (its lowest, or the plain would stand like a wall behind the hills).
const linear = (v) => (v <= 0.04045 ? Math.max(0, v) / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function landEnds(T, size, color) {
  let floor = 1e9, wet = 0; const W = T.water, c = [0, 0, 0], far = (T.flat ? size / 2 : T.reach) * 0.98, n = 48;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.sin(a) * far, z = Math.cos(a) * far, y = T.flat ? 0 : T.heightAt(x, z), q = color(x, z, y, T.flat ? 1 : T.normalAt(x, z)[1]);
    if (W != null && y < W) wet += 1 / n; floor = Math.min(floor, Math.max(y, W ?? y)); for (let k = 0; k < 3; k++) c[k] += linear(q[k]) / n;
  }
  return { color: c, floor, rim: T.flat ? 1400 : T.reach, wet: wet > 0.6 ? 1 : 0 };
}
