// The water of a wave tank: a basin with a floor of any shape, seen from above as a net of squares, each holding so much water. It runs from where it stands high to where it stands low, it carries
// its own push along, and it wets what was dry. (The shallow water equations of Saint-Venant, 1871, on a net where heights stand in the middle of squares and speeds on their sides; the steps
// keep the water, its push across a jump and a lake at rest: Stelling and Duinmeijer 2003. Edges that let waves out again, or send them in: Flather 1976.) No drawing, no page: it runs anywhere.
//
//   const T = createTank({ nx, nz, cell, level });       cell: metres a square is wide; level: how high water stands when it rests
//   T.lay((x, z) => height, (x, z) => depth?)            the floor, in metres from the bottom; x and z from the middle of the tank. Water lies in it up to the level, or so deep as is said
//   T.edges = { left, right, near, far }                 'wall' or 'open': waves go out there
//   T.maker = { high, every, on }                        a paddle along the left side that sends in waves: metres from trough to crest, seconds from one to the next
//   T.steepen = false                                    low waves: none leans forward, whatever its height (the equations without what makes them do so), for looking at how waves cross and bend
//   T.step(dt)    T.drop(x, z, r, much)    T.pour(x, z, r, litres a second * dt...)    T.raise(x, z, r, by)    T.push(x, z, r, vx, vz)
//   T.heightAt(x, z), T.depthAt(x, z), T.at(x, z, t, out): what floats asks (engine/play/float.js)      T.volume()
// What it cannot do: in so shallow a picture of water all waves of one depth run equally fast, so a long wave of great height leans forward and becomes a step, as in a real shallow tank, and
// short ripples do not spread out behind long ones, as they do over deep water.
const G = 9.81, THIN = 1e-3;
export function createTank(o) {
  const nx = o.nx, nz = o.nz, c = o.cell, n = nx * nz, W = nx * c, D = nz * c, b = new Float32Array(n), h = new Float32Array(n), u = new Float32Array((nx + 1) * nz), v = new Float32Array(nx * (nz + 1)), qx = new Float32Array(u.length), qz = new Float32Array(v.length), u2 = new Float32Array(u.length), v2 = new Float32Array(v.length), foam = new Float32Array(n), foam2 = new Float32Array(n), turned = new Float32Array(n);
  const T = { nx, nz, cell: c, width: W, depth: D, level: o.level ?? 1, bed: b, h, u, v, foam, time: 0, edges: { left: 'wall', right: 'wall', near: 'wall', far: 'wall' }, maker: { high: 0, every: 1.2, on: false }, rough: 0.008, steepen: true, ran: 0, origin: [0, 0, 0], changed: 0 };
  const X = (i) => (i + 0.5) * c - W / 2, Z = (j) => (j + 0.5) * c - D / 2, max = Math.max, min = Math.min, abs = Math.abs, sqrt = Math.sqrt;
  T.lay = (floor, water) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, x = X(i), z = Z(j); b[q] = floor(x, z); h[q] = max(0, water ? water(x, z, b[q]) : T.level - b[q]); } u.fill(0); v.fill(0); qx.fill(0); qz.fill(0); foam.fill(0); T.time = 0; T.changed++; };
  T.volume = () => { let s = 0; for (let q = 0; q < n; q++) s += h[q]; return s * c * c; };
  T.fastest = () => { let m = 0.1; for (let q = 0; q < n; q++) if (h[q] > m) m = h[q]; let s = 0; for (let q = 0; q < u.length; q++) if (abs(u[q]) > s) s = abs(u[q]); for (let q = 0; q < v.length; q++) if (abs(v[q]) > s) s = abs(v[q]); return sqrt(G * m) + s; };

  // an edge that lets waves out: what stands above the level there runs away as fast as a wave would; asked to, it brings a wave in with it
  const coming = (t) => { const M = T.maker; if (!M.on || !(M.high > 0)) return 0; const k = min(1, t / M.every); return M.high / 2 * k * Math.sin(2 * Math.PI * t / M.every); };
  function once(dt) {
    const k = dt / c, E = T.edges, low = !T.steepen, pull = low ? 0 : 1, come = coming(T.time + dt / 2), sends = T.maker.on && T.maker.high > 0;
    // ---- how much runs over each side between two squares: as deep as it stands on the side it comes from, over the higher of the two floors
    for (let j = 0; j < nz; j++) { const r = j * nx, ru = j * (nx + 1);
      for (let i = 1; i < nx; i++) { const L = r + i - 1, R = L + 1, s = u[ru + i], top = max(b[L], b[R]), up = s >= 0 ? b[L] + h[L] : b[R] + h[R], d = max(0, up - top); qx[ru + i] = s * (low && d > 0.05 && T.level - top > 0.12 ? T.level - top : d); }
      { const q = r, d = h[q]; let s = 0; if ((E.left === 'open' || sends) && d > THIN) { const cc = sqrt(G / max(d, 0.05)); s = cc * come - cc * (b[q] + d - T.level - come); } u[ru] = s; qx[ru] = s * max(d, 0); }
      { const q = r + nx - 1, d = h[q]; let s = 0; if (E.right === 'open' && d > THIN) s = sqrt(G / max(d, 0.05)) * (b[q] + d - T.level); u[ru + nx] = s; qx[ru + nx] = s * d; } }
    for (let j = 1; j < nz; j++) { const r = j * nx; for (let i = 0; i < nx; i++) { const L = r + i - nx, R = r + i, s = v[r + i], top = max(b[L], b[R]), up = s >= 0 ? b[L] + h[L] : b[R] + h[R], d = max(0, up - top); qz[r + i] = s * (low && d > 0.05 && T.level - top > 0.12 ? T.level - top : d); } }
    for (let i = 0; i < nx; i++) { const a = i, e = (nz - 1) * nx + i, f = nz * nx + i; let s = 0, t = 0; if (E.far === 'open' && h[a] > THIN) s = -sqrt(G / max(h[a], 0.05)) * (b[a] + h[a] - T.level); if (E.near === 'open' && h[e] > THIN) t = sqrt(G / max(h[e], 0.05)) * (b[e] + h[e] - T.level); v[a] = s; qz[a] = s * h[a]; v[f] = t; qz[f] = t * h[e]; }
    // (no square gives more than it has: what would leave too fast is held back, and what its neighbour gets with it)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, l = j * (nx + 1) + i, out = (max(0, qx[l + 1]) + max(0, -qx[l]) + max(0, qz[q + nx]) + max(0, -qz[q])) * k; if (out > h[q]) { const s = h[q] / out; if (qx[l + 1] > 0) qx[l + 1] *= s; if (qx[l] < 0) qx[l] *= s; if (qz[q + nx] > 0) qz[q + nx] *= s; if (qz[q] < 0) qz[q] *= s; } }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, l = j * (nx + 1) + i; h[q] = max(0, h[q] - k * (qx[l + 1] - qx[l] + qz[q + nx] - qz[q])); }
    // ---- and what that does to how fast it runs: down the slope of the surface, carrying its push with it, held back a little by the floor
    const rough = G * T.rough * T.rough;
    for (let j = 0; j < nz; j++) { const r = j * nx, ru = j * (nx + 1); u2[ru] = u[ru]; u2[ru + nx] = u[ru + nx];
      for (let i = 1; i < nx; i++) { const L = r + i - 1, R = L + 1, f = ru + i, hL = h[L], hR = h[R], eL = b[L] + hL, eR = b[R] + hR, top = max(b[L], b[R]), d = max(eL, eR) - top; if (d <= THIN || (hL <= THIN && eR <= b[L]) || (hR <= THIN && eL <= b[R])) { u2[f] = 0; continue; }
        const s = u[f], mean = max((hL + hR) / 2, THIN), a = (qx[f - 1] + qx[f]) / 2, e = (qx[f] + qx[f + 1]) / 2, w = (qz[L] + qz[R]) / 2, y = (qz[L + nx] + qz[R + nx]) / 2;
        const ua = a >= 0 ? u[f - 1] : s, ue = e >= 0 ? s : u[f + 1], uw = w >= 0 ? (j > 0 ? u[f - nx - 1] : s) : s, uy = y >= 0 ? s : (j < nz - 1 ? u[f + nx + 1] : s), carry = (e * (ue - s) - a * (ua - s) + y * (uy - s) - w * (uw - s)) / mean;
        let next = s - k * (carry * pull + G * (eR - eL)); const cross = (v[L] + v[R] + v[L + nx] + v[R + nx]) / 4; next /= 1 + dt * rough * sqrt(s * s + cross * cross) / (mean * Math.cbrt(mean)); u2[f] = next; } }
    for (let i = 0; i < nx; i++) { v2[i] = v[i]; v2[nz * nx + i] = v[nz * nx + i]; }
    for (let j = 1; j < nz; j++) { const r = j * nx; for (let i = 0; i < nx; i++) { const f = r + i, L = f - nx, R = f, hL = h[L], hR = h[R], eL = b[L] + hL, eR = b[R] + hR, top = max(b[L], b[R]), d = max(eL, eR) - top; if (d <= THIN || (hL <= THIN && eR <= b[L]) || (hR <= THIN && eL <= b[R])) { v2[f] = 0; continue; }
      const s = v[f], mean = max((hL + hR) / 2, THIN), a = (qz[f - nx] + qz[f]) / 2, e = (qz[f] + qz[f + nx]) / 2, l = (j - 1) * (nx + 1) + i, m = l + nx + 1, w = (qx[l] + qx[m]) / 2, y = (qx[l + 1] + qx[m + 1]) / 2;
      const va = a >= 0 ? v[f - nx] : s, ve = e >= 0 ? s : v[f + nx], vw = w >= 0 ? (i > 0 ? v[f - 1] : s) : s, vy = y >= 0 ? s : (i < nx - 1 ? v[f + 1] : s), carry = (e * (ve - s) - a * (va - s) + y * (vy - s) - w * (vw - s)) / mean;
      let next = s - k * (carry * pull + G * (eR - eL)); const cross = (u[l] + u[l + 1] + u[m] + u[m + 1]) / 4; next /= 1 + dt * rough * sqrt(s * s + cross * cross) / (mean * Math.cbrt(mean)); v2[f] = next; } }
    u.set(u2); v.set(v2); T.time += dt; calm(dt, sends);
  }
  // (a wave that comes at an open edge aslant is not let out whole: over the last metre and a half before it what is left of it is laid to rest, little by little)
  const WIDE = 15, soft = new Float32Array(WIDE); for (let i = 0; i < WIDE; i++) soft[i] = 5 * ((WIDE - i) / WIDE) ** 2;
  function calm(dt, sends) {
    const E = T.edges, lay = (q, l, i) => { if (h[q] <= THIN || b[q] > T.level) return; const s = soft[i] * dt; h[q] += (T.level - b[q] - h[q]) * s; u[l] *= 1 - s; v[q] *= 1 - s; }, m = Math.min(WIDE, nx >> 3, nz >> 2);
    for (let i = 0; i < m; i++) { if (E.right === 'open') for (let j = 0; j < nz; j++) { const x = nx - 1 - i; lay(j * nx + x, j * (nx + 1) + x + 1, i); } if (E.left === 'open' && !sends) for (let j = 0; j < nz; j++) lay(j * nx + i, j * (nx + 1) + i, i);
      const from = sends ? 40 : 0; if (E.far === 'open') for (let x = from; x < nx; x++) lay(i * nx + x, i * (nx + 1) + x, i); if (E.near === 'open') for (let x = from; x < nx; x++) { const j = nz - 1 - i; lay(j * nx + x, j * (nx + 1) + x, i); } } }
  // foam: where water runs together hard it is beaten white; the white goes with the water, and is gone after some seconds
  function whiten(dt) {
    const kept = Math.exp(-dt / 1.6); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, l = j * (nx + 1) + i, d = h[q]; if (d < 0.004) { foam2[q] = 0; continue; }
      const us = (u[l] + u[l + 1]) / 2, vs = (v[q] + v[q + nx]) / 2, div = (u[l + 1] - u[l] + v[q + nx] - v[q]) / c, cc = sqrt(G * d), beat = max(0, -div * c / cc - 0.055), x = min(nx - 1.001, max(0, i - us * dt / c)), z = min(nz - 1.001, max(0, j - vs * dt / c)), i0 = x | 0, j0 = z | 0, fx = x - i0, fz = z - j0, p = j0 * nx + i0;
      foam2[q] = min(1, ((foam[p] * (1 - fx) + foam[p + 1] * fx) * (1 - fz) + (foam[p + nx] * (1 - fx) + foam[p + nx + 1] * fx) * fz) * kept + beat * dt * 34); }
    foam.set(foam2); }
  let owed = 0; T.step = (dt) => { const most = 0.66 * c / T.fastest(), m = max(1, Math.ceil(dt / most)); for (let i = 0; i < m; i++) once(dt / m); T.ran = m; if ((owed += dt) > 0.03) { whiten(owed); owed = 0; } };

  const round = (x, z, r, f) => { const i0 = max(0, Math.floor((x - r + W / 2) / c)), i1 = min(nx - 1, Math.ceil((x + r + W / 2) / c)), j0 = max(0, Math.floor((z - r + D / 2) / c)), j1 = min(nz - 1, Math.ceil((z + r + D / 2) / c)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = ((X(i) - x) ** 2 + (Z(j) - z) ** 2) / (r * r); if (q < 1) f(j * nx + i, (1 - q) * (1 - q), i, j); } };
  // a stone: the water is pressed down in the middle and stands up round it, and there is as much of it as before
  T.drop = (x, z, r, much) => { let took = 0, room = 0; round(x, z, r * 0.62, (q, w) => { const a = min(h[q] * 0.7, much * w); h[q] -= a; took += a; }); round(x, z, r, (q, w, i, j) => { if (h[q] > THIN && Math.hypot(X(i) - x, Z(j) - z) > r * 0.5) room += w; }); if (room > 0) round(x, z, r, (q, w, i, j) => { if (h[q] > THIN && Math.hypot(X(i) - x, Z(j) - z) > r * 0.5) h[q] += took * w / room; }); };
  T.pour = (x, z, r, cubic) => { let s = 0; round(x, z, r, (q, w) => { if (b[q] < 50) s += w; }); if (s > 0) round(x, z, r, (q, w) => { if (b[q] < 50) h[q] = max(0, h[q] + cubic * w / s / (c * c)); }); };
  // the floor is raised or dug: water that lies on it goes up or down with it, and runs off by itself
  T.raise = (x, z, r, by) => { round(x, z, r, (q, w) => { if (b[q] < 50) { const was = b[q], now = min(max(was + by * w, 0), o.top ?? 2.4); b[q] = now; } }); T.changed++; };
  T.push = (x, z, r, vx, vz) => { round(x, z, r, (q, w, i, j) => { if (h[q] < 0.01) return; const l = j * (nx + 1) + i; if (i > 0) u[l] += (vx - u[l]) * w * 0.5; if (j > 0) v[q] += (vz - v[q]) * w * 0.5; }); };

  // ---- for whatever asks in the world's own measure (origin: where the tank's middle and its bottom stand in the world)
  const look = (a, x, z, dry) => { const i = min(nx - 1.001, max(0, (x + W / 2) / c - 0.5)), j = min(nz - 1.001, max(0, (z + D / 2) / c - 0.5)), i0 = i | 0, j0 = j | 0, fx = i - i0, fz = j - j0, p = j0 * nx + i0; let s = 0, w = 0; for (const [q, k] of [[p, (1 - fx) * (1 - fz)], [p + 1, fx * (1 - fz)], [p + nx, (1 - fx) * fz], [p + nx + 1, fx * fz]]) if (dry || h[q] > THIN) { s += a(q) * k; w += k; } return w > 0 ? s / w : null; };
  const top = (q) => b[q] + h[q]; T.topAt = (x, z) => look(top, x, z) ?? look((q) => b[q], x, z, true); T.deepAt = (x, z) => look((q) => h[q], x, z, true); T.floorAt = (x, z) => look((q) => b[q], x, z, true);
  const inside = (x, z) => abs(x) < W / 2 && abs(z) < D / 2, flat = { height: 0.3, length: 3, chop: 0, direction: Math.PI / 2, still: false, raise: 0, fold: 0, crest: 0.2, wind: 1, current: null }; T.waves = { ...flat, get level() { return T.origin[1] + T.level; },
    depthAt: (x, z) => T.deepAt(x - T.origin[0], z - T.origin[2]), heightAt: (x, z) => (inside(x - T.origin[0], z - T.origin[2]) ? T.origin[1] + T.topAt(x - T.origin[0], z - T.origin[2]) : -1e3),
    at: (x, z, t, out = {}) => { const px = x - T.origin[0], pz = z - T.origin[2], n0 = out.n ||= [0, 1, 0], v0 = out.v ||= [0, 0, 0]; n0[0] = n0[2] = v0[0] = v0[1] = v0[2] = 0; n0[1] = 1; out.fold = 0; if (!inside(px, pz)) { out.y = -1e3; return out; } const y = T.topAt(px, pz), d = T.deepAt(px, pz); out.y = T.origin[1] + y; if (d < 0.02) return out;
      const e = c, gx = (T.topAt(px + e, pz) - T.topAt(px - e, pz)) / (2 * e), gz = (T.topAt(px, pz + e) - T.topAt(px, pz - e)) / (2 * e), l = Math.hypot(gx, 1, gz), i = min(nx - 1, max(0, ((px + W / 2) / c) | 0)), j = min(nz - 1, max(0, ((pz + D / 2) / c) | 0)), q = j * nx + i, r = j * (nx + 1) + i; n0[0] = -gx / l; n0[1] = 1 / l; n0[2] = -gz / l; v0[0] = (u[r] + u[r + 1]) / 2; v0[2] = (v[q] + v[q + nx]) / 2; return out; } };
  return T;
}

