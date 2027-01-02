// A land (land.js) as a country the engine can walk, drive and fly through (engine/sources.js says what is asked of one). Whatever is in a world goes by it: the ground in tiles, grass,
// woods, stones, water, what is solid, who can swim where; in the editor, in play, and in a run without a screen.
//
//   landscape(recipe) -> a source         landOf(recipe) -> the land alone; the last few are kept, so that whoever asks for the same one shares it
import { createLand } from './land.js';
import { createGrowth, KINDS } from './grow.js';
import { COUNTRIES, repair } from './recipe.js';
import { clamp, sm } from './sums.js';
import { FIRST } from './strokes.js';
import { createAhead, canAhead } from './ahead.js';
const held = []; export function landOf(recipe) { const key = JSON.stringify(recipe || {}); let q = held.find((h) => h.key === key); if (!q) { q = { key, land: createLand(repair(recipe).land) }; held.unshift(q); held.length = Math.min(held.length, 3); } return q.land; }
// how far round itself a stroke changes things, metres
const REACH = (s) => (s.do === 'river' ? s.r + 70 : s.do === 'lake' || s.do === 'pond' ? s.r * 1.7 + 6 : s.do === 'plant' ? 9 : (s.r || 0) + 12), boxOf = (list) => list.reduce((b, s) => { const r = REACH(s); for (const [x, z] of s.at) { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], z - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], z + r); } return b; }, [1e9, 1e9, -1e9, -1e9]);
// what has become another between two lands: a box [x0, z0, x1, z1], null for all of it, or false for nothing
export function between(A, B) {
  const num = (R) => JSON.stringify({ ...R, strokes: 0, name: 0, start: 0 }), a = A.strokes, b = B.strokes; if (num(A) !== num(B)) return null; const same = (p, q) => p === q || JSON.stringify(p) === JSON.stringify(q); let i = 0; while (i < a.length && i < b.length && same(a[i], b[i])) i++; let j = 0; while (j < a.length - i && j < b.length - i && same(a[a.length - 1 - j], b[b.length - 1 - j])) j++;
  const all = [...a.slice(i, a.length - j), ...b.slice(i, b.length - j)]; if (!all.length) return false; return all.some((s) => FIRST[s.do]) ? null : boxOf(all);
}
// an open spot near a place to stand on: dry, fairly level, and as far from the nearest trunk as may be, for whoever is put there and for the camera behind them (yaw: which way they look)
export function openSpot(L, x0, z0, o = {}) {
  const G = createGrowth(L), far = o.far || 34, yaw = o.yaw ?? null, T = []; for (let j = Math.floor((z0 - far - 12) / 64); j <= (z0 + far + 12) / 64; j++) for (let i = Math.floor((x0 - far - 12) / 64); i <= (x0 + far + 12) / 64; i++) { const P = G.plants(i, j); for (let k = 0; k < P.length; k += 7) { const K = KINDS[P[k]]; if (!K.small) T.push([P[k + 1], P[k + 3], K.trunk * P[k + 5]]); } }
  let best = -1e9, spot = [x0, z0]; const room = (x, z) => { let d = 9; for (const t of T) d = Math.min(d, Math.hypot(t[0] - x, t[1] - z) - t[2]); return d; }; for (let n = 0, r = 0; (r = 1.7 * Math.sqrt(n)) < far; n++) { const a = n * 2.39996, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, h = L.heightAt(x, z); if (L.waterAt(x, z, h) != null) continue; const s = Math.min(room(x, z), 7) + (yaw == null ? 0 : Math.min(room(x - Math.sin(yaw) * 4.5, z - Math.cos(yaw) * 4.5), 6)) - r * 0.1 - (1 - L.normalAt(x, z, 2)[1]) * 12; if (s > best) { best = s; spot = [Math.round(x * 10) / 10, Math.round(z * 10) / 10]; } } return spot;
}
// The source stays the same thing while its land becomes another (S.swap): whoever holds it asks it anew, and is told where it has changed
export function landscape(recipe) {
  let L, R, G, N, much = 1; const q = {}, take = (r) => { L = landOf(r); R = L.recipe; G = createGrowth(L); N = L.noise; much = R.growth ?? 1; }; take(recipe);
  // blades of grass ask three numbers of a place, and its height: how warm, how wet, how far the next water is. (What grows by them is asked of the land itself: a country has an edge, and half-way between two is neither)
  const survey = (x, z, out, h = L.heightAt(x, z)) => { L.climate(x, z, h, q); out[0] = clamp(q.e, -5, 200); out[1] = q.t; out[2] = q.slope; out[3] = h; return out; };
  const s = {}; const sward = (v, x, z, out) => {
    const h = v[3]; out.mix = null; out.thick = out.tall = 1; L.country(x, z, h, s); const C = COUNTRIES[s.is]; out.mix = s.clear ? 'lawn' : C.grass; out.thick = (C.thick ?? 1) * clamp(much * 1.1, 0, 1.4) * (C.grass === 'wood' ? 2 : 1); out.tall = C.tall ?? 1;
    if (h < 0.9 || v[0] < 0.2) { out.thick = 0; return out; } if (C.grass === 'bare' || v[1] < -1.12) { out.thick = 0; return out; } out.thick *= sm(0.95, 2.4, h) * sm(0.2, 1.2, v[0]) * (1 - sm(0.5, 0.85, v[2])); if (v[0] < 5 && !s.clear && v[1] > -0.8 && C.grass !== 'dune' && N(x / 11, z / 11) > -0.1) { out.mix = 'marsh'; } if (s.path < 1.2) { out.thick *= sm(-0.1, 0.9, s.path); out.tall *= 0.4 + 0.5 * sm(0, 1.2, s.path); } if (v[1] < -0.8) out.tall *= 0.75; return out;
  };
  const sea = () => (R.sea > 0.005 || R.strokes.some((t) => t.do === 'sea') ? 0 : null), keep = (x, z) => { const h = L.heightAt(x, z); if (h < 1 || L.waterAt(x, z, h) != null) return 0; L.country(x, z, h, s); return s.path < 0.5 || COUNTRIES[s.is].grass === 'bare' ? 0 : clamp((COUNTRIES[s.is].thick ?? 1) * (COUNTRIES[s.is].grass === 'wood' ? 0.35 : 1), 0, 1); };
  const terrain = { heightAt: (x, z) => L.heightAt(x, z), normalAt: (x, z, e) => L.normalAt(x, z, e), colour: (x, z, h, ny) => L.colour(x, z, h, ny), get water() { return sea(); }, waterAt: (x, z, h) => L.waterAt(x, z, h), runs: (x, z) => L.runs(x, z), flat: false, land: 'landscape', get relief() { return R.peak; }, tiles: true };
  return { name: 'landscape', get seed() { return R.seed; }, get land() { return L; }, swap(r) { const was = R; take(r); const box = between(was, R); if (box !== false) this.ahead?.swap(R, box); return box; }, ahead: null, begin(o) { if (!this.ahead && canAhead()) this.ahead = createAhead(R, o); return this.ahead; }, end() { this.ahead?.dispose(); this.ahead = null; }, terrain, things: (ix, iz) => G.things(ix, iz), plants(ix, iz) { return this.ahead?.got(ix, iz) || G.plants(ix, iz); }, kinds: KINDS, keep, tuft: () => null, survey, sward, far: Math.round(clamp(2200 + R.peak * 4, 2400, 4600)), sight: 900, get start() { return L.start; } };
}
