// The air round a planet, as numbers: how much sunlight gets through it, how much of that light it throws about, and so what
// colour the sun, the sky and the distance have. Nothing here draws. The shader (render/air.js) is given the very numbers and
// the two tables worked out here, and what the page needs to know without a graphics card (the colour of the sunlight, of the
// horizon, how bright the day is) is asked of the same functions, so the light on the ground and the sky above it always agree.
//
// The physics is the usual one: air scatters blue light more than red (Rayleigh), haze scatters all of it, mostly onwards
// (Mie), ozone high up takes out a little orange. The way of reckoning it cheaply is Sebastien Hillaire's ("A Scalable and
// Production Ready Sky and Atmosphere Rendering Technique", 2020): one small table of how much light gets through, one of the
// light that has been scattered more than once, made only when the air changes. The way the first table is laid out is Eric
// Bruneton's ("Precomputed Atmospheric Scattering", 2008). Both are written here from their equations.
//
//   const A = createAir({ amount: 1, haze: 1, ozone: 1, ground: 0.3, sun: 1 });
//   A.sunAt(y, h)            -> [r, g, b]  the sunlight at height h (m) when the sun stands at a height of y (sine of its angle)
//   A.sky(d, s, h)           -> [r, g, b]  how bright the sky is towards d, with the sun at s, seen from height h
//   A.day(s, h)              -> { sun, above, below, horizon, toward, away, zenith, lift }     what the hour is like (see below)
//   A.trans, A.multi         the two tables, for the shader; A.n: the numbers it is given with them
export const R = 6360e3, TOP = 100e3;                    // the planet's radius, and how high its air reaches, in metres
const Rt = R + TOP, HH = TOP * (2 * R + TOP);            // (HH: the square of the longest level line of sight from the ground to the top of the air)

// Earth's air at sea level, a metre of it: what it scatters (blue most), what a clear day's haze scatters and takes away, what ozone takes away
const EARTH = { ray: [6.4e-6, 13.4e-6, 32.0e-6], hRay: 8000, mie: 0.9e-5, mieLost: 0.11, hMie: 1200, g: 0.8, ozo: [2.0e-6, 1.9e-6, 0.10e-6], ozoAt: 25e3, ozoHalf: 15e3 };
// Sunlight above the air, in the engine's units: so that a white thing square to the sun at noon is as bright as under the clock's own sun (render/sky.js)
export const SUN = [3.62, 3.62, 3.80];
export const SUN_ANGLE = 0.00465;                        // half the width of the sun's disc, in radians
export const SKY = 2.0;                                  // how much brighter the sky is shown than it is next to the ground: a camera's film and the eye both close the gap between the two

