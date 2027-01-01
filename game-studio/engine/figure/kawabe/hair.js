// The kit's hair, grown by rule (docs/adr/0048). Ours, under the MIT licence (LICENSE-kit.txt).
//
// A head of hair is laid in three. A close shell over the scalp (a piece of cast/kitwear.js) keeps the head covered from every side. Over it lie cards: some hundreds of narrow
// ribbons that leave the scalp where strands would, lie the way the hair is combed, fall by their own weight and come to rest on head, neck and shoulders. And on every card is
// a painting of strands with gaps between them (js/kit.js paints it), so that what is seen at the edge of the hair is strands and not the edge of a shape. The shader (js/gfx.js)
// lights all of it as fibres, leaves out what lies between the strands, and lets the ends swing.
//
// Nothing of the cards is kept in a file: they are grown again, in a few milliseconds, whenever the head, the way of wearing it or a slider changes. groom() is plain arithmetic
// on arrays and runs anywhere; the same numbers in give the same hair out.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const S16 = 32767 / 2, HEAD = 5, NECK = 4, SPINE = 3, L_ARM = 7, R_ARM = 11, SPINE1 = 2, SPINE2 = 1;
const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// the sliders of the hair page (each from -1 to 1, like every other slider of a look)
export const HAIR_SLIDERS = [['hlen', 'Length'], ['hvol', 'Volume'], ['hwave', 'Wave'], ['hfringe', 'Fringe'], ['hpart', 'Parting'], ['hmess', 'Tidy or tousled']];

/* The ways of wearing it. flow: how it is combed ('out' on end, 'part' to either side of a parting and down, 'tie' drawn back to one place and tied there);
   len: how long at the brow, the sides, the back and the top (metres);  lift: how far it stands off the scalp where it leaves it (0 lies flat, 1 stands straight out);
   fall: how much its own weight bends it;  wide: a card's breadth;  layers: how many deep the cards lie;  flex: how freely the ends swing;  fringe: how much of one it has
   before the slider is touched;  share: how many cards, as a part of what the device is given;  tie: where it is tied, from the crown;  tail, tuft: what hangs or stands from there */
export const GROOMS = {
  crop: { flow: 'out', len: [0.016, 0.013, 0.012, 0.017], lift: 0.62, fall: 0.12, wide: 0.010, layers: 2, flex: 0.05, fringe: 0, share: 1.1, segs: 2 },
  short: { flow: 'part', len: [0.056, 0.034, 0.030, 0.070], lift: 0.36, fall: 0.80, wide: 0.015, layers: 3, flex: 0.40, fringe: 0.55, wave: 0.08, share: 1 },
  topknot: { flow: 'tie', tie: [0, -0.004, -0.030], lift: 0, fall: 0, wide: 0.016, layers: 2, flex: 0, fringe: 0, share: 0.75, tuft: 9 },
  tail: { flow: 'tie', tie: [0, -0.050, -0.098], lift: 0, fall: 0, wide: 0.016, layers: 2, flex: 0, fringe: 0, share: 0.7, tail: 30 },
  long: { flow: 'part', len: [0.070, 0.30, 0.36, 0.33], lift: 0.20, fall: 1.0, wide: 0.022, layers: 3, flex: 1.0, fringe: 0, wave: 0.10, share: 1.22 },
};

/* n places for roots, spread evenly over the scalp: each a triangle of the shell and two of its three shares, so that they hold whatever shape the head is given.
   sc: { P: points, V: how far inside the hairline each is (0 at its edge to 1), F: corners } */
export function sow(sc, n, seed = 7) {
  const { P, V, F } = sc, nt = F.length / 3, cdf = new Float32Array(nt); let sum = 0;
  for (let t = 0; t < nt; t++) {
    const a = F[t * 3], b = F[t * 3 + 1], c = F[t * 3 + 2], A = a * 3, B = b * 3, C = c * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    if ((V[a] + V[b] + V[c]) / 3 > 0.15) sum += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);      // (the shell goes a little past the hairline, where its paint is cut into ends: nothing is rooted there)
    cdf[t] = sum;
  }
  const rnd = lcg(seed), out = new Float32Array(n * 3); let t = 0;
  for (let i = 0; i < n; i++) { const u = (i + rnd()) / n * sum; while (t < nt - 1 && cdf[t] < u) t++; const r1 = Math.sqrt(rnd()), r2 = rnd(); out[i * 3] = t; out[i * 3 + 1] = 1 - r1; out[i * 3 + 2] = r1 * (1 - r2); }
  return out;
}

