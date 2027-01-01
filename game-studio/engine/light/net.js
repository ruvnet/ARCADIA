// A very small network that knows the light of one world: where, facing which way, with the sun where -> how open the sky is, what colour comes back from what stands around, and what its lamps give.
// Three layers of sines (after Sitzmann and others, 2020), sixteen wide, and a map of the ground beside them: 48 x 48 spots with four learnt numbers each, read between its spots (after Mueller and others,
// 2022). The map keeps what is where, the layers make light of it. Some 9,900 numbers in all. It is taught by trace.js and asked by the graphics card for every point that is drawn (render/learned.js).
//
//   const W = blank(seed)      W.d: all its numbers: the map, then each layer (layout() says where)
//   ask(W, x, y)      x: 8 numbers in (place / reach x y z, facing x y z, where the sun is), y: 8 out (the sky, what the sun throws back r g b, the lamps r g b, one to spare)
//   const T = trainer(W, { rate }); T.step(X, Y, many) -> how far off it was      T.rate
export const IN = 8, OUT = 8, WIDE = 16, SIDE = 48, KEEPS = 4, MAP = SIDE * SIDE * KEEPS;
const ALL = IN + KEEPS, SIZES = [[ALL, WIDE], [WIDE, WIDE], [WIDE, OUT]];
export const layout = () => { let at = MAP; return SIZES.map(([i, o]) => { const l = { in: i, out: o, w: at, b: at + i * o }; at += i * o + o; return l; }); };
export const COUNT = MAP + SIZES.reduce((n, [i, o]) => n + i * o + o, 0);
const rng = (s) => () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0; return s / 4294967296; }, [A, B, Z] = layout(), SHARP = [6, 6, 6, 2.2, 2.2, 2.2, 1.6, 1.6];      // (how quickly each input may change the answer: what is finer than that, the map tells)
export function blank(seed = 1) {
  const r = rng(seed * 2654435761 >>> 0 || 7), d = new Float32Array(COUNT), k = Math.sqrt(6 / WIDE); for (let i = 0; i < 9; i++) r(); for (let i = 0; i < MAP; i++) d[i] = (r() * 2 - 1) * 0.1;
  for (let o = 0; o < WIDE; o++) { for (let i = 0; i < ALL; i++) d[A.w + o * ALL + i] = (r() * 2 - 1) * (i < IN ? SHARP[i] * (i < 3 ? 0.25 + 0.75 * o / WIDE : 1) : 2); d[A.b + o] = (r() * 2 - 1) * Math.PI; } for (let i = 0; i < WIDE * WIDE; i++) d[B.w + i] = (r() * 2 - 1) * k; for (let i = 0; i < WIDE * OUT; i++) d[Z.w + i] = (r() * 2 - 1) * k * 0.3; d[Z.b] = 0.8; return { d };
}
// where on the map a place lies: its four spots and how much each counts
const at = [0, 0, 0, 0], much = [0, 0, 0, 0];
function spots(x, z) { const u = Math.max(0, Math.min(SIDE - 1.001, (x + 1) / 2 * (SIDE - 1))), v = Math.max(0, Math.min(SIDE - 1.001, (z + 1) / 2 * (SIDE - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; at[0] = (j * SIDE + i) * KEEPS; at[1] = at[0] + KEEPS; at[2] = at[0] + SIDE * KEEPS; at[3] = at[2] + KEEPS; much[0] = (1 - a) * (1 - b); much[1] = a * (1 - b); much[2] = (1 - a) * b; much[3] = a * b; }
export function ask(W, x, y) {
  const { d } = W, q = new Float32Array(ALL), a = new Float32Array(WIDE), b = new Float32Array(WIDE); q.set(x.subarray ? x.subarray(0, IN) : x); spots(x[0], x[2]); for (let k = 0; k < KEEPS; k++) for (let c = 0; c < 4; c++) q[IN + k] += d[at[c] + k] * much[c];
  for (let o = 0; o < WIDE; o++) { let s = d[A.b + o]; for (let i = 0; i < ALL; i++) s += d[A.w + o * ALL + i] * q[i]; a[o] = Math.sin(s); } for (let o = 0; o < WIDE; o++) { let s = d[B.b + o]; for (let i = 0; i < WIDE; i++) s += d[B.w + o * WIDE + i] * a[i]; b[o] = Math.sin(s); } for (let o = 0; o < OUT; o++) { let s = d[Z.b + o]; for (let i = 0; i < WIDE; i++) s += d[Z.w + o * WIDE + i] * b[i]; y[o] = s; } return y;
}
export function trainer(W, o = {}) {
  const { d } = W, n = COUNT, g = new Float32Array(n), m = new Float32Array(n), v = new Float32Array(n), q = new Float32Array(ALL), a = new Float32Array(WIDE), ac = new Float32Array(WIDE), b = new Float32Array(WIDE), bc = new Float32Array(WIDE), ea = new Float32Array(WIDE), eb = new Float32Array(WIDE), eq = new Float32Array(ALL), T = { rate: o.rate ?? 3e-3, map: o.map ?? 3.3, calm: o.calm ?? 4e-5, n: 0 }, TOLD = OUT - 1;      // (the map may move some three times as fast as the layers; the last answer is to spare)
  T.step = (X, Y, many) => {
    g.fill(0); let off = 0;
    for (let p = 0; p < many; p++) {
      const x = p * IN, y = p * OUT; for (let i = 0; i < IN; i++) q[i] = X[x + i]; spots(q[0], q[2]); for (let k = 0; k < KEEPS; k++) q[IN + k] = d[at[0] + k] * much[0] + d[at[1] + k] * much[1] + d[at[2] + k] * much[2] + d[at[3] + k] * much[3];
      for (let i = 0; i < WIDE; i++) { let s = d[A.b + i]; const r = A.w + i * ALL; for (let k = 0; k < ALL; k++) s += d[r + k] * q[k]; a[i] = Math.sin(s); ac[i] = Math.cos(s); ea[i] = 0; }
      for (let i = 0; i < WIDE; i++) { let s = d[B.b + i]; const r = B.w + i * WIDE; for (let k = 0; k < WIDE; k++) s += d[r + k] * a[k]; b[i] = Math.sin(s); bc[i] = Math.cos(s); eb[i] = 0; }
      for (let i = 0; i < TOLD; i++) { let s = d[Z.b + i]; const r = Z.w + i * WIDE; for (let k = 0; k < WIDE; k++) s += d[r + k] * b[k]; const e = s - Y[y + i]; off += e * e; g[Z.b + i] += e; for (let k = 0; k < WIDE; k++) { g[r + k] += e * b[k]; eb[k] += e * d[r + k]; } }
      for (let i = 0; i < WIDE; i++) { const e = eb[i] * bc[i], r = B.w + i * WIDE; g[B.b + i] += e; for (let k = 0; k < WIDE; k++) { g[r + k] += e * a[k]; ea[k] += e * d[r + k]; } } eq.fill(0);
      for (let i = 0; i < WIDE; i++) { const e = ea[i] * ac[i], r = A.w + i * ALL; g[A.b + i] += e; for (let k = 0; k < ALL; k++) { g[r + k] += e * q[k]; eq[k] += e * d[r + k]; } } for (let k = 0; k < KEEPS; k++) for (let c = 0; c < 4; c++) g[at[c] + k] += eq[IN + k] * much[c];
    }
    // the map would rather be smooth: each spot is drawn a little towards its neighbours, most of all where nothing was asked of it
    if (T.calm > 0) for (let j = 0, i = 0; j < SIDE; j++) for (let c = 0; c < SIDE; c++) for (let k = 0; k < KEEPS; k++, i++) { let e = 0; if (c) e += d[i] - d[i - KEEPS]; if (c < SIDE - 1) e += d[i] - d[i + KEEPS]; if (j) e += d[i] - d[i - SIDE * KEEPS]; if (j < SIDE - 1) e += d[i] - d[i + SIDE * KEEPS]; g[i] += T.calm * many * e; }
    T.n++; const c1 = 1 - Math.pow(0.9, T.n), c2 = 1 - Math.pow(0.99, T.n), rate = T.rate * Math.sqrt(c2) / c1, w = 2 / many; for (let i = 0; i < n; i++) { const e = g[i] * w; if (e === 0 && m[i] === 0) continue; m[i] += 0.1 * (e - m[i]); v[i] += 0.01 * (e * e - v[i]); d[i] -= (i < MAP ? rate * T.map : rate) * m[i] / (Math.sqrt(v[i]) + 1e-8); } return off / many;
  };
  return T;
}
