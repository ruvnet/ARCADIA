// What stands on a land (land.js): which tree at which place, how large and which way it is turned; the same every time it is asked. For a square of 64 metres at a time.
//
//   const G = createGrowth(L)
//   G.plants(ix, iz) -> numbers, seven a plant: which (KINDS), x, y, z, yaw, size, shade       G.things(ix, iz) -> stones, as things of a world's file are
//   KINDS[which] -> { name, doc, scale, small, trunk }     doc: what it is grown from (engine/grow/species.js); small: it stands under trees and is seen from near only; trunk: how far it is in the way, metres, at size 1
//   SHAPES(season, t) ...
import { clamp, lerp, sm } from './sums.js';
import { COUNTRIES } from './recipe.js';
import { AS, shapeOf } from '../grow/instead.js';
import { whole, SPECIES } from '../grow/species.js';

// name here -> [name in grow/instead.js, or a species and its age; size beside that; how near its neighbours stand (metres, at size 1); its trunk]
const FROM = { oak: ['oak', 1.0, 5.4, 0.34], birch: ['birch', 0.96, 3.5, 0.14], maple: ['maple', 1.2, 4.1, 0.15], cherry: ['cherry', 1.0, 5.6, 0.26], willow: ['willow', 1.05, 6.6, 0.34], spruce: ['pine', 1.1, 3.4, 0.22], bamboo: ['bamboo', 0.95, 3.1, 0.9], camphor: ['great', 1, 9.5, 0.7], azalea: ['shrub', 1, 2, 0], fern: ['fern', 1, 1.6, 0],
  blackpine: [{ species: 'blackpine', seed: 1, age: 80 }, 1.15, 5, 0.18], reed: [{ species: 'reed', seed: 1, age: 60 }, 0.9, 1.6, 0], palm: [{ species: 'palm', seed: 1, age: 60 }, 1, 4.6, 0.17], acacia: [{ species: 'acacia', seed: 1, age: 70 }, 1, 9, 0.24], broadleaf: [{ species: 'broadleaf', seed: 1, age: 60 }, 1, 2.2, 0] };
const SMALL = { azalea: 1, fern: 1, reed: 1, broadleaf: 1 }, TURNS = { oak: 1, birch: 1, maple: 1, cherry: 1, willow: 1 }, INSTEAD = { palm: 'camphor', acacia: 'oak', broadleaf: 'fern' };
export const KINDS = [], at = new Map();
for (const [name, [from, size, apart, trunk]] of Object.entries(FROM)) for (const season of TURNS[name] ? ['summer', 'autumn', 'winter', ...(name === 'cherry' ? ['spring'] : [])] : ['summer']) for (const two of typeof from === 'string' && from !== 'great' ? [0, 1] : [0]) {
  const shape = typeof from === 'string' ? shapeOf(from, two) : from, own = SPECIES[shape.species] ? name : INSTEAD[name], base = own === name ? shape : typeof FROM[own][0] === 'string' ? shapeOf(FROM[own][0], 0) : FROM[own][0], S = SPECIES[base.species], s = season !== 'summer' || (S.leaf?.seasons && S.season !== 'summer' && !S.leaf.seasons.summer) ? (season === 'summer' ? S.season : season) : 'summer';
  at.set(name + '|' + season + '|' + two, KINDS.length); KINDS.push({ name, season, two, doc: whole({ ...base, season: s, full: 1 }), scale: size * (typeof from === 'string' ? AS[from][2] : 1), small: !!SMALL[name], trunk, apart });
}
export const kindAt = (name, season, two) => at.get(name + '|' + (TURNS[name] ? season : 'summer') + '|' + two) ?? at.get(name + '|' + (TURNS[name] ? season : 'summer') + '|0') ?? 0;
export const APART = Object.fromEntries(Object.entries(FROM).map(([k, v]) => [k, v[2]]));
const PALE = { spruce: 1.5, blackpine: 1.3, oak: 1.12, camphor: 1.15 };      // (who stands dark in a wood, a little lighter)
const pick = (list, r) => { for (const q of list) { if ((r -= q[1]) <= 0) return q; } return list[list.length - 1]; }, r3 = (v) => Math.round(v * 1000) / 1000;

