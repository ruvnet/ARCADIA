// Where grass grows, how tall and how thick, without being told: taller and greener in hollows and near water, shorter and drier on ridges
// and slopes, none on rock, on snow, under water, on roads and floors or inside things, thinner under trees; then whatever the groom map
// says was done to it (groom.js). Asked once for each point of the maps the shader reads (field.js), and by tests. Nothing here draws.
//
//   const lie = lieOf(T);                 // the ground's own corners (terrain.js), and the height and slope of its triangles
//   lie.at(x, z)   lie.slope(x, z, out)   lie.damp(x, z)   // metres; out[0], out[1]: how much it rises to +x and to +z; how far it lies in a hollow
//   const P = createPlace({ lie, terrain, kind, mix, tall, much, shapes, groom, shade, table, seed });
//   P.at(x, z, out)   // out: { tall (m), thick (0..1.6), room (m to the nearest thing, negative inside one), shade 0..1, moist -1..1, wx, wz (combed), mix (a place in MIXTURE_IDS) }
//   shapesOf(things)   // what stands on the ground, as rectangles and rounds: things: [{ x, y, z, yaw, scale, collider, size }]
import { lump, even } from './numbers.js';
import { MIXTURES, MIXTURE_IDS } from './mixtures.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// The ground's corners, as the mesh and the physics have them, and the height of the triangle a point lies on (each cell is split from its corner at +x to its corner at +z)
export function lieOf(T) {
  if (!T || T.flat) return { flat: true, n: 1, size: T?.size || 240, half: (T?.size || 240) / 2, high: new Float32Array(4), at: () => 0, slope: (x, z, out) => { out[0] = out[1] = 0; return out; }, near: () => 0, damp: () => 0 };
  const n = T.cells, N = n + 1, size = T.size, half = T.half, c = size / n, high = new Float32Array(N * N); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) high[j * N + i] = T.gridHeight(i, j);
  const L = { flat: false, n, size, half, high };
  L.at = (x, z) => { let u = (x + half) / c, v = (z + half) / c; const i = clamp(Math.floor(u), 0, n - 1), j = clamp(Math.floor(v), 0, n - 1), k = j * N + i; u -= i; v -= j; const b = high[k + N], d = high[k + 1]; if (u + v <= 1) { const a = high[k]; return a + (d - a) * u + (b - a) * v; } const q = high[k + N + 1]; return q + (b - q) * (1 - u) + (d - q) * (1 - v); };
  L.slope = (x, z, out) => { let u = (x + half) / c, v = (z + half) / c; const i = clamp(Math.floor(u), 0, n - 1), j = clamp(Math.floor(v), 0, n - 1), k = j * N + i; u = clamp(u - i, 0, 1); v = clamp(v - j, 0, 1); const a = high[k], d = high[k + 1], b = high[k + N], q = high[k + N + 1]; out[0] = ((d - a) * (1 - v) + (q - b) * v) / c; out[1] = ((b - a) * (1 - u) + (q - d) * u) / c; return out; };
  // (a quick look, anywhere: past the edge the ground is taken to go on as it ends)
  L.near = (x, z) => L.at(clamp(x, -half, half), clamp(z, -half, half));
  // how far a place lies in a hollow (positive: water gathers there) or on a rise: against the ground four metres off, and thirteen. Worked out once at each corner
  const wet = new Float32Array(N * N), lift = (x, z, r) => (L.near(x + r, z) + L.near(x - r, z) + L.near(x, z + r) + L.near(x, z - r)) / 4; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -half + i * c, z = -half + j * c, y = high[j * N + i]; wet[j * N + i] = (lift(x, z, 4) - y) * 1.5 + (lift(x, z, 13) - y) * 0.32; }
  L.damp = (x, z) => { let u = clamp((x + half) / c, 0, n - 1e-6), v = clamp((z + half) / c, 0, n - 1e-6); const i = Math.floor(u), j = Math.floor(v), k = j * N + i; u -= i; v -= j; return (wet[k] * (1 - u) + wet[k + 1] * u) * (1 - v) + (wet[k + N] * (1 - u) + wet[k + N + 1] * u) * v; };
  return L;
}

