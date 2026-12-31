// Where the grass is trodden down: a small map that goes with the eye. Whoever has feet, wheels or a hull hands in where they are; the grass
// there is laid over and pushed aside, and rises again in seconds, more slowly where many have passed.
//
//   const P = createPress({ n: 256, span: 48 });       // E.press. Points a side; metres across (a phone: 128 and 32).   P.wake()  P.sleep()
//   P.step(x, z, radius, depth, dx, dz)                 // here now; depth 0..1 how hard it presses; dx, dz the way it is going (any length)
//   P.tick(dt, x, z)                                    // once a frame: the eye is at x, z; what was laid rises a little
//   P.at(x, z, out)                                     // out: { x, z (which way it is laid, times how far), depth, worn }
//   P.bytes, P.changed                                  // what the shader reads (four bytes a point: way x, way z, depth, worn), and whether it differs from last time
//
// A point of the land lies always at the same place of the map (it wraps round), so nothing slides as the eye moves on; what leaves on one
// side is forgotten. Only patches in which something is still lying are worked on: with nobody about, a frame costs nothing.
const PATCH = 16, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RISE = 4.5, SLOWER = 4, HEAL = 80;      // seconds in which two thirds of it have risen; how much longer where it is worn through; seconds until a worn place is forgotten

export function createPress(o = {}) {
  const n = o.n || 256, span = o.span || 48, c = span / n, m = n / PATCH, live = new Uint8Array(m * m), slow = new Float32Array(33); let wx, wz, down, worn, bytes;
  const P = { n, span, cell: c, on: false, bytes: null, changed: true, lively: 0, x: 0, z: 0 }; let i0 = -n / 2, j0 = -n / 2;      // (the corner of the land that is held)
  // it takes no room and no time until there is grass to be trodden: whoever has feet may hand them in all the same
  P.wake = () => { if (P.on) return P; P.on = true; if (!wx) { wx = new Float32Array(n * n); wz = new Float32Array(n * n); down = new Float32Array(n * n); worn = new Float32Array(n * n); bytes = P.bytes = new Uint8Array(n * n * 4); } P.clear(); return P; };
  P.sleep = () => { P.on = false; };
  const put = (k) => { const x = wx[k], z = wz[k], q = k * 4; bytes[q] = 128 + 127 * (x < 0 ? -Math.sqrt(-x) : Math.sqrt(x)) + 0.5 | 0; bytes[q + 1] = 128 + 127 * (z < 0 ? -Math.sqrt(-z) : Math.sqrt(z)) + 0.5 | 0; bytes[q + 2] = Math.sqrt(down[k]) * 255 + 0.5 | 0; bytes[q + 3] = worn[k] * 255 + 0.5 | 0; };      // (as roots: fine steps where it is nearly up again)
  const wipe = (i, j) => { const k = (((j % n) + n) % n) * n + ((i % n) + n) % n; if (down[k] || worn[k]) { wx[k] = wz[k] = down[k] = worn[k] = 0; put(k); P.changed = true; } };
  P.step = (x, z, radius = 0.3, depth = 1, dx = 0, dz = 0) => {
    if (!P.on) return; const R = radius + c * 0.6, a0 = Math.max(i0, Math.floor((x - R) / c)), a1 = Math.min(i0 + n - 1, Math.floor((x + R) / c)), b0 = Math.max(j0, Math.floor((z - R) / c)), b1 = Math.min(j0 + n - 1, Math.floor((z + R) / c)), go = Math.hypot(dx, dz), gx = go > 0.02 ? dx / go : 0, gz = go > 0.02 ? dz / go : 0; if (a0 > a1 || b0 > b1) return;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      const ox = (i + 0.5) * c - x, oz = (j + 0.5) * c - z, d = Math.hypot(ox, oz); if (d >= R) continue; const t = clamp((R - d) / (R * 0.45), 0, 1), want = depth * t * t * (3 - 2 * t), jj = ((j % n) + n) % n, ii = ((i % n) + n) % n, k = jj * n + ii, was = down[k]; if (want <= was) continue;
      const side = go > 0.02 ? 0.75 : 1, l = d > 1e-3 ? d / R / d * side : 0, vx = ox * l * 1.4 + gx, vz = oz * l * 1.4 + gz, len = Math.hypot(vx, vz) || 1, keep = was / want * 0.5;      // (pushed aside from under it, and forward the way it goes; what was laid one way already keeps some of that)
      const nx = vx / len * want * (1 - keep) + wx[k] * keep, nz = vz / len * want * (1 - keep) + wz[k] * keep; wx[k] = clamp(nx, -1, 1); wz[k] = clamp(nz, -1, 1); worn[k] = Math.min(1, worn[k] + (want - was) * 0.07); down[k] = want; put(k); live[(jj / PATCH | 0) * m + (ii / PATCH | 0)] = 1; P.changed = true;
    }
  };
  P.tick = (dt, x = P.x, z = P.z) => {
    if (!P.on) return; P.x = x; P.z = z; const i1 = Math.floor(x / c) - n / 2, j1 = Math.floor(z / c) - n / 2;
    if (i1 !== i0 || j1 !== j0) {
      if (P.lively && (Math.abs(i1 - i0) >= n || Math.abs(j1 - j0) >= n)) { for (let k = 0; k < n * n; k++) if (down[k] || worn[k]) { wx[k] = wz[k] = down[k] = worn[k] = 0; put(k); } live.fill(0); P.changed = true; }
      else if (P.lively) { for (let i = Math.min(i0, i1); i < Math.max(i0, i1); i++) { const gone = i1 > i0 ? i : i + n; for (let j = j0; j < j0 + n; j++) wipe(gone, j); } for (let j = Math.min(j0, j1); j < Math.max(j0, j1); j++) { const gone = j1 > j0 ? j : j + n; for (let i = i0; i < i0 + n; i++) wipe(i, gone); } }
      i0 = i1; j0 = j1;
    }
    if (dt <= 0) return; for (let q = 0; q <= 32; q++) slow[q] = Math.exp(-dt / (RISE * (1 + SLOWER * q / 32))); const heal = Math.exp(-dt / HEAL); let n1 = 0;
    for (let p = 0; p < m * m; p++) {
      if (!live[p]) continue; const ox = p % m * PATCH, oz = (p / m | 0) * PATCH; let any = 0;
      for (let j = oz; j < oz + PATCH; j++) for (let k = j * n + ox, e = k + PATCH; k < e; k++) {
        const d = down[k], w = worn[k]; if (d === 0 && w === 0) continue; any = 1; const s = slow[w * 32 | 0]; let d1 = d * s; if (d1 < 0.002) d1 = 0; const g = d1 === 0 ? 0 : s; down[k] = d1; wx[k] *= g; wz[k] *= g; worn[k] = w * heal < 0.01 ? 0 : w * heal; put(k);
      }
      if (any) { n1++; P.changed = true; } else live[p] = 0;
    }
    P.lively = n1;
  };
  P.at = (x, z, out) => { if (!P.on) { out.x = out.z = out.depth = out.worn = 0; return out; } const i = Math.floor(x / c), j = Math.floor(z / c); if (i < i0 || j < j0 || i >= i0 + n || j >= j0 + n) { out.x = out.z = out.depth = out.worn = 0; return out; } const k = (((j % n) + n) % n) * n + ((i % n) + n) % n; out.x = wx[k]; out.z = wz[k]; out.depth = down[k]; out.worn = worn[k]; return out; };
  P.clear = () => { wx.fill(0); wz.fill(0); down.fill(0); worn.fill(0); live.fill(0); for (let k = 0; k < n * n; k++) put(k); P.changed = true; P.lively = 0; };
  return P;
}

// Things that lie or roll on the ground press it over their whole length: a row of rounds along the longer side. yaw: how it is turned; w, d: metres across and along (at its own scale); up: how far its underside is off the ground
export function layDown(P, x, z, yaw, w, d, up, dx = 0, dz = 0) {
  if (up > 0.3) return; const r = Math.min(w, d) / 2, long = Math.max(w, d) / 2 - r, along = w > d, sx = Math.sin(yaw), cz = Math.cos(yaw), ax = along ? cz : sx, az = along ? -sx : cz, k = long > 0 ? Math.min(24, Math.ceil(long * 2 / Math.max(0.25, r))) : 0, deep = up < 0.12 ? 1 : 1 - (up - 0.12) / 0.18;
  for (let q = 0; q <= k; q++) { const t = k ? (q / k * 2 - 1) * long : 0; P.step(x + ax * t, z + az * t, r * 1.06 + 0.05, deep, dx, dz); }
}
