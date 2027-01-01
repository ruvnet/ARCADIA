// Which grass is drawn just now: the squares of the land round the eye, near ones quartered as often as it takes, those out of view or behind a
// hill left out, and for each how many of its blades (numbers.js: a square is thinned by drawing the first part of its list). What comes out
// is a list of blocks of so many blades (TIERS block), which is all the graphics card is told; nothing is made or kept for a square.
//
//   const L = createLister({ field, lie, tier });
//   L.look({ eye, planes, zoom, high })     // planes: 24 numbers, six planes pointing inward, or null; zoom: see zoomOf; high: grass may stand this far above its root
//   L.rows (Float32Array, four numbers a block: square x, square z, the first blade, the step to the next), L.counts [near, further, far], L.starts, L.blocks, L.squares
//   L.tier     // the tier's numbers as they are just now: its `from` goes out as far as there is room to draw more, and in where there is not. Whoever asks how many blades stand somewhere (sow.js density, lone, broader) asks with this one
//
// Which of its blades are drawn is not decided here but by each blade for itself, by how far off it stands; so nothing changes when a square is
// quartered or put together again, or goes over from one count of joints to the next (by then its blades have already taken the simpler shape).
import { TILE, SQ, PER_M2, begin, deeper } from './numbers.js';
import { density, broader, sides, corners } from './sow.js';

const DEEP = 4;      // a square is quartered so often at most: down to a metre
const EDGE = 0.9, LEAN = 0.5;    // a blade leans this far out of its square at most, metres, and by this share of how tall the grass is

// The distances in TIERS are for a picture 1080 high seen through a lens of 34 degrees. A longer lens or more pixels show as much from further off
export const zoomOf = (fov, height) => Math.max(0.42, Math.min(1.8, Math.tan(fov / 2) / Math.tan(17 * Math.PI / 180) * 1080 / Math.max(200, height)));

// The six sides of what a camera sees, pointing inward, from its view and projection matrix. zero: whether its near side is at depth 0 (WebGPU) or -1 (WebGL)
export function sidesOf(m, P, zero) {
  for (let k = 0; k < 6; k++) { const q = k >> 1, s = k & 1 ? -1 : 1, half = k === 4 && zero ? 0 : 1, a = m[3] * half + m[q] * s, b = m[7] * half + m[4 + q] * s, c = m[11] * half + m[8 + q] * s, d = m[15] * half + m[12 + q] * s, l = Math.sqrt(a * a + b * b + c * c) || 1; P[k * 4] = a / l; P[k * 4 + 1] = b / l; P[k * 4 + 2] = c / l; P[k * 4 + 3] = d / l; }
  return P;
}

// where a square of the land has its numbers (field.js tiles), or -1. (A land that goes along with the eye finds them itself: roam.js)
export const squareOf = (T, i, j) => { if (T.at) return T.at(i, j); const a = i + T.of, b = j + T.of; return a < 0 || b < 0 || a >= T.n || b >= T.n ? -1 : b * T.n + a; };