export function createGrowth(L) {
  const N = L.noise, R = L.recipe, much = R.growth ?? 1, q = {}, autumn = R.season === 'autumn', winter = R.season === 'winter', spring = R.season === 'spring', planted = (R.strokes || []).filter((s) => s.do === 'plant').flatMap((s) => s.at.map(([x, z], i) => ({ x, z, is: s.is, by: s.by ?? 1, turn: s.turn, i })));
  const seasonAt = (name, t, r) => (winter ? (t < 0.45 + r * 0.2 ? 'winter' : 'summer') : autumn && t < 0.75 ? (r < 0.84 ? 'autumn' : 'summer') : spring && name === 'cherry' ? 'spring' : t < -1.15 ? 'winter' : 'summer');
  const put = (out, name, x, y, z, size, a, b, c, t) => out.push(kindAt(name, seasonAt(name, t, c), b < 0.5 ? 0 : 1), r3(x), r3(y), r3(z), r3(a * 6.2832), r3(size), r3((0.9 + c * 0.2) * (PALE[name] || 1)));
  // one place to every square of this many metres, moved about in it; whether something stands there goes by how thick the wood is. A country's own trees say how near they may stand
  const GRID = 3.8, LOW = 2.6;
  function plants(ix, iz) {
    const out = [], X0 = ix * 64, Z0 = iz * 64, X1 = X0 + 64, Z1 = Z0 + 64;
    for (let j = Math.floor(Z0 / GRID) - 1; j <= Z1 / GRID; j++) for (let i = Math.floor(X0 / GRID) - 1; i <= X1 / GRID; i++) {
      const r = N.cell(i, j, 41); if (r > 0.98) continue; const x = (i + 0.12 + 0.76 * N.cell(i, j, 42)) * GRID, z = (j + 0.12 + 0.76 * N.cell(i, j, 43)) * GRID; if (x < X0 || x >= X1 || z < Z0 || z >= Z1) continue; const h = L.heightAt(x, z); if (h < 0.5) continue; L.country(x, z, h, q); if (q.trees <= 0.001 || q.path < 1) continue;
      const C = COUNTRIES[q.edge > 0.5 + (N.cell(i, j, 44) - 0.5) ? q.is : N.cell(i, j, 45) < 0.5 ? q.is : q.next], k = pick(C.of, N.cell(i, j, 46)), near = APART[k[0]], thin = Math.min(1, q.by), share = Math.min(1, q.trees / (thin || 1) * (GRID * GRID) / (near * near * 0.72)) * thin * much; if (r > share * (0.72 + 0.55 * N(x / 46 + 3, z / 46))) continue;
      if (L.waterAt(x, z, h) != null || q.e < 1.4) continue; const n = L.normalAt(x, z, 1.5)[1]; if (n < 0.70 + N.cell(i, j, 47) * 0.08) continue; const a = N.cell(i, j, 48), size = lerp(k[2], k[3], Math.pow(a, 1.3)) * (q.t < -0.75 ? 1 - 0.45 * sm(-0.75, -1.2, q.t) : 1); put(out, k[0], x, h - 0.06 - (1 - n) * 0.5, z, size, N.cell(i, j, 49), N.cell(i, j, 50), N.cell(i, j, 51), q.t);
    }
    for (let j = Math.floor(Z0 / LOW) - 1; j <= Z1 / LOW; j++) for (let i = Math.floor(X0 / LOW) - 1; i <= X1 / LOW; i++) {
      const r = N.cell(i, j, 61); if (r > 0.6) continue; const x = (i + N.cell(i, j, 62)) * LOW, z = (j + N.cell(i, j, 63)) * LOW; if (x < X0 || x >= X1 || z < Z0 || z >= Z1) continue; const h = L.heightAt(x, z); if (h < 0.25) continue; L.country(x, z, h, q); if (q.path < 0.5 || q.bush <= 0.001) continue; const C = COUNTRIES[q.is], k = pick(C.under, N.cell(i, j, 64)); if (k[0] === 'stone') continue; if (r > q.bush * much * 0.55 * clamp(1 + N(x / 14, z / 14 + 8) * 1.4, 0, 2.2)) continue;
      const wet = L.waterAt(x, z, h); if (k[0] === 'reed' ? wet != null && wet - h > 0.5 : wet != null) continue; if (L.normalAt(x, z, 1)[1] < 0.72) continue; put(out, k[0], x, h - 0.03, z, lerp(k[2], k[3], N.cell(i, j, 65)), N.cell(i, j, 66), N.cell(i, j, 67), N.cell(i, j, 68), q.t);
    }
    for (const p of planted) if (p.x >= X0 && p.x < X1 && p.z >= Z0 && p.z < Z1 && p.is !== 'stone') { const a = N.cell(Math.round(p.x * 10), Math.round(p.z * 10), 71), h = L.heightAt(p.x, p.z); L.country(p.x, p.z, h, q); put(out, p.is, p.x, h - 0.06, p.z, p.by, p.turn != null ? p.turn / 360 : a, N.cell(Math.round(p.x * 10), Math.round(p.z * 10), 72), N.cell(Math.round(p.x * 10), Math.round(p.z * 10), 73), q.t); } return out;
  }
  // stones: where the slope is steep, by rivers, and where the country has them
  const BIG = 7.5; function things(ix, iz) {
    const out = [], X0 = ix * 64, Z0 = iz * 64, X1 = X0 + 64, Z1 = Z0 + 64, stone = (x, z, h, r, a, b) => { const ny = Math.max(0.5, L.normalAt(x, z, Math.max(0.8, r))[1]), t = Math.sqrt(1 - ny * ny) / ny, size = r3(r), deep = 0.34 + 0.45 * (1 / ny - 1) + 0.35 * t; out.push({ kind: 'plant:boulder', pos: [r3(x), r3(h - size * deep), r3(z)], rot: [0, Math.round(a * 360), 0], body: 'fixed', p: { radius: Math.max(0.2, Math.round(size * 5) / 5), seed: 1 + Math.floor(b * 6) } }); };
    for (let j = Math.floor(Z0 / BIG) - 1; j <= Z1 / BIG; j++) for (let i = Math.floor(X0 / BIG) - 1; i <= X1 / BIG; i++) { const r = N.cell(i, j, 81); if (r > 0.3) continue; const x = (i + N.cell(i, j, 82)) * BIG, z = (j + N.cell(i, j, 83)) * BIG; if (x < X0 || x >= X1 || z < Z0 || z >= Z1) continue; const h = L.heightAt(x, z); if (h < -0.6) continue; L.country(x, z, h, q); if (q.path < 1.2 || q.clear) continue; const k = COUNTRIES[q.is].under.find((u) => u[0] === 'stone'), steep = sm(0.22, 0.6, q.slope), by = q.e < 3 ? 0.14 * sm(0, 0.12, L.near.fall) + 0.035 : 0, p = (k ? k[1] * 0.045 : 0.004) + steep * 0.10 + by; if (r > p) continue; if (L.normalAt(x, z, 1)[1] < 0.6) continue; stone(x, z, h, lerp(k ? k[2] : 0.3, k ? k[3] : 0.9, Math.pow(N.cell(i, j, 84), 2)) * (0.7 + steep * 0.9), N.cell(i, j, 85), N.cell(i, j, 86)); }
    for (const p of planted) if (p.is === 'stone' && p.x >= X0 && p.x < X1 && p.z >= Z0 && p.z < Z1) stone(p.x, p.z, L.heightAt(p.x, p.z), p.by * 0.8, N.cell(Math.round(p.x * 10), Math.round(p.z * 10), 71), N.cell(Math.round(p.x * 10), Math.round(p.z * 10), 72)); return out;
  }
  return { plants, things };
}
