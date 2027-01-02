// Grass in a country without an end (engine/sources.js). A meadow (meadow.js) is told of all its land once: the height of every corner of it, and the wide maps that say
// what grows where. Four kilometres of road do not fit into that. So here both are windows that go along with the eye, and wrap round on themselves as the near
// maps do: a point of the land lies always at the same place of the picture, and only what comes in ahead is worked out, a few squares in each frame.
//
//   the survey      heights, the distance from the road, the woods: once at each corner of the ground's finest tiles (../tiles.js), so that a blade stands on the
//                   very triangles that are drawn. What a place is asked for afterwards lies between four corners, and costs next to nothing
//   the ground      the same heights as the shader reads them, slid towards the coarser tiles where the tiles themselves slide (render/quilt.js)
//   the wide maps   a point a metre, by squares of sixteen (numbers.js TILE), which are also what the list of blades goes by (list.js)
//   things          houses, walls and trunks come and go with the squares of the world (../stream.js): they take their place from the grass when they come
//   further off     no map at all: the tiles carry the meadow's colour at their own corners, and how much of the ground it hides
//
//   const R = createRoam({ source, quilt, reach });      // reach: metres to the last blade, with the lens and the picture there are. meadow.js makes one when it is built with o.roam
//   R.place(o)  R.field(o)       in place of createPlace and createField     R.drawn     in place of lieOf: what is drawn      R.corners   what the shader is given of it
//   R.step(x, z, ms)             the eye is here; what is missing, nearest first (what is missing close by is made whatever it takes)      R.ground(x, z) -> were the corners written anew?
//   R.put(key, shapes)  R.take(key)      something has come to stand there, or has gone      R.stale(x0, z0, x1, z1)      R.over(quilt)   the same land, laid in other tiles
//   R.colour(o) -> (x, z, h, ny) => [r, g, b, cover]      for the tiles       R.clear: metres round the eye within which all is there       R.stats
import { TILE, lump } from './numbers.js';
import { MIXTURES, MIXTURE_IDS } from './mixtures.js';
import { createField, seen, whichAt, HIGH, THICK, MARGIN } from './field.js';
import { createPlace, from, FAR } from './place.js';
import { rings } from '../tiles.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, enc = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055), NEVER = 1 << 30, B = 8, HOLLOW = 13;