/* The cards of one head of hair.
   sc: the shell it lies on: { P, N: outward directions, V, F, C: the points' centres of turning }       G: one of GROOMS       roots: from sow()
   o: { J: the body's 26 joints as it now stands, s: the look's sliders, fine: 0 a phone, 1 a desk, hat: null or { y, drop, r, z } (a cone it must stay under),
        maxV, maxI: room for points and corners, base: the number its first point will have in the mesh, seed }
   Gives { rec: points of 32 bytes as the game's bodies have them, idx: corners, nv, ni, cast: how many of the corners, from the first, throw a shadow, cards } */
export function groom(sc, G, roots, o) {
  const { P, N, V, F, C } = sc, J = o.J, s = o.s || {}, fine = o.fine ? 1 : 0, rnd = lcg(o.seed || 11), sl = (k) => clamp(+s[k] || 0, -1, 1);
  const hlen = sl('hlen'), vol = sl('hvol'), wave = clamp((G.wave || 0) + Math.max(0, sl('hwave')) * 0.55 + Math.min(0, sl('hwave')) * (G.wave || 0), 0, 0.7), mess = clamp(0.22 + sl('hmess') * 0.5, 0, 1), fr = clamp(G.fringe + sl('hfringe') * 0.6, 0, 1), part = sl('hpart') * 0.034;
  const longer = hlen >= 0 ? 1 + hlen * 0.55 : 1 + hlen * 0.5;
  // ---- the head, as an egg: where it is widest is its middle
  let x0 = 9, x1 = -9, z0 = 9, z1 = -9, top = -9; const np = P.length / 3; for (let i = 0; i < np; i++) { if (V[i] < 0.12) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y > top) top = y; }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2; let cy = 0, m = 0; for (let i = 0; i < np; i++) if (V[i] >= 0.12 && Math.abs(P[i * 3] - cx) > rx * 0.94) { cy += P[i * 3 + 1]; m++; } cy = m ? cy / m : top - rx * 1.2; const ryU = Math.max(0.05, top - cy), ryD = ryU * 1.12; let topz = cz; for (let i = 0; i < np; i++) if (P[i * 3 + 1] > top - 0.002) topz = P[i * 3 + 2];
  // and, closer than an egg can be, as it is: how far the shell stands from that middle, looking each way from it (where there is no shell, face and nape, the egg serves)
  const NA = 24, NE = 13, far = new Float32Array(NA * NE), egg = (dx, dy, dz) => 1 / Math.sqrt((dx / rx) ** 2 + (dy / (dy > 0 ? ryU : ryD)) ** 2 + (dz / rz) ** 2);
  for (let i = 0; i < np; i++) { const x = P[i * 3] - cx, y = P[i * 3 + 1] - cy, z = P[i * 3 + 2] - cz, r = Math.hypot(x, y, z) || 1e-6, a = Math.min(NA - 1, Math.floor((Math.atan2(x, z) / 6.2832 + 0.5) * NA)), e = Math.round((Math.asin(clamp(y / r, -1, 1)) / 3.1416 + 0.5) * (NE - 1)); if (r > far[e * NA + a]) far[e * NA + a] = r; }
  { const had = far.slice(); for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { const el = (e / (NE - 1) - 0.5) * 3.1416, az = ((a + 0.5) / NA - 0.5) * 6.2832, k = e * NA + a; if (!had[k]) { far[k] = egg(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); continue; }
    let sum = 0, n = 0; for (let de = -1; de <= 1; de++) for (let da = -1; da <= 1; da++) { const e2 = e + de; if (e2 < 0 || e2 >= NE) continue; const v = had[e2 * NA + (a + da + NA) % NA]; if (v) { sum += v; n++; } } far[k] = Math.max(had[k], sum / n); } }
  const headR = (dx, dy, dz) => { const fa = (Math.atan2(dx, dz) / 6.2832 + 0.5) * NA - 0.5, fe = (Math.asin(clamp(dy, -1, 1)) / 3.1416 + 0.5) * (NE - 1), a0 = Math.floor(fa), e0 = Math.min(NE - 2, Math.floor(fe)), ta = fa - a0, te = fe - e0, A0 = (a0 + NA) % NA, A1 = (a0 + 1 + NA) % NA; return (far[e0 * NA + A0] * (1 - ta) + far[e0 * NA + A1] * ta) * (1 - te) + (far[(e0 + 1) * NA + A0] * (1 - ta) + far[(e0 + 1) * NA + A1] * ta) * te; };
  // ---- what else it may rest on: neck, the slopes to the shoulders, the shoulders, chest and back (each a line with a thickness)
  const j = (b, k) => J[b * 3 + k], caps = [], cap = (ax, ay, az, bx, by, bz, r) => caps.push([ax, ay, az, bx - ax, by - ay, bz - az, r, (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2 || 1e-9]);
  cap(j(HEAD, 0), j(HEAD, 1) + 0.03, j(HEAD, 2), j(NECK, 0), j(NECK, 1) - 0.03, j(NECK, 2), 0.056);
  cap(j(NECK, 0), j(NECK, 1) - 0.015, j(NECK, 2) - 0.008, j(L_ARM, 0), j(L_ARM, 1) + 0.012, j(L_ARM, 2), 0.060); cap(j(NECK, 0), j(NECK, 1) - 0.015, j(NECK, 2) - 0.008, j(R_ARM, 0), j(R_ARM, 1) + 0.012, j(R_ARM, 2), 0.060);
  cap(j(L_ARM, 0) + 0.02, j(L_ARM, 1), j(L_ARM, 2), j(R_ARM, 0) - 0.02, j(R_ARM, 1), j(R_ARM, 2), 0.070);
  for (const sx of [-1, 1]) cap(sx * 0.070, j(SPINE, 1) + 0.035, j(SPINE, 2) + 0.012, sx * 0.062, j(SPINE2, 1), j(SPINE2, 2) + 0.010, 0.118);
  const hat = o.hat || null, hatY = (x, z) => hat.y - hat.drop * Math.pow(Math.min(1.2, Math.hypot(x, z - hat.z) / hat.r), 1.15);
  /* a point is put outside everything, a margin off, and `out` is set to the way out of whatever it is nearest to */
  const q = [0, 0, 0], out = [0, 1, 0]; let open = false;      /* (open: this card keeps clear of the face; all but a fringe do) */
  const push = (margin) => {
    const hx = q[0] - cx, hy = q[1] - cy, hz = q[2] - cz, r = Math.hypot(hx, hy, hz) || 1e-6, R = headR(hx / r, hy / r, hz / r); let near = r - R;
    if (near < margin) { const f = (R + margin) / r; q[0] = cx + hx * f; q[1] = cy + hy * f; q[2] = cz + hz * f; near = margin; }
    const gx = hx / (rx * rx), gy = hy / ((hy > 0 ? ryU : ryD) ** 2), gz = hz / (rz * rz), gl = Math.hypot(gx, gy, gz) || 1; out[0] = gx / gl; out[1] = gy / gl; out[2] = gz / gl;
    for (const c of caps) {
      const t = clamp(((q[0] - c[0]) * c[3] + (q[1] - c[1]) * c[4] + (q[2] - c[2]) * c[5]) / c[7], 0, 1), ex = q[0] - c[0] - c[3] * t, ey = q[1] - c[1] - c[4] * t, ez = q[2] - c[2] - c[5] * t, d = Math.hypot(ex, ey, ez) || 1e-6, r = c[6] + margin + 0.012;      // (and the cloth on them)
      if (d < r) { const f = r / d; q[0] += ex * (f - 1); q[1] += ey * (f - 1); q[2] += ez * (f - 1); }
      if (d - c[6] < near) { near = d - c[6]; out[0] = ex / d; out[1] = ey / d; out[2] = ez / d; }
    }
    if (open && q[2] > cz + rz * 0.20 && q[1] < top - 0.022 && q[1] > cy - ryD * 1.6) { const keep = rx * (0.80 + 0.22 * sm(cz + rz * 0.20, cz + rz * 0.75, q[2])) * sm(top - 0.022, top - 0.095, q[1]) , x = q[0] - cx; if (Math.abs(x) < keep) q[0] = cx + (x < part ? -keep : keep); }      // (to the side of the face it goes, the side of the parting it is on)
    if (hat) { const lid = hatY(q[0], q[2]) - 0.006; if (Math.hypot(q[0], q[2] - hat.z) < hat.r * 1.04 && q[1] > lid) q[1] = lid; }
    return near;
  };
  // ---- room for the points and corners
  const maxV = o.maxV, maxI = o.maxI, buf = new ArrayBuffer(maxV * 32), rec = new Uint8Array(buf), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u16 = new Uint16Array(buf), idx = new Uint16Array(maxI), base = o.base | 0; let nv = 0, ni = 0, cards = 0; const paths = []; let keepPath = false;      /* (paths: the cards above the lowest layer, kept so that a computer can grow strands along them) */
  
  const yH = j(HEAD, 1) + 0.015, yS = j(NECK, 1) - 0.07, nkx = (j(NECK, 0) + j(SPINE, 0)) / 2, nky = (j(NECK, 1) + j(SPINE, 1)) / 2, nkz = (j(NECK, 2) + j(SPINE, 2)) / 2;
  const put = (x, y, z, nx, ny, nz, u, v, tip, kx, ky, kz) => {
    const h = nv * 16, b = nv * 32, lo = sm(yH, yS, y), wH = Math.round((1 - lo) * 255), wN = Math.round(lo * 127.5);      // (below the skull the hair goes with neck and chest as much as with the head)
    i16[h] = clamp(x * S16, -32767, 32767); i16[h + 1] = clamp(y * S16, -32767, 32767); i16[h + 2] = clamp(z * S16, -32767, 32767); i16[h + 3] = -32767;
    const nl = Math.hypot(nx, ny, nz) || 1; i8[b + 8] = nx / nl * 127; i8[b + 9] = ny / nl * 127; i8[b + 10] = nz / nl * 127; i8[b + 11] = tip;
    u16[h + 6] = clamp(u, 0, 1) * 65535; u16[h + 7] = clamp(v, 0, 1) * 65535; rec[b + 16] = HEAD; rec[b + 17] = NECK; rec[b + 18] = SPINE; rec[b + 19] = 0; rec[b + 20] = wH; rec[b + 21] = wN; rec[b + 22] = 255 - wH - wN; rec[b + 23] = 0;
    i16[h + 12] = clamp(mix(kx, nkx, lo) * S16, -32767, 32767); i16[h + 13] = clamp(mix(ky, nky, lo) * S16, -32767, 32767); i16[h + 14] = clamp(mix(kz, nkz, lo) * S16, -32767, 32767); i16[h + 15] = 0; nv++;
  };
  /* one card: from a root (place, the way out of the scalp there, its centre of turning), a first direction, and what it is to do on the way */
  const pts = new Float32Array(14 * 3), outs = new Float32Array(14 * 3), d = [0, 0, 0], side = [1, 0, 0];
  const card = (px, py, pz, n0, dir, kx, ky, kz, c) => {
    const n = c.segs, st = c.len / n; if (nv + (n + 1) * 2 > maxV || ni + n * 6 > maxI) return false;
    q[0] = px; q[1] = py; q[2] = pz; c.rest[0] = push(c.margin); pts[0] = q[0]; pts[1] = q[1]; pts[2] = q[2]; outs[0] = n0[0]; outs[1] = n0[1]; outs[2] = n0[2]; d[0] = dir[0]; d[1] = dir[1]; d[2] = dir[2];
    const ph = rnd() * 6.283, fw = 6.283 * c.len / 0.085, bias = pz - cz >= 0.02 ? 1 : -1;
    for (let k = 1; k <= n; k++) {
      const t = k / n, a = (k - 1) * 3, fl = c.fall * (0.22 + 0.95 * t) * st / 0.03;
      if (c.to) { d[0] = c.to[0] - pts[a]; d[1] = c.to[1] - pts[a + 1]; d[2] = c.to[2] - pts[a + 2]; const ol = d[0] * outs[a] + d[1] * outs[a + 1] + d[2] * outs[a + 2]; d[0] -= outs[a] * ol; d[1] -= outs[a + 1] * ol; d[2] -= outs[a + 2] * ol; }      // (drawn back to where it is tied, along the head)
      else {
        d[1] -= fl; const wv = c.wave * Math.sin(ph + t * fw) * 0.9, ms = c.mess * 0.36; d[0] += side[0] * wv + (rnd() - 0.5) * ms; d[1] += side[1] * wv + (rnd() - 0.5) * ms * 0.5; d[2] += side[2] * wv + (rnd() - 0.5) * ms;
        const ol = d[0] * outs[a] + d[1] * outs[a + 1] + d[2] * outs[a + 2]; if (ol < 0 && c.rest[k - 1] < c.margin + 0.008) { d[0] -= outs[a] * ol; d[1] -= outs[a + 1] * ol; d[2] -= outs[a + 2] * ol; if (Math.hypot(d[0], d[1], d[2]) < 0.25) d[2] += 0.4 * bias; }      // (lying on something, it goes along it; on the very top of a shoulder it tips to the front or the back, as it came)
      }
      let l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      q[0] = pts[a] + d[0] * st; q[1] = pts[a + 1] + d[1] * st; q[2] = pts[a + 2] + d[2] * st; push(c.margin);
      d[0] = q[0] - pts[a]; d[1] = q[1] - pts[a + 1]; d[2] = q[2] - pts[a + 2]; l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      q[0] = pts[a] + d[0] * st; q[1] = pts[a + 1] + d[1] * st; q[2] = pts[a + 2] + d[2] * st; c.rest[k] = push(c.margin);
      pts[a + 3] = q[0]; pts[a + 4] = q[1]; pts[a + 5] = q[2]; outs[a + 3] = out[0]; outs[a + 4] = out[1]; outs[a + 5] = out[2];
      if (c.to && Math.hypot(c.to[0] - q[0], c.to[1] - q[1], c.to[2] - q[2]) < st * 0.7) { c.used = k; break; }
      c.used = k;
    }
    const used = c.used, first = nv, flip = rnd() < 0.5, u0 = c.u0, u1 = c.u1, path = o.strands && keepPath ? new Float32Array((used + 1) * 10) : null; if (path) paths.push({ p: path, k: [mix(kx, nkx, 0), ky, kz], cy: pts[1] });
    for (let k = 0; k <= used; k++) {
      const a = k * 3, t = k / used, b = Math.min(used, k + 1) * 3, e = Math.max(0, k - 1) * 3; let tx = pts[b] - pts[e], ty = pts[b + 1] - pts[e + 1], tz = pts[b + 2] - pts[e + 2];
      const ox = outs[a], oy = outs[a + 1], oz = outs[a + 2]; let sx = ty * oz - tz * oy, sy = tz * ox - tx * oz, sz = tx * oy - ty * ox, l = Math.hypot(sx, sy, sz);
      if (l > 1e-5) { side[0] = sx / l; side[1] = sy / l; side[2] = sz / l; }      // (across the card: square to the way it runs and to the way out; kept from the last point where those two run together)
      const tw = c.twist * (0.3 + t), ca = Math.cos(tw), sa = Math.sin(tw), wx = side[0] * ca + ox * sa, wy = side[1] * ca + oy * sa, wz = side[2] * ca + oz * sa, w = c.wide * (1 - 0.42 * t * t) * 0.5;
      let nx = ox * 0.72 + (ox * ca - side[0] * sa) * 0.28, ny = oy * 0.72 + (oy * ca - side[1] * sa) * 0.28 + 0.10, nz = oz * 0.72 + (oz * ca - side[2] * sa) * 0.28;      // (lit as a head of hair is, not as a hundred flat pieces: mostly by the way out of the head)
      // below the skull it is lit as a curtain round the head is, facing outward: lying on a shoulder it would otherwise face the sky and shine like a shelf
      const low = sm(cy + 0.02, cy - 0.07, pts[a + 1]), hx = pts[a] - cx, hz = pts[a + 2] - cz, hl = Math.hypot(hx, hz) || 1e-6;
      nx = mix(nx, hx / hl, low); ny = mix(ny, 0.12, low); nz = mix(nz, hz / hl, low);
      const tip = clamp(Math.round(2 + 125 * c.flex * Math.pow(t, 1.3)), 2, 127), v = mix(c.v0, c.v1, t);
      if (path) { const nl = Math.hypot(nx, ny, nz) || 1; path.set([pts[a], pts[a + 1], pts[a + 2], wx * w, wy * w, wz * w, nx / nl, ny / nl, nz / nl, tip], k * 10); }
      put(pts[a] - wx * w, pts[a + 1] - wy * w, pts[a + 2] - wz * w, nx, ny, nz, flip ? u1 : u0, v, tip, kx, ky, kz); put(pts[a] + wx * w, pts[a + 1] + wy * w, pts[a + 2] + wz * w, nx, ny, nz, flip ? u0 : u1, v, tip, kx, ky, kz);
    }
    for (let k = 0; k < used; k++) { const a = base + first + k * 2; idx[ni++] = a; idx[ni++] = a + 1; idx[ni++] = a + 2; idx[ni++] = a + 1; idx[ni++] = a + 3; idx[ni++] = a + 2; }
    cards++; return true;
  };
  // where the columns of strands are on the sheet (js/kit.js paints them there): four kinds, from close-packed to a few loose strands
  const col = (k) => { const x = o.box[0] + (k + 0.07) * o.box[2] / 4; return [x, x + 0.86 * o.box[2] / 4]; }, vOf = (v) => o.box[1] + (0.006 + clamp(v, 0, 1) * 0.988) * o.box[3];
  const tieAt = G.tie ? [cx + G.tie[0], top + G.tie[1], topz + G.tie[2]] : null; if (tieAt) { q[0] = tieAt[0]; q[1] = tieAt[1]; q[2] = tieAt[2]; push(0.004); tieAt[0] = q[0]; tieAt[1] = q[1]; tieAt[2] = q[2]; }      /* (set on the head's own surface) */
  const layers = G.layers, n0 = [0, 1, 0], dir = [0, 0, 0], rest = new Float32Array(16), nr = roots.length / 3, nrU = nr;
  // ---- what hangs or stands from where it is tied
  const loose = (count, len, aim, spread, o2) => { for (let i = 0; i < count; i++) { const lay = i % 3, kind = lay === 0 ? 0 : lay === 1 ? 1 : (rnd() < 0.5 ? 3 : 2), [u0, u1] = col(kind), a = rnd() * 6.283, r = Math.sqrt(rnd()) * spread; dir[0] = aim[0] + Math.cos(a) * r; dir[1] = aim[1] + Math.sin(a) * r * 0.6; dir[2] = aim[2] + Math.sin(a) * r * 0.5; const l = Math.hypot(dir[0], dir[1], dir[2]) || 1; dir[0] /= l; dir[1] /= l; dir[2] /= l; n0[0] = 0; n0[1] = 0.6; n0[2] = -0.8;
    const L = len * (0.82 + 0.3 * rnd()) * (lay === 0 ? 0.92 : 1), segs = clamp(Math.round(L / (fine ? 0.03 : 0.05)), 2, fine ? 9 : 6);
    card(tieAt[0] + (rnd() - 0.5) * 0.012, tieAt[1] + (rnd() - 0.5) * 0.010, tieAt[2] + (rnd() - 0.5) * 0.006, n0, dir, tieAt[0], tieAt[1] - 0.04, tieAt[2] + 0.06, { segs, len: L, fall: o2.fall, wave: wave * (0.6 + 0.8 * rnd()), mess: mess * (kind > 1 ? 1.4 : 0.8), margin: 0.003 + lay * 0.004, to: null, rest, used: 0, wide: o2.wide * (lay === 0 ? 1.5 : 1) * (0.8 + 0.4 * rnd()), twist: (rnd() - 0.5) * 1.2, flex: o2.flex, u0, u1, v0: vOf(1 - clamp(L / 0.21, 0.30, 1)), v1: vOf(1) }); } };
  let cast = 0;
  // ---- the cards, a layer at a time from the scalp out (the lowest are close-packed and throw the shadow; the uppermost are loose strands)
  for (let lay = 0; lay < layers; lay++) {
    keepPath = lay > 0;
    for (let i = lay; i < nr; i += layers) {
      const f = roots[i * 3] * 3, b0 = roots[i * 3 + 1], b1 = roots[i * 3 + 2], b2 = 1 - b0 - b1, A = F[f], B = F[f + 1], Cc = F[f + 2], at = (X, k) => X[A * 3 + k] * b0 + X[B * 3 + k] * b1 + X[Cc * 3 + k] * b2;
      const px = at(P, 0), py = at(P, 1), pz = at(P, 2), v = V[A] * b0 + V[B] * b1 + V[Cc] * b2; n0[0] = at(N, 0); n0[1] = at(N, 1); n0[2] = at(N, 2); { const l = Math.hypot(n0[0], n0[1], n0[2]) || 1; n0[0] /= l; n0[1] /= l; n0[2] /= l; }
      if (hat && py > hatY(px, pz) - 0.018) continue;      // (under the hat's own straw nothing stands up)
      const ax = px - cx, az = pz - cz, ang = Math.abs(Math.atan2(ax, az)), wF = sm(1.30, 0.80, ang), wB = sm(1.85, 2.5, ang), wS = Math.max(0, 1 - wF - wB), wT = sm(0.50, 0.86, n0[1]);
      const fringe = fr > 0.12 ? wF * sm(0.62, 0.28, v) * (1 - wT * 0.55) : 0; open = G.flow === 'part' && fringe < 0.25;      // (a fringe is what grows nearest the brow, and falls forward over it)
      let len, to = null, lift = clamp(G.lift * (1 + 0.8 * vol) + lay * 0.05, 0, 0.92), fall = G.fall, flex = G.flex;
      if (G.flow === 'tie') {
        to = tieAt; len = Math.hypot(tieAt[0] - px, tieAt[1] - py, tieAt[2] - pz) * 1.22 + 0.004; dir[0] = tieAt[0] - px; dir[1] = tieAt[1] - py; dir[2] = tieAt[2] - pz; if (len < 0.022) continue;
      } else {
        const L = G.len, Lf = mix(L[3], L[0], sm(0.05, 0.30, fr)); len = (Lf * wF + L[1] * wS + L[2] * wB) * (1 - wT) + L[3] * wT; len = mix(len, L[0] * (0.55 + 0.9 * fr), fringe) * (fringe > 0.5 ? mix(1, longer, 0.25) : longer) * (fringe > 0 || G.flex < 1 ? 0.86 + 0.28 * rnd() : 0.68 + 0.46 * rnd()) * (lay === 0 ? 0.9 : 1);
        if (G.flow === 'out') { dir[0] = ax; dir[1] = -0.5; dir[2] = az; }
        else { const sgn = Math.abs(ax - part) < 0.004 ? (rnd() < 0.5 ? -1 : 1) : Math.sign(ax - part), k = 1 - wB; dir[0] = sgn * (0.55 + 0.6 * wT) * k + ax * 2.2 * wB; dir[1] = -0.85; dir[2] = (az > 0 ? -0.35 : az * 2.0 * (1 - wT * 0.6)) - 0.25 * wB - 0.45 * wF; }      /* (what grows toward the front is combed back and to the side) */
        if (fringe > 0) { dir[0] = mix(dir[0], ax * 1.6, fringe); dir[1] = mix(dir[1], -0.9, fringe); dir[2] = mix(dir[2], 0.85, fringe); lift = mix(lift, Math.min(lift, 0.16), fringe); }
      }
      // the first direction: combed along the scalp, and stood off it by the lift
      { const ol = dir[0] * n0[0] + dir[1] * n0[1] + dir[2] * n0[2]; dir[0] -= n0[0] * ol; dir[1] -= n0[1] * ol; dir[2] -= n0[2] * ol; let l = Math.hypot(dir[0], dir[1], dir[2]); if (l < 1e-4) { dir[0] = rnd() - 0.5; dir[1] = 0; dir[2] = rnd() - 0.5; l = Math.hypot(dir[0], dir[1], dir[2]) || 1; } dir[0] = dir[0] / l * (1 - lift) + n0[0] * lift; dir[1] = dir[1] / l * (1 - lift) + n0[1] * lift; dir[2] = dir[2] / l * (1 - lift) + n0[2] * lift; }
      const kind = lay === 0 ? 0 : lay === layers - 1 ? (rnd() < 0.3 + 0.4 * mess ? 3 : 2) : 1, [u0, u1] = col(kind), segs = G.segs || clamp(Math.round(len / (fine ? 0.028 : 0.045)), 2, fine ? 9 : 6);
      const kx = at(C, 0), ky = at(C, 1), kz = at(C, 2);
      card(px, py, pz, n0, dir, kx, ky, kz, { segs, len, fall, wave: to ? 0 : wave * (0.6 + 0.8 * rnd()), mess: to ? 0 : mess * (kind > 1 ? 1.5 : 1), margin: 0.0022 + lay * 0.0030 * (1 + 0.9 * Math.max(0, vol)) + (kind === 3 ? 0.003 : 0), to, rest, used: 0,
        wide: G.wide * (lay === 0 ? 1.35 : kind === 3 ? 0.8 : 1) * (0.8 + 0.4 * rnd()), twist: (rnd() - 0.5) * (to ? 0.2 : 0.5 + mess), flex, u0, u1, v0: vOf(1 - clamp(len / 0.21, 0.30, 1)), v1: vOf(1) });
    }
    if (lay === 0) { if (G.tail && tieAt) loose(Math.round(G.tail * (fine ? 1 : 0.6)), 0.30 * longer, [0, -0.45, -0.9], 0.30, { fall: 0.9, wide: 0.017, flex: 1 }); cast = ni; }      /* (the lowest layer, and a tail, throw the hair's shadow: the loose strands over them are too thin to) */
  }
  open = false;
  if (G.tuft && tieAt && !hat) loose(Math.round(G.tuft * (fine ? 1 : 0.7)), 0.05 * longer, [0, 0.75, -0.65], 0.45, { fall: 0.25, wide: 0.012, flex: 0.25 });
  return { rec: rec.subarray(0, nv * 32), idx: idx.subarray(0, ni), nv, ni, cast, cards, paths, put: { yH, yS, neck: [nkx, nky, nkz] } };
}

