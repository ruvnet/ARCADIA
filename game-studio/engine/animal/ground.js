// What is under a hoof: for the sound it makes and for what it throws up. -> 'grass' | 'sand' | 'stone' | 'wood' | 'metal' | 'snow' | 'water'
// E.soil is the world's ground and E.slabs the poured floors on it (scene.js); anything that stands there is told by its name or stuff.
import { outside } from '../kit.js';
const SOIL = { meadow: 'grass', sand: 'sand', snow: 'snow', concrete: 'stone' }, NAMED = [[/sand|gravel|arena|earth|dirt/i, 'sand'], [/wood|plank|deck|bridge|pallet|floor|stage/i, 'wood'], [/stone|slab|concrete|road|pav|tile|rock|step/i, 'stone'], [/metal|container|grid|steel/i, 'metal'], [/snow|ice/i, 'snow'], [/grass|turf|meadow/i, 'grass']], STUFF = { wood: 'wood', stone: 'stone', tile: 'stone', plaster: 'stone', metal: 'metal', ice: 'snow', thatch: 'grass' };

export function groundUnder(E, x, y, z) {
  const T = E.terrain, W = T?.water; if (W != null && y < W - 0.02 && T.heightAt(x, z) < W - 0.02) return 'water'; const h = E.P.ray([x, y + 0.25, z], [0, -1, 0], 0.6, null, true), o = h?.owner;
  if (o && !o.ground && !h.walker) { const said = `${o.name || ''} ${o.kind || ''}`; for (const [re, m] of NAMED) if (re.test(said)) return m; const id = E.entityOf?.(o)?.p?.mat; if (STUFF[id]) return STUFF[id]; return E.place ? 'stone' : 'wood'; }
  if (E.slabs?.length && outside(E.slabs, x, z, true) < 0) return 'stone'; return SOIL[E.soil] || 'grass';
}
