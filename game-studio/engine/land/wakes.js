// Waves that things make: a boat's wake, the rings round whatever falls in or swims. Nobody draws them: a hull presses on the water and moves on, and what the water does
// about it is a wake, with arms that stand 19 and a half degrees off its way (Kelvin, 1887), cross other wakes, and run on when the boat has gone.
//
// A square of water, as wide as it has to be, goes along with whoever plays. Each of its points knows how high it stands and how it is moving (its velocity potential). Both go
// through a Fourier transform, where every wave is by itself and can be taken on exactly, each at its own pace: long ones fast, short ones slowly; and back again. So a step can be as long as one likes,
// and nothing blows up. At the rim, and on land, they are taken out. This is how NVIDIA WaveWorks does its local waves (see ocean.js; MIT, vendor/waveworks), with these of our own:
// the square lies on the world like a stamp that repeats, so that it can move without anything in it being moved; land takes waves out; and a hull presses, where theirs lifts.
//
//   const R = createWakes({ size: 64, n: 128, depthAt })      size: metres; depthAt(x, z): metres of water there, or none: deep everywhere
//   R.press(x, z, dir, length, beam, draught, dt)   a hull that lies there for dt seconds      R.drop(x, z, r, deep)   something has fallen in: a dent of that depth, with a lip
//   R.follow(x, z)   where the square's middle is to be      R.step(dt)   on by so much      R.at(x, z)   metres above where the water would stand
//   R.out   for the graphics card: two moments, each [height, its slope along x, along z, 0] a point      R.version      R.awake   is there anything to see?
import { createTransform } from './ocean.js';
const TAU = Math.PI * 2, G = 9.81, TENSION = 0.074 / 1000, mod = (a, n) => ((a % n) + n) % n;
const rooms = new Map(), roomFor = (n) => { if (!rooms.has(n)) rooms.set(n, createTransform(n)); return rooms.get(n); };

