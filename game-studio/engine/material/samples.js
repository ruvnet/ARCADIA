// What a material is looked at on: a ball for its light, a slab for its lie, a cloth thrown over a stool for its folds. Triangles only
// (three corners each, nine numbers), so that this works with no screen; studio/materials.js puts them on the bench, tools/thumbs.html on the shelf.
const flat = (list) => { const position = new Float32Array(list.length * 3), normal = new Float32Array(list.length * 3); list.forEach(([p, n], i) => { position.set(p, i * 3); normal.set(n, i * 3); }); return { position, normal }; };

// A sample shows a few repeats and no more: a weave a hand wide would be a plain colour on a ball a metre through, so it is shown larger.
export const closer = (s) => (s ? Math.max(0.2, Math.min(1, s.tile * 1.5)) : 1);
// a ball standing on y = 0
export function ball(r = 0.5, rows = 36, cols = 64) {
  const at = (i, j) => { const v = Math.PI * i / rows, u = Math.PI * 2 * j / cols, n = [Math.sin(v) * Math.sin(u), Math.cos(v), Math.sin(v) * Math.cos(u)]; return [[n[0] * r, r + n[1] * r, n[2] * r], n]; }, out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if (i) out.push(a, b, d); if (i < rows - 1) out.push(d, b, c); } return flat(out);
}
// a block standing on y = 0
export function block(w, h, d) {
  const out = [], face = (n, u, v, at) => { const p = (a, b) => [0, 1, 2].map((k) => at[k] + u[k] * a + v[k] * b), c = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)]; for (const i of [0, 1, 2, 0, 2, 3]) out.push([c[i], n]); }, x = w / 2, y = h / 2, z = d / 2;
  face([0, 0, 1], [x, 0, 0], [0, y, 0], [0, y, z]); face([0, 0, -1], [-x, 0, 0], [0, y, 0], [0, y, -z]); face([1, 0, 0], [0, 0, -z], [0, y, 0], [x, y, 0]); face([-1, 0, 0], [0, 0, z], [0, y, 0], [-x, y, 0]); face([0, 1, 0], [x, 0, 0], [0, 0, -z], [0, h, 0]); face([0, -1, 0], [x, 0, 0], [0, 0, z], [0, 0, 0]); return flat(out);
}

// A square of cloth let fall over a round stool, and left to hang: points on strings, each step moved by what they weigh and then set
// right again where a string is too long or the stool or the floor is in the way (Mueller and others, "Position Based Dynamics", 2006). The
// same every time. -> { position, normal, lay, facing } (lay: the place on the cloth, in metres: its pattern goes with its folds)
export function drape({ size = 1.3, n = 32, stool = { r: 0.27, h: 0.62 }, steps = 170, rounds = 7 } = {}) {
  const N = n * n, h = size / (n - 1), P = new Float64Array(N * 3), Q = new Float64Array(N * 3), id = (i, j) => j * n + i, ties = [], R = stool.r, H = stool.h, soft = 0.03;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = id(i, j) * 3, a = 0.38, x = (i / (n - 1) - 0.5) * size, z = (j / (n - 1) - 0.5) * size; P[k] = x * Math.cos(a) + z * Math.sin(a); P[k + 2] = z * Math.cos(a) - x * Math.sin(a); P[k + 1] = H + 0.03 + 0.006 * Math.sin(i * 1.7 + j * 0.9) + 0.006 * Math.cos(j * 2.3 - i * 0.6); }
  Q.set(P); const tie = (a, b, l, s) => ties.push([a * 3, b * 3, l, s]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (i < n - 1) tie(id(i, j), id(i + 1, j), h, 1); if (j < n - 1) tie(id(i, j), id(i, j + 1), h, 1); if (i < n - 1 && j < n - 1) { tie(id(i, j), id(i + 1, j + 1), h * Math.SQRT2, 0.5); tie(id(i + 1, j), id(i, j + 1), h * Math.SQRT2, 0.5); } if (i < n - 2) tie(id(i, j), id(i + 2, j), h * 2, 0.16); if (j < n - 2) tie(id(i, j), id(i, j + 2), h * 2, 0.16); }
  const g = 9.81 / 90 / 90;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < N * 3; k += 3) for (let c = 0; c < 3; c++) { const v = (P[k + c] - Q[k + c]) * 0.97; Q[k + c] = P[k + c]; P[k + c] += v - (c === 1 ? g : 0); }
    for (let r = 0; r < rounds; r++) {
      for (const [a, b, l, stiff] of ties) { const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-9, f = (d - l) / d * 0.5 * stiff; P[a] += x * f; P[a + 1] += y * f; P[a + 2] += z * f; P[b] -= x * f; P[b + 1] -= y * f; P[b + 2] -= z * f; }
      for (let k = 0; k < N * 3; k += 3) {
        const q = Math.hypot(P[k], P[k + 2]); let held = false;      // (the stool: a flat top with a rounded edge, and its side)
        if (q < R + soft && P[k + 1] < H) { if (q <= R - soft || H - P[k + 1] < R + soft - q) { const e = Math.max(0, q - (R - soft)), top = H - soft + Math.sqrt(Math.max(0, 4 * soft * soft - e * e)) - soft; if (P[k + 1] < top) { P[k + 1] = top; held = true; } } else { const f = (R + soft) / (q || 1); P[k] *= f; P[k + 2] *= f; held = true; } }
        if (P[k + 1] < 0.006) { P[k + 1] = 0.006; held = true; } if (held) for (let c = 0; c < 3; c++) Q[k + c] += (P[k + c] - Q[k + c]) * 0.35;      // (and it drags on what it lies on)
      }
    }
  }
  const at = (i, j) => { const k = id(Math.max(0, Math.min(n - 1, i)), Math.max(0, Math.min(n - 1, j))) * 3; return [P[k], P[k + 1], P[k + 2]]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const corner = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = unit(sub(at(i + 1, j), at(i - 1, j))), v = sub(at(i, j - 1), at(i, j + 1)), m = unit(cross(u, v)); corner.push({ p: at(i, j), m, u, l: [i * h, (n - 1 - j) * h] }); }
  const position = [], normal = [], lay = [], facing = [], put = (c, back) => { const t = back ? -0.004 : 0; position.push(...c.p.map((v, k) => v + c.m[k] * t)); normal.push(...c.m.map((v) => (back ? -v : v))); lay.push(back ? -c.l[0] : c.l[0], c.l[1], 0); facing.push(...c.u.map((v) => (back ? -v : v))); };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = corner[id(i, j)], b = corner[id(i, j + 1)], c = corner[id(i + 1, j + 1)], d = corner[id(i + 1, j)]; for (const v of [a, b, c, a, c, d]) put(v, false); for (const v of [a, c, b, a, d, c]) put(v, true); }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), lay: Float32Array.from(lay), facing: Float32Array.from(facing) };
}
