// Air or water that flows over a patch of the world, seen from above as a sheet: mist that parts for whoever walks through it and closes behind them, ink that
// is drawn out by the koi, wind that runs through tall grass. The method is Stam's (Stable Fluids, 1999; for games, 2003): every step what flows carries itself
// along, is pushed by what moves in it, and is then set right so that as much flows into each little square as flows out.
//
//   const F = createFluid({ nx: 96, nz: 64, cell: 0.12, open: true, channels: 1 })
//   F.stir(x, z, vx, vz, radius, grip)      something moves through it there (metres from the corner of the sheet, metres a second)
//   F.pour(x, z, radius, [amounts])         more of what it carries        F.wind = [x, z]  F.follow = how readily it goes with the wind (a second)
//   F.step(dt)      F.D  what it carries, F.U, F.V  its motion, F.out  for the graphics card: { amount, how fast along x and z, how it turns }
//
// The motion is kept on the edges between the squares (as Harlow and Welch did in 1965), not in their middles: only so do the sums come out even, square by
// square. What is carried goes over those same edges, out of one square and into the next, so none is made and none lost however long it runs; a limiter keeps
// a sharp edge sharp without ringing (van Leer's, 1974). The graphics card's version (../render/fluid2d-gpu.js) does the same sums in the same order.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createFluid(o = {}) {
  const nx = o.nx ?? 64, nz = o.nz ?? 64, h = o.cell ?? 0.15, ch = o.channels ?? 1, open = o.open !== false, U = new Float32Array((nx + 1) * nz), V = new Float32Array(nx * (nz + 1)), U1 = new Float32Array(U.length), V1 = new Float32Array(V.length), P = new Float32Array(nx * nz), D = Array.from({ length: ch }, () => new Float32Array(nx * nz)), R = new Float32Array(nx * nz), solid = o.solid || null;
  const F = { nx, nz, h, ch, U, V, D, P, out: new Float32Array(nx * nz * 4), version: 0, wind: [0, 0], follow: o.follow ?? 0, drag: o.drag ?? 0, rest: o.rest ?? 0, refill: o.refill ?? 0, curl: o.curl ?? 0, rounds: o.rounds ?? 24, spill: 0 };
  const iu = (i, j) => j * (nx + 1) + i, iv = (i, j) => j * nx + i;
  if (F.rest) for (const d of D) d.fill(F.rest);
  // the motion at a point, from the nearest four edges of each kind
  const uAt = (A, x, z) => { const X = clamp(x / h, 0, nx), Z = clamp(z / h - 0.5, 0, nz - 1), i = Math.min(nx - 1, X | 0), j = Math.min(nz - 2 < 0 ? 0 : nz - 2, Z | 0), a = X - i, b = Z - j, q = iu(i, j), w = nx + 1; return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + w] * (1 - a) + A[q + w + 1] * a) * b; };
  const vAt = (A, x, z) => { const X = clamp(x / h - 0.5, 0, nx - 1), Z = clamp(z / h, 0, nz), i = Math.min(nx - 2 < 0 ? 0 : nx - 2, X | 0), j = Math.min(nz - 1, Z | 0), a = X - i, b = Z - j, q = iv(i, j); return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + nx] * (1 - a) + A[q + nx + 1] * a) * b; };
  F.uAt = (x, z) => uAt(U, x, z); F.vAt = (x, z) => vAt(V, x, z); F.at = (x, z, c = 0) => { const X = clamp(x / h - 0.5, 0, nx - 1.001), Z = clamp(z / h - 0.5, 0, nz - 1.001), i = X | 0, j = Z | 0, a = X - i, b = Z - j, q = j * nx + i, A = D[c]; return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + nx] * (1 - a) + A[q + nx + 1] * a) * b; };
  // something `r` wide moves through at (vx, vz): what it touches is carried along with it, as firmly as `grip` says (1: at once)
  F.stir = (x, z, vx, vz, r = 0.4, grip = 0.6) => {
    const go = (A, W, H, ox, oz, vel) => { const i0 = Math.max(0, Math.floor((x - 2 * r) / h - ox)), i1 = Math.min(W - 1, Math.ceil((x + 2 * r) / h - ox)), j0 = Math.max(0, Math.floor((z - 2 * r) / h - oz)), j1 = Math.min(H - 1, Math.ceil((z + 2 * r) / h - oz)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + ox) * h - x, dz = (j + oz) * h - z; if (Math.abs(dx) > 2 * r || Math.abs(dz) > 2 * r) continue; const q = j * W + i; A[q] += (vel - A[q]) * grip * Math.exp(-(dx * dx + dz * dz) / (r * r)); } };
    go(U, nx + 1, nz, 0, 0.5, vx); go(V, nx, nz + 1, 0.5, 0, vz);
  };
  F.pour = (x, z, r, much = [1]) => { const i0 = Math.max(0, Math.floor((x - 2 * r) / h)), i1 = Math.min(nx - 1, Math.ceil((x + 2 * r) / h)), j0 = Math.max(0, Math.floor((z - 2 * r) / h)), j1 = Math.min(nz - 1, Math.ceil((z + 2 * r) / h)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * h - x, dz = (j + 0.5) * h - z; if (Math.abs(dx) > 2 * r || Math.abs(dz) > 2 * r) continue; const k = Math.exp(-(dx * dx + dz * dz) / (r * r)); for (let c = 0; c < ch; c++) { const q = j * nx + i, v = D[c][q] + (much[c] || 0) * k; D[c][q] = v > 0 ? v : 0; } } };
  const rim = () => { if (!open) { for (let j = 0; j < nz; j++) U[iu(0, j)] = U[iu(nx, j)] = 0; for (let i = 0; i < nx; i++) V[iv(i, 0)] = V[iv(i, nz)] = 0; } if (solid) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (solid[j * nx + i]) U[iu(i, j)] = U[iu(i + 1, j)] = V[iv(i, j)] = V[iv(i, j + 1)] = 0; };
  F.div = () => { let most = 0, sum = 0, n = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (solid?.[j * nx + i]) continue; const d = Math.abs((U[iu(i + 1, j)] - U[iu(i, j)] + V[iv(i, j + 1)] - V[iv(i, j)]) / h); sum += d * d; n++; if (d > most) most = d; } return { most, rms: Math.sqrt(sum / n) }; };
  F.sum = (c = 0) => { let s = 0; for (const v of D[c]) s += v; return s * h * h; };

  // as much out as in: the pressure that sees to it, by going over the squares like a chessboard, the white and then the black, a little further than asked (SOR)
  function project(rounds) {
    const w = 1.72; for (let n = 0; n < rounds; n++) for (let odd = 0; odd < 2; odd++) for (let j = 0; j < nz; j++) for (let i = (j + odd) & 1; i < nx; i += 2) {
      const q = j * nx + i; if (solid?.[q]) continue; const l = i > 0 ? !solid?.[q - 1] : open, r = i < nx - 1 ? !solid?.[q + 1] : open, t = j > 0 ? !solid?.[q - nx] : open, b = j < nz - 1 ? !solid?.[q + nx] : open, k = l + r + t + b; if (!k) continue;
      const d = U[iu(i + 1, j)] - U[iu(i, j)] + V[iv(i, j + 1)] - V[iv(i, j)], p = -d / k * w; P[q] += p; if (l) U[iu(i, j)] -= p; if (r) U[iu(i + 1, j)] += p; if (t) V[iv(i, j)] -= p; if (b) V[iv(i, j + 1)] += p; }
  }
  // what is carried, over the edges: how much crosses an edge is told by the motion there and by how the amount falls or rises behind it, but never so much that a new peak is made
  const flux = (A, q, step, v, n1, n2, c) => { if (v === 0) return 0; const up = v > 0 ? q - step : q, a = A[up], b = A[v > 0 ? q : q - step], far = v > 0 ? (n1 ? A[q - 2 * step] : a) : n2 ? A[q + step] : a, d = b - a, e = a - far, lim = d * e > 0 ? 2 * d * e / (d + e) : 0; return v * (a + 0.5 * (1 - Math.abs(v) * c) * lim); };
  function carry(dt) {
    let fast = 0; for (let q = 0; q < U.length; q++) { const a = U[q] < 0 ? -U[q] : U[q]; if (a > fast) fast = a; } for (let q = 0; q < V.length; q++) { const a = V[q] < 0 ? -V[q] : V[q]; if (a > fast) fast = a; } const parts = Math.max(1, Math.ceil(fast * dt * 2.05 / h)), c = dt / parts / h; F.parts = parts;
    for (let n = 0; n < parts; n++) for (const A of D) {
      R.set(A); for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { const v = U[iu(i, j)], q = j * nx + i; if (i === 0 || i === nx) { if (!open || v === 0) continue; const f = v * c * (i === 0 ? (v > 0 ? F.rest : A[q]) : v < 0 ? F.rest : A[q - 1]); if (i === 0) R[q] += f; else R[q - 1] -= f; F.spill += (i === 0 ? f : -f) * h * h; continue; } const f = flux(A, q, 1, v, i > 1, i < nx - 1, c) * c; R[q - 1] -= f; R[q] += f; }
      for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) { const v = V[iv(i, j)], q = j * nx + i; if (j === 0 || j === nz) { if (!open || v === 0) continue; const f = v * c * (j === 0 ? (v > 0 ? F.rest : A[q]) : v < 0 ? F.rest : A[q - nx]); if (j === 0) R[q] += f; else R[q - nx] -= f; F.spill += (j === 0 ? f : -f) * h * h; continue; } const f = flux(A, q, nx, v, j > 1, j < nz - 1, c) * c; R[q - nx] -= f; R[q] += f; }
      A.set(R);
    }
  }
  F.step = (dt) => {
    dt = Math.min(dt, 0.05); if (!(dt > 0)) return; const slow = Math.exp(-F.drag * dt), take = 1 - Math.exp(-F.follow * dt), [wx, wz] = F.wind;
    // it carries its own motion: each edge takes what was upstream of it a moment ago
    for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { const x = i * h, z = (j + 0.5) * h, u = U[iu(i, j)], v = vAt(V, x, z), mx = x - u * dt / 2, mz = z - v * dt / 2; U1[iu(i, j)] = uAt(U, x - uAt(U, mx, mz) * dt, z - vAt(V, mx, mz) * dt); }
    for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5) * h, z = j * h, u = uAt(U, x, z), v = V[iv(i, j)], mx = x - u * dt / 2, mz = z - v * dt / 2; V1[iv(i, j)] = vAt(V, x - uAt(U, mx, mz) * dt, z - vAt(V, mx, mz) * dt); }
    for (let q = 0; q < U.length; q++) U[q] = (U1[q] + (wx - U1[q]) * take) * slow; for (let q = 0; q < V.length; q++) V[q] = (V1[q] + (wz - V1[q]) * take) * slow;
    // what turns is helped to go on turning: a coarse grid would otherwise iron out every eddy (Fedkiw, Stam and Jensen's confinement, 2001)
    if (F.curl > 0) { const w = R; for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) w[j * nx + i] = (V[iv(i + 1, j)] + V[iv(i + 1, j + 1)] - V[iv(i - 1, j)] - V[iv(i - 1, j + 1)] - U[iu(i, j + 1)] - U[iu(i + 1, j + 1)] + U[iu(i, j - 1)] + U[iu(i + 1, j - 1)]) / (4 * h); for (let j = 2; j < nz - 2; j++) for (let i = 2; i < nx - 2; i++) { const q = j * nx + i, gx = Math.abs(w[q + 1]) - Math.abs(w[q - 1]), gz = Math.abs(w[q + nx]) - Math.abs(w[q - nx]), l = Math.hypot(gx, gz) + 1e-5, k = F.curl * h * dt * w[q] / l * 0.5; U[iu(i, j)] -= gz * k; U[iu(i + 1, j)] -= gz * k; V[iv(i, j)] += gx * k; V[iv(i, j + 1)] += gx * k; } }
    rim(); P.fill(0); project(F.rounds); carry(dt);
    if (F.refill > 0) { const k = 1 - Math.exp(-F.refill * dt); for (const A of D) for (let q = 0; q < A.length; q++) A[q] += (F.rest - A[q]) * k; }
    F.version++;
  };
  // for the graphics card: the amount (or the first of them), the motion in the middle of each square, and how it turns
  F.write = () => { const o4 = F.out, A = D[0]; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, p = q * 4; o4[p] = A[q]; o4[p + 1] = (U[iu(i, j)] + U[iu(i + 1, j)]) / 2; o4[p + 2] = (V[iv(i, j)] + V[iv(i, j + 1)]) / 2; o4[p + 3] = ch > 1 ? D[1][q] : 0; } return o4; };
  return F;
}
