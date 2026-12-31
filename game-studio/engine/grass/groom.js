// What a comb, a mower and feet have done to the grass: a map over the land, kept in the world's document as doc.groom. For each square,
// half a metre a side, it says four things: how tall (cut to a height, or let grow so much taller than it would), how thick, which way it
// is combed and how firmly, and which mixture is sown there. A square nobody has touched says nothing, and the grass there is as the place
// makes it (place.js). The map is kept by plots of sixteen squares; a plot nobody touched is not kept at all.
//
//   const G = readGroom(doc.groom);         // quick when asked again for the same map
//   G.at(x, z, tall, out)                   // tall: what the place itself would grow. out: { tall, thick, wx, wz (the way it is combed, 0..1 long), mix (-1: the land's own), any }
//   strokeGroom(doc.groom, stroke, { natural, half }) -> the map after one stroke, as it is kept; null when nothing is left of it
//
// A stroke is a line or a round patch, and one of six things done along it:
//   { do: 'mow', along: [[x, z], [x, z], ...], wide: 2, tall: 0.05, stripes: true }      or at: [x, z] in place of along, wide across
//   { do: 'grow', at: [x, z], wide: 20, much: 1 }        taller than it would stand; a cut grows out
//   { do: 'comb', along, wide, much, way: degrees }      laid over, along the line or the way that is given (0 is towards +z, 90 towards +x)
//   { do: 'tread', along, wide }                         a path worn in it: low, thin and ragged
//   { do: 'sow', at, wide, mix: 'wheat', thick: 1 }      another mixture
//   { do: 'clear', at, wide }                            as if nobody had been there
import { MIXTURE_IDS, MIXTURES } from './mixtures.js';
import { lump } from './numbers.js';

export const SQUARE = 0.5, PLOT = 16, PLOT_M = SQUARE * PLOT;      // metres a square; squares a side of a plot; metres a plot
export const MOST = 60000;                                          // characters a world may spend on this map
export const DO = {
  grow: { label: 'Grow', about: 'Taller, and a cut grows out.' }, mow: { label: 'Mow', about: 'Cut to a height, laid the way the mower went.' }, comb: { label: 'Comb', about: 'Laid over the way you brush.' },
  tread: { label: 'Tread', about: 'A path worn into it.' }, sow: { label: 'Sow', about: 'Another mixture grows here.' }, clear: { label: 'Clear', about: 'Back to how it grows by itself.' },
};
const N2 = PLOT * PLOT, BYTES = 4 * N2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;

// the four numbers of a square, a byte each; 0 says nothing was done
//   height  1..200 cut at (q / 200) squared times two metres      201..255 let grow, up to two and a half times as tall
//   thick   1 none, 128 as it would be, 255 twice as thick          way  a direction (one of 64) and how firmly (1..3)          mix  one more than its place in MIXTURE_IDS
const cutOf = (q) => 2 * (q / 200) ** 2, ofCut = (m) => clamp(Math.round(200 * Math.sqrt(clamp(m, 0, 2) / 2)), 1, 200), moreOf = (q) => 1 + (q - 200) / 55 * 1.5, ofMore = (k) => clamp(Math.round(200 + (k - 1) / 1.5 * 55), 201, 255);
const thickOf = (d) => (d ? (d - 1) / 127 : 1), ofThick = (k) => clamp(Math.round(1 + 127 * k), 1, 255), wayOf = (x, z) => { const l = Math.hypot(x, z), s = Math.round(l * 3); return s < 1 ? 0 : Math.min(3, s) | (((Math.round(Math.atan2(x, z) / TAU * 64) + 64) % 64) << 2); };
const SIN = Float64Array.from({ length: 64 }, (_, i) => Math.sin(i / 64 * TAU)), COS = Float64Array.from({ length: 64 }, (_, i) => Math.cos(i / 64 * TAU));
const heightOf = (q, tall) => (q === 0 ? tall : q <= 200 ? Math.min(tall, cutOf(q)) : tall * moreOf(q));

