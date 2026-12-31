// Raises a building from its rules (grammar.js): derives it once, then cuts its pieces (parts.js) at whichever level is asked for, works out how
// much of the sky each corner sees, and lays the years on it. No drawing and no physics here: a mesh is arrays, a collider is a list in the
// house form (../physics.js), so the same building is walked in a test with no screen and seen in the studio.
//
//   const B = raise(rules, { seed: 3, width: 5.46, ... }, site);
//   B.parts  B.marks  B.problems  B.size [w, h, d]  B.lot        what it is made of, where its doors and lamps are, how big it is
//   B.collider                                                     { type: 'multi', parts: [...] }: boxes and a few hulls
//   B.level(0..2, fine)                                            -> a mesh (solid.js), kept until B is let go of
import { rng, vnoise, clamp } from '../math.js';
import { derive, NOWHERE } from './grammar.js';
import { Solid, point } from './solid.js';
import { shape } from './shapes.js';
import { PARTS } from './parts.js';

const r3 = (v) => Math.round(v * 1000) / 1000, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const kept = new Map(), KEEP = 48;

// what the ground does under it, in a few numbers: two buildings on ground that lies the same are the same building
const lie = (site, w, d) => { if (!site || site === NOWHERE) return ''; const out = []; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) out.push(Math.round(site.heightAt((i / 6 - 0.5) * (w + 4), (j / 6 - 0.5) * (d + 4)) * 50)); return out.every((v) => v === 0) && site.water == null && !site.neighbours?.length ? '' : JSON.stringify([out, site.water == null ? null : r3(site.water), (site.neighbours || []).map((n) => [n.x0, n.x1, n.z0, n.z1, n.h].map((v) => Math.round(v * 10))), site.street]); };

export function raise(doc, params = {}, site = NOWHERE, key = doc.id || doc.name) {
  const w0 = +params.width || 6, d0 = +params.depth || 6, k = `${key}|${JSON.stringify(params)}|${lie(site, w0, d0)}`, had = kept.get(k); if (had) { kept.delete(k); kept.set(k, had); return had; }
  const D = derive(doc, params, site, PARTS); if (params.only) for (const l of ['parts', 'solids', 'marks']) D[l] = D[l].filter((p) => (p.group || 'Rest') === params.only);      // (one piece of a house that was taken apart: work.js)
  const B = whole(D, doc, params, site, k); kept.set(k, B); if (kept.size > KEEP) kept.delete(kept.keys().next().value); return B;
}
// one part by itself, raised as if it were a building (kinds.js)
raise.lone = (part, key) => whole({ parts: [part], solids: [], marks: [], problems: [], vars: {}, lot: part.s, steps: 1 }, null, { wear: 0.2, seed: 0 }, NOWHERE, key);
function whole(D, doc, params, site, k) {
  const B = { doc, params, parts: D.parts, marks: D.marks, problems: D.problems, vars: D.vars, lot: D.lot, flip: D.flip, steps: D.steps, key: k, meshes: new Map() }; let grid = null;
  const heightAt = site.heightAt || (() => 0);
  // B.level cuts a level at once. B.work does the same in small steps: asked a few times a frame, it answers true when the level is there. So
  // nothing stumbles when somebody walks up to a house and its pegs and tiles are wanted.
  const idOf = (n, fine) => n + (n < 2 && fine <= 0.7 ? 'l' : ''), going = new Map();
  function* making(n, fine) { const m = yield* cutting(B.parts, n, fine, (params.seed | 0) * 0.37); if (n === 3) return m; if (!grid) { const g = n === 1 ? m : cutPieces(B.parts, 1, 0.5, 0); yield; grid = airOf(g, heightAt); yield; } yield* shading(m, grid); yield* ageing(m, params.wear ?? 0.3, heightAt, B.marks, params.seed | 0); return m; }
  B.has = (n, fine = 1) => B.meshes.has(idOf(n, fine));
  B.work = (n, fine = 1) => { const id = idOf(n, fine); if (B.meshes.has(id)) return true; let g = going.get(id); if (!g) going.set(id, g = making(n, fine)); const r = g.next(); if (!r.done) return false; going.delete(id); B.meshes.set(id, r.value); return true; };
  B.level = (n, fine = 1) => { while (!B.work(n, fine)); return B.meshes.get(idOf(n, fine)); };
  B.release = (n, fine = 1) => B.meshes.delete(idOf(n, fine));      // (once it is on the graphics card nobody needs it here)
  // how far it reaches, by its scopes (a roof says for itself)
  { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const take = (p) => { for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; } }; for (const p of B.parts) { for (let c = 0; c < 8; c++) take(point(p.m, c & 1 ? p.s[0] : 0, c & 2 ? p.s[1] : 0, c & 4 ? p.s[2] : 0)); if (p.part === 'roof') for (const s of PARTS.roof.solid(...p.s, p.a)) for (let i = 0; i < s.hull.length; i += 3) take(point(p.m, s.hull[i], s.hull[i + 1], s.hull[i + 2])); } if (lo[0] > hi[0]) { lo = [-0.5, 0, -0.5]; hi = [0.5, 1, 0.5]; } B.lo = lo; B.hi = hi; B.size = [r3(2 * Math.max(hi[0], -lo[0])), r3(Math.max(0.1, hi[1])), r3(2 * Math.max(hi[2], -lo[2]))]; }
  B.collider = colliderOf(D); return B;
}
export const forget = () => kept.clear();

