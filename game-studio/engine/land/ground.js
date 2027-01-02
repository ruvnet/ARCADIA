// Carved ground as it is drawn (land/erosion.js carves it): one mesh for the ground and the country beyond it, a picture of its skin
// (which way it faces and where it is ridge or bed, finer than the mesh), and what it is made of at each point: turf where it is
// gentle, rock where it is steep, rubble and dark wet earth down the gullies, bare and pale along the ridges, a shore where it meets
// water. A place is told apart by how steep it is, how high, and how far up a ridge or down in a bed it lies.
//
//   const G = carvedGround(E, T, { color, kind, snow });     // color(x, z, h, ny, bare) -> [r, g, b] as the eye sees it: the turf's own colour here
//   G.mesh   G.paint(x, z, h, ny, ridge) -> [r, g, b] in linear light, the whole colour of a place (for a picture seen from far off)
//   G.light(dir)   each frame: where the sun has moved the land's own shadow is worked out again       G.dispose()
//   G.show.erosion = false   the picture without one of its parts (PARTS below); the land is the same. Where the engine has switches (E.tech), they are followed
import { THREE, TSL } from '../render/lib.js';
import { toLinear } from '../render/geometry.js';
import { clamp } from '../math.js';
import { createMaps, picture, shared } from './maps.js';
import { KEY_SHADOW_ONLY } from '../render/sky.js';
import { atOnce } from '../steps.js';
import { SNOW, lying, thaw, crusted, glitter } from '../render/snow.js';
const { Fn, float, vec2, vec3, vec4, uniform, attribute, texture, mix, smoothstep, abs, max, dot, sqrt, exp, sign, cross, normalize, step, positionWorld, positionView, positionLocal, cameraPosition, cameraViewMatrix,
  cameraWorldMatrix, normalWorldGeometry, transformNormalToView } = TSL;

// What the picture of carved ground is made of, each by its name:
//   erosion    gullies finer than the mesh, and beds and ridges each of their own stuff      relief  stones, turf and cracks, close by (not on a phone)
//   hillshade  the shadow of the hills themselves, further than the sun's shadow maps reach, on the land and on what stands on it
export const PARTS = ['erosion', 'relief', 'hillshade'];
const lin = (c) => c.map(toLinear), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// what each kind of ground is made of, as the eye sees it (the turf's own colour comes from the world: scene.js GROUND)
//   lush: down in the beds; dry: up on the ridges; heath: patches between; rock, dark and pale: stone, in its beds and on its edges; rubble: scree; shore; turf: how much of the ground's own colour is kept
const KINDS = {
  meadow: { lush: [0.24, 0.31, 0.12], dry: [0.50, 0.45, 0.27], heath: [0.36, 0.28, 0.19], rock: [0.43, 0.42, 0.405], dark: [0.24, 0.24, 0.245], pale: [0.60, 0.585, 0.555], rubble: [0.46, 0.45, 0.425], shore: [0.70, 0.635, 0.50], layers: 0.55 },
  sand: { lush: [0.72, 0.56, 0.37], dry: [0.84, 0.70, 0.49], heath: [0.70, 0.52, 0.34], rock: [0.62, 0.42, 0.28], dark: [0.42, 0.26, 0.175], pale: [0.79, 0.61, 0.43], rubble: [0.66, 0.49, 0.33], shore: [0.80, 0.71, 0.53], layers: 1 },
  snow: { lush: [0.90, 0.93, 0.97], dry: [0.86, 0.88, 0.91], heath: [0.84, 0.87, 0.92], rock: [0.36, 0.365, 0.38], dark: [0.20, 0.21, 0.23], pale: [0.50, 0.505, 0.52], rubble: [0.60, 0.62, 0.66], shore: [0.58, 0.60, 0.64], layers: 0.4 },
  concrete: { lush: [0.42, 0.42, 0.39], dry: [0.62, 0.61, 0.58], heath: [0.50, 0.49, 0.47], rock: [0.48, 0.475, 0.465], dark: [0.29, 0.29, 0.29], pale: [0.64, 0.635, 0.62], rubble: [0.53, 0.52, 0.50], shore: [0.58, 0.56, 0.52], layers: 0.5 },
};

