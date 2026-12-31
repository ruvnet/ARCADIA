// Rings on a pond: the height of its surface on a grid, moved by the wave equation. Whatever touches the water presses a dent into it, and the ring that
// runs out from there is turned back at the rim, crosses others and dies away. A pond has some ten thousand cells at most and a step is a few sums for each,
// so the processor does it everywhere, and rests while the water is still.
//
//   const R = createRipples(home, { most: 96 });      home: creatures/home.js pondHome
//   R.stir(x, z, strength, wide)      strength 1: a stone the size of a fist (a dent some 3 cm deep)      R.step(dt)
//   R.at(x, z)      how much higher than at rest (metres)      R.out, R.version      for the graphics card: height, its slope along x and z, how it curves
//
// The grid lies square to the world. c is how fast rings run: about 0.6 m/s, as those a hand's breadth across do.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createRipples(home, o = {}) {
  const pad = 0.1, reach = home.reach + pad, cell = Math.max(0.026, reach * 2 / (o.most ?? 96)), n = Math.max(12, Math.ceil(reach * 2 / cell)), x0 = home.x - n * cell / 2, z0 = home.z - n * cell / 2, N = n * n;
  const h = new Float32Array(N), v = new Float32Array(N), wet = new Uint8Array(N), hold = new Float32Array(N), out = new Float32Array(N * 4), c = o.speed ?? 0.62;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const m = home.room(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell); wet[j * n + i] = m > -cell * 0.5 && i > 0 && j > 0 && i < n - 1 && j < n - 1 ? 1 : 0; hold[j * n + i] = m < 0.12 ? 0.986 : 1; }      // (the shallows at the rim take some of it away)
  const R = { n, cell, x0, z0, side: n * cell, h, out, version: 0, awake: 0, clock: 0 }, STEP = Math.min(1 / 60, 0.62 * cell / c), K = (c * STEP / cell) ** 2;
  R.stir = (x, z, strength = 0.2, wide = 0) => {
    const r = Math.max(cell * 1.6, wide || 0.05 + 0.07 * Math.sqrt(strength)), deep = 0.03 * clamp(strength, 0, 3), i0 = Math.max(1, Math.floor((x - r * 2.2 - x0) / cell)), i1 = Math.min(n - 2, Math.ceil((x + r * 2.2 - x0) / cell)), j0 = Math.max(1, Math.floor((z - r * 2.2 - z0) / cell)), j1 = Math.min(n - 2, Math.ceil((z + r * 2.2 - z0) / cell)); if (i1 < i0 || j1 < j0) return false;
    // (a dent with a raised lip, so that as much water stands above the level as is missing below it: the pond keeps what it holds)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * n + i; if (!wet[q]) continue; const dx = x0 + (i + 0.5) * cell - x, dz = z0 + (j + 0.5) * cell - z, s = (dx * dx + dz * dz) / (r * r); h[q] -= deep * (1 - s) * Math.exp(-s); } R.awake = 1; return true;
  };
  const once = () => {
    for (let j = 1; j < n - 1; j++) for (let q = j * n + 1, e = q + n - 2; q < e; q++) { if (!wet[q]) continue; const a = h[q]; v[q] = (v[q] + K * ((wet[q - 1] ? h[q - 1] : a) + (wet[q + 1] ? h[q + 1] : a) + (wet[q - n] ? h[q - n] : a) + (wet[q + n] ? h[q + n] : a) - 4 * a)) * hold[q]; }
    const fade = Math.exp(-STEP * (o.fade ?? 0.75)); let most = 0;
    for (let j = 1; j < n - 1; j++) for (let q = j * n + 1, e = q + n - 2; q < e; q++) { if (!wet[q]) continue; v[q] *= fade; h[q] = (h[q] + v[q]) * 0.9995; const a = h[q] < 0 ? -h[q] : h[q]; if (a > most) most = a; } R.high = most;
  };
  R.step = (dt) => {
    if (!R.awake) return false; R.clock = Math.min(R.clock + dt, STEP * 8); let any = false; while (R.clock >= STEP) { R.clock -= STEP; once(); any = true; } if (!any) return false;
    if (R.high < 2e-5) { h.fill(0); v.fill(0); R.awake = 0; }
    const k = 0.5 / cell, l = 1 / (cell * cell); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = j * n + i, p = q * 4; if (!wet[q]) { out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0; continue; } const a = h[q], w = wet[q - 1] ? h[q - 1] : a, e = wet[q + 1] ? h[q + 1] : a, s = wet[q - n] ? h[q - n] : a, t = wet[q + n] ? h[q + n] : a; out[p] = a; out[p + 1] = (e - w) * k; out[p + 2] = (t - s) * k; out[p + 3] = (w + e + s + t - 4 * a) * l; }
    R.version++; return true;
  };
  R.at = (x, z) => { const X = (x - x0) / cell - 0.5, Z = (z - z0) / cell - 0.5, i = Math.floor(X), j = Math.floor(Z); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 0; const u = X - i, w = Z - j, q = j * n + i; return (h[q] * (1 - u) + h[q + 1] * u) * (1 - w) + (h[q + n] * (1 - u) + h[q + n + 1] * u) * w; };
  R.sum = () => { let s = 0; for (let q = 0; q < N; q++) if (wet[q]) s += h[q]; return s * cell * cell; };      // (cubic metres more than at rest: for tests)
  R.still = () => { h.fill(0); v.fill(0); out.fill(0); R.awake = 0; R.version++; };
  return R;
}
