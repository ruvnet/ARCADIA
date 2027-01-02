// The benches of the Water Lab: what each one shows, what can be set on it, and where one looks from. Each is a world like any other (engine/world.js), so what is tried here can be taken into a game.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { LIGHTHOUSE } from '../../games/strait/world.js';
import { surfWorld } from '../../games/surf/world.js';
import { TANKS, SIZE } from './tank.js';

const TAU = Math.PI * 2, G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), set = (ops, o) => { for (const [k, v] of Object.entries(o)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v }); };
const has = (cat) => (kind) => !!cat.kinds[kind] || kind.startsWith('model:');

// What a wind raises: how high the sea is and how long, when it has blown so hard (metres a second) over so much water (kilometres). (JONSWAP: Hasselmann and others 1973; windFor in ocean.js is the way back.)
export function raisedBy(wind, fetch) { const v = Math.max(0.4, wind), F = fetch * 1000, peak = 22 * (G * G / (v * F)) ** 0.33, alpha = 0.076 * (v * v / (F * G)) ** 0.22, height = 4 * Math.sqrt(alpha * 0.25 * G * G / ((1 - 0.287 * Math.log(3.3)) * peak ** 4)), full = 0.21 * v * v / G;      // (no wind raises more than it can: a full sea, Pierson and Moskowitz 1964)
  const h = Math.min(height, full), long = G * TAU / peak ** 2; return { height: h, length: Math.max(h * 9, height > full ? long * Math.sqrt(full / height) : long) }; }

// Seas to begin from, by what raised them
export const SEAS = {
  calm: { label: 'Calm', wind: 2, fetch: 10, chop: 0.5, foam: 0, spread: 0.3, swell: 0.1, swellLength: 90, swellDirection: 40, look: { 'look.clouds': 0.2, 'look.weather': 'clear', 'look.fog': 0.0004 } },
  breeze: { label: 'Breeze', wind: 7, fetch: 25, chop: 0.7, foam: 0.6, spread: 0.2, swell: 0.3, swellLength: 90, swellDirection: 40, look: { 'look.clouds': 0.35, 'look.weather': 'clear', 'look.fog': 0.0004 } },
  swell: { label: 'Long swell', wind: 4, fetch: 30, chop: 0.6, foam: 0.3, spread: 0.15, swell: 2.2, swellLength: 150, swellDirection: 20, look: { 'look.clouds': 0.25, 'look.weather': 'clear', 'look.fog': 0.0004 } },
  open: { label: 'Open sea', wind: 11, fetch: 60, chop: 0.8, foam: 0.9, spread: 0.1, swell: 1, swellLength: 150, swellDirection: 110, look: { 'look.clouds': 0.5, 'look.weather': 'clear', 'look.fog': 0.0006 } },
  gale: { label: 'Gale', wind: 17, fetch: 120, chop: 0.95, foam: 1.3, spread: 0.08, swell: 1.6, swellLength: 150, swellDirection: 110, look: { 'look.clouds': 0.78, 'look.weather': 'clear', 'look.fog': 0.001 } },
  storm: { label: 'Storm', wind: 23, fetch: 200, chop: 1, foam: 1.6, spread: 0.05, swell: 2.4, swellLength: 180, swellDirection: 100, look: { 'look.clouds': 0.95, 'look.weather': 'rain', 'look.weatherAmount': 0.5, 'look.fog': 0.0016 } },
};
export const WATERS = { deep: { label: 'Ocean', colour: [0.03, 0.16, 0.27], clear: 9 }, green: { label: 'North Sea', colour: [0.08, 0.24, 0.23], clear: 4 }, lagoon: { label: 'Lagoon', colour: [0.02, 0.42, 0.44], clear: 22 }, silt: { label: 'River mouth', colour: [0.25, 0.24, 0.15], clear: 1.6 } };
export const LIGHTS = { dawn: { label: 'Dawn', hour: 6.6, warmth: 0.12 }, noon: { label: 'Noon', hour: 12.2, warmth: 0 }, low: { label: 'Low sun', hour: 17.1, warmth: 0.16 }, dusk: { label: 'Dusk', hour: 18.9, warmth: 0.1 }, night: { label: 'Night', hour: 23, warmth: -0.05 } };
export const seaSettings = (w) => { const r = raisedBy(w.wind, w.fetch), height = clamp(r.height, 0.02, 6), length = clamp(r.length, 1, 160); return { 'water.sea': 'wind', 'water.height': height, 'water.length': length, 'water.direction': w.direction ?? 75, 'water.chop': w.chop, 'water.foam': w.foam, 'water.spread': w.spread, 'water.swell': Math.max(0.05, w.swell), 'water.swellLength': Math.max(w.swellLength, 40), 'water.swellDirection': w.swellDirection, 'look.wind': clamp(w.wind / 8, 0.1, 3) }; };
// How its energy should lie over the frequencies, so that what is measured can be held against it: metres squared a hertz
export function wanted(w) {
  const r = raisedBy(w.wind, w.fetch), parts = [[clamp(r.height, 0.02, 6), Math.sqrt(G * TAU / (clamp(r.length, 1, 160) * 1.08)), 3.3], [Math.max(0.05, w.swell), Math.sqrt(G * TAU / Math.max(w.swellLength, 40)), 7]], one = (f, peak, gamma) => { const o = TAU * f, s = o <= peak ? 0.07 : 0.09; return o <= 0 ? 0 : o ** -5 * Math.exp(-1.25 * (peak / o) ** 4) * gamma ** Math.exp(-((o - peak) ** 2) / (2 * s * s * peak * peak)); };
  const k = parts.map(([H, p, g]) => { let s = 0; for (let f = 0.01; f < 2; f += 0.002) s += one(f, p, g) * 0.002; return H * H / 16 / s; }); return (f) => parts.reduce((a, [, p, g], i) => a + one(f, p, g) * k[i], 0); }

