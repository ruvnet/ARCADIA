// Looking at trees without a browser: the wood and every leaf card, the cut-outs tested as they are filled, a sun with shadows, light
// from the sky dimmed inside the crown, and the light that comes through a leaf. The sums are the ones the page's material does
// (engine/render/leafage.js), so what is wrong here is wrong there. On top of tools/model_render.mjs (its sheets, letters and PNG).
//
//   node tools/tree_look.mjs <out.png> <species>[,<species>] [seed=1,2,3] [age=60] [season=summer] [bare] [yaw=30] [pitch=6] [zoom=1] [at=x,y,z] [size=640] [cols=3]
//                            [back] (sun behind the tree) [level=0] [dark] (silhouette)
//   import { look } from './tree_look.mjs'; look(parts, { ... }) -> { w, h, rgba }
import { sheet, writePNG, text } from './model_render.mjs';
import { page, fill, pick } from '../engine/grow/raster.js';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), tone = (x) => { x = Math.max(0, x * 0.95); const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.pow(Math.max(0, Math.min(1, y)), 1 / 2.2); };
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// parts: [{ position, normal, index, uv, tex, sky (per corner, 0..1), tint (per corner rgb or one), through: [r, g, b] (what a leaf lets by, as a share of its colour) | null }]
export function look(parts, o = {}) {
  const ss = o.ss || 2, W = (o.width || o.size || 640) * ss, H = (o.height || o.size || 640) * ss, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of parts) for (let i = 0; i < p.position.length; i += 3) for (let k = 0; k < 3; k++) { const v = p.position[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const ctr = o.at || [(lo[0] + hi[0]) / 2, (Math.max(0, lo[1]) + hi[1]) / 2, (lo[2] + hi[2]) / 2], rad = o.rad || Math.max((hi[1] - Math.max(0, lo[1])) / 2, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2 * 0.86) || 1, all = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1, mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const yaw = (o.yaw ?? 30) * Math.PI / 180, pitch = (o.pitch ?? 6) * Math.PI / 180, fov = (o.fov || 30) * Math.PI / 180, dist = rad / Math.tan(fov / 2) * 1.12 / (o.zoom || 1);
  const fwd = norm([-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]), eye = [ctr[0] - fwd[0] * dist, ctr[1] - fwd[1] * dist, ctr[2] - fwd[2] * dist], right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), f = H / 2 / Math.tan(fov / 2);
  const G = page(W, H), view = (x, y, z, out) => { const a = x - eye[0], b = y - eye[1], c = z - eye[2], d = a * fwd[0] + b * fwd[1] + c * fwd[2]; out[0] = W / 2 + (a * right[0] + b * right[1] + c * right[2]) / d * f; out[1] = H / 2 - (a * up[0] + b * up[1] + c * up[2]) / d * f; out[2] = d; };
  parts.forEach((p, i) => fill(G, p, i, view, { bias: o.bias, focal: p.through ? f : 0, floor: 0 }));
  const sunYaw = (o.sun ?? (o.back ? (o.yaw ?? 30) + 180 + 14 : (o.yaw ?? 30) - 48)) * Math.PI / 180, sunUp = (o.sunUp ?? (o.back ? 32 : 44)) * Math.PI / 180, Ld = norm([Math.sin(sunYaw) * Math.cos(sunUp), Math.sin(sunUp), Math.cos(sunYaw) * Math.cos(sunUp)]);
  const lr = norm(cross(Ld, [0.01, 1, 0.02])), lu = cross(lr, Ld), SM = o.sm || 1400, k = SM / (all * 2.15), M = page(SM, SM), lview = (x, y, z, out) => { const a = x - mid[0], b = y - mid[1], c = z - mid[2]; out[0] = SM / 2 + (a * lr[0] + b * lr[1] + c * lr[2]) * k; out[1] = SM / 2 + (a * lu[0] + b * lu[1] + c * lu[2]) * k; out[2] = 1000 - (a * Ld[0] + b * Ld[1] + c * Ld[2]); };
  if (!o.dark) parts.forEach((p, i) => fill(M, p, i, lview, { flat: true, bias: 0.5 }));
  const q = [0, 0, 0], lit = (x, y, z, bias) => { lview(x, y, z, q); let s = 0; for (let j = 0; j < 9; j++) { const sx = (q[0] + ((j % 3) - 1) * 1.2) | 0, sy = (q[1] + (((j / 3) | 0) - 1) * 1.2) | 0; if (sx < 0 || sy < 0 || sx >= SM || sy >= SM || q[2] - bias <= M.depth[sy * SM + sx]) s++; } return s / 9; };
  const out = new Float32Array(W * H * 3), sun = (o.sunColor || [3.0, 2.8, 2.45]), skyC = [0.62, 0.78, 1.05], gndC = o.ground || [0.30, 0.31, 0.20], bgT = o.sky || [0.42, 0.58, 0.82], bgB = o.haze || [0.82, 0.87, 0.92], tex = [0, 0, 0, 0], grass = o.grass || [0.16, 0.20, 0.075], bias0 = all * 0.0016;
  for (let p = 0; p < W * H; p++) {
    const py = (p / W) | 0, px = p - py * W, id = G.id[p]; let r, g, b;
    if (id < 0) {
      const vx = (px + 0.5 - W / 2) / f, vy = -(py + 0.5 - H / 2) / f, d = norm([fwd[0] + right[0] * vx + up[0] * vy, fwd[1] + right[1] * vx + up[1] * vy, fwd[2] + right[2] * vx + up[2] * vy]);
      if (o.dark) { r = g = b = 1.4; } else {
        const t = sm(-0.02, 0.5, d[1]); r = bgB[0] + (bgT[0] - bgB[0]) * t; g = bgB[1] + (bgT[1] - bgB[1]) * t; b = bgB[2] + (bgT[2] - bgB[2]) * t;
        if (d[1] < -1e-4) { const s = -eye[1] / d[1], x = eye[0] + d[0] * s, z = eye[2] + d[2] * s, far = sm(all * 2, all * 9, s - dist), sh = lit(x, 0, z, bias0), n = 0.86 + 0.14 * Math.sin(x * 7.1) * Math.sin(z * 6.3 + x), e = 0.42 + 0.58 * sm(0, all * 0.55, Math.hypot(x - ctr[0], z - ctr[2])), L = Ld[1] * sh; const gr = [0, 1, 2].map((c) => grass[c] * n * (sun[c] * L + skyC[c] * (0.35 + 0.65 * e)) / 1.6); r += (gr[0] - r) * (1 - far); g += (gr[1] - g) * (1 - far); b += (gr[2] - b) * (1 - far); } }
    } else if (o.dark) { r = g = b = 0.02; } else {
      const pi = (id / 16777216) | 0, t = id - pi * 16777216, P = parts[pi], a = P.index[t * 3], bb = P.index[t * 3 + 1], c = P.index[t * 3 + 2], u = G.u[p], v = G.v[p], w = 1 - u - v, I = (A, m, j) => u * A[a * m + j] + v * A[bb * m + j] + w * A[c * m + j];
      const x = I(P.position, 3, 0), y = I(P.position, 3, 1), z = I(P.position, 3, 2); let n = norm([I(P.normal, 3, 0), I(P.normal, 3, 1), I(P.normal, 3, 2)]); const V = norm([eye[0] - x, eye[1] - y, eye[2] - z]);
      let col = [1, 1, 1]; if (P.tex) { const T = P.tex, A = P.position, UV = P.uv, e1 = Math.hypot(A[bb * 3] - A[a * 3], A[bb * 3 + 1] - A[a * 3 + 1], A[bb * 3 + 2] - A[a * 3 + 2]), t1 = Math.hypot((UV[bb * 2] - UV[a * 2]) * T.levels[0].w, (UV[bb * 2 + 1] - UV[a * 2 + 1]) * T.levels[0].h), lod = Math.max(0, Math.log2(t1 / Math.max(1e-6, e1) * G.depth[p] / f)); pick(T, I(UV, 2, 0), I(UV, 2, 1), lod, tex); col = [lin[tex[0] | 0], lin[tex[1] | 0], lin[tex[2] | 0]];
        if (P.tex.height) { const h = tex[3] / 255; col = col.map((q2) => q2 * (0.72 + 0.5 * h)); } }
      if (P.tint) { if (P.tint.length === 3) col = col.map((q2, i) => q2 * P.tint[i]); else col = col.map((q2, i) => q2 * I(P.tint, 3, i)); }
      const sky = P.sky ? I(P.sky, 1, 0) : 1, NL = dot(n, Ld), sh = lit(x + n[0] * bias0, y + n[1] * bias0, z + n[2] * bias0, bias0 * 2.2);
      if (P.through) {
        // a leaf: lit from the side it is seen from, or through it. Which, is told by the card's own plane; the soft normal says how squarely the sun meets the crown there
        const A = P.position, e1 = [A[bb * 3] - A[a * 3], A[bb * 3 + 1] - A[a * 3 + 1], A[bb * 3 + 2] - A[a * 3 + 2]], e2 = [A[c * 3] - A[a * 3], A[c * 3 + 1] - A[a * 3 + 1], A[c * 3 + 2] - A[a * 3 + 2]], ng = norm(cross(e1, e2)), sideL = dot(ng, Ld), sideV = dot(ng, V), same = sm(-0.18, 0.18, sideL * sideV * 1.6), wrap = Math.max(0, (NL + 0.45) / 1.45), on = (0.35 + 0.65 * Math.abs(sideL)) * (0.45 + 0.55 * wrap), lobe = Math.pow(Math.max(0, -dot(V, Ld)), 5);
        const lum = col[0] * 0.2126 + col[1] * 0.7152 + col[2] * 0.0722, thr = [0, 1, 2].map((i) => P.through[i] * (col[i] + (col[i] - lum) * 0.35)), hemi = 0.5 + 0.5 * n[1], open = sky;
        const V2 = [0, 1, 2].map((i) => { const passed = P.mean ? P.mean[i] * P.mean[i] * sun[i] * 0.30 * (1 - open * 0.7) : 0, amb = (gndC[i] + (skyC[i] - gndC[i]) * hemi) * open + passed; return (col[i] * (sun[i] * sh * on * same + amb) + Math.max(0, thr[i]) * (sun[i] * sh * on * ((1 - same) * (0.75 + 1.1 * lobe) + 0.12) + amb * 0.35)) / 1.6; }); [r, g, b] = V2;
      } else {
        const hemi = 0.5 + 0.5 * n[1], fres = Math.pow(1 - Math.max(0, dot(n, V)), 4) * 0.05; [r, g, b] = [0, 1, 2].map((i) => (col[i] * (sun[i] * sh * Math.max(0, NL) + (gndC[i] + (skyC[i] - gndC[i]) * hemi) * sky) + fres * sky) / 1.6);
      }
      if (o.show === 'sky') r = g = b = sky; if (o.show === 'normal') { r = n[0] * 0.5 + 0.5; g = n[1] * 0.5 + 0.5; b = n[2] * 0.5 + 0.5; }
    }
    out[p * 3] = r; out[p * 3 + 1] = g; out[p * 3 + 2] = b;
  }
  const w = W / ss, h = H / ss, rgba = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const p = ((y * ss + j) * W + x * ss + i) * 3; r += Math.min(4, out[p]); g += Math.min(4, out[p + 1]); b += Math.min(4, out[p + 2]); } const m = 1 / (ss * ss), e = (y * w + x) * 4; rgba[e] = tone(r * m) * 255; rgba[e + 1] = tone(g * m) * 255; rgba[e + 2] = tone(b * m) * 255; rgba[e + 3] = 255; }
  const img = { w, h, rgba }; if (o.label) text(img, 8, h - 18, o.label, [16, 18, 22], o.labelSize || 2); if (o.note) text(img, 8, 8, o.note, [40, 44, 52], 1); return img;
}
export { sheet, writePNG, text };