// ---- what stands in the tank: each lays its floor, says how high the water stands, where waves may go out, and what the paddle does
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, WALL = 99;
export const SIZE = { nx: 240, nz: 150, cell: 0.1 };      // 24 m by 15 m
export const TANKS = {
  open: { steepen: false, label: 'Open water', about: 'An even floor, a metre down, and edges that let waves out. Tap to make rings.', level: 1, edges: 'open', floor: () => 0, maker: { high: 0.12, every: 1.1, on: false } },
  gaps: { steepen: false, label: 'Two gaps', about: 'Straight waves meet a wall with two gaps. Behind it the two sets of rings help each other along some lines and cancel along others.', level: 0.8, edges: 'open', floor: (x, z) => (Math.abs(x + 5) < 0.16 && Math.abs(Math.abs(z) - 2) > 0.5 ? WALL : 0), maker: { high: 0.14, every: 0.62, on: true } },
  harbour: { steepen: false, label: 'Harbour', about: 'Two moles with a mouth between them. Try another time between waves: at some of them the harbour itself begins to swing.', level: 1, edges: 'open', floor: (x, z) => { const wall = (ax, az, bx, bz, w) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, z - az - dz * t) < w; }; if (wall(1, -7.5, 1, -1.2, 0.3) || wall(1, 7.5, -1.6, 0.9, 0.3)) return WALL; return x > 1 ? sm(7.5, 11.4, x) * 1.5 : 0; }, maker: { high: 0.16, every: 1.5, on: true } },
  shoal: { steepen: false, label: 'Shoal', about: 'A round hill under the water. Waves go slower over it, so they bend in from both sides and meet behind it, as light does behind a lens.', level: 0.8, edges: 'open', floor: (x, z) => 0.68 * sm(3.4, 0.4, Math.hypot(x + 4, z)), maker: { high: 0.07, every: 0.85, on: true } },
  island: { label: 'Island', about: 'One long wave runs at an island, goes round it on both sides and climbs its back, where nobody looked for it.', level: 0.7, edges: 'open', floor: (x, z) => { const r = Math.hypot(x - 1.5, z * 0.92) * (1 + 0.07 * Math.sin(3 * Math.atan2(z, x - 1.5) + 1)); return 1.3 * sm(4.3, 0.5, r); }, water: (x, z, b) => 0.7 + 0.34 * Math.exp(-(((x + 9.5) / 1.3) ** 2)) - b, maker: { high: 0.1, every: 2.4, on: false } },
  dam: { label: 'Dam break', about: 'A wall of water is let go above a dry bed with a few blocks standing on it.', level: 0.25, edges: 'wall', right: 'wall', floor: (x, z) => { for (const [bx, bz, r] of [[-0.5, -2.6, 0.6], [-0.5, 2.6, 0.6], [3, 0, 0.75], [6.4, -3.6, 0.6], [6.4, 3.6, 0.6]]) if (Math.abs(x - bx) < r && Math.abs(z - bz) < r) return 1.9; return 0; }, water: (x) => (x < -6 ? 1.5 : 0), maker: { high: 0.1, every: 2, on: false } },
  river: { label: 'River', about: 'Water is poured in at the top of a winding bed and finds its way down. Dig, or raise a bank, and it takes another.', level: 0.1, edges: 'wall', right: 'fall', floor: (x, z) => { const mid = 2.7 * Math.sin(x * 0.42 + 0.6), d = Math.abs(z - mid), slope = (12 - x) * 0.032; return Math.min(1.6, 0.06 + slope + 0.72 * sm(0.7, 2.3, d) + 0.05 * Math.sin(x * 2.1) * Math.sin(z * 2.4)); }, water: (x, z) => 0, springs: [{ x: -11.4, z: 2.7 * Math.sin(-11.4 * 0.42 + 0.6), r: 0.7, much: 0.5 }], maker: { high: 0.1, every: 2, on: false } },
};
export function fillTank(T, id) { const K = TANKS[id] || TANKS.open, e = K.edges; T.level = K.level; T.springs = (K.springs || []).map((s) => ({ ...s })); T.drains = K.right === 'fall'; T.edges = { left: e, right: K.right === 'fall' ? 'wall' : K.right || e, near: e, far: e }; T.maker = { ...K.maker }; T.steepen = K.steepen ?? true; T.kind = id; T.lay(K.floor, K.water); return T; }
export function runTank(T, dt) { for (const s of T.springs || []) T.pour(s.x, s.z, s.r, s.much * dt); T.step(dt); if (T.drains) for (let j = 0; j < T.nz; j++) { const q = j * T.nx + T.nx - 1; T.h[q] *= 0.6; T.h[q - 1] *= 0.9; } }