// How much of the sky each corner of the ground can see (1: all of it): the steepest thing in each of eight directions, over the
// gullies beside it and the hills round it. What lies deep gets less light from the sky.
function* openness(high, n, c) {
  const N = n + 1, out = new Float32Array(N * N), DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], FAR = [2, 4, 9, 20, 42];
  for (let j = 0; j <= n; j++) { if (j % 24 === 23) yield; for (let i = 0; i <= n; i++) { const h = high[j * N + i]; let shut = 0; for (const [dx, dz] of DIR) { const l = dx && dz ? 1.4142 : 1; let top = 0; for (const f of FAR) { const a = clamp(i + dx * f, 0, n), b = clamp(j + dz * f, 0, n), t = (high[b * N + a] - h) / (f * c * l); if (t > top) top = t; } shut += top / Math.sqrt(1 + top * top); } out[j * N + i] = 1 - shut / 8; } }
  return out;
}

export const skinSize = (E) => (E.SOFT ? 0 : E.LOW ? 512 : 768);      // how fine its skin is, corner to corner
// (carvingGround: the same in small pieces, ../steps.js)
export const carvedGround = (E, T, o) => atOnce(carvingGround(E, T, o));
export function* carvingGround(E, T, o = {}) {
  const { mats, U } = E.three, L = T.eroded.fill(), n = T.cells, N = n + 1, half = T.half, size = T.size, c = size / n, RIM = T.rim, K = KINDS[o.kind] || KINDS.meadow, cheap = E.SOFT, W = T.water;
  const C = Object.fromEntries(Object.entries(K).map(([k, v]) => [k, Array.isArray(v) ? lin(v) : v])), base = o.color || (() => [0.42, 0.50, 0.26]), snow = o.snow || null;

  // ---- the whole colour of a place, worked out by the processor: for a mesh drawn without the material below, and for a view from far off
  // (sand: how much further up from the water a beach reaches than the waves alone would make it: T.sand, terrain.js)
  const sand = T.sand || 0, paint = (x, z, y, ny, r = 0) => {
    const bed = sm(-0.1, -0.85, r), crest = sm(0.25, 0.95, r), q = ny - 0.05 * r, stone = 1 - sm(0.68, 0.8, q);
    let col = lin(base(x, z, y, ny, true)); col = lerp3(lerp3(col, C.lush, 0.35 + 0.4 * bed), C.dry, crest * 0.6);
    col = lerp3(col, C.rubble, (1 - sm(0.76, 0.88, q)) * bed * 0.8); col = lerp3(col, lerp3(lerp3(C.rock, C.dark, bed * 0.75), C.pale, crest * 0.6), stone);
    if (snow) col = lerp3(col, [0.80, 0.83, 0.88], sm(snow[0] - snow[1], snow[0] + snow[1], y - 6 * r) * sm(0.45, 0.68, ny));
    if (W != null) { const k = sm(W + 1 + sand * 1.5, W + 0.35 + sand, y); col = lerp3(col, lerp3(C.shore, C.dark, stone), k * 0.9); if (y < W) col = lerp3(col, col.map((v, i) => v * [0.55, 0.72, 0.7][i]), sm(0, 3, W - y) * (0.3 + 0.7 * stone)); }
    return col;
  };

  // ---- the mesh: the ground's grid, then rings of country round it, each with cells twice the size of the one before
  const rings = []; if (T.vista) for (let k = 0, inner = half, cell = RIM * c; inner < T.reach - 1; k++, inner *= 2, cell *= 2) rings.push({ inner, outer: Math.min(inner * 2, inner + Math.ceil((T.reach - inner) / (2 * cell)) * 2 * cell), cell });
  let verts = N * N, faces = n * n * 2; for (const r of rings) { r.m = Math.round(2 * r.outer / r.cell); r.a = Math.round((r.outer - r.inner) / r.cell); verts += (r.m + 1) ** 2; faces += r.m * r.m * 2 - (r.m - 2 * r.a) ** 2 * 2; } const edge = rings.length ? rings[rings.length - 1].m : n; verts += edge * 8; faces += edge * 8;
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), aux = new Float32Array(verts), idx = new Uint32Array(faces * 3), high = new Float32Array(N * N); let v = 0, f = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) high[j * N + i] = T.gridHeight(i, j);
  yield; const open = yield* openness(high, n, c);
  // One square lattice of corners, m cells a side from o0 in both directions: y their heights, ridge what lies on a ridge or in a bed, sky how
  // open each is (or nothing). gap(i, j, cell): is this corner, or this cell, one that a finer lattice has already?
  const lattice = function* (m, o0, cell, y, ridge, sky, gap) { const at = v, M1 = m + 1, h = (i, j) => y[clamp(j, 0, m) * M1 + clamp(i, 0, m)];
    for (let j = 0; j <= m; j++) { if (j % 12 === 11) yield; for (let i = 0; i <= m; i++, v++) {
      const k = j * M1 + i, yy = y[k], x = o0 + i * cell, z = o0 + j * cell; pos[v * 3] = x; pos[v * 3 + 1] = yy; pos[v * 3 + 2] = z; if (gap && gap(i, j, false)) { nor[v * 3 + 1] = 1; continue; }
      const gx = (h(i + 1, j) - h(i - 1, j)) / ((i === 0 || i === m ? 1 : 2) * cell), gz = (h(i, j + 1) - h(i, j - 1)) / ((j === 0 || j === m ? 1 : 2) * cell), l = 1 / Math.hypot(gx, 1, gz); nor[v * 3] = -gx * l; nor[v * 3 + 1] = l; nor[v * 3 + 2] = -gz * l;
      const r = ridge[k], q = cheap ? paint(x, z, yy, l, r) : lin(base(x, z, yy, l, true)), s = cheap ? 0.45 + 0.55 * (sky ? sky[k] : 0.86) : 1; col[v * 3] = q[0] * s; col[v * 3 + 1] = q[1] * s; col[v * 3 + 2] = q[2] * s; aux[v] = cheap ? 0 : r;
    } }
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { if (gap && gap(i, j, true)) continue; const a = at + j * M1 + i, b = a + M1, d = a + 1, q = b + 1; idx[f++] = a; idx[f++] = b; idx[f++] = d; idx[f++] = b; idx[f++] = q; idx[f++] = d; }      // (each cell split as the physics splits it)
    return at; };
  let start = yield* lattice(n, -half, c, high, L.ridge, open, null), M1 = N, m = n;
  for (const r of rings) {
    const k1 = r.m + 1, y = new Float32Array(k1 * k1), rd = new Float32Array(k1 * k1), out = [0, 0], gap = (i, j, cell) => (cell ? i >= r.a && i < r.m - r.a && j >= r.a && j < r.m - r.a : i > r.a && i < r.m - r.a && j > r.a && j < r.m - r.a);
    for (let j = 0; j <= r.m; j++) { if (j & 1) yield; for (let i = 0; i <= r.m; i++) { if (gap(i, j, false)) continue; const x = -r.outer + i * r.cell, z = -r.outer + j * r.cell, d = Math.max(Math.abs(x), Math.abs(z)), k = j * k1 + i;
      if (d <= half + 1e-6) { y[k] = T.heightAt(clamp(x, -half, half), clamp(z, -half, half)); rd[k] = T.ridgeAt(clamp(x, -half, half), clamp(z, -half, half)); } else { y[k] = L.afresh(x, z, T.finest(d), out); rd[k] = out[1]; } } }
    if (r !== rings[rings.length - 1]) for (let q = 1; q < r.m; q += 2) for (const [at, s] of [[q * k1, k1], [q * k1 + r.m, k1], [q, 1], [r.m * k1 + q, 1]]) y[at] = (y[at - s] + y[at + s]) / 2;      // (its outer line runs straight between the corners of the next ring)
    r.y = y; start = yield* lattice(r.m, -r.outer, r.cell, y, rd, null, gap); M1 = k1; m = r.m;
  }
  // a skirt round the outside, so that nobody sees under the land
  for (const [a, b] of [[(q) => start + q, (q) => start + q + 1], [(q) => start + m * M1 + q, (q) => start + m * M1 + q + 1], [(q) => start + q * M1, (q) => start + (q + 1) * M1], [(q) => start + q * M1 + m, (q) => start + (q + 1) * M1 + m]]) for (let q = 0; q < m; q++) { const A = a(q), B = b(q); for (const s of [A, B]) { for (let k = 0; k < 3; k++) { pos[v * 3 + k] = pos[s * 3 + k]; nor[v * 3 + k] = nor[s * 3 + k]; col[v * 3 + k] = col[s * 3 + k]; } pos[v * 3 + 1] -= rings.length ? 60 : 12; aux[v] = aux[s]; v++; } const a2 = v - 2, b2 = v - 1; for (const t of [A, B, b2, A, b2, a2, B, A, a2, B, a2, b2]) idx[f++] = t; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, v * 3), 3)); geo.setAttribute('aux', new THREE.BufferAttribute(aux.subarray(0, v), 1)); geo.setIndex(new THREE.BufferAttribute(idx.subarray(0, f), 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();

  // ---- how high the country is, for the maps: the mesh's own corners, so that nothing is asked of the filter twice
  const heightAt = (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)); if (d <= half || !rings.length) return T.heightAt(clamp(x, -half, half), clamp(z, -half, half)); const r = rings.find((q) => d <= q.outer) || rings[rings.length - 1], u = clamp((x + r.outer) / r.cell, 0, r.m - 1e-6), w = clamp((z + r.outer) / r.cell, 0, r.m - 1e-6), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * (r.m + 1) + i, y = r.y;
    return (y[k] * (1 - a) + y[k + 1] * a) * (1 - b) + (y[k + r.m + 1] * (1 - a) + y[k + r.m + 2] * a) * b; };
  yield; const maps = createMaps(T, { heightAt, size: E.LOW ? 384 : 512, paint: (x, z, y, ny) => paint(x, z, y, ny, 0), shade: !cheap && !E.tight, shadeSize: 256 }); yield;

  const G = { maps, paint, heightAt, tris: f / 3, rings: rings.length, show: Object.fromEntries(PARTS.map((id) => [id, true])), off: '', light: () => {} };
  if (cheap) { G.mesh = new THREE.Mesh(geo, mats.ground); G.dispose = () => { maps.dispose(); }; return G; }

  // ---- its skin: finer than the mesh, and with how open the sky is in place of the filter's own fourth number
  const S = skinSize(E), px = L.skin(S); for (let j = 0, k = 0; j < S; j++) { const w = clamp((j + 0.5) / S * n, 0, n - 1e-6), jj = Math.floor(w), b = w - jj; for (let i = 0; i < S; i++, k += 4) { const u = clamp((i + 0.5) / S * n, 0, n - 1e-6), ii = Math.floor(u), a = u - ii, q = jj * N + ii; px[k + 3] = Math.round(clamp((open[q] * (1 - a) + open[q + 1] * a) * (1 - b) + (open[q + N] * (1 - a) + open[q + N + 1] * a) * b, 0, 1) * 255); } }
  const skin = picture(px, S, { once: true, sharp: E.LOW ? 2 : 6 }), soil = shared(E, 'grain'), broken = shared(E, 'cliff');
  G.skin = skin; G.bytes = S * S * 4 * 4 / 3 + maps.bytes;

  // ---- what it is made of
  const u = Object.fromEntries(['lush', 'dry', 'heath', 'rock', 'dark', 'pale', 'rubble', 'shore'].map((k) => [k, uniform(new THREE.Color(...C[k]))])), layers = uniform(K.layers), waterY = uniform(W ?? -1000), lap = G.lap = uniform(0.06), snowAt = uniform(new THREE.Vector2(snow ? snow[0] : 9000, snow ? snow[1] : 1)), low = E.LOW;
  const material = (off) => { const has = (id) => !off.includes(id);
  const w = positionWorld, P = w.xz, near = smoothstep(half - 2.5 * c, half - 0.5 * c, max(abs(P.x), abs(P.y))).oneMinus(), sk = texture(skin, P.div(size).add(0.5)), fine = has('erosion');
  const nS = (() => { const a = sk.rg.mul(2).sub(1).mul(127.5 / 127); return vec3(a.x, sqrt(max(float(1).sub(dot(a, a)), 0.02)), a.y); })();
  const Nw = (!fine ? normalize(normalWorldGeometry) : (near.greaterThan(0.001)).select(normalize(mix(normalWorldGeometry, nS, near)), normalWorldGeometry)).toVar('landN'), ridge = (fine ? mix(attribute('aux', 'float'), sk.b.mul(2).sub(1), near) : float(0)).toVar('landRidge'), sky = mix(float(0.86), sk.a, near).toVar('landSky');
  const turn = (a, s) => { const co = Math.cos(a) / s, si = Math.sin(a) / s; return vec2(P.x.mul(co).add(P.y.mul(si)), P.y.mul(co).sub(P.x.mul(si))); };
  const g1 = mix(texture(soil, turn(0.35, 3.3)), vec4(0.5, 0.42, 0.5, 0.5), smoothstep(45, 150, positionView.z.negate())).toVar('soil1'), g2 = texture(soil, turn(1.1, 21)).toVar('soil2'), g3 = texture(soil, turn(2.2, 170)).toVar('soil3');
  // rock is seen from the side: its blocks are laid on from whichever side the face looks towards, shifted about by the broad patches so that no two stretches of a cliff are the same
  const face = smoothstep(0.35, 0.65, abs(Nw.x).div(abs(Nw.x).add(abs(Nw.z)).add(0.001))), wall = (h, s) => texture(broken, vec2(h.div(17).add(g3.b.mul(0.9)), w.y.div(29).add(g3.r.mul(0.5))).mul(s)), r1 = (low ? wall(mix(w.x, w.z, step(0.5, face)), 1) : mix(wall(w.x, 1), wall(w.z, 1), face)).toVar('rock1'), r2 = (low ? r1 : wall(mix(w.x, w.z, step(0.5, face)), 3.7)).toVar('rock2');
  const bands = texture(soil, vec2(w.y.div(24).add(g3.b.mul(0.22)).add(w.x.add(w.z).div(900)), 0.37)).r;      // layers lying nearly level through all of it
  const q = Nw.y.add(g2.r.sub(0.5).mul(0.18)).add(g1.r.sub(0.5).mul(0.07)).sub(ridge.mul(0.05)).add(bands.sub(0.5).mul(layers).mul(0.12)).toVar('landQ');
  const stone = smoothstep(0.71, 0.79, q).oneMinus().toVar('landStone'), bed = smoothstep(-0.85, -0.05, ridge).oneMinus(), crest = smoothstep(0.25, 0.95, ridge);
  const wetBy = w.y.sub(waterY).add(g2.r.sub(0.5).mul(0.3)), wet = smoothstep(lap.mul(0.5), lap.mul(1.6).add(0.35), wetBy).oneMinus().toVar('landWet'), under = smoothstep(-0.2, -3, w.y.sub(waterY));
  const rubble = smoothstep(0.78, 0.90, q.add(g3.r.sub(0.5).mul(0.08))).oneMinus().mul(smoothstep(-0.75, -0.1, ridge).oneMinus()).mul(stone.oneMinus());
  const cold = smoothstep(snowAt.x.sub(snowAt.y), snowAt.x.add(snowAt.y), w.y.sub(ridge.mul(7)).add(g2.r.sub(0.5).mul(9))).max(lying(U, P).mul(0.95)).mul(smoothstep(0.5, 0.66, Nw.y.add(g1.r.sub(0.5).mul(0.12)))).toVar('landSnow');      // how much snow lies there: it covers the colours, and the cracks
  const crust = low || !has('relief') ? null : crusted(U, w, Nw, positionView.length());
  const colour = Fn(() => {
    // turf: the world's own green, richer where water gathers, straw on the ridges, heath in broad patches
    const own = mix(vec3(attribute('color', 'vec3')), u.dry, 0.16), patchy = smoothstep(0.52, 0.72, g3.b.add(g2.b.sub(0.5).mul(0.35)));
    const turf = mix(mix(mix(own, u.lush, bed.mul(0.6).add(0.25)), u.dry, crest.mul(0.6).add(g2.r.sub(0.45).mul(0.5)).add(g3.r.sub(0.5).mul(0.7)).add(smoothstep(0.97, 0.84, Nw.y).mul(0.22)).sub(bed.mul(0.35)).clamp(0, 0.85)), u.heath, patchy.mul(0.62)).mul(g1.r.mul(0.7).add(0.62)).mul(g1.a.mul(0.24).add(0.88)).toVar();
    const loose = u.rubble.mul(g1.g.mul(1.0).add(0.45)).mul(g2.r.mul(0.5).add(0.75));
    const block = low ? r1.r : r1.r.mul(0.65).add(r2.r.mul(0.35)), rock = mix(mix(u.rock, u.dark, bed.mul(0.4).add(block.oneMinus().mul(0.4)).add(r1.b.oneMinus().mul(0.35)).clamp(0, 1)), u.pale, crest.mul(0.45).add(block.sub(0.5).mul(0.7)).add(r1.b.sub(0.6).mul(0.5)).clamp(0, 0.85)).mul(bands.mul(layers).mul(0.9).add(float(1).sub(layers.mul(0.45)))).mul(block.mul(0.5).add(0.75)).mul(r1.g.mul(-0.38).add(1)).toVar();
    rock.assign(mix(rock, u.lush.mul(0.9), smoothstep(0.5, 0.72, Nw.y).mul(smoothstep(0.45, 0.7, g1.b.add(g2.g.mul(0.2)))).mul(0.5)));      // moss on what is not quite sheer
    const land = mix(mix(turf, loose, rubble), rock, stone).toVar();
    // the shore: sand and shingle where it is gentle, black weed on the rock as high as the waves reach
    const strand = smoothstep(lap.mul(1.2).add(0.1 + sand), lap.mul(2).add(0.35 + sand * 1.5), wetBy).oneMinus(); land.assign(mix(land, mix(u.shore.mul(g1.r.mul(0.35).add(0.82)), rock.mul(0.42), stone.add(rubble).clamp(0, 1)), strand));
    land.assign(mix(land, land.mul(vec3(0.42, 0.60, 0.56)), under.mul(stone.add(rubble).clamp(0, 1).mul(0.65).add(0.2))));      // weed further down, on rock; sand stays pale
    { const hot = thaw(U, P).mul(U.snow).toVar(); land.assign(mix(land, mix(land, u.lush, 0.55).mul(0.7), hot.mul(stone.oneMinus()).mul(0.8))); }      // (a fire's ring: wet, and green)
    land.assign(mix(land, SNOW.mul(g2.r.mul(0.10).add(0.94)).mul(crust ? crust.tone : 1), cold));
    return land.mul(mix(float(1), mix(float(0.55), float(0.92), smoothstep(-0.1, -0.8, wetBy)), wet));      // wet: darker where the waves have just been; under the water it is the water that darkens it
  })();
  const m2 = new THREE.MeshStandardNodeMaterial(); m2.name = 'carved ground';
  m2.colorNode = mix(colour, vec3(0.45, 0.445, 0.435), U.clay);
  m2.roughnessNode = mix(mix(float(0.93), float(0.82), stone), mix(float(0.66), float(0.42), stone), wet.mul(under.oneMinus())); m2.metalnessNode = float(0);
  // relief finer than the skin: stones and turf close by, cracks in the rock; it goes with the distance, where it would only shimmer
  const nView = transformNormalToView(Nw);
  if (low || !has('relief')) m2.normalNode = nView;
  else m2.normalNode = Fn(() => {
    const bump = mix(g1.r.mul(0.05).add(g1.a.mul(0.012)).add(g1.g.mul(rubble).mul(0.11)), r1.r.mul(0.55).sub(r1.g.mul(0.10)).add(r2.r.mul(0.15)).add(bands.mul(0.25).mul(layers)), stone), n0 = nView.toVar(), sx = positionView.dFdx(), sy = positionView.dFdy(), a = cross(sy, n0), b = cross(n0, sx), det = dot(sx, a), k = exp(positionView.z.div(70)).mul(float(1).sub(U.clay.mul(0.5))).mul(cold.mul(-0.92).add(1));
    const n1 = normalize(n0.mul(abs(det)).sub(sign(det).mul(a.mul(bump.dFdx()).add(b.mul(bump.dFdy()))).mul(k))); return normalize(n1.add(cameraViewMatrix.mul(vec4(crust.lean, 0)).xyz.mul(cold)));
  })();
  if (crust) glitter(m2, U, cold);
  m2.aoNode = sky.mul(sky).mul(0.8).add(0.2).mul(bed.mul(-0.3).add(1));
  // (the sun's shadow maps end some tens of metres off; the shadow of the land itself does not)
  m2.receivedShadowNode = (shadow) => (maps.lit ? shadow.mul(maps.lit()) : shadow);
  return m2; };
  G.material = material(G.off); G.mesh = new THREE.Mesh(geo, G.material); G.mesh.receiveShadow = true; G.mesh.castShadow = false; G.uniforms = u;
  G.lapUp = (h) => { lap.value = 0.06 + h; };
  const shown = (id) => G.show[id] && (!E.tech || E.tech.on(id));
  G.light = (d) => { const hills = shown('hillshade'), off = ['erosion', 'relief'].filter((id) => !shown(id)).join(); G.caster.castShadow = hills; maps.light?.(hills ? d : null); if (off !== G.off) { G.off = off; G.material.dispose(); G.material = G.mesh.material = material(off); } };
  // What throws the land's shadow on everything else (a boat, a tree, somebody walking): a coarse copy of it that lies a little inside the land
  // and is seen by nothing but the sun's shadow maps. Those reach some tens of metres and a hill can be further off than that, so
  // whatever stands behind the light is moved up to it along its own ray: the shadow it throws is the same.
  { const m = 88, R = Math.min(T.reach, half * 1.5), k1 = m + 1, s = 2 * R / m, p = new Float32Array(k1 * k1 * 3), ix = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { const x = -R + i * s, z = -R + j * s; let y = maps.near(x, z); for (const [a, b] of [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]]) y = Math.min(y, maps.near(x + a * s, z + b * s)); p.set([x, y - 1.2, z], (j * k1 + i) * 3); if (i < m && j < m) { const a = j * k1 + i, b = a + k1; ix.push(a, b, a + 1, b, b + 1, a + 1); } }
    const cg = new THREE.BufferGeometry(), cm = new THREE.MeshBasicNodeMaterial(); cg.setAttribute('position', new THREE.BufferAttribute(p, 3)); cg.setIndex(ix); cm.name = 'land, shadow only'; cm.side = THREE.DoubleSide; cm.positionNode = Fn(() => { const back = cameraWorldMatrix.element(2).xyz, q = positionLocal; return q.sub(back.mul(max(dot(q.sub(cameraPosition), back).add(1.5), 0))); })();
    const c = G.caster = new THREE.Mesh(cg, cm); c.name = 'land, shadow only'; c.castShadow = true; c.receiveShadow = false; c.frustumCulled = false; c.matrixAutoUpdate = false; c.layers.set(KEY_SHADOW_ONLY); G.mesh.add(c); }
  G.dispose = () => { maps.dispose(); skin.dispose(); G.material.dispose(); G.caster.geometry.dispose(); G.caster.material.dispose(); };
  return G;
}
