// The lie of the land. A world's ground settings (land, relief, scale, seed, level, water) give a height for every point, and from
// that one function come the mesh that is drawn, the water that lies in it, and the heightfield the physics stands things on; so
// what is seen, what is walked on and what a check with no screen simulates are the same ground.
//
//   const T = createTerrain(doc.settings.ground);
//   T.heightAt(x, z) -> metres;   T.water -> the water's level, or null;   T.flat -> true when there is nothing to build
//   terrainMesh(T, color) -> mesh data for the ground pass;   waterMesh(T) -> mesh data for the water pass
//   T.field() -> { n, heights, size } for the physics
//
// The middle is kept level (within `level` metres of the origin the ground is at height 0), so that a world has somewhere to
// stand and build whatever its hills do further out.
import { MB } from './mesh.js';
import { vnoise, clamp } from './math.js';
import { carve } from './land/erosion.js';
import { parseShape, shaped } from './land/shape.js';
import { atOnce } from './steps.js';

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const VISTA = 8;      // a vista's cells are this many of the ground's own, a side
export const LANDS = ['flat', 'hills', 'valley', 'island', 'dunes', 'peaks', 'overlook', 'strait', 'coast', 'bay', 'slope', 'reef'];
const WATER = { strait: -0.9, coast: -1.05, bay: -1.6, slope: (R) => -R * 1.5, reef: -1.1, hills: -0.7, valley: -0.45, island: -0.9, dunes: -0.8, peaks: -0.9, overlook: (R) => -R * 18.2 };      // where the water lies in each kind of land (an overlook's: in the hollows of its valley floor, far below)