export function createRoam(o) {
  const { source } = o, T = source.terrain; let quilt = o.quilt; const g = quilt.grain, reach = o.reach, W = reach + 40 > 128 ? 512 : reach + 20 > 64 ? 256 : 128, half = W / 2, nW = W / TILE, S = { surveyed: 0, laid: 0, held: 0 }, slide = rings({ grain: g })[0];
  let n = 32; while (n * g < W + 2 * (TILE + HOLLOW + B * g)) n *= 2; let nG = 16; while (nG * g < W) nG *= 2; const m = n - 1, nb = n / B, mine = new Int32Array(nb * nb * 2).fill(NEVER), A = [0, 1, 2].map(() => new Float32Array(n * n)), H = new Float32Array(n * n), D = new Float32Array(n * n), wet = new Float32Array(n * n), q = [0, 0, 0, 0];

  // ---- the survey, by blocks of eight corners a side, made when something first asks for them
  const has = (bi, bj) => { const s = ((bj & (nb - 1)) * nb + (bi & (nb - 1))) * 2; return mine[s] === bi && mine[s + 1] === bj; };
  const survey = (bi, bj) => {
    const s = ((bj & (nb - 1)) * nb + (bi & (nb - 1))) * 2; if (mine[s] === bi && mine[s + 1] === bj) return;
    for (let j = bj * B; j < bj * B + B; j++) for (let i = bi * B; i < bi * B + B; i++) { const k = (j & m) * n + (i & m); source.survey(i * g, j * g, q); A[0][k] = q[0]; A[1][k] = q[1]; A[2][k] = q[2]; H[k] = q[3]; wet[k] = NaN; } mine[s] = bi; mine[s + 1] = bj; S.surveyed++;
  };
  // the cell a place lies in: how far along it (a, b), its corners (k0 to k3), and which way it is cut (tiles.js cells). Whatever is asked of one place in a row looks it up once
  let X = NaN, Z = NaN, ci = NEVER, cj = NEVER, a = 0, b = 0, k0 = 0, k1 = 0, k2 = 0, k3 = 0, cut = false;
  const own = (i, j) => { const bi = i >> 3, bj = j >> 3, p = (i & 7) === 7, r = (j & 7) === 7; survey(bi, bj); if (p) survey(bi + 1, bj); if (r) { survey(bi, bj + 1); if (p) survey(bi + 1, bj + 1); } };
  const at = (x, z) => { if (x === X && z === Z) return; X = x; Z = z; const u = x / g, v = z / g, i = Math.floor(u), j = Math.floor(v); a = u - i; b = v - j; if (i === ci && j === cj) return; ci = i; cj = j; own(i, j); cut = ((i + j) & 1) === 1; const i0 = i & m, i1 = (i + 1) & m, j0 = (j & m) * n, j1 = ((j + 1) & m) * n; k0 = j0 + i0; k1 = j0 + i1; k2 = j1 + i0; k3 = j1 + i1; };
  const on = (Y) => (cut ? (a + b <= 1 ? Y[k0] + (Y[k1] - Y[k0]) * a + (Y[k2] - Y[k0]) * b : Y[k3] + (Y[k2] - Y[k3]) * (1 - a) + (Y[k1] - Y[k3]) * (1 - b)) : b >= a ? Y[k0] + (Y[k2] - Y[k0]) * b + (Y[k3] - Y[k2]) * a : Y[k0] + (Y[k1] - Y[k0]) * a + (Y[k3] - Y[k1]) * b);
  const over = (Y) => (Y[k0] * (1 - a) + Y[k1] * a) * (1 - b) + (Y[k2] * (1 - a) + Y[k3] * a) * b, tilt = (Y, out) => { out[0] = ((Y[k1] - Y[k0]) * (1 - b) + (Y[k3] - Y[k2]) * b) / g; out[1] = ((Y[k2] - Y[k0]) * (1 - a) + (Y[k3] - Y[k1]) * a) / g; return out; };
  // how far a corner lies in a hollow (place.js lieOf): against the ground four metres off, and thirteen
  const peek = (x, z) => { const u = x / g, v = z / g, i = Math.floor(u), j = Math.floor(v), c = u - i, d = v - j; own(i, j); const i0 = i & m, i1 = (i + 1) & m, j0 = (j & m) * n, j1 = ((j + 1) & m) * n; return (H[j0 + i0] * (1 - c) + H[j0 + i1] * c) * (1 - d) + (H[j1 + i0] * (1 - c) + H[j1 + i1] * c) * d; };
  const hollow = (k, i, j) => { let w = wet[k]; if (w === w) return w; const x = i * g, z = j * g, lift = (r) => (peek(x + r, z) + peek(x - r, z) + peek(x, z + r) + peek(x, z - r)) / 4 - H[k]; w = wet[k] = lift(4) * 1.5 + lift(HOLLOW) * 0.32; return w; };
  const lie = { flat: false, half: 1e9, at: (x, z) => (at(x, z), on(H)), near: (x, z) => (at(x, z), on(H)), slope: (x, z, out) => (at(x, z), tilt(H, out)), damp(x, z) { at(x, z); const i = ci, j = cj; return (hollow(k0, i, j) * (1 - a) + hollow(k1, i + 1, j) * a) * (1 - b) + (hollow(k2, i, j + 1) * (1 - a) + hollow(k3, i + 1, j + 1) * a) * b; } };

  // ---- the ground as it is drawn
  const drawn = { flat: false, n: nG, size: nG * g, half: 0, at: (x, z) => (at(x, z), on(D)), near: lie.near, slope: (x, z, out) => (at(x, z), tilt(D, out)), damp: lie.damp }, corners = new Float32Array(nG * nG * 4), far = Math.min(nG / 2 - 1, Math.ceil((half - 6) / g)); let gi = NEVER, gj = NEVER, mx = NaN, mz = NaN;
  // (the coarser tile's surface at a corner of the finest: tiles.js between, told by where the corner lies in the whole land)
  const low = (i, j) => { const h = (p, r) => H[(r & m) * n + (p & m)], io = i & 1, jo = j & 1; if (!io) return jo ? (h(i, j - 1) + h(i, j + 1)) / 2 : h(i, j); if (!jo) return (h(i - 1, j) + h(i + 1, j)) / 2; return ((i - 1 >> 1) + (j - 1 >> 1)) & 1 ? (h(i - 1, j + 1) + h(i + 1, j - 1)) / 2 : (h(i - 1, j - 1) + h(i + 1, j + 1)) / 2; };
  function ground(x, z) {
    const i = Math.round(x / g), j = Math.round(z / g), M = quilt.middle; if (Math.abs(i - gi) < 4 && Math.abs(j - gj) < 4 && M.x === mx && M.y === mz) return false; gi = i; gj = j; mx = M.x; mz = M.y;
    for (let v = j - far - 1 >> 3; v <= j + far + 2 >> 3; v++) for (let u = i - far - 1 >> 3; u <= i + far + 2 >> 3; u++) survey(u, v);
    for (let v = j - far; v <= j + far + 1; v++) for (let u = i - far; u <= i + far + 1; u++) { const k = (v & m) * n + (u & m), t = clamp((Math.hypot(u * g - mx, v * g - mz) - slide.from) / (slide.to - slide.from), 0, 1); D[k] = t > 0 ? H[k] + (low(u, v) - H[k]) * t * t * (3 - 2 * t) : H[k]; }
    for (let v = j - far; v <= j + far; v++) for (let u = i - far; u <= i + far; u++) { const c = ((v & (nG - 1)) * nG + (u & (nG - 1))) * 4, i0 = u & m, i1 = (u + 1) & m, j0 = (v & m) * n, j1 = ((v + 1) & m) * n; corners[c] = D[j0 + i0]; corners[c + 1] = D[j0 + i1]; corners[c + 2] = D[j1 + i0]; corners[c + 3] = D[j1 + i1]; } return true;
  }

  // ---- what has come to stand there: by plots of eight metres, so that a point asks only its neighbours
  const held = new Map(), plots = new Map(), PLOT = 8, name = (i, j) => (i + 32768) * 65536 + j + 32768, touching = (s, f) => { const r = Math.hypot(s.hx, s.hz) + s.r + FAR + 0.1; for (let j = Math.floor((s.z - r) / PLOT); j <= Math.floor((s.z + r) / PLOT); j++) for (let i = Math.floor((s.x - r) / PLOT); i <= Math.floor((s.x + r) / PLOT); i++) f(name(i, j)); }; let pi = NEVER, pj = NEVER, by = null;
  const beside = (x, z) => { const i = Math.floor(x / PLOT), j = Math.floor(z / PLOT); if (i !== pi || j !== pj) { pi = i; pj = j; by = plots.get(name(i, j)) || null; } return by; };
  const put = (key, shapes) => { take(key); if (!shapes.length) return; held.set(key, shapes); pi = NEVER; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const s of shapes) { touching(s, (k) => { let l = plots.get(k); if (!l) plots.set(k, l = []); l.push(s); }); const r = Math.hypot(s.hx, s.hz) + s.r + 2; x0 = Math.min(x0, s.x - r); z0 = Math.min(z0, s.z - r); x1 = Math.max(x1, s.x + r); z1 = Math.max(z1, s.z + r); } S.held = held.size; R.stale(x0, z0, x1, z1); };
  const take = (key) => { const l = held.get(key); if (!l) return; held.delete(key); pi = NEVER; for (const s of l) touching(s, (k) => { const p = plots.get(k); p.splice(p.indexOf(s), 1); if (!p.length) plots.delete(k); }); S.held = held.size; };

  // ---- where grass grows: as in any land (place.js), and what this country's rules say of the place, which a map of what was done to it (groom.js) goes before
  const ID = Object.fromEntries(MIXTURE_IDS.map((id, i) => [id, i])), rule = { mix: null, thick: 1, tall: 1 };
  const placeOf = (p) => {
    const groom = p.groom && !p.groom.empty ? p.groom : null; let lx = NaN, lz = NaN;
    const rules = { empty: false, at(x, z, tall, out) { if (groom) groom.at(x, z, tall, out); else { out.tall = tall; out.thick = 1; out.wx = out.wz = 0; out.mix = -1; } if (x !== lx || z !== lz) { lx = x; lz = z; at(x, z); q[0] = over(A[0]); q[1] = over(A[1]); q[2] = over(A[2]); q[3] = on(H); source.sward(q, x, z, rule); } if (out.mix < 0 && rule.mix) out.mix = ID[rule.mix]; out.tall *= rule.tall; out.thick *= rule.thick; return out; } };
    const P = createPlace({ ...p, lie, groom: rules }), plain = P.at;
    P.at = (x, z, out) => {
      plain(x, z, out); const l = beside(x, z); if (!l) return out; let room = out.room, cap = 99, dim = 0; for (const s of l) { const d = from(s, x, z); if (s.clear > 0.35) { const e = s.soft || 0.25; if (d < e) { cap = Math.min(cap, (s.clear - 0.05) / 1.75); dim = Math.max(dim, 0.7 * sm(e, -e, d)); } } else if (d < room) room = d; }
      if (dim > out.shade) { out.shade = dim; out.thick *= 1 - 0.45 * dim; out.tall *= 1 - 0.3 * dim; } out.tall = Math.min(out.tall, cap); if (room < out.room) { out.room = room; if (room < -0.5) out.tall = out.thick = 0; else if (room < 1.4) out.tall *= 0.62 + 0.38 * sm(0.1, 1.4, room); } return out;
    };
    return P;
  };

  // ---- the maps: the near ones are field.js' own; the wide ones are here
  let F = null, place = null, table = null, seed = 1; const laid = new Int32Array(nW * nW * 2).fill(NEVER), old = new Uint8Array(nW * nW), order = [], col = [0, 0, 0, 0], p = { tall: 0, thick: 0, room: 0, shade: 0, moist: 0, wx: 0, wz: 0, mix: 0 }; for (let j = -nW / 2; j < nW / 2; j++) for (let i = -nW / 2; i < nW / 2; i++) order.push([i, j, Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)), Math.hypot(i + 0.5, j + 0.5)]); order.sort((u, v) => u[2] - v[2] || u[3] - v[3]);
  const seat = (ti, tj) => (tj & (nW - 1)) * nW + (ti & (nW - 1)), byte = (v) => Math.round(clamp(v, 0, 1) * 255), turn = (v) => Math.round(128 + clamp(v, -1, 1) * 127), KEEP = Math.SQRT1_2 - MARGIN;      // (a point stands for a metre: what stands within it is not missed)
  const E1 = TILE + 2, th = new Float32Array(E1 * E1), ta = new Float32Array(E1 * E1), ys = new Float32Array(E1 * E1);      // (a square and a point more to each side: what lies between two points belongs to both)
  function lay(ti, tj) {
    const s = seat(ti, tj), t = F.tiles; let thick = 0, tall = 0, lo = 1e9, hi = -1e9;
    for (let j = -1; j <= TILE; j++) for (let i = -1; i <= TILE; i++) {
      const x = ti * TILE + i + 0.5, z = tj * TILE + j + 0.5, k = (((tj * TILE + j + half) & (W - 1)) * W + ((ti * TILE + i + half) & (W - 1))) * 4; place.at(x, z, p); at(x, z); const y = on(H), e = (j + 1) * E1 + i + 1; th[e] = p.room - KEEP > 0 ? p.thick : 0; ta[e] = p.tall; ys[e] = y; if (i < 0 || j < 0 || i >= TILE || j >= TILE) continue; p.room -= KEEP; if (p.thick > thick) thick = p.thick; if (p.tall > tall) tall = p.tall; if (y < lo) lo = y; if (y > hi) hi = y;
      const A1 = F.widePlace, G1 = F.wideGroom, C1 = F.wideSeen; A1[k] = Math.round(Math.sqrt(clamp(p.tall / HIGH, 0, 1)) * 255); A1[k + 1] = byte(p.thick / THICK); A1[k + 2] = byte((p.room + 0.5) / 2); A1[k + 3] = byte(p.shade); G1[k] = turn(p.wx); G1[k + 1] = turn(p.wz); G1[k + 2] = p.mix; G1[k + 3] = turn(p.moist);
      seen(table, MIXTURE_IDS[p.mix], p, col, whichAt(x, z, seed)); for (let c = 0; c < 3; c++) C1[k + c] = Math.round(Math.sqrt(clamp(col[c], 0, 1)) * 255); C1[k + 3] = Math.round(col[3] * 255);
    }
    finer(ti, tj); t.thick[s] = thick; t.tall[s] = tall; t.lo[s] = lo - 0.7; t.hi[s] = hi + 0.7; laid[s * 2] = ti; laid[s * 2 + 1] = tj; old[s] = 0; F.laid += TILE * TILE; S.laid++; F.dirty.wide = true;
  }
  // the same for its quarters, their quarters and so on, down to a metre (list.js): half of what lies round whoever drives is road, and no blade is to be asked after there
  function finer(ti, tj) {
    const L = F.tiles.finer, a0 = ti & (nW - 1), b0 = tj & (nW - 1); { const e = L[4]; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { let g1 = 0, h1 = 0, l = 1e9, u = -1e9; for (let v = 0; v < 3; v++) for (let w = 0; w < 3; w++) { const c = (j + v) * E1 + i + w; if (th[c] > g1) g1 = th[c]; if (ta[c] > h1) h1 = ta[c]; if (ys[c] < l) l = ys[c]; if (ys[c] > u) u = ys[c]; } const k = (b0 * TILE + j) * e.n + a0 * TILE + i; e.thick[k] = g1; e.tall[k] = h1; e.lo[k] = l - 0.3; e.hi[k] = u + 0.3; } }
    for (let d = 3; d >= 1; d--) { const f = L[d + 1], c = L[d], w = 1 << d; for (let j = b0 * w; j < (b0 + 1) * w; j++) for (let i = a0 * w; i < (a0 + 1) * w; i++) { const k = j * c.n + i, r = 2 * j * f.n + 2 * i, v = r + f.n; c.thick[k] = Math.max(f.thick[r], f.thick[r + 1], f.thick[v], f.thick[v + 1]); c.tall[k] = Math.max(f.tall[r], f.tall[r + 1], f.tall[v], f.tall[v + 1]); c.lo[k] = Math.min(f.lo[r], f.lo[r + 1], f.lo[v], f.lo[v + 1]); c.hi[k] = Math.max(f.hi[r], f.hi[r + 1], f.hi[v], f.hi[v + 1]); } }
  }
  const field = (f) => {
    table = f.table; place = f.place; seed = f.seed || 1; F = createField({ ...f, place: { lie: { flat: true, half: TILE, n: 1, near: () => 0 }, at: (x, z, out) => place.at(x, z, out) }, wide: 8 }); const count = nW * nW, near = F.sample, nearMix = F.mixAt;
    Object.assign(F, { W, half, cell: 1, widePlace: new Uint8Array(W * W * 4), wideGroom: new Uint8Array(W * W * 4), wideSeen: new Uint8Array(W * W * 4), tiles: { n: nW, of: 0, at: (ti, tj) => { const s = seat(ti, tj); return laid[s * 2] === ti && laid[s * 2 + 1] === tj ? s : -1; }, thick: new Float32Array(count), tall: new Float32Array(count), lo: new Float32Array(count), hi: new Float32Array(count), finer: [null, 1, 2, 3, 4].map((d) => { if (!d) return null; const e = nW << d; return { n: e, thick: new Float32Array(e * e), tall: new Float32Array(e * e), lo: new Float32Array(e * e), hi: new Float32Array(e * e) }; }) } });
    F.of = (P, t) => { place = P; table = t; }; F.wide = (x0 = -1e9, z0 = -1e9, x1 = 1e9, z1 = 1e9) => { for (let s = 0; s < count; s++) if (laid[s * 2] !== NEVER) { const x = laid[s * 2] * TILE, z = laid[s * 2 + 1] * TILE; if (x < x1 + 1 && x + TILE > x0 - 1 && z < z1 + 1 && z + TILE > z0 - 1) old[s] = 1; } next = 0; };
    // between four points of the wide maps, as the shader's sampler reads them (field.js four, whose bytes these are)
    const four = (x, z, out) => { const u = x + half - 0.5, v = z + half - 0.5, i = Math.floor(u), j = Math.floor(v), c = u - i, d = v - j, P1 = F.widePlace, G1 = F.wideGroom, e = W - 1, y = (r, s) => ((s & e) * W + (r & e)) * 4, w = [(1 - c) * (1 - d), c * (1 - d), (1 - c) * d, c * d], K = [y(i, j), y(i + 1, j), y(i, j + 1), y(i + 1, j + 1)], h = (M, o1) => (M[K[0] + o1] * w[0] + M[K[1] + o1] * w[1] + M[K[2] + o1] * w[2] + M[K[3] + o1] * w[3]) / 255, l = h(P1, 0); out.tall = l * l * HIGH; out.thick = h(P1, 1) * THICK; out.room = h(P1, 2) * 2 - 0.5; out.shade = h(P1, 3); const s = (v1) => (v1 - 128 / 255) * 255 / 127; out.wx = s(h(G1, 0)); out.wz = s(h(G1, 1)); out.moist = s(h(G1, 3)); return out; };
    F.sample = (x, z, out) => (F.isNear(x, z) ? near(x, z, out) : four(x, z, out)); F.mixAt = (x, z) => (F.isNear(x, z) ? nearMix(x, z) : F.wideGroom[(((Math.floor(z) + half) & (W - 1)) * W + ((Math.floor(x) + half) & (W - 1))) * 4 + 2]); laid.fill(NEVER); next = 0; return F;
  };

  // ---- going along. The nearest square that is missing, or old, first; what its points will ask of the survey is surveyed before it, a block at a time, so that no one step is long
  let ti = NEVER, tj = NEVER, next = 0; const CLOSE = Math.min(48, reach);
  function step(x, z, ms = 1) {
    const i = Math.round(x / TILE), j = Math.round(z / TILE); if (i !== ti || j !== tj) { ti = i; tj = j; next = 0; } R.x = x; R.z = z; const t0 = performance.now(); let some = false;
    while (next < order.length) {
      const r = order[next], u = ti + r[0], v = tj + r[1], s = seat(u, v); if (laid[s * 2] === u && laid[s * 2 + 1] === v && !old[s]) { next++; continue; } const close = laid[s * 2] !== u || laid[s * 2 + 1] !== v ? Math.max(u * TILE - x, 0, x - (u + 1) * TILE, v * TILE - z, z - (v + 1) * TILE) < CLOSE : false; if (some && !close && performance.now() - t0 >= ms) break; some = true;
      let whole = true; for (let bj = Math.floor((v * TILE - HOLLOW - g) / g) >> 3; whole && bj <= Math.ceil(((v + 1) * TILE + HOLLOW + g) / g) >> 3; bj++) for (let bi = Math.floor((u * TILE - HOLLOW - g) / g) >> 3; bi <= Math.ceil(((u + 1) * TILE + HOLLOW + g) / g) >> 3; bi++) if (!has(bi, bj)) { survey(bi, bj); whole = false; break; } if (!whole) continue;
      lay(u, v); next++;
    }
    R.clear = next >= order.length ? half - TILE : Math.max(0, (order[next][2] - 0.5) * TILE - TILE / 2); return next < order.length;
  }

  // ---- the meadow's colour at the corners of the tiles, and how much of the ground it hides there: what is seen of it where no map reaches
  const colour = ({ table: t, mix, much = 1, tall = 1, seed: s0 = 1 }) => { const sd = s0 * 7 + 3, u = [0, 0, 0, 0], r = { mix: null, thick: 1, tall: 1 }, out = [0, 0, 0, 0], e = { moist: 0, tall: 0, thick: 0, shade: 0, room: 1.5 }; return (x, z, h, ny) => {
    const c = T.colour(x, z, h, ny), up = h - (T.water ?? -1e9); if (up < 0.05) return [...c, 0]; source.survey(x, z, u, h); source.sward(u, x, z, r); const id = up < 0.45 ? 'marsh' : r.mix || mix || 'meadow', M = MIXTURES[id]; if (!M.tall) return [...c, 0];
    e.moist = clamp((lump(x, z, 13, sd + 2) - 0.5) * 0.9 * M.clump + (lump(x, z, 4.6, sd + 3) - 0.5) * 0.5 * M.clump - sm(0.97, 0.84, ny) * 0.45, -1, 1); e.thick = clamp(t.thick[id] * much * r.thick * sm(0.72, 0.85, ny) * sm(0.02, 0.14, up), 0, 1.6); e.tall = t.tall[id] * tall * r.tall * (1 + 0.4 * e.moist * Math.min(1, M.clump * 1.6)); seen(t, id, e, out, whichAt(x, z, s0)); const w = out[3]; for (let k = 0; k < 3; k++) c[k] += (enc(out[k]) - c[k]) * w; return [c[0], c[1], c[2], w]; }; };

  const R = { source, stats: S,
    // the land itself has changed there: what was known of it is asked again
    again(x0, z0, x1, z1) { const a = Math.floor(x0 / g / B) - 1, b = Math.floor(x1 / g / B) + 1, c = Math.floor(z0 / g / B) - 1, d = Math.floor(z1 / g / B) + 1; for (let k = 0; k < mine.length; k += 2) if (mine[k] !== NEVER && mine[k] >= a && mine[k] <= b && mine[k + 1] >= c && mine[k + 1] <= d) mine[k] = mine[k + 1] = NEVER; X = NaN; ci = cj = NEVER; mx = NaN; R.stale(Math.max(x0, R.x - W), Math.max(z0, R.z - W), Math.min(x1, R.x + W), Math.min(z1, R.z + W)); },
    over(q1) { quilt = q1; mx = NaN; }, drawn, lie, corners, ground, step, put, take, place: placeOf, field, colour, clear: 0, x: 0, z: 0, W, room: half - TILE - 4, reach, held, stale: (x0, z0, x1, z1) => { if (!F || x0 > R.x + half + TILE || x1 < R.x - half - TILE || z0 > R.z + half + TILE || z1 < R.z - half - TILE) return; F.wide(x0, z0, x1, z1); F.stale(x0, z0, x1, z1); } };
  return R;
}