function seaWorld(cat) {
  const store = createStore(newWorld('Water Lab: open sea'), cat), ops = [], ground = { type: 'meadow', land: 'island', size: 260, relief: 15, deep: 30, scale: 60, level: 16, seed: 12, water: true, erosion: 0.8, gullies: 14, ridges: 0.6, detail: 4, grass: 3000, grassTall: 0.5 }, T = createTerrain(ground), put = (kind, x, z, o = {}) => { if (has(cat)(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, (o.y ?? T.heightAt(x, z)) + (o.up || 0), z], ...o, y: undefined, up: undefined } }); };
  set(ops, Object.fromEntries(Object.entries(ground).map(([k, v]) => ['ground.' + k, v]))); set(ops, { ...seaSettings({ ...SEAS.open }), 'water.clear': WATERS.deep.clear, 'water.colour': WATERS.deep.colour, hour: 16.2, ...SEAS.open.look, 'look.warmth': 0.1, 'look.split': 0.25, 'look.contrast': 1.05, 'look.dof': 0, 'look.bloom': 0.4 });
  ops.push({ op: 'set', id: 'world', path: 'models.lighthouse', value: LIGHTHOUSE }); let top = [0, 0], hi = -1e9; for (let x = -120; x <= 120; x += 4) for (let z = -120; z <= 120; z += 4) { const y = T.heightAt(x, z); if (y > hi) { hi = y; top = [x, z]; } } put('model:lighthouse', top[0], top[1], { name: 'The light', body: 'fixed', up: -0.5 });
  const edge = (a) => { let r = 10; for (let q = 10; q < 150; q += 1.5) if (T.heightAt(Math.cos(a) * q, Math.sin(a) * q) > T.water) r = q; return r; }; for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + 0.3 * Math.sin(i * 7), r = edge(a) + 2 + (i * 5 % 7), x = Math.cos(a) * r, z = Math.sin(a) * r, big = 2 + (i * 3 % 4); put('plant:boulder', x, z, { name: 'Rock', y: Math.max(T.heightAt(x, z) - 1, T.water - big * 0.7), p: { radius: big, seed: i + 3 } }); }
  store.apply(ops); store.doc.meta.name = 'Water Lab: open sea'; return store.doc;
}
function breakWorld(cat) {      // First light's own bay, without the people who play there
  const made = surfWorld(cat), doc = made.doc || made, gone = new Set(doc.order.filter((id) => { const e = doc.entities[id]; return e.c?.player || e.c?.surf || e.c?.walk; })); for (const id of gone) delete doc.entities[id]; doc.order = doc.order.filter((id) => !gone.has(id)); doc.meta.name = 'Water Lab: breaking wave'; doc.settings.game.goal = 'none'; const id = doc.order.find((q) => doc.entities[q].kind.startsWith('water:break')); Object.assign(doc.entities[id].p, { build: 0, lull: 3, waves: 6, vary: 0.15 }); return doc;
}
function tankWorld(cat) {
  const store = createStore(newWorld('Water Lab: wave tank'), cat), ops = []; set(ops, { 'ground.type': 'concrete', 'ground.land': 'flat', 'ground.size': 120, 'ground.water': false, hour: 10.2, 'look.clouds': 0.3, 'look.fog': 0.002, 'look.dof': 0, 'look.bloom': 0.3, 'look.contrast': 1.04 });
  const put = (kind, x, z, o) => { if (has(cat)(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); };
  for (const [x, z, yaw] of [[-15.5, 4, 90], [-15.5, -4, 90], [15.6, 2.2, -90]]) put('prop:bench', x, z, { name: 'Bench', rot: [0, yaw, 0] }); store.apply(ops); return store.doc;
}

// (what can be set: id, its name, from, to, step, unit; what each is in the world is said by the bench)
const R = (id, label, min, max, step, unit = '', o = {}) => ({ id, label, min, max, step, unit, ...o });
export const BENCHES = {
  sea: { label: 'Open sea', line: 'The sea that a wind raises. Say how hard it blows, over how much water.', make: seaWorld, floats: true,
    at: { x: 190, z: 30 }, view: { yaw: 92, pitch: 7, dist: 34, fov: 38 },
    views: { boat: { label: 'From a boat', yaw: 92, pitch: 7, dist: 34 }, low: { label: 'At the surface', yaw: 88, pitch: 3.6, dist: 16 }, cliff: { label: 'From a cliff', yaw: 70, pitch: 22, dist: 95 }, high: { label: 'From above', yaw: 92, pitch: 72, dist: 130 } },
    values: { ...SEAS.open, direction: 75 }, presets: SEAS,
    rows: [['The wind', R('wind', 'Wind', 0.5, 28, 0.5, 'm/s'), R('fetch', 'Over', 1, 400, 1, 'km', { log: true }), R('direction', 'Blows towards', 0, 359, 1, '°'), R('spread', 'From all sides', 0, 1, 0.05)], ['Swell from far away', R('swell', 'Height', 0, 5, 0.1, 'm'), R('swellLength', 'Length', 40, 300, 5, 'm'), R('swellDirection', 'Runs towards', 0, 359, 1, '°')], ['The surface', R('chop', 'Sharp crests', 0, 1, 0.05), R('foam', 'Foam', 0, 2, 0.05)]] },
  wave: { label: 'Breaking wave', line: 'A wave that stands up, throws its lip and breaks along a bank.', make: breakWorld, floats: false,
    view: { yaw: 100, pitch: 8, dist: 26, fov: 36 }, views: { side: { label: 'Along it' }, beach: { label: 'From the beach' }, front: { label: 'Before it' }, high: { label: 'From above' } },
    rows: [['The wave', R('height', 'Height', 0.5, 6, 0.1, 'm'), R('character', 'Soft to hollow', 0, 1, 0.05), R('peel', 'Breaks along at', 2, 20, 0.5, 'm/s'), R('length', 'Breaks for', 30, 300, 5, 'm'), R('blown', 'Spray blown back', 0, 1, 0.05)], ['The set', R('period', 'Between waves', 5, 25, 0.5, 's'), R('waves', 'Waves in a set', 1, 12, 1), R('lull', 'Between sets', 0, 40, 1, 's'), R('vary', 'How different', 0, 1, 0.05)]] },
  tank: { label: 'Wave tank', line: 'Twenty-four metres of water in a glass tank. Make waves, build in it, let it run.', make: tankWorld, floats: true,
    view: { yaw: 20, pitch: 30, dist: 39, fov: 36 }, views: { stand: { label: 'Standing', yaw: 20, pitch: 30, dist: 39 }, low: { label: 'Along the glass', yaw: 8, pitch: 9, dist: 24 }, high: { label: 'From above', yaw: 0, pitch: 84, dist: 38 } },
    presets: TANKS, rows: [['The paddle', R('high', 'Wave height', 0.01, 0.5, 0.01, 'm'), R('every', 'Between waves', 0.5, 4, 0.05, 's')], ['The water', R('level', 'Stands at', 0.1, 1.6, 0.05, 'm')]] },
};
export const TANK_SIZE = (low) => (low ? { nx: 160, nz: 100, cell: 0.15 } : SIZE);