// g: the world's ground settings; w: its water settings (only the level is of any interest here: metres above or below where the water usually lies in this land)
export function createTerrain(g = {}, w = null) {
  const land = LANDS.includes(g.land) ? g.land : 'flat', R = g.relief ?? 6, S = Math.max(8, g.scale ?? 60), k = (g.seed | 0) * 37.71 + 0.5, lvl = Math.max(0, g.level ?? 14), size = g.size || 240, half = size / 2, DEEP = clamp(g.deep ?? 7.5, 3, 30), SINKS = Math.max(0, DEEP - 14);      // (DEEP: how deep a bay's water becomes far out; its bed goes down to that from the strand) (SINKS: an island stands in six metres of water; one that is given a sea deeper than fourteen has as much more under it as that is over them, for waves too high for six)
  const vista = land === 'flat' ? 0 : clamp(g.vista || 0, 0, 3000), TOWN = (C) => [C * 0.058, -C * 0.29];      // (the land goes on this far beyond its edge, to be looked at; where an overlook's tableland lies in a country C across)
  const fbm = (x, z) => 0.55 * vnoise(x / S + k, z / S + k * 0.7) + 0.30 * vnoise(x / S * 2.1 + 9 + k, z / S * 2.1 + 4) + 0.15 * vnoise(x / S * 4.7 + 31, z / S * 4.7 + 17 + k);      // 0..1, mostly near the middle
  const out = (x, z) => sm(lvl, lvl * 1.8 + 10, Math.hypot(x, z));                // 0 on the level middle, 1 out in the country
  const riverX = (z) => Math.max(lvl, 10) + 8 + 6 * Math.sin(z / 41 + k) + 3 * Math.sin(z / 17 + k * 2);      // the valley's river: it runs along z, clear of the middle
  const channel = (z) => { const W = clamp(S * 0.42, 24, 110); return [lvl * 1.8 + 12 + W * 1.45 + W * 0.3 * Math.sin(z / (S * 1.15) + k) + W * 0.12 * Math.sin(z / (S * 0.47) + k * 2), W * (1 + 0.2 * Math.sin(z / (S * 0.8) + k * 3))]; };      // a strait's: [where its middle is across, half its width] at z
  // a bay's: how far to the east its water's edge lies at z, and its headland: from where to where the ridge of it runs, and its half width and its height along that (0..1)
  const strand = (z) => lvl + 25 + S * 0.55 * sm(S * 1.5, S * 2.9, z) + 2.2 * Math.sin(z / 37 + k) + 0.7 * Math.sin(z / 9.5), CAPE = { from: [-S * 0.2, -S * 1.42], to: [S * 2.42, -S * 0.80], wide: (u) => S * (0.62 - 0.37 * u), high: (u) => R * (1 - 0.62 * u) };
  // (further up the coast, for a world with a vista: another headland, higher and paler, and an islet off its end: from where, to where, how wide, how high)
  const COAST = [[-S * 3.6, -S * 5.4, S * 5.85, -S * 3.95, S * 0.95, R * 2.3], [S * 6.22, -S * 1.98, S * 6.32, -S * 1.90, S * 0.20, R * 0.5]], coast = (x, z) => { let y = -1e9; for (const [ax, az, bx, bz, w, h] of COAST) { const dx = bx - ax, dz = bz - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - ax - dx * u, z - az - dz * u); if (d > w * 1.6) continue; const p = d / (w * (1 - 0.3 * u)) + (vnoise(x / 57 + k, z / 57) - 0.5) * 0.55 + (vnoise(x / 21, z / 21 + k) - 0.5) * 0.22; y = Math.max(y, WATER.bay - 6 + (6 + h * (1 - 0.28 * u) * (0.65 + 0.7 * vnoise(x / 130 + 2, z / 130 + k)) * (1 - 0.45 * Math.min(1, Math.max(0, p) / 0.8) ** 1.2)) * sm(1.08, 0.74, p)); } return y; };
  const broad = clamp(g.river ?? 1, 0.5, 4), deep = broad > 1 ? Math.sqrt(broad) : 1;      // (a valley's river: how many times its usual breadth)
  // a slope's: where its run goes down it, and how wide it is there: [x of its middle, half its width] at z. It starts at the top, near +z, and winds down to the foot
  const course = (z) => { const s = clamp((half - z) / size, 0, 1), e = sm(0.05, 0.16, s) * (1 - sm(0.86, 0.95, s)); return [S * (0.62 * Math.sin(s * 9.5 + k) + 0.25 * Math.sin(s * 21 + k * 2)) * e, 21 + 9 * Math.sin(s * 13 + k * 3) + 20 * sm(0.88, 0.97, s) + 8 * (1 - sm(0.03, 0.1, s))]; };
  // how far down it is at s (0 the top, 1 the foot), as a share of the whole: level at the top, steep, with benches between, and running out
  const STEPS = (() => { const n = 400, y = new Float64Array(n + 1), at = (s) => (1 - 0.94 * sm(0.87, 0.965, s)) * sm(0.02, 0.055, s) * (1 + 0.34 * Math.sin(s * 17 + k) + 0.22 * Math.sin(s * 41 + k * 2)) + 0.03; for (let i = 1; i <= n; i++) y[i] = y[i - 1] + at((i - 0.5) / n); for (let i = 1; i <= n; i++) y[i] /= y[n]; return (s) => { const q = clamp(s, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)); return y[i] + (y[i + 1] - y[i]) * (q - i); }; })();
  // a reef's: how far out the water's edge of its island is at an angle, how far the crest, and through which angles one gets out
  const turn = (a) => a - 6.283185 * Math.round(a / 6.283185), ISLE = (a) => Math.max(lvl * 1.9 + 14, S * 0.5) * (1 + 0.13 * Math.sin(a * 2 + k) + 0.07 * Math.sin(a * 5 + k * 3)), CREST = (a) => Math.min(half * 0.62, ISLE(0) + Math.max(46, S * 0.9)) * (1 + 0.07 * Math.sin(a * 3 + k * 2) + 0.03 * Math.sin(a * 7 + k)), GAPS = [0.35 + (k % 1), 3.4 + (k % 1.3)];
  const mount = (x, z) => {
    const s = (half - z) / size, [cx, w] = course(z), d = Math.abs(x - cx), f = fbm(x, z), e = sm(0.06, 0.12, s) * (1 - sm(0.86, 0.94, s)), bank = sm(w * 0.72, w * 1.35, d), up = Math.max(0, d - w * 1.15);
    const roll = 0.9 * Math.sin(s * size / 7.3 + 1.3 * Math.sin(x / 23 + k)) * sm(0.55, 0.8, vnoise(x / 60 + 3, z / 75 + k)) + 2.1 * (vnoise(x / 33 + k, z / 26 + 7) - 0.5);      // rolls across it, and soft humps
    const rough = (f - 0.4) * 11 + (vnoise(x / 21 + 9, z / 21 + k) - 0.5) * 3 + 8 * Math.max(0, 1.1 - Math.sqrt((2 * vnoise(x / 46 + 5, z / 70 + k * 2) - 1) ** 2 + 0.02)) ** 3, high = Math.min(up * (0.28 + 0.34 * f), R * 0.75 + 20 * f);
    return R * 3 * (0.5 - STEPS(s)) + e * (roll + bank * 2.6) + bank * e * rough * sm(0, 26, up) + high + 14 * sm(0.9, 1, s) * sm(0.55, 1, d / half) * f + 30 * sm(0.965, 1, s) * (0.4 + f);
  }; let middle = null;
  const lie = {
    // A mountainside to ride down: from a level top near +z to a level foot near -z, three times the relief lower. A run winds down it between banks (T.places.run says where), with rolls and drops in it; to
    // either side the mountain stands higher and rougher.
    // Its heights are counted from its middle, where, as on every land, there is level ground to build on, if `level` asks for it
    // A small low island with a reef round it, made to be swum: its beach goes down into a lagoon a few metres deep, with hollows and humps of sand, and past the reef's crest the bed falls off in one
    // long step to where the sea is as deep as ground.deep says. Two gaps lead out through the crest. T.places says where the crest runs (crest(angle), a distance) and where the gaps are
    reef: (x, z) => {
      const r = Math.hypot(x, z), a = Math.atan2(x, z), shore = ISLE(a), f = fbm(x, z), t = r - shore, W = WATER.reef, crest = CREST(a), gap = Math.max(...GAPS.map((g) => Math.exp(-(((turn(a - g) * crest) / 9) ** 2)))), Q = Math.max(9, g.deep ?? 16);
      const isle = t < 0 ? Math.min(1, -t / 12) * (0.25 + Math.min(R, 9) * 0.42 * f) * out(x, z) * sm(0, 7, -t) : 0, lag = -1.9 - 3.9 * sm(3, 30, t) - 1.9 * (f - 0.5) * sm(8, 30, t) - 0.9 * (vnoise(x / 13 + k, z / 13 + 3) - 0.5) * sm(6, 20, t);
      const high = (0.92 + 0.5 * (vnoise(x / 9 + 4, z / 9 + k) - 0.5)) * (1 - 0.9 * gap), ridge = (-2.9 - lag) * high * Math.exp(-(((r - crest) / (r < crest ? 15 : 8)) ** 2)), fall = sm(crest + 3, crest + 30 + 16 * f, r);
      const y = t < 0 ? isle + (W - 0.15) * sm(-7, 0, t) * 0.9 : Math.max(-1.14 - t * 0.17, lag) + ridge, low = W - Q - 2.4 * (f - 0.5) - 4 * sm(half * 0.75, half, r);
      return y * (1 - fall) + low * fall; },
    slope: (x, z) => { const y = mount(x, z) - (middle ??= mount(0, 0)); return lvl > 0 ? y * out(x, z) : y; },
    flat: () => 0,
    hills: (x, z) => R * (fbm(x, z) - 0.42) * 1.6 * out(x, z),
    dunes: (x, z) => { const w = vnoise(x / S * 0.6 + k, z / S * 0.6) * 5, ridge = 1 - Math.abs(2 * vnoise(x / S * 1.4 + w * 0.25, z / S * 0.5 + k) - 1); return R * (ridge * ridge * 0.9 + fbm(x, z) * 0.35 - 0.3) * out(x, z); },
    peaks: (x, z) => { const f = fbm(x, z), r = Math.hypot(x, z); return (R * (f * f * 3.4 - 0.28) + R * 1.6 * sm(half * 0.5, half, r)) * out(x, z); },
    valley: (x, z) => { const d = Math.abs(x - riverX(z)), W = Math.max(lvl, 10) + 16 + 5.2 * (broad - 1), bed = -1.5 * deep * (1 - sm(1.4 * broad, 5.2 * broad, d)); return bed + R * sm(W, W + S * 1.1, d) * (0.3 + 0.95 * fbm(x, z)); },
    // A high place to stand and look out from. The middle is a level shoulder of a mountain: behind it (towards +z) the mountain
    // goes on up; in front the ground falls sheer, twenty times the relief, to a valley whose floor lies under cloud. Out of that
    // rise hills (taller to either side of the way the overlook faces), a tableland in the middle distance (somewhere for a
    // town: T.places.town), and ranges at the far edge of the country. It is laid out over the whole country, vista and all.
    overlook: (x, z) => {
      const D = R * 20, C = size + 2 * vista, Ch = C / 2, f = fbm(x, z), wide = fbm(x * 0.27 + 71, z * 0.27 + 13), far = Math.hypot(x, z + C * 0.2);
      // where the brink runs: a spur pushed forward at the middle, falling back fast to either side, so that the valley lies to the
      // left and the right of whoever stands on it as well as in front; further off it wanders
      const edge = Math.min(lvl * 3 + 40, -lvl * 1.5 + (x * x) / (lvl * 1.3)) + 70 * (vnoise(x / 170 + k, 3.3) - 0.5) * sm(lvl * 2, lvl * 2 + 140, Math.abs(x));
      // the fall from it: sheer at the top and running out at the foot, with ledges across the face
      const w = 55 + 85 * wide, t = clamp((z - (edge - w)) / w + 0.05 * (vnoise(x / 9 + k, z / 23) - 0.5) * sm(0, 0.1, (edge - z) / w), 0, 1), up = t * t * Math.sqrt(t);
      const behind = R * 11 * sm(lvl * 0.7, lvl + 190, z + 0.12 * Math.abs(x)) * (0.5 + 1.1 * f);       // the mountainside going on up behind
      const top = (behind + R * 0.45 * (f - 0.45) * sm(lvl, lvl * 2.5 + 20, Math.hypot(x, z))) * out(x, z);
      const side = sm(140, 560, Math.abs(x + 60 * Math.sin(z / 260 + k)));                             // an open way down the middle of the valley, taller hills to either side of it
      const crag = 1 - Math.abs(2 * vnoise(x / S * 0.9 + 5 + k, z / S * 0.9 + 9) - 1);                  // sharp-backed hills
      const hills = D * (0.02 + (0.5 * wide * wide + 0.7 * crag * crag * wide) * (0.45 + 0.9 * f) * (0.7 + 1.5 * side));      // the valley's own hills: the tallest stand out of the cloud
      const ranges = D * 1.25 * sm(Ch * 0.6, Ch * 0.98, far) * (0.45 + 1.1 * f * f);                   // the far edge of the country
      const low = -D + hills + ranges, [mx, mz] = TOWN(C), m = 1 - sm(C * 0.036, C * 0.062, Math.hypot((x - mx) * 0.8, z - mz) + 26 * (wide - 0.5));
      return up * top + (1 - up) * (low + (-D * 0.4 + R * 0.4 * (f - 0.5) - low) * m);
    },
    // Level land beside the sea. The shore runs along z, as far to the east (+x) of the middle as `level` says, and goes sheer down there, so that a quay can be built
    // along it; the level ground reaches five times as far inland and three and a half times as far to either side. Beyond, the shore winds, with beaches in its bays,
    // and the land rises to hills.
    coast: (x, z) => {
      const by = sm(lvl * 3.4, lvl * 3.4 + S * 1.3, Math.abs(z)), d = x - lvl - by * ((vnoise(z / S + k, 2.7) - 0.5) * S * 1.7 + (vnoise(z / (S * 0.3) + k, 8.1) - 0.5) * S * 0.4), f = fbm(x, z);
      const q = Math.hypot(Math.max(0, -x - lvl * 5), Math.max(0, Math.abs(z) - lvl * 3.5)), up = R * Math.max(0, f - 0.26) * 1.7 * sm(0, S * 0.95, q) * (1 - 0.8 * by * sm(-S * 0.75, -S * 0.04, d));
      return up * (1 - sm(-14 * by - 1.2, 1.5, d)) - 6.2 * sm(-9 * by - 1.4, 2.8 + 24 * by, d) - (5 + 4 * f) * sm(2, S * 1.2, d);
    },
    // A bay that is open to the sea in the east (+x), on the side of a broad island. Its beach lies in a long bow, and the sand goes down so slowly under the water that waves stand up far out and
    // run in a long way. To the north (-z) a headland of rock reaches out past where they do. Behind the sand low dunes, level land at height 0, then hills. T.places says where the water's edge is
    // (shore(z)) and where the headland ends (point).
    bay: (x, z) => {
      const W = WATER.bay, f = fbm(x, z), t = x - strand(z), rag = vnoise(x / 15 + k, z / 15 + 5) - 0.5, rag2 = vnoise(x / 5.3 + 7, z / 5.3 + k) - 0.5, dune = 2.1 * sm(-19, -31, t) * sm(-62, -43, t) * sm(0.36, 0.72, vnoise(z / 13 + k, x / 19 + 3)) * out(x, z);
      const back = t < 0 ? W * Math.max(0, 1 + t / 22) ** 2 + dune + R * sm(-S * 0.72, -S * 2.3, t) * (0.12 + 2.1 * f * f) * out(x, z) : W - DEEP * (1 - Math.exp(-t / 150)) + 0.30 * Math.sin(t / 15 + 4 * rag) * sm(12, 45, t) * sm(190, 120, t);
      // the headland: a sloping back with grass on it, saddled behind its last knoll, and walls of rock all round, with ribs and gullies down them and ledges across; before its end a stack that the sea has cut off
      const [ax, az] = CAPE.from, [bx, bz] = CAPE.to, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), on = ((x - ax) * dx + (z - az) * dz) / (L * L), u = clamp(on, 0, 1), d = Math.hypot(x - ax - dx * u, z - az - dz * u), wide = CAPE.wide(u), side = (z - az) * dx > (x - ax) * dz ? 1 : -1;
      let y = back;
      if (d < wide * 2.6) {
        const a = u * L + Math.atan2((on - u) * L, d) * wide * 0.8, crest = (v) => 1.02 - Math.hypot(2 * v - 1, 0.14), rib = crest(vnoise(a / 16 + side * 9 + k, 3.1 + d / 90)), fin = crest(vnoise(a / 8.4 + side * 5 + k, 7.7 + d / 40)), p0 = d / wide + rag * 0.22, p1 = d / wide + rag * 0.26 - (rib - 0.55) * 0.25, w1 = sm(1.03, 0.76, p1), p = p1 + (rag2 * 0.06 - (fin - 0.55) * 0.13) * Math.min(1, 5 * w1 * (1 - w1));
        // (how far from its middle. p0: for its back, where there is turf and nothing sharp; p1: with the ribs and gullies in its walls; p: with what is finer, in the walls alone: at their brink and foot
        // the filter that carves the land, land/erosion.js, would make pits of it)
        const top = CAPE.high(u) * (0.94 + 0.55 * vnoise(x / (S * 0.34) + 4, z / (S * 0.34) + k)) * (1 - 0.42 * Math.exp(-(((u - 0.715) / 0.062) ** 2))) + (rib - 0.5) * 1.5 * sm(0.55, 0.9, p0), foot = W - 2.4 + 3.4 * sm(0.55, 0.78, vnoise(x / 8.5 + 2, z / 8.5 + k)) * sm(1.62, 1.05, p);      // (rocks lie before its foot)
        const w = sm(1.03, 0.76, p), ledge = w + 0.050 * Math.sin((w * 3 + vnoise(a / 21, 1.7 + side)) * 2 * Math.PI) * sm(0, 0.12, w) * sm(1, 0.88, w), rock = (ledge * (top * (1 - 0.42 * Math.min(1, Math.max(0, p0) / 0.8) ** 1.25) - foot) + foot) * sm(1.95, 1.35, p) + (back - 3) * sm(1.35, 1.95, p); if (rock > y) y = rock;
      }
      { const sx = bx + dx / L * 47, sz = bz + dz / L * 47, r = Math.hypot(x - sx, z - sz); if (r < 24) { const p = r / 7.5 + rag2 * 0.7 + rag * 0.3; y = Math.max(y, W - 4 + (14.5 * (0.78 + 0.5 * vnoise(x / 4 + 3, z / 4 + 8))) * sm(1.12, 0.62, p) - Math.max(0, p - 1.12) * 6); } }
      const end = sm(0.78 * half, 0.97 * half, Math.max(Math.abs(z), -x) + (f - 0.5) * 60), lies = y + (W - 6.5 - y) * end; return vista && end >= 1 ? Math.max(lies, coast(x, z)) : lies;
    },
    // Two hilly islands with a channel of deep water between them, running along z (T.places.channel(z) says where) and winding a little; open
    // sea all round. The level middle is at the head of a cove in the shore of the one to the west, with a beach down to the water on its
    // +x side. Skerries stand near the sides of the channel, none in the fairway.
    strait: (x, z) => {
      const f = fbm(x, z), [cx, w] = channel(z), rough = (vnoise(x / (S * 0.21) + 3 + k, z / (S * 0.21) + 8) - 0.5) * 0.62 + (vnoise(x / (S * 0.085) + 12, z / (S * 0.085) + k) - 0.5) * 0.2, d = Math.abs(x - cx), e = d + rough * w * sm(0.45, 1, d / w), t = Math.min(1, e / w), D = 5 + w * 0.2;
      const m = (1 - sm(0.33 * size, 0.47 * size, Math.hypot((x - cx * 0.5) * 0.98, z * 0.86) + (fbm(x * 1.7, z * 1.7) - 0.5) * size * 0.2)) * (1 - sm(0.84 * half, 0.97 * half, Math.max(Math.abs(x), Math.abs(z)) + rough * 26)), shoreUp = sm(w, w + 8 + S * 0.05, e), hill = sm(w, w + S * 0.8, e);
      const sk = sm(0.7, 0.88, vnoise(x / (S * 0.15) + 9 + k, z / (S * 0.15) + 4)) * sm(0.5, 0.75, t) * (D * 0.8 + R * 0.1); let y = -D * (1 - t * t) + sk * (1 - shoreUp) + R * (shoreUp * (0.08 + 0.5 * f) + hill * (0.1 + 2 * f * f));
      const cove = 1 - sm(lvl * 1.15, lvl * 1.15 + 16 + S * 0.16, Math.hypot(Math.max(0, -x), z, Math.max(0, x - cx)) + rough * 22); if (cove > 0) y += ((x > 0 ? -D * 0.8 * sm(lvl, lvl + (cx - lvl) * 0.9, x) : 0) - y) * cove;      // the cove: from the level middle a beach goes down into the channel
      const sea = -11 - 5 * fbm(x * 0.6, z * 0.6) + sm(0.8, 0.95, vnoise(x / (S * 0.3) + 31, z / (S * 0.3) + 7 + k)) * (13 + R * 0.2) * (1 - sm(0.40 * size, 0.48 * size, Math.max(Math.abs(x), Math.abs(z))));
      return (m * y + (1 - m) * sea) * out(x, z);
    },
    island: (x, z) => { const r = Math.hypot(x, z), m = 1 - sm(0.30 * size, 0.45 * size, r + (fbm(x * 2, z * 2) - 0.5) * size * 0.08); return m * Math.max(-0.3, R * (fbm(x, z) - 0.3) * 1.4) * out(x, z) + (1 - m) * -6 - SINKS * sm(0.44 * size, 0.60 * size, r); },
  }[land], bend = shaped(parseShape(g.shape).features), H = bend ? (x, z) => bend(x, z, lie(x, z)) : lie;      // (bend: what was done to it by hand, land/shape.js)
  const T = { land, size, half, vista, reach: half + vista, places: land === 'overlook' ? { town: TOWN(size + 2 * vista), townLevel: -R * 8 } : land === 'strait' ? { channel } : land === 'bay' ? { shore: strand, point: CAPE.to, cape: CAPE } : land === 'reef' ? { shore: ISLE, crest: CREST, gaps: GAPS } : land === 'slope' ? { run: course, top: [course(half * 0.925)[0], half * 0.925], foot: [course(-half * 0.86)[0], -half * 0.86] } : {}, relief: R, flat: land === 'flat' && !bend, water: g.water && WATER[land] != null ? (typeof WATER[land] === 'function' ? WATER[land](R) : WATER[land]) + (w?.level || 0) : null, sea: land === 'island' || land === 'strait' || land === 'coast' || land === 'bay' || land === 'reef', sand: land === 'bay' || land === 'reef' ? 1.35 : 0, heightAt: (x, z) => H(x, z) + 0 };      // (+ 0: a level place is 0, never -0)
  if (land === 'slope' && T.water != null) T.water = H(...T.places.foot) + 0.8 + (w?.level || 0);      // (a tarn at its foot, where somebody wants water)
  if (g.snowLine > 0) T.snowLine = g.snowLine;      // (no grass stands where snow always lies)
  // the slope at a point: the upward normal, from heights a short way off either side
  T.normalAt = (x, z, e = 0.5) => { const gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
  // the grid the physics uses: n cells a side, (n + 1) squared heights, held column by column (x outer, z inner) as Rapier wants them
  T.cells = clamp(Math.round(size / 2), 24, 220); if (vista) T.cells = Math.max(24, Math.round(T.cells / VISTA) * VISTA);
  // The height at a point of that grid. Where a vista begins, the last line of the ground runs straight between the vista's
  // coarser points (every eighth of its own), so that the two meet without a crack; the physics stands on the same line.
  // (kept: the picture, the physics and the grass all ask for the same points)
  let known = null; T.gridHeight = (i, j) => { const w = T.cells + 1; if (!known || known.length !== w * w) known = new Float64Array(w * w).fill(NaN); const k = i + j * w; let v = known[k]; if (v !== v) v = known[k] = gridHeight(i, j); return v; };
  const gridHeight = (i, j) => {
    const n = T.cells, at = (a, b) => H(-half + a / n * size, -half + b / n * size) + 0, rim = i === 0 || i === n, along = rim ? j : i;
    if (!vista || !(rim || j === 0 || j === n) || along % VISTA === 0) return at(i, j);
    const a = along - along % VISTA, b = a + VISTA, u = (along - a) / VISTA; return rim ? at(i, a) * (1 - u) + at(i, b) * u : at(a, j) * (1 - u) + at(b, j) * u;
  };
  // how high the ground is as it is drawn and stood on: on the triangle that lies there, not on the land it was made after
  T.faceAt = (x, z) => { if (T.flat) return H(x, z); const n = T.cells, a = clamp((x + half) / size * n, 0, n - 1e-6), b = clamp((z + half) / size * n, 0, n - 1e-6), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, q = T.gridHeight(i + 1, j), r = T.gridHeight(i, j + 1); if (u + v < 1) { const p = T.gridHeight(i, j); return p + (q - p) * u + (r - p) * v; } const p = T.gridHeight(i + 1, j + 1); return p + (r - p) * (1 - u) + (q - p) * (1 - v); };
  T.field = () => { const n = T.cells, h = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[j + i * (n + 1)] = T.gridHeight(i, j); return { n, heights: h, size }; };
  // A river runs down its valley: how fast the water goes at a place (metres a second along x and z), fastest in the middle, not at all at the banks and at the end of the land.
  // What floats is carried along by it (play/float.js), and the picture's ripples go by its pace (land/water.js).
  if (land === 'valley') { T.stream = 0.8; T.current = (x, z) => { const d = x - riverX(z), v = T.stream * Math.max(0, 1 - (d / (4.6 * broad)) ** 2) * (1 - sm(half * 0.86, half * 0.95, Math.abs(z))), bend = (riverX(z + 1) - riverX(z - 1)) / 2, l = Math.hypot(1, bend); return [v * bend / l - d * 0.12 * v, v / l]; }; }      // (and a little towards its middle: nothing is left lying along the bank)
  // carved as if by running water, where a world asks for it (land/erosion.js): the same land, with gullies and ridges in it
  if (g.erosion > 0 && !T.flat) carve(T, H, g, typeof WATER[land] === 'function' ? WATER[land](R) : WATER[land] ?? null);
  return T;
}