// Things that stand on the ground, seen from above. clear: how high above the ground its underside is (a deck, a table, a crown): what is lower than that may grow under it, in its shade; soft: over how many metres that shade begins
export function shapesOf(things, groundAt = () => 0) {
  const out = [];
  const box = (t, cx, cy, cz, hx, hy, hz) => { const s = t.scale || 1, co = Math.cos(t.yaw || 0), si = Math.sin(t.yaw || 0), x = t.x + (cx * co + cz * si) * s, z = t.z + (cz * co - cx * si) * s, under = t.y + (cy - hy) * s - groundAt(x, z); if (under < 2.6 && hy > 0) out.push({ x, z, hx: hx * s, hz: hz * s, c: co, s: si, r: 0, clear: Math.max(0, under), top: under + 2 * hy * s }); };
  const round = (t, cx, cy, cz, r, hy) => { const s = t.scale || 1, co = Math.cos(t.yaw || 0), si = Math.sin(t.yaw || 0), x = t.x + (cx * co + cz * si) * s, z = t.z + (cz * co - cx * si) * s, under = t.y + (cy - hy) * s - groundAt(x, z); if (under < 2.6 && t.y + (cy + hy) * s > groundAt(x, z)) out.push({ x, z, hx: 0, hz: 0, c: 1, s: 0, r: r * s, clear: Math.max(0, under), top: under + 2 * hy * s }); };
  const one = (t, c) => {
    if (!c) { const [w, h, d] = t.size || [0, 0, 0]; if (w > 0) box(t, 0, h / 2, 0, w / 2, h / 2, d / 2); return; }
    const m = c.center || (c.half ? [0, c.half[1], 0] : [0, 0, 0]);
    if (c.type === 'multi') for (const p of c.parts) one(t, p); else if (c.type === 'box') box(t, m[0], m[1], m[2], c.half[0], c.half[1], c.half[2]);
    else if (c.type === 'ball') round(t, m[0], m[1], m[2], c.radius, c.radius);
    else if (c.type === 'cylinder') { if (c.axis === 'x') box(t, m[0], m[1], m[2], c.halfHeight, c.radius, c.radius); else if (c.axis === 'z') box(t, m[0], m[1], m[2], c.radius, c.radius, c.halfHeight); else round(t, m[0], m[1], m[2], c.radius, c.halfHeight); }
    else if (c.type === 'hulls') for (const h of c.hulls) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < h.length; i += 3) { x0 = Math.min(x0, h[i]); x1 = Math.max(x1, h[i]); y0 = Math.min(y0, h[i + 1]); y1 = Math.max(y1, h[i + 1]); z0 = Math.min(z0, h[i + 2]); z1 = Math.max(z1, h[i + 2]); } box(t, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2); }
  };
  for (const t of things) one(t, t.collider); return out;
}
// how far a point is from a shape, in metres; negative inside it
export const from = (q, x, z) => { const dx = x - q.x, dz = z - q.z; if (q.r) return Math.hypot(dx, dz) - q.r; const a = Math.abs(dx * q.c - dz * q.s) - q.hx, b = Math.abs(dx * q.s + dz * q.c) - q.hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); };

export const FAR = 1.5;      // metres: further from anything than this makes no difference
const PLOT = 8, WET = new Set(['meadow', 'pasture', 'marsh', 'reed', 'lawn', 'alpine', 'wood']);