// ---- as it is kept: the plots that say something, one after another, each square told by how it differs from the one above it and the one before it.
// Most do not: so what is written is a row of yes and no, each weighed by how often it was yes in such a place before, and a likely answer costs next
// to nothing (a binary range coder with weights that learn: G. N. N. Martin's coder, 1979, in the form I. Pavlov gave it). A path's edge costs a few bits.
const HALF = 1024, SAME = 0, LEFT = 128, AGAIN = 256, WHOLE = 320, MODELS = WHOLE + 4 * 256 + 256;
function coder(src, into) {
  const w = new Uint16Array(MODELS).fill(HALF), out = into ? [] : null; let low = 0, range = 0xffffffff, held = 0, wait = 1, code = 0, at = 0; const next = () => { if (at > src.length + 8) throw new Error('spoilt'); return at < src.length ? src[at++] : (at++, 0); };
  const shift = () => { if (low < 0xff000000 || low > 0xffffffff) { const c = low > 0xffffffff ? 1 : 0; let b = held; do { out.push(b + c & 255); b = 255; } while (--wait); held = Math.floor(low / 16777216) & 255; } wait++; low = (low % 16777216) * 256; };
  if (!into) { next(); for (let k = 0; k < 4; k++) code = (code * 256 + next()) >>> 0; }
  return {
    bit(m, b) { const cut = (range >>> 11) * w[m]; if (into) { if (!b) { range = cut; w[m] += (2048 - w[m]) >> 4; } else { low += cut; range = (range - cut) >>> 0; w[m] -= w[m] >> 4; } while (range < 16777216) { shift(); range = range * 256 >>> 0; } return b; }
      if (code < cut) { range = cut; w[m] += (2048 - w[m]) >> 4; b = 0; } else { code = (code - cut) >>> 0; range = (range - cut) >>> 0; w[m] -= w[m] >> 4; b = 1; } while (range < 16777216) { range = range * 256 >>> 0; code = (code * 256 + next()) >>> 0; } return b; },
    end() { for (let k = 0; k < 5; k++) shift(); return Uint8Array.from(out); },
  };
}
// one page of a plot (four to a plot), read or written: was: the page before it, for where one page changes the next one mostly does
function page(C, P, q, write) {
  const o = q * N2, last = [0, 0]; for (let j = 0; j < PLOT; j++) for (let i = 0; i < PLOT; i++) {
    const k = o + j * PLOT + i, up = j ? P[k - PLOT] : 0, left = i ? P[k - 1] : 0, both = i && j ? P[k - PLOT - 1] : 0, v = P[k], b = q ? k - N2 : -1, turn = b < 0 ? 0 : 1 + (P[b] !== (j ? P[b - PLOT] : 0) ? 1 : 0) + (P[b] !== (i ? P[b - 1] : 0) ? 2 : 0), ctx = q * 32 + (left === both ? 0 : 1) + (up === left ? 0 : 2) + (up ? 4 : 0) + (turn > 4 ? 0 : 0);
    if (!C.bit(SAME + ctx + (turn > 1 ? 8 : 0) + (turn & 1 ? 0 : 16), write && v !== up ? 1 : 0)) { P[k] = up; continue; } if (up !== left && !C.bit(LEFT + q * 32 + (turn & 7), write && v !== left ? 1 : 0)) { P[k] = left; continue; }
    let was = -1; for (let z = 0; z < 2; z++) if (last[z] !== up && last[z] !== left && last[z] !== last[z - 1]) { if (!C.bit(AGAIN + q * 4 + z, write && v !== last[z] ? 1 : 0)) { was = last[z]; break; } } if (was >= 0) { P[k] = was; continue; }
    let m = 1; for (let z = 7; z >= 0; z--) m = m * 2 + C.bit(WHOLE + q * 256 + m, write ? v >> z & 1 : 0); P[k] = m & 255; last[1] = last[0]; last[0] = P[k];
  }
}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', VALUE = new Uint8Array(128).fill(255); for (let i = 0; i < 64; i++) VALUE[LETTERS.charCodeAt(i)] = i;
const toText = (b) => { let s = ''; for (let i = 0; i < b.length; i += 3) { const v = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); s += LETTERS[v >> 18] + LETTERS[v >> 12 & 63] + (i + 1 < b.length ? LETTERS[v >> 6 & 63] : '') + (i + 2 < b.length ? LETTERS[v & 63] : ''); } return s; };
const ofText = (s) => { const n = Math.floor(s.length * 3 / 4), b = new Uint8Array(n); let o = 0; for (let i = 0; i < s.length; i += 4) { let v = 0; for (let k = 0; k < 4; k++) { const c = i + k < s.length ? VALUE[s.charCodeAt(i + k) & 127] : 0; if (c === 255) throw new Error('spoilt'); v = v << 6 | c; } if (o < n) b[o++] = v >> 16 & 255; if (o < n) b[o++] = v >> 8 & 255; if (o < n) b[o++] = v & 255; } return b; };