// The ground as it is drawn: the same grid the physics stands on (so feet meet what eyes see), smooth normals, a colour a vertex,
// and a skirt round the edge so nobody sees under it. color(x, z, h, ny) -> [r, g, b];  ny is how level the ground is there (1 flat).
// (terrainSteps: the same in small pieces, steps.js. What it hands back is how far along it is, 0 to 1)
export const terrainMesh = (T, color) => atOnce(terrainSteps(T, color));
export function* terrainSteps(T, color) {
  const n = T.cells, size = T.size, half = T.half, mb = new MB(), V = new Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) { for (let i = 0; i <= n; i++) { const x = -half + i / n * size, z = -half + j / n * size, y = T.gridHeight(i, j), nn = T.normalAt(x, z, size / n * 0.5); V[i + j * (n + 1)] = { p: [x, y, z], n: nn, c: color(x, z, y, nn[1]) }; } yield 0.7 * j / n; }
  const P = (i, j) => V[i + j * (n + 1)], t = (a, b, c) => { mb.raw(a.p, a.n, a.c); mb.raw(b.p, b.n, b.c); mb.raw(c.p, c.n, c.c); };
  // Rapier splits each cell of a heightfield along one fixed diagonal; the mesh splits the same way
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j); t(a, b, d); t(b, c, d); } if (j & 1) yield 0.7 + 0.3 * j / n; }
  const skirt = (a, b) => { const a2 = { p: [a.p[0], a.p[1] - 9, a.p[2]], n: a.n, c: a.c }, b2 = { p: [b.p[0], b.p[1] - 9, b.p[2]], n: b.n, c: b.c }; t(a, b, b2); t(a, b2, a2); t(b, a, a2); t(b, a2, b2); };
  for (let i = 0; i < n; i++) { skirt(P(i, 0), P(i + 1, 0)); skirt(P(i, n), P(i + 1, n)); skirt(P(0, i), P(0, i + 1)); skirt(P(n, i), P(n, i + 1)); }
  return mb.finish();
}

