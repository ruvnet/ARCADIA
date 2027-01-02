// A landscape as a world: a file like any other, to be opened in the studio, built on, played and published. Only the numbers the land is made from are in it, and whatever is put there.
//
//   landWorld(catalog, land, { hour, look, player, walk, drive }) -> a world's document       settingsFor(land) -> which settings go with such a land
import { newWorld, createStore } from '../world.js';
import { repair, said } from './recipe.js';
import { landOf, openSpot } from './source.js';
import { clamp } from './sums.js';
import { newCharacter } from '../character/character.js';
import { newLook } from '../character/look.js';
export function settingsFor(land, o = {}) {
  const s = land.season, cold = land.warmth < -0.6, wet = land.wet > 0.3, hot = land.warmth > 0.55;
  return { 'world.source': 'landscape', 'world.seed': land.seed % 10000, 'world.land': JSON.stringify(land), 'world.reach': 220, 'ground.type': 'meadow', 'ground.grass': Math.round(26000 * clamp(land.growth, 0.1, 1.5)), 'ground.grassTall': 1, 'ground.mix': 'meadow', 'ground.season': s, 'ground.drought': clamp(-0.2 - land.wet * 0.7, 0, 0.8), 'look.grass': 'blades', 'look.trees': 'grown', 'look.autumn': s === 'autumn' ? 0.7 : 0, 'look.snow': s === 'winter' ? 0.75 : cold ? 0.5 : 0,
    'look.fog': hot && wet ? 0.00052 : 0.00030, 'look.sky': 'air', 'look.ranges': 0, 'look.clouds': wet ? 0.5 : land.wet < -0.4 ? 0.15 : 0.36, 'look.mist': wet ? 0.006 : 0.002, 'look.mistTop': 8, 'look.dof': 0, 'look.wind': 1, 'look.warmth': hot ? 0.14 : cold ? 0.02 : 0.1, 'look.vibrance': 0.04, 'look.contrast': 1.05, 'look.airHaze': 3.2, 'look.bloom': 0.35, 'look.shadowFar': 60, 'look.skyLight': 1.5, 'look.keyLight': 2.1, 'look.exposure': 1.6, 'look.saturation': 0.88, hour: 10.2, 'sound.air': 'meadow', 'game.fall': -60, ...(o.settings || {}) };
}
export function landWorld(cat, value, o = {}) {
  const { land } = repair(value), L = landOf(land), [x, z, yaw] = L.start, store = createStore(newWorld(land.name), cat), ops = Object.entries({ ...settingsFor(land, o), ...(o.hour != null ? { hour: o.hour } : {}), 'game.title': land.name, 'game.brief': said({ ...land, strokes: [] }).replace(/^[^:]*:\s*(.)/, (_, c) => c.toUpperCase()).slice(0, 240) }).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value }));
  // (player 'lifelike': somebody lifelike, made here, to be changed in the character designer like any other)
  if (o.player === 'lifelike') { const ch = newCharacter('Walker'); ch.lifelike = { ...newLook(), topCol: 3, botCol: 10, hair: 2 }; ops.push({ op: 'set', id: 'world', path: 'characters.walker', value: ch }); }
  // (low behind whoever walks in it, so that one sees the country and not the grass)
  if (o.player) { const face = o.yaw ?? yaw, turn = Math.round(((face * 180 / Math.PI + 180) % 360 + 360) % 360); for (const [k, value] of Object.entries({ mode: 'follow', dist: 6.4, pitch: 9, fov: 48, yaw: turn })) ops.push({ op: 'set', id: 'world', path: 'settings.camera.' + k, value });
    const at = o.exact && o.at || openSpot(L, ...(o.at || [x, z]), { yaw: face }), h = Math.max(L.heightAt(at[0], at[1]), (L.waterAt(at[0], at[1]) ?? -1e9)); ops.push({ op: 'add', entity: { kind: o.player === 'lifelike' ? 'figure:walker' : o.player, name: 'You', pos: [at[0], h + 0.05, at[1]], rot: [0, (o.yaw ?? yaw) * 180 / Math.PI, 0], c: { player: {}, ...(o.c || { walk: {}, swim: {} }) } } }); }
  store.apply(ops, { label: land.name }); return store.doc;
}