// plots: Map of "i,j" -> 1024 bytes. What is written: how many, then for each where it is, which of its four pages say anything, and those pages
const number = (C, v, write, bits, m0) => { let m = 1; for (let z = bits - 1; z >= 0; z--) m = m * 2 + C.bit(m0 + Math.min(m, 63), write ? v >> z & 1 : 0); return m - (1 << bits); }, SPOT = MODELS - 256;
function write(plots) {
  const keys = [...plots.keys()].filter((k) => plots.get(k).some(Boolean)).map((k) => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]); if (!keys.length) return null; const C = coder(null, true); let pi = 0, pj = 0;
  for (const [i, j] of keys) { const P = plots.get(i + ',' + j).slice(); number(C, i - pi + 512, true, 10, SPOT); number(C, j - pj + 512, true, 10, SPOT + 64); pi = i; pj = j; for (let q = 0; q < 4; q++) { const has = P.subarray(q * N2, (q + 1) * N2).some(Boolean) ? 1 : 0; C.bit(SPOT + 128 + q, has); if (has) page(C, P, q, true); } }
  return { schema: 'arcadia.groom/1', plots: keys.length, data: toText(C.end()) };
}
function read(g) {
  const plots = new Map(); if (!g || typeof g.data !== 'string' || !(g.plots > 0) || !Number.isInteger(g.plots) || g.plots > 65536) return plots; const C = coder(ofText(g.data), false); let pi = 0, pj = 0;
  for (let k = 0; k < g.plots; k++) { const P = new Uint8Array(BYTES); pi += number(C, 0, false, 10, SPOT) - 512; pj += number(C, 0, false, 10, SPOT + 64) - 512; for (let q = 0; q < 4; q++) if (C.bit(SPOT + 128 + q, 0)) page(C, P, q, false); if (Math.abs(pi) > 256 || Math.abs(pj) > 256) throw new Error('spoilt'); for (let q = 3 * N2; q < BYTES; q++) if (P[q] > MIXTURE_IDS.length) P[q] = 0; plots.set(pi + ',' + pj, P); }
  return plots;
}