// The land beyond the ground's edge, where a world asks for a vista: a ring of cells eight times the ground's own, out to
// T.reach, to be looked at and not walked on (nothing stands things on it). It meets the ground along T.gridHeight's line.
export const vistaMesh = (T, color) => atOnce(vistaSteps(T, color));
export function* vistaSteps(T, color) {
  if (!T.vista) return null;
  const n = T.cells / VISTA, c = T.size / n, k = Math.ceil(T.vista / c), N = n + 2 * k, o = -T.half - k * c, mb = new MB(), V = new Array((N + 1) * (N + 1)), inside = (i, j, e) => i > k - e && i < k + n + e && j > k - e && j < k + n + e;
  for (let j = 0; j <= N; j++) { for (let i = 0; i <= N; i++) { if (inside(i, j, 0)) continue; const x = o + i * c, z = o + j * c, y = T.heightAt(x, z), nn = T.normalAt(x, z, c * 0.5); V[i + j * (N + 1)] = { p: [x, y, z], n: nn, c: color(x, z, y, nn[1]) }; } yield 0.8 * j / N; }
  const P = (i, j) => V[i + j * (N + 1)], t = (a, b, d) => { mb.raw(a.p, a.n, a.c); mb.raw(b.p, b.n, b.c); mb.raw(d.p, d.n, d.c); };
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { if (i >= k && i < k + n && j >= k && j < k + n) continue; const a = P(i, j), b = P(i, j + 1), d = P(i + 1, j + 1), e = P(i + 1, j); t(a, b, e); t(b, d, e); } if (j % 4 === 3) yield 0.8 + 0.2 * j / N; }
  const skirt = (a, b) => { const a2 = { p: [a.p[0], a.p[1] - 40, a.p[2]], n: a.n, c: a.c }, b2 = { p: [b.p[0], b.p[1] - 40, b.p[2]], n: b.n, c: b.c }; t(a, b, b2); t(a, b2, a2); t(b, a, a2); t(b, a2, b2); };
  for (let i = 0; i < N; i++) { skirt(P(i, 0), P(i + 1, 0)); skirt(P(i, N), P(i + 1, N)); skirt(P(0, i), P(0, i + 1)); skirt(P(N, i), P(N, i + 1)); }
  return mb.finish();
}