export function createPlace(o) {
  const { lie, terrain: T, table } = o, seed = (o.seed | 0) * 7 + 3, W = T?.water ?? null, land = T?.land || 'flat', own = Math.max(0, MIXTURE_IDS.indexOf(o.mix || 'meadow')), much = o.much ?? 1, taller = o.tall ?? 1, half = Math.min(lie.half, o.half ?? 1e9), groom = o.groom && !o.groom.empty ? o.groom : null;
  const marsh = MIXTURE_IDS.indexOf('marsh'), reed = MIXTURE_IDS.indexOf('reed'), waves = o.waves || 0, S = [0, 0], G = { tall: 0, thick: 1, wx: 0, wz: 0, mix: -1, any: false }, stony = T?.eroded ? [0.76, 0.86] : land === 'overlook' ? [0.60, 0.72] : [0.72, 0.85];
  // what stands near each plot of the land, so that a point asks only its neighbours
  const plots = new Map(); for (const q of o.shapes || []) { const R = Math.hypot(q.hx, q.hz) + q.r + FAR + 0.1; for (let j = Math.floor((q.z - R) / PLOT); j <= Math.floor((q.z + R) / PLOT); j++) for (let i = Math.floor((q.x - R) / PLOT); i <= Math.floor((q.x + R) / PLOT); i++) { const k = i + ',' + j; if (!plots.has(k)) plots.set(k, []); plots.get(k).push(q); } }
  let pi = 1e9, pj = 1e9, here = null; const near = (x, z) => { const i = Math.floor(x / PLOT), j = Math.floor(z / PLOT); if (i !== pi || j !== pj) { pi = i; pj = j; here = plots.get(i + ',' + j) || null; } return here; };
  const P = { own, shapes: o.shapes || [], lie };
  P.at = (x, z, out) => {
    out.wx = out.wz = out.shade = out.moist = 0; out.mix = own; out.room = FAR; out.tall = 0; out.thick = 0;
    const list = near(x, z); let cap = 99; if (list) for (const q of list) { if (q.grown != null) continue; const d = from(q, x, z);      // (a grown tree: `shade` knows what it takes)
      if (q.clear > 0.35) { const e = q.soft || 0.25; if (d < e) { cap = Math.min(cap, (q.clear - 0.05) / 1.75);      // (its tallest stems are that much taller than the grass is said to be)
      out.shade = Math.max(out.shade, 0.7 * sm(e, -e, d)); } } else if (d < out.room) out.room = d; }
    const rim = half - Math.max(Math.abs(x), Math.abs(z)); out.room = Math.min(out.room, rim); if (out.room < -0.5) return out;      // (nothing beyond the land's edge)
    // ---- the lie of the land
    let moist = 0, thick = 1, y = 0;
    if (!lie.flat) {
      y = lie.near(x, z); lie.slope(x, z, S); const ny = 1 / Math.sqrt(S[0] * S[0] + 1 + S[1] * S[1]);
      moist = clamp(lie.damp(x, z), -0.8, 0.8) - sm(0.97, 0.84, ny) * 0.45; thick *= sm(stony[0], stony[1], ny + (lump(x, z, 2.3, seed) - 0.5) * 0.07);
      if (land === 'peaks') thick *= sm(T.relief * 1.32, T.relief * 1.12, y); else if (T.snowLine > 0) thick *= sm(T.snowLine + 1, T.snowLine - 2.5, y); if (land === 'overlook') thick *= sm(-T.relief * 2.6, -T.relief * 1.6, y);
      if (W != null) { const up = y - W - waves * 1.1; moist = Math.max(moist, sm(2.2, 0.2, up) * 0.9); if (land !== 'bay' || (ny > stony[0] && up < 5)) out.room = Math.min(out.room, (up - 0.03) / Math.max(0.15, Math.hypot(S[0], S[1]))); else if (out.room >= FAR) out.room = 4;      // (the water's edge is a thing to keep off like any other: so many metres away, by how steep the bank is. Not up the cliffs and on the back of a bay's headland: what is bare there is rock and turf, and no trodden earth. 4: further than the coarsest point of the wide map takes away, field.js)
        if (up < 0.03) { out.moist = 1; return out; } if (up < 0.45 && WET.has(MIXTURE_IDS[own])) out.mix = up < 0.26 && lump(x, z, 7, seed + 1) > 0.47 ? reed : marsh; thick *= sm(0.02, 0.14, up); }
    }
    // ---- what somebody did to it, which goes before what the place would have by itself
    let M = MIXTURES[MIXTURE_IDS[out.mix]], id = MIXTURE_IDS[out.mix]; if (groom) { groom.at(x, z, 1, G); if (G.mix >= 0) { out.mix = G.mix; id = MIXTURE_IDS[G.mix]; M = MIXTURES[id]; } } if (!M.tall) return out;
    // ---- broad patches: here it does well and there it does not, the more the wilder the mixture
    const wild = M.clump, p1 = lump(x, z, 13, seed + 2), p2 = lump(x, z, 4.6, seed + 3); moist = clamp(moist + (p1 - 0.5) * 0.9 * wild + (p2 - 0.5) * 0.5 * wild, -1, 1);
    let tall = (table?.tall[id] ?? M.tall) * taller * (1 + (moist > 0 ? 0.42 : 0.38) * moist * Math.min(1, wild * 1.6)) * (1 + (even(p2) - 0.5) * 0.7 * wild); thick *= (table?.thick[id] ?? M.thick) * much;
    if (M.bald > 0) thick *= sm(M.bald * 0.92 - 0.16, M.bald * 0.92 + 0.04, even(lump(x, z, 3.1, seed + 4)) * 0.75 + even(lump(x, z, 0.9, seed + 5)) * 0.25 + Math.max(0, moist) * 0.12);
    if (out.room < 1.4) tall *= 0.62 + 0.38 * sm(0.1, 1.4, out.room);      // (trodden, or nibbled, beside whatever stands there)
    const sh = o.shade ? clamp(o.shade(x, z) || 0, 0, 1) : 0; out.shade = Math.max(out.shade, sh); if (sh > 0) { thick *= 1 - 0.62 * sh; tall *= 1 - 0.35 * sh; } else if (out.shade > 0) { thick *= 1 - 0.45 * out.shade; tall *= 1 - 0.3 * out.shade; }
    if (groom) { groom.at(x, z, tall, G); tall = G.tall; thick *= G.thick; out.wx = G.wx; out.wz = G.wz; }
    thick *= 1 + 0.5 * sm(0.16, 0.05, tall);      // (short grass is thicker: it is cut often, and light gets in)
    out.tall = Math.min(tall, cap, 2.5); out.thick = out.tall < 0.004 ? 0 : clamp(thick, 0, 1.6); out.moist = clamp(moist, -1, 1); return out;
  };
  return P;
}