const kept = [];      // the last few maps read, by what was written
export function readGroom(g) {
  const key = g?.data || ''; const was = kept.find((k) => k.key === key); if (was) return was.G;
  let plots; try { plots = read(g); } catch { plots = new Map(); }
  const G = { plots, empty: !plots.size, key }, W = [0, 0, 0, 0];
  let li = 1e9, lj = 1e9, lp = null; const plot = (i, j) => { if (i !== li || j !== lj) { li = i; lj = j; lp = plots.get(i + ',' + j) || null; } return lp; };
  // the four squares round a point, weighed by how near they are; the mixture is the nearest one's own
  G.at = (x, z, tall, out) => {
    const u = x / SQUARE - 0.5, v = z / SQUARE - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; W[0] = (1 - a) * (1 - b); W[1] = a * (1 - b); W[2] = (1 - a) * b; W[3] = a * b;
    let T = 0, K = 0, wx = 0, wz = 0, best = -1, mix = -1, any = false;
    for (let q = 0; q < 4; q++) { const si = i + (q & 1), sj = j + (q >> 1), P = plot(Math.floor(si / PLOT), Math.floor(sj / PLOT)), k = (((sj % PLOT) + PLOT) % PLOT) * PLOT + ((si % PLOT) + PLOT) % PLOT, w = W[q];
      if (!P) { T += tall * w; K += w; if (w > best) { best = w; mix = -1; } continue; } any = true; T += heightOf(P[k], tall) * w; K += thickOf(P[N2 + k]) * w; const d = P[2 * N2 + k]; if (d) { const s = (d & 3) / 3 * w; wx += SIN[d >> 2] * s; wz += COS[d >> 2] * s; } if (w > best) { best = w; mix = P[3 * N2 + k] - 1; } }
    out.tall = T; out.thick = K; out.wx = wx; out.wz = wz; out.mix = mix; out.any = any; return out;
  };
  // is anything done to the ground between these corners?
  G.touches = (x0, z0, x1, z1) => { if (G.empty) return false; for (let j = Math.floor(z0 / PLOT_M); j <= Math.floor(z1 / PLOT_M); j++) for (let i = Math.floor(x0 / PLOT_M); i <= Math.floor(x1 / PLOT_M); i++) if (plots.has(i + ',' + j)) return true; return false; };
  kept.unshift({ key, G }); if (kept.length > 4) kept.pop(); return G;
}

// is this a map that can be read?
export const checkGroom = (g) => { if (!g || typeof g !== 'object' || g.schema !== 'arcadia.groom/1' || typeof g.data !== 'string' || g.data.length > MOST || !/^[A-Za-z0-9+/]*$/.test(g.data)) return false; try { return read(g).size > 0; } catch { return false; } };

// A stroke made whole, or an error that says what is wrong with it
export function wholeStroke(s) {
  if (!s || typeof s !== 'object' || !Object.hasOwn(DO, s.do)) throw new Error(`a stroke needs "do": one of ${Object.keys(DO).join(', ')}`);
  const pt = (p) => { if (!Array.isArray(p) || p.length < 2 || !p.every((v) => Number.isFinite(+v))) throw new Error('a place on the ground is [x, z], in metres'); return [clamp(+p[0], -1000, 1000), clamp(+(p.length > 2 ? p[2] : p[1]), -1000, 1000)]; };      // ([x, y, z] is taken as meant)
  const line = Array.isArray(s.along) && s.along.length ? s.along.map(pt) : s.at ? [pt(s.at)] : null; if (!line) throw new Error('a stroke needs "along": [[x, z], [x, z], ...] or "at": [x, z]'); if (line.length > 400) throw new Error('at most 400 points to a stroke');
  const num = (v, d, a, b) => (Number.isFinite(+v) && v !== null && v !== '' ? clamp(+v, a, b) : d), mix = s.mix ?? s.mixture;
  if (s.do === 'sow' && !Object.hasOwn(MIXTURES, mix)) throw new Error(`there is no mixture "${String(mix).slice(0, 40)}"; there are ${MIXTURE_IDS.join(', ')}`);
  return { do: s.do, line, wide: num(s.wide, line.length > 1 ? 2 : 6, 0.5, 200), tall: num(s.tall, 0.05, 0.005, 2), much: num(s.much, 1, 0, 1), way: s.way == null ? null : num(s.way, 0, -3600, 3600) * Math.PI / 180, mix: s.do === 'sow' ? MIXTURE_IDS.indexOf(mix) : -1, thick: s.thick == null ? null : num(s.thick, 1, 0, 2), stripes: s.stripes !== false };
}