if (process.argv[1] && process.argv[1].endsWith('tree_look.mjs') && process.argv.length > 3) {
  const { plant, partsOf } = await import('../engine/grow/tree.js'), [out, who, ...rest] = process.argv.slice(2), o = {}; for (const a of rest) { const [k, v] = a.split('='); o[k] = v ?? true; }
  const list = (v, d) => String(v ?? d).split(','), tiles = [];
  for (const species of who.split(',')) for (const seed of list(o.seed, 1)) for (const age of list(o.age, 60)) for (const season of list(o.season, '')) for (const yaw of list(o.yaw, 30)) {
    const t0 = performance.now(), T = plant({ species, seed: +seed, ...(o.age ? { age: +age } : {}), ...(season ? { season } : {}), ...(o.full ? { full: +o.full } : {}), ...(o.crown ? { crown: o.crown } : {}), ...(o.doc ? JSON.parse(o.doc) : {}) }, { level: +(o.level || 0), bare: !!o.bare }), ms = performance.now() - t0, parts = partsOf(T, { size: +(o.atlas || 1024), bare: !!o.bare });
    tiles.push(look(parts, { size: +(o.size || 640), width: +(o.width || o.size || 640), height: +(o.height || o.size || 640), yaw: +yaw, pitch: +(o.pitch ?? 6), zoom: +(o.zoom || 1), at: o.at ? o.at.split(',').map(Number) : null, rad: o.rad ? +o.rad : null, back: !!o.back, dark: !!o.dark, ss: +(o.ss || 2), show: o.show, fov: +(o.fov || 30), label: `${species} ${seed}${o.age ? ' ' + age + 'y' : ''}`, note: `${T.wood.triangles} + ${T.leaves ? T.leaves.triangles : 0} tri  ${T.wood.forks} forks ${T.wood.stuck} stuck  ${ms.toFixed(0)} ms  r ${(T.axes[0].r[0] * 100).toFixed(0)} cm` }));
  }
  writePNG(out, sheet(tiles, +(o.cols || Math.min(3, tiles.length)))); console.log(out, tiles.length, 'pictures');
}