/* Strands, for a computer (docs/adr/0052, after the strand hair of Frostbite, SIGGRAPH 2019): along every card above the lowest layer, `per` thin ribbons, each a little
   to one side and a little in or out, of its own length, gathering into locks toward the ends. The same kind of points as the cards, so they are skinned, swung and lit
   by the same shader; their paint is taken from the shell's solid part, darker where a strand lies deeper, which stands for the light that other strands have taken from it.
   g: what groom() gave with o.strands. rec, idx: room to write into. Gives how many points and corners were written. */
export function strands(g, o, rec, idx, per = 30) {
  const i16 = new Int16Array(rec.buffer), i8 = new Int8Array(rec.buffer), u16 = new Uint16Array(rec.buffer), b8 = new Uint8Array(rec.buffer), rnd = lcg(o.seed || 23), { yH, yS, neck } = g.put;
  const maxV = rec.length / 32, maxI = idx.length, box = o.box; let nv = 0, ni = 0, count = 0;
  const each = Math.max(4, Math.min(per, Math.floor(maxV / Math.max(1, g.paths.length) / 18)));
  for (const card of g.paths) {
    const P = card.p, n = P.length / 10; if (n < 2) continue; const locks = [rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8];
    for (let s = 0; s < each; s++) {
      const M = Math.min(n, 9); if (nv + M * 2 > maxV || ni + (M - 1) * 6 > maxI) return { nv, ni, strands: count };
      const a0 = (s + rnd()) / each * 2.3 - 1.15, lock = locks[(rnd() * 3) | 0], depth = rnd(), len = 0.70 + 0.30 * rnd(), ph = rnd() * 6.283, amp = 0.0006 + 0.0016 * rnd() * rnd(), u = box[0] - box[2] + box[2] * (0.04 + 0.88 * rnd()), stray = rnd() < 0.04 ? 3.5 : 1, first = nv;
      for (let m = 0; m < M; m++) {
        const t = m / (M - 1), f = t * len * (n - 1), k = Math.min(n - 2, f | 0), q = f - k, A = k * 10, B = A + 10, at = (c) => P[A + c] + (P[B + c] - P[A + c]) * q;
        const a = mix(a0, lock, t * t * 0.6), wx = at(3), wy = at(4), wz = at(5), nx = at(6), ny = at(7), nz = at(8), wl = Math.hypot(wx, wy, wz) || 1e-6, curl = Math.sin(ph + t * 9) * amp * t * stray, off = (depth - 0.5) * 0.0042 * (0.3 + t) * stray;
        const x = at(0) + wx * a + nx * off + wx / wl * curl, y = at(1) + wy * a + ny * off + wy / wl * curl, z = at(2) + wz * a + nz * off + wz / wl * curl;
        const half = 0.00034 * (1 - 0.75 * t * t), sx = wx / wl * half, sy = wy / wl * half, sz = wz / wl * half, v = box[1] + box[3] * clamp(0.18 + 0.40 * depth + 0.40 * t, 0.17, 0.99), tip = Math.max(2, Math.round(at(9)));
        const lo = sm(yH, yS, y), wH = Math.round((1 - lo) * 255), wN = Math.round(lo * 127.5);
        for (let side = -1; side <= 1; side += 2) {
          const h = nv * 16, b = nv * 32;
          i16[h] = clamp((x + sx * side) * S16, -32767, 32767); i16[h + 1] = clamp((y + sy * side) * S16, -32767, 32767); i16[h + 2] = clamp((z + sz * side) * S16, -32767, 32767); i16[h + 3] = -32767;
          i8[b + 8] = nx * 127; i8[b + 9] = ny * 127; i8[b + 10] = nz * 127; i8[b + 11] = tip;
          u16[h + 6] = clamp(u + side * 0.0016, 0, 1) * 65535; u16[h + 7] = v * 65535; b8[b + 16] = HEAD; b8[b + 17] = NECK; b8[b + 18] = SPINE; b8[b + 19] = 0; b8[b + 20] = wH; b8[b + 21] = wN; b8[b + 22] = 255 - wH - wN; b8[b + 23] = 0;
          i16[h + 12] = clamp(mix(card.k[0], neck[0], lo) * S16, -32767, 32767); i16[h + 13] = clamp(mix(card.k[1], neck[1], lo) * S16, -32767, 32767); i16[h + 14] = clamp(mix(card.k[2], neck[2], lo) * S16, -32767, 32767); i16[h + 15] = 0; nv++;
        }
      }
      for (let m = 0; m < M - 1; m++) { const a = first + m * 2; idx[ni++] = a; idx[ni++] = a + 1; idx[ni++] = a + 2; idx[ni++] = a + 1; idx[ni++] = a + 3; idx[ni++] = a + 2; }
      count++;
    }
  }
  return { nv, ni, strands: count };
}