// One stroke on a map, or several one after another (a list of them: the map is read and written once). o.natural: metres the grass would stand by itself (where it is cut halfway), or (x, z) => metres; o.half: half the land's width (nothing is kept beyond it)
export function strokeGroom(g, stroke, o = {}) {
  const all = (Array.isArray(stroke) ? stroke : [stroke]).map(wholeStroke), plots = new Map(readGroom(g).plots), half = o.half ?? 1000, natural = typeof o.natural === 'function' ? o.natural : () => o.natural ?? 0.5, own = new Set();
  let li = NaN, lj = NaN, LP = null; const mine = (i, j) => { const a = Math.floor(i / PLOT), b = Math.floor(j / PLOT); if (a === li && b === lj) return LP; const k = a + ',' + b; let P = plots.get(k); if (!own.has(k)) { P = P ? P.slice() : new Uint8Array(BYTES); plots.set(k, P); own.add(k); } li = a; lj = b; return LP = P; };
  for (const S of all) lay(S, { half, natural, mine });
  const out = write(plots); if (out && out.data.length > MOST) throw new Error('the grass is groomed in more detail than a world can hold; clear some of it, or use a broader brush');
  return out;
}
function lay(S, { half, natural, mine }) {
  const R = S.wide / 2, L = S.line; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of L) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } const edge = R + SQUARE * 2.5;
  const i0 = Math.floor(clamp(x0 - edge, -half, half) / SQUARE), i1 = Math.floor(clamp(x1 + edge, -half, half - 1e-6) / SQUARE), j0 = Math.floor(clamp(z0 - edge, -half, half) / SQUARE), j1 = Math.floor(clamp(z1 + edge, -half, half - 1e-6) / SQUARE);
  const lanes = S.stripes && R >= 0.9 ? Math.max(2, Math.round(S.wide / (S.wide > 5 ? 1.5 : 1))) : 1;      // a mower goes up and comes back beside itself
  for (let pj = Math.floor(j0 / PLOT); pj <= Math.floor(j1 / PLOT); pj++) for (let pi = Math.floor(i0 / PLOT); pi <= Math.floor(i1 / PLOT); pi++) {
    const mx = (pi + 0.5) * PLOT_M, mz = (pj + 0.5) * PLOT_M; let near = 1e9; for (let q = 0; q < Math.max(1, L.length - 1); q++) near = Math.min(near, toLine(mx, mz, L[q], L[q + 1] || L[q]).d); if (near > edge + PLOT_M * 0.72) continue;
    for (let j = Math.max(j0, pj * PLOT); j <= Math.min(j1, pj * PLOT + PLOT - 1); j++) for (let i = Math.max(i0, pi * PLOT); i <= Math.min(i1, pi * PLOT + PLOT - 1); i++) {
      const x = (i + 0.5) * SQUARE, z = (j + 0.5) * SQUARE; let d = 1e9, side = 0, tx = 0, tz = 1; for (let q = 0; q < Math.max(1, L.length - 1); q++) { const a = L[q], b = L[q + 1] || a, t = toLine(x, z, a, b); if (t.d < d) { d = t.d; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-6) { tx = (b[0] - a[0]) / l; tz = (b[1] - a[1]) / l; } side = (x - a[0]) * tz - (z - a[1]) * tx; } }
      if (S.way != null) { tx = Math.sin(S.way); tz = Math.cos(S.way); if (L.length === 1) side = (x - L[0][0]) * tz - (z - L[0][1]) * tx; } else if (L.length === 1 && S.do === 'mow') { tx = 0; tz = 1; side = x - L[0][0]; }
      // how much of this square the stroke covers. A mower's edge is clean; feet, seed and wild growth have ragged ones
      const rag = S.do === 'mow' || S.do === 'comb' || S.do === 'clear' ? 0 : (lump(x, z, 1.1, 71) - 0.5) * Math.min(1.4, R * 0.7) + (lump(x, z, 2.9, 72) - 0.5) * Math.min(2, R * 0.6), c = clamp((R - d + rag) / SQUARE + 0.5, 0, 1); if (c <= 0) continue;
      const P = mine(i, j), k = (((j % PLOT) + PLOT) % PLOT) * PLOT + ((i % PLOT) + PLOT) % PLOT, tall = Math.max(0.01, natural(x, z)), now = heightOf(P[k], tall), was = P[2 * N2 + k], ws = (was & 3) / 3, wx = was ? SIN[was >> 2] * ws : 0, wz = was ? COS[was >> 2] * ws : 0;
      const by = c < 1 || S.do === 'tread' ? 9 : 1, step = (v, lo, hi) => clamp(Math.round(v / by) * by, lo, hi), setTall = (m) => { P[k] = m > tall * 1.02 ? step(ofMore(m / tall), 201, 255) : m > tall * 0.985 ? 0 : step(ofCut(m), 1, 200); }, setThick = (v) => { P[N2 + k] = Math.abs(v - 1) < 0.05 ? 0 : step(ofThick(clamp(v, 0, 2)), 1, 255); },      // (along an edge a few heights will do: they are what the map's length goes by)
        comb = (sx, sz, m) => { P[2 * N2 + k] = wayOf(wx + (sx - wx) * m, wz + (sz - wz) * m); };
      if (S.do === 'clear') { if (c < 0.5) continue; P[k] = P[N2 + k] = P[2 * N2 + k] = P[3 * N2 + k] = 0; }
      else if (S.do === 'mow') { const lane = Math.floor(clamp((side + R) / S.wide, 0, 0.9999) * lanes), s = (lane & 1 ? -1 : 1) * (lanes > 1 ? 0.67 : 0.34); setTall(now + (Math.min(now, S.tall) - now) * c); if (c >= 0.5) comb(tx * s, tz * s, 1); }
      else if (S.do === 'grow') { const aim = tall * (1 + 0.6 * S.much); setTall(now < tall ? now + (aim - now) * c * S.much : Math.max(now, now + (aim - now) * c)); if (S.thick != null) setThick(thickOf(P[N2 + k]) + (S.thick - thickOf(P[N2 + k])) * c); else if (P[N2 + k] && P[N2 + k] < 128) setThick(thickOf(P[N2 + k]) + (1 - thickOf(P[N2 + k])) * c * S.much); if (c >= 0.5) comb(0, 0, S.much); }
      else if (S.do === 'comb') comb(tx * S.much, tz * S.much, c);
      else if (S.do === 'tread') { const m = c * clamp(1.65 - d / Math.max(0.3, R), 0.45, 1); setTall(now + (Math.min(now, S.tall + 0.02) - now) * m); setThick(thickOf(P[N2 + k]) * (1 - 0.62 * m * S.much)); comb(tx * 0.67, tz * 0.67, m); }
      else if (S.do === 'sow') { if (c >= 0.5) { P[3 * N2 + k] = S.mix + 1; P[k] = 0; } if (S.thick != null) setThick(thickOf(P[N2 + k]) + (S.thick - thickOf(P[N2 + k])) * c); }
    }
  }
}
const LINE = { d: 0, t: 0 };
function toLine(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l > 0 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1) : 0; LINE.d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); LINE.t = t; return LINE; }

// how tall the grass of a world stands by itself (its settings' ground)
export const naturalOf = (g) => (MIXTURES[g.mix] || MIXTURES.meadow).tall * g.grassTall || 0.3;
// a stroke in a few words, for the history
export const strokeName = (s) => (Array.isArray(s) ? strokeName(s[0]) + (s.length > 1 ? ' and more' : '') : s?.do === 'sow' ? 'Sow ' + (MIXTURES[s.mix ?? s.mixture]?.label || 'grass').toLowerCase() : `${DO[s?.do]?.label || 'Groom'} the grass`);