export function createWakes(o = {}) {
  const n = o.n || 128, size = o.size || 64, cell = size / n, T = roomFor(n), SQ = n * n, high = new Float64Array(SQ), flow = new Float64Array(SQ), push = new Float64Array(SQ), dent = new Float64Array(SQ), hold = new Float32Array(SQ).fill(1), rim = new Float32Array(n), colOf = new Int32Array(n).fill(2 ** 30), rowOf = new Int32Array(n).fill(2 ** 30), depthAt = o.depthAt || null;
  const R = { n, size, cell, out: new Float32Array(SQ * 4 * 2), face: 0, version: 0, awake: false, middle: [0, 0], most: 0 }; let ci = 0, cj = 0, touched = false, set = false;
  // (each column of the square stands for the one column of the world nearest the middle that falls on it)
  const world = (i, c) => c - n / 2 + mod(i - c + n / 2, n);
  const lay = () => { const cols = [], rows = []; for (let i = 0; i < n; i++) { const w = world(i, ci); if (colOf[i] !== w) { colOf[i] = w; cols.push(i); } const v = world(i, cj); if (rowOf[i] !== v) { rowOf[i] = v; rows.push(i); } const e = Math.min(mod(i - ci + n / 2, n), n - 1 - mod(i - ci + n / 2, n)); rim[i] = e; }
    const one = (i, j) => { const q = j * n + i; high[q] = flow[q] = 0; if (!depthAt) { hold[q] = 1; return; } const d = depthAt((colOf[i] + 0.5) * cell, (rowOf[j] + 0.5) * cell); hold[q] = d <= 0.02 ? 0 : d < 0.5 ? 0.8 + 0.2 * d / 0.5 : 1; }; if (cols.length === n || rows.length === n) { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) one(i, j); return; } for (const i of cols) for (let j = 0; j < n; j++) one(i, j); for (const j of rows) for (let i = 0; i < n; i++) one(i, j); };
  R.follow = (x, z) => { const i = Math.round(x / cell), j = Math.round(z / cell); if (set && Math.abs(i - ci) < 4 && Math.abs(j - cj) < 4) return; set = true; ci = i; cj = j; R.middle = [i * cell, j * cell]; lay(); };      // (in steps of a few points, so that it is not seen to for every one)
  const inside = (x, z, r) => set && Math.abs(x - R.middle[0]) + r < size * 0.46 && Math.abs(z - R.middle[1]) + r < size * 0.46;
  R.press = (x, z, dir, length, beam, draught, dt) => {
    const a = Math.max(length * 0.55, cell * 1.6), b = Math.max(beam * 0.7, cell * 1.5), r = Math.hypot(a, b); if (!(draught > 0) || !inside(x, z, r)) return false; const s = Math.sin(dir), c = Math.cos(dir), less = Math.min(1, length * 0.55 / a) * Math.min(1, beam * 0.7 / b), P = G * draught * less * dt, i0 = Math.floor((x - r) / cell), i1 = Math.ceil((x + r) / cell), j0 = Math.floor((z - r) / cell), j1 = Math.ceil((z + r) / cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z, u = (dx * s + dz * c) / a, v = (dx * c - dz * s) / b, e = (1 - u * u), f = (1 - v * v); if (e > 0 && f > 0) push[mod(j, n) * n + mod(i, n)] += P * e * e * f * f * 1.6; } touched = true; return true;
  };
  R.drop = (x, z, r, deep) => { r = Math.max(r, cell * 1.3); if (!(Math.abs(deep) > 1e-4) || !inside(x, z, r * 2.2)) return false; const k = Math.ceil(r * 2.3 / cell), i0 = Math.floor(x / cell), j0 = Math.floor(z / cell); for (let j = j0 - k; j <= j0 + k; j++) for (let i = i0 - k; i <= i0 + k; i++) { const dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z, s = (dx * dx + dz * dz) / (r * r); dent[mod(j, n) * n + mod(i, n)] -= deep * (1 - s) * Math.exp(-s); } touched = true; return true; };

  const { re, im } = T, rev = T.rev, m = n - 1, h = n / 2, W = new Float64Array(h * h * 2 + n * 2 + 2), dk = TAU / size; for (let q = 0; q < W.length; q++) { const k = Math.sqrt(q) * dk; W[q] = Math.sqrt(k * (G + k * k * TENSION)); }      // (how fast each wave swings: by the square of how often it goes into the square)
  let last = NaN; const co = new Float64Array(W.length), sa = new Float64Array(W.length), sb = new Float64Array(W.length);
  R.step = (dt) => {
    if (!set || (!touched && !R.awake)) return false;
    if (dt !== last) { last = dt; const fade = 0.95 ** dt; for (let q = 0; q < W.length; q++) { const k = Math.sqrt(q) * dk, w = W[q], die = fade * Math.exp(-0.0035 * k * k * dt - 0.9 * dt * (k * cell / 3.1416) ** 6) / SQ, s = Math.sin(w * dt); co[q] = Math.cos(w * dt) * die; sa[q] = w > 0 ? s * k / w * die : 0; sb[q] = w > 0 ? s * (G + k * k * TENSION) / w * die : 0; } }
    // both at once: how high it stands as the real half, its flow as the other. (Turned round on the way in, so that the one transform serves both ways)
    T.clear(); T.all(); for (let j = 0; j < n; j++) { const v = rev[j] * n, r = j * n; for (let i = 0; i < n; i++) { const q = r + i; re[v + rev[i]] = high[q] + dent[q]; im[v + rev[i]] = -(flow[q] - push[q]); } } dent.fill(0); push.fill(0); T.run();
    // (now conj(Z), Z = the two together in waves) each wave and its like the other way are taken apart into the two fields, moved on, and put together again
    for (let j = 0; j <= h; j++) for (let i = 0; i < n; i++) {
      const j2 = -j & m, i2 = -i & m; if ((j === 0 || j === h) && i > i2) continue; const a = j * n + i, b = j2 * n + i2, kx = i < h ? i : n - i, kz = j, q = kx * kx + kz * kz, c = co[q], s = sa[q], t = sb[q], zr = re[a], zi = -im[a], yr = re[b], yi = -im[b];
      const hr = (zr + yr) / 2, hi = (zi - yi) / 2, fr = (zi + yi) / 2, fi = (yr - zr) / 2, Hr = c * hr + s * fr, Hi = c * hi + s * fi, Fr = c * fr - t * hr, Fi = c * fi - t * hi; re[a] = Hr - Fi; im[a] = Hi + Fr; re[b] = Hr + Fi; im[b] = -Hi + Fr;
    }
    T.turn(); T.run();
    const far = n * 0.13, D = R.out, at = (R.face ^= 1) * SQ * 4; let most = 0;
    for (let j = 0; j < n; j++) { const ej = Math.min(mod(j - cj + h, n), n - 1 - mod(j - cj + h, n)); for (let i = 0; i < n; i++) { const q = j * n + i, e = Math.min(rim[i], ej); let k = hold[q]; if (k < 1 && k > 0) k = k ** (dt * 20); if (e < far) { const f = (far - e) / far; k *= Math.exp(-f * f * dt * 16); } const y = re[q] * k; high[q] = y; flow[q] = im[q] * k; const l = y < 0 ? -y : y; if (l > most) most = l; } }
    const g = 0.5 / cell; for (let j = 0; j < n; j++) { const r = j * n, up = ((j + 1) & m) * n, dn = ((j - 1) & m) * n; for (let i = 0; i < n; i++) { const p = at + (r + i) * 4; D[p] = high[r + i]; D[p + 1] = (high[r + ((i + 1) & m)] - high[r + ((i - 1) & m)]) * g; D[p + 2] = (high[up + i] - high[dn + i]) * g; } }
    R.most = most; R.awake = most > 4e-4; touched = false; if (!R.awake) { high.fill(0); flow.fill(0); } R.version++; return true;
  };
  R.at = (x, z) => { if (!R.awake || Math.abs(x - R.middle[0]) > size * 0.48 || Math.abs(z - R.middle[1]) > size * 0.48) return 0; const X = x / cell - 0.5, Z = z / cell - 0.5, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, a = mod(j, n) * n, b = mod(j + 1, n) * n, p = mod(i, n), q = mod(i + 1, n); return (high[a + p] * (1 - u) + high[a + q] * u) * (1 - v) + (high[b + p] * (1 - u) + high[b + q] * u) * v; };
  R.sum = () => { let s = 0; for (let q = 0; q < SQ; q++) s += high[q]; return s * cell * cell; };
  R.field = () => high; R.forget = () => { high.fill(0); flow.fill(0); push.fill(0); dent.fill(0); R.out.fill(0); R.awake = touched = set = false; colOf.fill(2 ** 30); rowOf.fill(2 ** 30); R.version++; };
  return R;
}