export const TRANS = { w: 96, h: 24, n: 24 }, MULTI = { w: 48, h: 6, p: 3, z: 8, n: 10 };      // the sizes of the two tables
const { sqrt, exp, min, max, abs, cos, sin, floor, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// A colour as a person picks it (what the eye sees), as shares of the strongest of its three lights
export const shares = (c) => { const l = c.map((v) => linear(clamp(v, 0, 1))), m = max(l[0], l[1], l[2], 1e-4); return l.map((v) => v / m); };
export const BLUE = [0.456, 0.672, 1];                   // what clean air scatters most, as a colour: Earth's own shares

export function createAir(o = {}) {
  const amount = o.amount ?? 1, haze = o.haze ?? 1, tint = shares(o.tint || BLUE), dust = shares(o.dust || [1, 1, 1]), blue = EARTH.ray[2];
  const n = { ray: tint.map((t) => blue * t * amount), mie: dust.map((t) => EARTH.mie * haze * t), mieOut: dust.map((t) => EARTH.mie * haze * (1 + EARTH.mieLost + (1 - t) * 0.35)),      // (what dust does not scatter it partly swallows: that is what makes dust brown)
    ozo: EARTH.ozo.map((v) => v * (o.ozone ?? 1)), ground: clamp(o.ground ?? 0.3, 0, 1), hRay: EARTH.hRay, hMie: EARTH.hMie, g: EARTH.g, ozoAt: EARTH.ozoAt, ozoHalf: EARTH.ozoHalf, size: SUN_ANGLE * (o.sun ?? 1) };
  const { ray, mie, mieOut, ozo } = n, A = { n, sunLight: SUN };
  const dRay = (h) => exp(-h / n.hRay), dMie = (h) => exp(-h / n.hMie), dOzo = (h) => max(0, 1 - abs(h - n.ozoAt) / n.ozoHalf);

  // ---- how much light gets through, from a height h along a line whose sine above the level is mu, to the top of the air ----
  // u: how long the line is, between the shortest and the longest there is from that height; v: the height, by how far one sees from it
  const T = new Float32Array(TRANS.w * TRANS.h * 3);
  for (let j = 0; j < TRANS.h; j++) for (let i = 0; i < TRANS.w; i++) {
    const rho = sqrt(HH) * (j / (TRANS.h - 1)), r = sqrt(rho * rho + R * R), a = Rt - r, d = a + (i / (TRANS.w - 1)) * (rho + sqrt(HH) - a), mu = d < 1 ? 1 : clamp((HH - rho * rho - d * d) / (2 * r * d), -1, 1);
    let sr = 0, sm = 0, so = 0; const N = TRANS.n;
    for (let k = 0; k < N; k++) { const x = (k + 0.5) / N, t = d * x * x, h = max(0, (rho * rho + t * t + 2 * r * t * mu) / (sqrt(r * r + t * t + 2 * r * t * mu) + R)), w = 2 * x * d / N; sr += dRay(h) * w; sm += dMie(h) * w; so += dOzo(h) * w; }      // (steps short near the start, where the air is thick, and long far off)
    for (let c = 0; c < 3; c++) T[(j * TRANS.w + i) * 3 + c] = exp(-(ray[c] * sr + mieOut[c] * sm + ozo[c] * so));
  }
  const look = (tab, w, h, u, v, out) => { const x = clamp(u, 0, 1) * (w - 1), y = clamp(v, 0, 1) * (h - 1), i = min(w - 2, floor(x)), j = min(h - 2, floor(y)), fx = x - i, fy = y - j, p = (j * w + i) * 3, q = p + w * 3;
    for (let c = 0; c < 3; c++) out[c] = (tab[p + c] * (1 - fx) + tab[p + 3 + c] * fx) * (1 - fy) + (tab[q + c] * (1 - fx) + tab[q + 3 + c] * fx) * fy; return out; };
  const through = (h, mu, out = [0, 0, 0]) => { h = clamp(h, 0, TOP); const rho2 = h * (2 * R + h), r = R + h, d = max(0, sqrt(max(0, HH - rho2 + r * r * mu * mu)) - r * mu), a = TOP - h; return look(T, TRANS.w, TRANS.h, (d - a) / (sqrt(rho2) + sqrt(HH) - a), sqrt(rho2 / HH), out); };
  // how far below the level the edge of the planet lies, seen from a height (a sine), and how much of the sun's disc stands above it
  const edge = (h) => -sqrt(max(0, h * (2 * R + h))) / (R + h), showing = (h, mu) => { const e = edge(h); return smooth(-1, 1, (mu - e) / n.size); };
  const lit = (h, mu, out = [0, 0, 0]) => { const k = showing(h, mu); if (k <= 0) { out[0] = out[1] = out[2] = 0; return out; } through(h, max(mu, edge(h)), out); out[0] *= k; out[1] *= k; out[2] *= k; return out; };
  Object.assign(A, { trans: T, through, showing, lit });

  // ---- light that has been scattered more than once: the glow of the air itself, the same from every side ----
  // u: the sun's height (a sine), finest just below and above the horizon, where dusk happens; v: the height above the ground
  const M = new Float32Array(MULTI.w * MULTI.h * 3), sunU = (mu) => sqrt(clamp((mu + 0.25) / 1.25, 0, 1)), sunOf = (u) => u * u * 1.25 - 0.25;
  { const t3 = [0, 0, 0], P = MULTI.p, Z = MULTI.z;
    for (let j = 0; j < MULTI.h; j++) for (let i = 0; i < MULTI.w; i++) {
      const h0 = max(1, (j / (MULTI.h - 1)) ** 2 * TOP * 0.98), r0 = R + h0, mus = sunOf(i / (MULTI.w - 1)), sx = sqrt(max(0, 1 - mus * mus)), L = [0, 0, 0], F = [0, 0, 0];
      for (let a = 0; a < Z; a++) for (let b = 0; b < P; b++) {      // directions spread evenly over the sphere (one half of it: the other is its mirror image)
        const mu = 1 - 2 * (a + 0.5) / Z, sn = sqrt(1 - mu * mu), nu = mu * mus + sn * sx * cos((b + 0.5) / P * PI), e = edge(h0), down = mu < e, tt = down ? -r0 * mu - sqrt(max(0, r0 * r0 * mu * mu - h0 * (2 * R + h0))) : sqrt(max(0, HH - h0 * (2 * R + h0) + r0 * r0 * mu * mu)) - r0 * mu;
        const V = [1, 1, 1], N = MULTI.n;
        for (let k = 0; k < N; k++) {
          const x = (k + 0.5) / N, t = tt * x * x, dt = 2 * x * tt / N, r = sqrt(r0 * r0 + t * t + 2 * r0 * t * mu), h = max(0, r - R), dr = dRay(h), dm = dMie(h), dz = dOzo(h); lit(h, (r0 * mus + t * nu) / r, t3);
          for (let c = 0; c < 3; c++) { const s = ray[c] * dr + mie[c] * dm, x1 = ray[c] * dr + mieOut[c] * dm + ozo[c] * dz + 1e-12, st = exp(-x1 * dt), w = V[c] * (1 - st) / x1; L[c] += s * t3[c] / (4 * PI) * w; F[c] += s * w; V[c] *= st; }
        }
        if (down) { const r = R, ms = (r0 * mus + tt * nu) / r; lit(0, ms, t3); for (let c = 0; c < 3; c++) L[c] += V[c] * t3[c] * max(0, ms) * n.ground / PI; }
      }
      for (let c = 0; c < 3; c++) { const N = P * Z, l = L[c] / N, f = F[c] / N; M[(j * MULTI.w + i) * 3 + c] = l / (1 - min(0.97, f)); }      // (each further scattering is the last one's share again: the sum of them all)
    } }
  const glow = (h, mus, out = [0, 0, 0]) => look(M, MULTI.w, MULTI.h, sunU(mus), sqrt(clamp(h / TOP, 0, 1)), out);
  Object.assign(A, { multi: M, glow });

  // how much more light goes on in one direction than another: air both ways alike, haze mostly onwards (Cornette and Shanks)
  const phaseRay = (nu) => 3 / (16 * PI) * (1 + nu * nu), phaseMie = (nu) => { const g = n.g, g2 = g * g; return 3 / (8 * PI) * (1 - g2) * (1 + nu * nu) / ((2 + g2) * (1 + g2 - 2 * g * nu) ** 1.5); };
  // ---- how bright the sky is, for a sun of strength one ----
  const a3 = [0, 0, 0], b3 = [0, 0, 0];
  A.sky = (d, s, h0 = 2, N = 28) => {
    const r0 = R + h0, mu = max(d[1], 0), nu = clamp(d[0] * s[0] + d[1] * s[1] + d[2] * s[2], -1, 1), tt = sqrt(max(0, HH - h0 * (2 * R + h0) + r0 * r0 * mu * mu)) - r0 * mu, pr = phaseRay(nu), pm = phaseMie(nu), L = [0, 0, 0], V = [1, 1, 1];
    for (let k = 0; k < N; k++) {
      const x = (k + 0.5) / N, t = tt * x * x, dt = 2 * x * tt / N, r = sqrt(r0 * r0 + t * t + 2 * r0 * t * mu), h = max(0, r - R), dr = dRay(h), dm = dMie(h), dz = dOzo(h), ms = (r0 * s[1] + t * nu) / r; lit(h, ms, a3); glow(h, ms, b3);
      for (let c = 0; c < 3; c++) { const sr = ray[c] * dr, sm = mie[c] * dm, x1 = sr + mieOut[c] * dm + ozo[c] * dz + 1e-12, st = exp(-x1 * dt); L[c] += V[c] * ((sr * pr + sm * pm) * a3[c] + (sr + sm) * b3[c]) * (1 - st) / x1; V[c] *= st; }
    }
    return L;
  };
  A.sunAt = (y, h = 2) => { const t = lit(h, y); return [t[0] * SUN[0], t[1] * SUN[1], t[2] * SUN[2]]; };

  // ---- the hour in a few colours, for whatever is lit without looking at the sky itself. y: the sine of the sun's height ----
  //   sun      the sunlight at the eye                      above    the sky's own light on level ground, as the radiance of an even sky
  //   zenith   straight up      horizon, toward, away       level: all round, on the sun's side, and opposite it      low    a hand's breadth above the level, all round
  //   strength how much light falls on level ground in all  lift     how far the eye opens for it (1 at noon on Earth)
  //   glow, even   how bright the horizon by the sun is, and by what power the rest is raised towards it (below: evening)
  A.day = (y, h = 2) => {
    const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, s = [sqrt(max(0, 1 - y * y)), y, 0], seen = (el, az) => { const c = cos(el), L = A.sky([c * cos(az), sin(el), c * sin(az)], s, h, 16); return L.map((v, i) => v * SUN[i] * SKY); };
    const glow = lum(seen(0, 0.35)), even = evening(y); let raw = 0; const look = (el, az, w = 0) => { const L = seen(el, az), l = lum(L), k = even ? (max(l, 1e-12) / max(glow, 1e-12)) ** even : 1; raw += l * w; return L.map((v) => v * k); }, add = (a, b, w) => { for (let i = 0; i < 3; i++) a[i] += b[i] * w; };
    const above = [0, 0, 0], horizon = [0, 0, 0]; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) add(above, look(Math.asin(sqrt((i + 0.5) / 5)), (j + 0.5) / 4 * PI, 1 / 20), 1 / 20);      // (level ground takes most from what stands high: directions chosen so that each counts alike)
    const low = [0, 0, 0]; for (let j = 0; j < 6; j++) { add(horizon, look(0, (j + 0.5) / 6 * PI), 1 / 6); add(low, look(0.21, (j + 0.5) / 6 * PI), 1 / 6); }
    const sun = A.sunAt(y, h), strength = lum(sun) * max(0, y) + PI * raw;
    return { sun, above, zenith: look(PI / 2, 0), horizon, low, toward: look(0, 0.35), away: look(0, PI), glow, even, strength, lift: opening(strength) };
  };
  return A;
}
// How far the eye (or a camera) opens for the light there is: not all the way, so that dusk is darker than noon, but far enough that
// it is still a picture. Half a million times less light falls on the ground at the end of dusk than at noon.
export const MOST = 400;                                 // (as far as the sunlight that is left is ever opened for: by then the moon has taken over)
export const opening = (strength) => min(1000, max(0.8, (NOON / max(strength, 1e-9)) ** 0.53));
const NOON = 2.9;
// Once the sun is down the sky above it is many times brighter than all the rest: more than a picture can hold, and more than one
// notices, because an eye opens for each part by itself. So what is dimmer than that glow is raised towards it: by this power of how
// much dimmer it is, for a sun whose sine is y. By day, not at all.
export const evening = (y) => -0.45 * smooth(0, 0.1, -y);