// (level 3: what a close building throws its shadow with: level 1, but for what lies on its roofs, so that no tile stands in the shadow of a plainer one)
export const cutPieces = (parts, level, fine = 1, salt = 0) => whole1(cutting(parts, level, fine, salt));
const whole1 = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
function* cutting(parts, level, fine, salt) {
  const S = new Solid({ level: level === 3 ? 1 : level, fine, salt }); S.bare = level === 3; if (level === 3) level = 1; for (const p of parts) { const P = PARTS[p.part]; if (!P || level > (P.upto ?? 2)) continue; const v = p.v; if (v !== undefined && level > v) continue; S.in(p.m, () => P.make(S, p.s[0], p.s[1], p.s[2], p.a, rng(p.sd), p.o)); yield; } return S.done();
}

// ------------------------------------------------------------------------------------------------ what it is to bump into
function colliderOf(D) {
  const parts = [], corners = (m, s) => { const o = []; for (let c = 0; c < 8; c++) o.push(...point(m, c & 1 ? s[0] : 0, c & 2 ? s[1] : 0, c & 4 ? s[2] : 0)); return o; }, square = (m) => [0, 3, 6].every((i) => [0, 1, 2].filter((k) => Math.abs(m[i + k]) > 0.9999).length === 1);
  const add = (how, m, s, hull) => {
    if (hull) { const h = []; for (let i = 0; i < hull.length; i += 3) h.push(...point(m, hull[i], hull[i + 1], hull[i + 2])); parts.push({ type: 'hulls', hulls: [h.map(r3)], volumes: [1] }); return; } if (Math.min(...s) < 0.002) s = s.map((v) => Math.max(v, 0.02));
    const [kind, ax] = how.split(' '); if (kind === 'ramp') { const [w, h, d] = s, P = ax === '-z' ? [[0, 0, 0], [w, 0, 0], [0, 0, d], [w, 0, d], [0, h, d], [w, h, d]] : ax === 'x' ? [[0, 0, 0], [0, 0, d], [w, 0, 0], [w, 0, d], [w, h, 0], [w, h, d]] : ax === '-x' ? [[0, 0, 0], [0, 0, d], [w, 0, 0], [w, 0, d], [0, h, 0], [0, h, d]] : [[0, 0, 0], [w, 0, 0], [0, 0, d], [w, 0, d], [0, h, 0], [w, h, 0]], h2 = P.flatMap((p) => point(m, ...p)); parts.push({ type: 'hulls', hulls: [h2.map(r3)], volumes: [1] }); return; }
    if (kind === 'round') { const c = point(m, s[0] / 2, s[1] / 2, s[2] / 2); parts.push({ type: 'cylinder', axis: 'y', halfHeight: r3(s[1] / 2), radius: r3(Math.min(s[0], s[2]) / 2), center: c.map(r3) }); return; }
    if (square(m)) { const c = point(m, s[0] / 2, s[1] / 2, s[2] / 2), e = [0, 1, 2].map((i) => Math.abs(m[i] * s[0]) + Math.abs(m[3 + i] * s[1]) + Math.abs(m[6 + i] * s[2])); parts.push({ type: 'box', half: e.map((v) => r3(v / 2)), center: c.map(r3) }); } else parts.push({ type: 'hulls', hulls: [corners(m, s).map(r3)], volumes: [1] });
  };
  for (const s of D.solids) add(s.how, s.m, s.s); for (const p of D.parts) { const f = PARTS[p.part]?.solid; if (!f || p.a.solid === false) continue; for (const s of f(p.s[0], p.s[1], p.s[2], p.a)) { if (s.hull) add('hull', p.m, null, s.hull); else add(s.how, s.at ? [...p.m.slice(0, 9), ...point(p.m, ...s.at)] : p.m, s.s || p.s); } }
  return parts.length ? { type: 'multi', parts } : { type: 'box', half: [0.05, 0.05, 0.05], center: [0, 0.05, 0] };
}