export function createLister({ field, lie, tier, seed = 1, cap }) {
  const BLOCK = tier.block, cut = tier.cut, F = field, T = F.tiles, roof = (cap || tier.roots || tier.most * tier.listed / tier.tips) / BLOCK, room = Math.ceil(roof * 1.5), near = [new Float32Array(room * 4), new Float32Array(room * 4), new Float32Array(room * 4)], L = { rows: new Float32Array(room * 4), room, block: BLOCK, counts: [0, 0, 0], starts: [0, 0, 0], blocks: 0, squares: 0, hidden: 0, over: false, tier: { ...tier } }, each = tier.joints.map((j, l) => sides(tier, l) * BLOCK), turn = tier.joints.map((j, l) => corners(tier, l) * BLOCK / (tier.corners || 1e12)), least = tier.triangles * tier.listed;
  const reach = Math.ceil(tier.reach * 2.4 / TILE) + 1, ring = []; for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) ring.push([i, j, Math.hypot(i, j)]); ring.sort((a, b) => a[2] - b[2]);      // (nearest first: what is in front is drawn first)
  let P = null, ex = 0, ey = 0, ez = 0, zoom = 1, high = 1.7, tx = 0, tz = 0, seedAt = 0; const now = new Float64Array(5);      // (of the square in hand: how thick, its lowest and its highest, how far its blades lean out of it; and how many roots, by all accounts, are there and in view so far. Kept in an array: a number that changes a thousand times a frame would else be made anew each time)
  // is this box in view (x0..x1, y0..y1, z0..z1)? 0: no, 1: some of it may be, 2: all of it is
  const seen = (x0, y0, z0, x1, y1, z1) => { if (!P) return 2; let all = 2; for (let k = 0; k < 24; k += 4) { const a = P[k], b = P[k + 1], c = P[k + 2], e = P[k + 3]; if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + e < 0) return 0; if (a * (a > 0 ? x0 : x1) + b * (b > 0 ? y0 : y1) + c * (c > 0 ? z0 : z1) + e < 0) all = 1; } return all; };
  // Does the land itself stand between the eye and all of this square? Looked for along five lines, to its corners and its middle, at the height of
  // the tallest grass in it: only if every one of them is stopped, and by more than a hand's breadth
  const behind = (x0, z0, y) => {
    for (let q = 0; q < 5; q++) { const px = q === 4 ? x0 + TILE / 2 : x0 + (q & 1) * TILE, pz = q === 4 ? z0 + TILE / 2 : z0 + (q >> 1) * TILE, dx = px - ex, dz = pz - ez, dy = y - ey, l = Math.hypot(dx, dz); let shut = false;
      for (let s = 4; s < l - TILE * 0.75; s += Math.max(3, s * 0.12)) { const t = s / l; if (lie.near(ex + dx * t, ez + dz * t) > ey + dy * t + 0.25) { shut = true; break; } } if (!shut) return false; }
    return true;
  };
  const put = (l, first, step, n) => { const a = near[l]; for (let j = 0; j < n; j += BLOCK) { if (L.counts[l] >= room) { L.over = true; return; } const k = L.counts[l]++ * 4; a[k] = tx; a[k + 1] = tz; a[k + 2] = first + j * step; a[k + 3] = step; } };
  // a square (depth 0) or one of its quarters, at (qx, qz) of the 2^depth a side; code: its place in the square's list; s: what chance has made of the way to it.
  // Each goes by what grows in it and how the ground lies in it (field.js finer), not by the most there is anywhere in the whole square
  const visit = (depth, code, s, qx, qz, was) => {
    const size = TILE / (1 << depth), x0 = tx * TILE + qx * size, z0 = tz * TILE + qz * size; let thick = now[0], lo = now[1], hi = now[2], out = now[3], stand = 0;
    if (depth) { const e = T.finer[Math.min(depth, T.finer.length - 1)], up = Math.max(0, depth - T.finer.length + 1), k = (((T.at ? tz & T.n - 1 : tz + T.of) << depth) + qz >> up) * e.n + (((T.at ? tx & T.n - 1 : tx + T.of) << depth) + qx >> up); thick = e.thick[k]; if (thick < 0.02) return; const tall = e.tall[k]; lo = e.lo[k]; stand = tall * high + 0.1; hi = e.hi[k] + stand; out = Math.min(EDGE, 0.1 + tall * LEAN); }
    const view = depth && was < 2 ? seen(x0 - out, lo, z0 - out, x0 + size + out, hi, z0 + size + out) : was; if (!view) return;
    const dx = Math.max(x0 - ex, 0, ex - x0 - size), dz = Math.max(z0 - ez, 0, ez - z0 - size), dy = Math.max(lo - ey, 0, ey - hi), d = Math.hypot(dx, dy, dz) * zoom;
    if (depth < DEEP && size > Math.max(1.01, d / zoom * cut * (view < 2 ? 0.6 : 1))) { const e = 1 << (2 * depth); for (let raw = 0; raw < 4; raw++) { const q = raw ^ (s >>> 30); visit(depth + 1, code + raw * e, deeper(s, q), qx * 2 + (q & 1), qz * 2 + (q >> 1), view); } return; }
    const rho = density(L.tier, d) * thick; if (rho <= 0) return; const step = 1 << (2 * depth), n = Math.ceil(Math.min(SQ * PER_M2, rho * SQ) / step); L.squares++; const mx = x0 + size / 2 - ex, mz = z0 + size / 2 - ez, my = (lo + hi - stand) / 2 - ey, top = my + stand * 0.45; now[4] += density(L.tier, Math.sqrt(mx * mx + my * my + mz * mz) * zoom) * thick * size * size * (view > 1 ? 1.02 : seen(ex + mx, ey + top, ez + mz, ex + mx, ey + top, ez + mz) ? 0.95 : 0.30); put(d < tier.at[0] ? 0 : d < tier.at[1] ? 1 : 2, code, step, n);
  };
  // how full the list is, 1 being as many as are meant to be drawn, or as many triangles or corners as they may have (L.there: how many blades are there and in view, reckoned square by square)
  const list = (o) => {
    P = o.planes; ex = o.eye[0]; ey = o.eye[1]; ez = o.eye[2]; zoom = o.zoom || 1; high = o.high || 1.7; L.counts[0] = L.counts[1] = L.counts[2] = 0; L.squares = L.hidden = 0; L.over = false; now[4] = 0; const ci = Math.floor(ex / TILE), cj = Math.floor(ez / TILE), far = tier.reach / zoom;
    for (let r = 0; r < ring.length; r++) {
      const R = ring[r]; if ((R[2] - 1.5) * TILE > far) break; tx = ci + R[0]; tz = cj + R[1]; const k = squareOf(T, tx, tz); if (k < 0 || T.thick[k] < 0.02) continue; now[0] = T.thick[k];
      const lo = now[1] = T.lo[k], hi = now[2] = T.hi[k] + T.tall[k] * high + 0.1, x0 = tx * TILE, z0 = tz * TILE, dx = Math.max(x0 - ex, 0, ex - x0 - TILE), dz = Math.max(z0 - ez, 0, ez - z0 - TILE), dy = Math.max(lo - ey, 0, ey - hi); if (Math.hypot(dx, dy, dz) > far) continue; const out = now[3] = Math.min(EDGE, 0.1 + T.tall[k] * LEAN), view = seen(x0 - out, lo, z0 - out, x0 + TILE + out, hi, z0 + TILE + out); if (!view) continue;
      if (!lie.flat && dx * dx + dz * dz > 900 && behind(x0, z0, hi)) { L.hidden++; continue; }
      seedAt = begin(tx, tz, seed); visit(0, 0, seedAt, 0, 0, view);
    }
    let n = 0; for (let l = 0; l < 3; l++) { L.starts[l] = n; const c = Math.min(L.counts[l], room - n); L.counts[l] = c; const a = near[l], to = L.rows; for (let k = 0, q = n * 4; k < c * 4; k++) to[q + k] = a[k]; n += c; } L.blocks = n;
    L.there = now[4] * tier.tips; return Math.max(n / roof, (L.counts[0] * each[0] + L.counts[1] * each[1] + L.counts[2] * each[2]) / least, L.counts[0] * turn[0] + L.counts[1] * turn[1] + L.counts[2] * turn[2], L.there / tier.most);
  };
  // More than this device is meant to draw: they thin out from a little nearer, by degrees; room for more: from a little further off, by degrees. Far too many at once (the eye has
  // come out from behind a wall), a first look, or a picture that is to be as it will be in the end (o.calm): put right before anything is drawn. So no list is ever cut short
  let next = tier.from, fresh = true; const T0 = L.tier, fits = (full, k, most) => Math.min(tier.to, Math.max(tier.from * 0.1, T0.from * Math.min(most, Math.max(k, (0.975 / Math.max(full, 0.02)) ** 0.62))));
  L.look = (o) => {
    T0.from = next; let full = list(o); const calm = fresh || o.calm; fresh = false;
    for (let i = 0; i < 14 && (L.over || full > 1.3 || (calm && (full > 1 || (full < 0.95 && T0.from < tier.to)))); i++) { const was = T0.from; T0.from = L.over ? was * 0.6 : fits(full, 0.6, 1.7); if (T0.from === was) break; full = list(o); }
    next = full > 1 ? fits(full, 0.975, 1) : full < 0.95 ? fits(full, 1, 1.012) : T0.from; L.full = full; return L;
  };
  return L;
}
export { broader };