// The water: a sheet at its level wherever the ground dips below it, and on out past the land's edge where the land ends in sea.
// Each vertex carries how deep the water is there (in its red), which is what lets the shallows show the bed.
export function waterMesh(T) {
  if (T.water == null) return null;
  const W = T.water, n = Math.min(T.cells, 110), size = T.size, half = T.half, step = size / n, mb = new MB(), up = [0, 1, 0], Hh = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) Hh[i + j * (n + 1)] = T.heightAt(-half + i * step, -half + j * step);
  const V = (i, j) => [[-half + i * step, W, -half + j * step], [clamp((W - Hh[i + j * (n + 1)]) / 0.85, 0, 1), 0, 0]];
  let any = false;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = i + j * (n + 1); if (Math.min(Hh[q], Hh[q + 1], Hh[q + n + 1], Hh[q + n + 2]) > W + 0.3) continue;
    const a = V(i, j), b = V(i, j + 1), c = V(i + 1, j + 1), d = V(i + 1, j); for (const v of [a, b, c, a, c, d]) mb.raw(v[0], up, v[1]); any = true;
  }
  if (T.sea) {                                                                     // the sea beyond: four broad sheets round the land
    const far = size * 2.5, deep = [1, 0, 0], q = (x0, z0, x1, z1) => { for (const v of [[x0, W, z0], [x0, W, z1], [x1, W, z1], [x0, W, z0], [x1, W, z1], [x1, W, z0]]) mb.raw(v, up, deep); };
    q(-far, -far, far, -half); q(-far, half, far, far); q(-far, -half, -half, half); q(half, -half, far, half); any = true;
  }
  return any ? mb.finish() : null;
}