// ------------------------------------------------------------------------------------------------ how much of the sky each corner sees
// The building is put into a coarse net of cells, full or empty, and the net into coarser ones (a cell counts as full as a plane through it would
// make it). From each corner five feelers go out, each asking coarser cells the further it has gone: a cone of sky told in twenty questions (the
// idea is Crassin's voxel cone tracing, 2011, in its smallest form). It is the shade under eaves and in corners, on every device alike.
export function airOf(m, heightAt = () => 0) {
  const P = m.position, I = m.index; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < lo[k]) lo[k] = P[i + k]; if (P[i + k] > hi[k]) hi[k] = P[i + k]; }
  if (!P.length) { lo = [0, 0, 0]; hi = [1, 1, 1]; } const cell = Math.max(0.11, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 76), pad = 2, o = lo.map((v) => v - pad * cell), n = [0, 1, 2].map((k) => (Math.ceil((hi[k] - lo[k]) / cell) + 2 * pad + 7) & ~7), L = [{ n, cell, a: new Uint8Array(n[0] * n[1] * n[2]) }], A = L[0].a, put = (x, y, z) => { const i = ((x - o[0]) / cell) | 0, j = ((y - o[1]) / cell) | 0, k = ((z - o[2]) / cell) | 0; if (i >= 0 && j >= 0 && k >= 0 && i < n[0] && j < n[1] && k < n[2]) A[i + n[0] * (j + n[1] * k)] = 255; };
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], s = Math.min(200, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / (cell * 0.8))); for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s; put(P[a] + ux * u + vx * v, P[a + 1] + uy * u + vy * v, P[a + 2] + uz * u + vz * v); } }
  for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) { const g = heightAt(o[0] + (i + 0.5) * cell, o[2] + (k + 0.5) * cell); for (let j = 0; j < n[1] && o[1] + (j + 0.6) * cell < g; j++) A[i + n[0] * (j + n[1] * k)] = 255; }
  for (let l = 1; l < 4; l++) { const q = L[l - 1], m2 = q.n.map((v) => Math.max(1, v >> 1)), a = new Uint8Array(m2[0] * m2[1] * m2[2]); for (let k = 0; k < m2[2]; k++) for (let j = 0; j < m2[1]; j++) for (let i = 0; i < m2[0]; i++) { let s = 0; const at = 2 * i + q.n[0] * (2 * j + q.n[1] * 2 * k), dy = q.n[0], dz = q.n[0] * q.n[1]; s = q.a[at] + q.a[at + 1] + q.a[at + dy] + q.a[at + dy + 1] + q.a[at + dz] + q.a[at + dz + 1] + q.a[at + dz + dy] + q.a[at + dz + dy + 1]; a[i + m2[0] * (j + m2[1] * k)] = Math.min(255, s / 8 * 1.85); } L.push({ n: m2, cell: q.cell * 2, a }); }
  return { o, L, cell, heightAt };
}
const REACH = [1.6, 3.1, 6.2, 12.4];
export function airAt(G, x, y, z, nx, ny, nz) {
  let tx, ty, tz; if (Math.abs(ny) < 0.8) { const l = Math.hypot(nx, nz) || 1; tx = -nz / l; ty = 0; tz = nx / l; } else { tx = 1; ty = 0; tz = 0; const d = nx; tx -= nx * d; ty -= ny * d; tz -= nz * d; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; } const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let sum = 0;
  for (let f = 0; f < 5; f++) { let dx = nx, dy = ny, dz = nz; if (f) { const a = f & 1 ? (f === 1 ? 0.92 : -0.92) : 0, b = f & 1 ? 0 : f === 2 ? 0.92 : -0.92; dx = (nx + tx * a + bx * b) * 0.736; dy = (ny + ty * a + by * b) * 0.736; dz = (nz + tz * a + bz * b) * 0.736; } let open = 1; for (let l = 0; l < 4; l++) { const r = REACH[l] * G.cell, q = G.L[l], i = Math.floor((x + dx * r - G.o[0]) / q.cell), j = Math.floor((y + dy * r - G.o[1]) / q.cell), k = Math.floor((z + dz * r - G.o[2]) / q.cell); if (j < 0) { open = 0; break; } if (i < 0 || k < 0 || i >= q.n[0] || j >= q.n[1] || k >= q.n[2]) { if (l > 1 && y + dy * r < 0) open *= 0.3; continue; } open *= 1 - q.a[i + q.n[0] * (j + q.n[1] * k)] / 255; if (open < 0.02) break; } sum += open * (f ? 0.17 : 0.32); }
  return 0.1 + 0.9 * sum;
}
export const shadeMesh = (m, G) => whole1(shading(m, G));
function* shading(m, G) {
  const P = m.position, N = m.normal, out = m.shade = new Float32Array(m.n); for (let i = 0; i < m.n; i++) { if (i % 1500 === 1499) yield; const k = i * 3; out[i] = airAt(G, P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2]); if (m.aux[k] === 8) out[i] = 0.6 + 0.4 * out[i]; }      // (paper lets the light of the other side through: it is never as dark as a board there)
  for (const M of m.many.values()) { const c = M.sd.length, s = M.shade = new Float32Array(c); for (let i = 0; i < c; i++) { if (i % 800 === 799) yield; const w = i * 12, y = [M.m[w + 3], M.m[w + 4], M.m[w + 5]], z = [M.m[w + 6], M.m[w + 7], M.m[w + 8]], ly = Math.hypot(...y) || 1, lz = Math.hypot(...z) || 1, f = M.face === 'z', d = f ? z.map((v) => v / lz) : y.map((v) => v / ly); s[i] = airAt(G, M.m[w + 9] + d[0] * 0.03, M.m[w + 10] + d[1] * 0.03, M.m[w + 11] + d[2] * 0.03, d[0], d[1], d[2]); } } return m;
}

