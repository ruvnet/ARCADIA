// Countries made by rules: a world whose file says only which rules and which number to begin from. For every square of 64 metres the rules say what
// stands there, the same every time they are asked, so nothing of it has to be kept and there is no end to it (engine/stream.js asks).
//
//   sourceOf(settings) -> null, or {
//     terrain: { heightAt(x, z), colour(x, z, h, ny), normalAt(x, z), water },       the lie of the land (as engine/terrain.js gives it)
//     things(ix, iz) -> [{ kind, pos, rot, p, body, name } | { made(): a mesh and its body, pos, rot }]     as entities of a world's file are
//     plants(ix, iz) -> numbers, seven a plant: which (engine/render/grove.js), x, y, z, yaw, size, shade
//     front(x, z) -> is it at the side of a road: the trees there are grown ones where the world has any (grow/wayside.js)
//     survey(x, z, out), sward(q, x, z, out)    what blades of grass want to know of a place, and what grows there by it (grass/roam.js; games/longroad/land.js says more)
//     keep(x, z) -> 0..1    how thick the grass may stand, where it is tufts      far: how far the camera sees      sight: how far off trees are seen, both in metres }
//   settings: world.source (which rules), world.seed (the number)
// To add one: a file with a function (seed) -> all of that, and its name here.
import { longroad } from '../games/longroad/land.js';
import { createTerrain } from './terrain.js';
import { landscape } from './lands/source.js';
// (landscape: a land of anybody's own, engine/lands; world.land holds what it is made from, as text)
const read = (text) => { try { return JSON.parse(text || '{}'); } catch { return {}; } };
export const SOURCES = { 'long road': longroad, landscape: (seed, w) => landscape({ seed, ...read(w.land) }) };
const last = { id: '', land: null, text: '' };
export function sourceOf(settings) { const w = settings?.world, make = w && SOURCES[w.source]; if (!make) return null; const id = w.source + '|' + (w.seed ?? 1), text = w.source === 'landscape' ? w.land || '' : ''; if (last.id !== id || last.text !== text) { last.id = id; last.text = text; last.land = make(w.seed ?? 1, w); } return last.land; }
// A landscape that is being worked on: what is laid out already becomes the land the settings now ask for. -> where it has changed: a box [x0, z0, x1, z1], null for everywhere, false for nowhere
export function reland(src, settings) { const w = settings.world; last.id = w.source + '|' + (w.seed ?? 1); last.text = w.land || ''; last.land = src; return src.swap({ seed: w.seed ?? 1, ...read(w.land) }); }
// the lie of the land of any world, made by rules or not
export const terrainOf = (settings) => sourceOf(settings)?.terrain || createTerrain(settings?.ground || {}, settings?.water);