// ------------------------------------------------------------------------------------------------ the years
// Wood that sees the sky goes silver, what stands near the ground is splashed and stained, moss takes the shaded side of stone and roofs, paint
// pales, and where hands go (the marks called "touch") timber is dark and smooth.
export const weather = (m, wear, heightAt, marks, seed) => whole1(ageing(m, wear, heightAt, marks, seed));
function* ageing(m, wear, heightAt, marks = [], seed = 0) {
  if (!(wear > 0)) return m; const P = m.position, N = m.normal, C = m.color, A = m.aux, H = m.shade, hands = marks.filter((k) => k.mark === 'touch').map((k) => point(k.m, k.s[0] / 2, k.s[1] / 2, k.s[2] / 2));
  const one = (st, x, y, z, ny, nz, ao, c) => {
    const g = y - heightAt(x, z), n = vnoise(x * 1.1 + seed, z * 1.1 + y * 0.9), low = sm(0.75, 0.0, g + (n - 0.5) * 0.35), lum = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    const mix = (r, gr, b, k) => { c[0] += (r - c[0]) * k; c[1] += (gr - c[1]) * k; c[2] += (b - c[2]) * k; };
    if (st === 1) { const sky = sm(0.35, 0.95, ao) * (0.45 + 0.55 * Math.max(0, ny)); mix(lum * 1.2 + 0.03, lum * 1.16 + 0.03, lum * 1.1 + 0.035, wear * 0.62 * sky * (0.6 + 0.7 * n)); mix(0.2, 0.19, 0.14, wear * 0.4 * low); for (const h of hands) { const d = Math.hypot(x - h[0], (y - h[1]) * 0.8, z - h[2]); if (d < 0.5) mix(c[0] * 0.55, c[1] * 0.5, c[2] * 0.45, wear * 0.7 * sm(0.5, 0.1, d)); } }
    else if (st === 3) { mix(0.42, 0.36, 0.27, wear * 0.55 * low * low); mix(c[0] * 0.8, c[1] * 0.79, c[2] * 0.75, wear * 0.5 * sm(0.45, 0.8, vnoise(x * 2.3 + z * 2.3 + seed * 3, y * 0.45))); }
    else if (st === 4 || st === 18 || st === 5) { const k = wear * sm(0.42, 0.8, vnoise(x * 0.75 + seed * 2, z * 0.75 + 9)) * Math.max(0, ny) * (nz < 0.2 ? 0.75 : 0.38); mix(0.30, 0.34, 0.17, k); if (st === 5) mix(lum * 0.86, lum * 0.82, lum * 0.72, wear * 0.55); }
    else if (st === 6) { mix(0.30, 0.34, 0.18, wear * (0.5 * Math.max(0, ny) * sm(0.4, 0.8, n) + 0.4 * low * sm(0.35, 0.7, n))); }
    else if (st === 7) { mix(c[0] * 0.62, c[1] * 0.62, c[2] * 0.62, wear * 0.45 * (low + sm(0.55, 0.85, vnoise(x * 0.9 + z * 0.9, y * 0.6 + seed)))); }
    else if (st === 13) mix(lum * 1.15 + 0.06, lum * 1.05 + 0.05, lum + 0.05, wear * 0.3 * (0.4 + 0.6 * n) * sm(0.3, 0.9, ao)); else if (st === 2) mix(0.24, 0.23, 0.22, wear * 0.35 * n); else if (st === 10) mix(lum * 1.05 + 0.03, lum + 0.03, lum * 0.94 + 0.03, wear * 0.35);
  }, c = [0, 0, 0];
  for (let i = 0; i < m.n; i++) { if (i % 3000 === 2999) yield; const k = i * 3; c[0] = C[k]; c[1] = C[k + 1]; c[2] = C[k + 2]; one(A[k], P[k], P[k + 1], P[k + 2], N[k + 1], N[k + 2], H[i], c); C[k] = c[0]; C[k + 1] = c[1]; C[k + 2] = c[2]; }
  for (const [name, M] of m.many) { const st = shape(name, 1).stuff; for (let i = 0; i < M.sd.length; i++) { if (i % 1500 === 1499) yield; const k = i * 3, w = i * 12, l = Math.hypot(M.m[w + 3], M.m[w + 4], M.m[w + 5]) || 1; c[0] = M.c[k]; c[1] = M.c[k + 1]; c[2] = M.c[k + 2]; one(st, M.m[w + 9], M.m[w + 10], M.m[w + 11], M.m[w + 4] / l, M.m[w + 5] / l, M.shade[i], c); M.c[k] = c[0]; M.c[k + 1] = c[1]; M.c[k + 2] = c[2]; } }
  return m;
}
