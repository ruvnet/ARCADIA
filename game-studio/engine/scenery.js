// Things that grow and lie about: trees, boulders, shrubs, flowers, fences. Kawabe's (js/geo.js, buildScenery), freed from its valley:
// each takes a place, asks heightAt(x, z) for the ground there, and adds itself to one mesh. Leaves carry a sway value, so wind moves them,
// and trees follow the seasons the renderer is told (see look.blossom, look.autumn, look.snow in engine.js).
//
//   const S = createScenery({ heightAt: (x, z) => 0, seed: 7 });
//   S.pine(12, -30); S.cherry(-8, 22); S.boulder(4, 18, 1.2); S.shrub(3, 3);
//   E.addMesh(S.finish());           // S.blockers lists what a walker must go round: { x, z, r }
import { MB } from './mesh.js';
import { rng, lerp } from './math.js';

export function createScenery(o = {}) {
  const mb = new MB(), R = rng(o.seed ?? 20261201), heightAt = o.heightAt || (() => 0), blockers = [], cherries = [];
  const block = (x, z, r) => blockers.push({ x, z, r });
  const BARK = [0.27, 0.21, 0.18], BARK2 = [0.22, 0.18, 0.15], BAMBOO = [0.62, 0.60, 0.36];
  const S = { mb, R, blockers, cherries };

  // seen small and far: a trunk and a few shapes
  S.farTree = (x, z, kind = 'pine') => {
    const y = heightAt(x, z) - 0.05, s = 0.85 + R() * 0.5; mb.sw = 0;
    if (kind === 'cherry') { mb.cyl(x, y, z, 0.2 * s, 0.12 * s, 2.0 * s, 5, BARK); mb.sw = 0.55; for (let i = 0; i < 4; i++) { const a = R() * 6.28, r = R() * 1.1 * s; mb.blob(x + Math.cos(a) * r, y + (2.2 + R() * 1.1) * s, z + Math.sin(a) * r, 1.05 * s, 0.75 * s, 1.05 * s, [0.90, 0.74, 0.76], R, 0.25, 0.06); } }
    else { mb.cyl(x, y, z, 0.22 * s, 0.1 * s, 2.2 * s, 5, BARK); mb.sw = 0.2; for (let i = 0; i < 3; i++) mb.cyl(x, y + (1.5 + i * 1.25) * s, z, (1.7 - i * 0.42) * s, 0, 1.9 * s, 7, [0.13 + i * 0.02, 0.25 + i * 0.03, 0.19 + i * 0.01]); }
    mb.sw = 0;
  };
  // near trees are grown: a branching trunk, then leaves at the branch ends
  const grow = (p, d, len, rad, depth, g, tips) => {
    const e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
    mb.limb(p, e, rad, rad * 0.68, depth > 1 ? BARK : BARK2, depth > 1 ? 6 : 4, 0, depth < 2 ? 0.25 : 0);
    if (depth === 0) { tips.push(e); return; }
    const n = depth >= g.depth ? g.fork : 2 + (R() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832 + R() * 1.4, sp = g.spread * (0.7 + R() * 0.6);
      let nd = [d[0] + Math.cos(a) * sp, d[1] * g.rise + 0.15, d[2] + Math.sin(a) * sp]; const l = Math.hypot(...nd); nd = nd.map(v => v / l);
      grow(e, nd, len * (0.62 + R() * 0.2), rad * 0.62, depth - 1, g, tips);
    }
    if (depth <= 2 && R() < 0.5) tips.push(e);
  };
  S.cherry = (x, z, scale = 1) => {
    const y = heightAt(x, z) - 0.08, s = (0.9 + R() * 0.45) * scale, tips = [], lean = [(R() - 0.5) * 0.35, 1, (R() - 0.5) * 0.35];
    grow([x, y, z], lean.map(v => v / Math.hypot(...lean)), 1.5 * s, 0.2 * s, 3, { depth: 3, fork: 3, spread: 0.85, rise: 0.75 }, tips);
    const PINK = [[0.93, 0.77, 0.79], [0.96, 0.84, 0.85], [0.90, 0.70, 0.74], [0.97, 0.89, 0.89]];
    for (const t of tips) mb.leaves(t, (0.5 + R() * 0.3) * s, 84, PINK, R, 0.55, { len: 0.11, wid: 0.06, squash: 0.7 });
    cherries.push({ x, z, s }); block(x, z, 0.8);
  };
  // a broadleaf in summer green: the cherry's frame with other leaves
  S.oak = (x, z, scale = 1) => {
    const y = heightAt(x, z) - 0.08, s = (1.0 + R() * 0.5) * scale, tips = [], lean = [(R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3];
    grow([x, y, z], lean.map(v => v / Math.hypot(...lean)), 1.9 * s, 0.26 * s, 3, { depth: 3, fork: 3, spread: 0.8, rise: 0.8 }, tips);
    const GRN = [[0.26, 0.40, 0.20], [0.34, 0.48, 0.23], [0.22, 0.34, 0.19], [0.40, 0.52, 0.25]];
    for (const t of tips) mb.leaves(t, (0.7 + R() * 0.35) * s, 70, GRN, R, 0.5, { len: 0.16, wid: 0.09, squash: 0.75 });
    block(x, z, 0.9);
  };
  S.willow = (x, z, scale = 1) => {
    const y = heightAt(x, z) - 0.08, s = (0.9 + R() * 0.4) * scale, tips = [], lean = [(R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5];
    grow([x, y, z], lean.map(v => v / Math.hypot(...lean)), 2.1 * s, 0.26 * s, 3, { depth: 3, fork: 3, spread: 0.8, rise: 0.8 }, tips);
    const GRN = [[0.38, 0.48, 0.28], [0.46, 0.55, 0.31], [0.32, 0.42, 0.25]];
    for (const t of tips) {
      mb.leaves(t, 0.7 * s, 30, GRN, R, 0.6, { len: 0.3, wid: 0.07, droop: 0.6 });
      for (let k = 0; k < 4; k++) {                                   // hanging strands, a chain of narrow leaves
        const a = R() * 6.28, ox = Math.cos(a), oz = Math.sin(a), L = (1.6 + R() * 1.7) * s, n = Math.round(L / 0.15);
        let px = t[0] + ox * 0.3, py = t[1] + 0.1, pz = t[2] + oz * 0.3;
        for (let i = 0; i < n; i++) {
          const f = i / n, col = GRN[(R() * 3) | 0], sh = 0.75 + 0.35 * (1 - f), c = [col[0] * sh, col[1] * sh, col[2] * sh], sw = 0.35 + f * 1.1;
          px += ox * 0.05 * (1 - f); pz += oz * 0.05 * (1 - f); py -= 0.15;
          if (py < heightAt(px, pz) + 0.25) break;
          const sd = (i & 1 ? 1 : -1) * 0.11, nrm = [ox * 0.6, 0.7, oz * 0.6];
          mb.raw([px, py + 0.07, pz], nrm, c, sw); mb.raw([px - oz * sd, py - 0.02, pz + ox * sd], nrm, c, sw); mb.raw([px + ox * 0.03, py - 0.15, pz + oz * 0.03], nrm, c, sw);
        }
      }
    }
    block(x, z, 0.9);
  };
  S.pine = (x, z, scale = 1) => {
    const y = heightAt(x, z) - 0.08, s = (0.9 + R() * 0.5) * scale, H = 6.2 * s, NEED = [[0.16, 0.27, 0.20], [0.20, 0.32, 0.22], [0.13, 0.22, 0.18]];
    mb.limb([x, y, z], [x + (R() - 0.5) * 0.3, y + H, z + (R() - 0.5) * 0.3], 0.22 * s, 0.04, BARK, 6, 0, 0.3);
    for (let w = 0; w < 6; w++) {
      const f = w / 5, hy = y + H * (0.26 + 0.7 * f), reach = (2.3 - 1.9 * f) * s, nb = 6;
      for (let b = 0; b < nb; b++) {
        const a = b / nb * 6.2832 + w * 0.9 + R() * 0.4, dx = Math.cos(a), dz = Math.sin(a), e = [x + dx * reach, hy - reach * 0.22, z + dz * reach];
        mb.limb([x, hy, z], e, 0.05 * s, 0.015, BARK2, 3, 0.1, 0.4);
        for (let q = 0; q < 3; q++) { const t = 0.35 + 0.65 * q / 2; mb.leaves([x + dx * reach * t, hy - reach * 0.22 * t + 0.05, z + dz * reach * t], 0.6 * s * (1.1 - f * 0.4), 10, NEED, R, 0.3, { len: 0.5, wid: 0.13, squash: 0.4, droop: 0.2 }); }
      }
    }
    mb.leaves([x, y + H, z], 0.4 * s, 16, NEED, R, 0.4, { len: 0.3, wid: 0.06 });
    block(x, z, 0.9);
  };
  S.bamboo = (x, z) => {
    const y = heightAt(x, z) - 0.05, h = 4.5 + R() * 3, lx = (R() - 0.5) * 0.9, lz = (R() - 0.5) * 0.9;
    mb.limb([x, y, z], [x + lx * 0.3, y + h * 0.6, z + lz * 0.3], 0.07, 0.055, [0.44, 0.52, 0.28], 4, 0, 0.3);
    mb.limb([x + lx * 0.3, y + h * 0.6, z + lz * 0.3], [x + lx, y + h, z + lz], 0.055, 0.02, [0.48, 0.56, 0.30], 4, 0.3, 0.9);
    for (let q = 0; q < 4; q++) { const f = 0.55 + q * 0.14; mb.leaves([x + lx * f + (R() - 0.5) * 0.5, y + h * f, z + lz * f + (R() - 0.5) * 0.5], 0.5, 12, [[0.40, 0.54, 0.26], [0.48, 0.60, 0.30]], R, 0.9, { len: 0.34, wid: 0.045, squash: 0.5, droop: 0.4 }); }
  };
  S.boulder = (x, z, r = 1, fine = false) => { mb.stone(x, heightAt(x, z) + r * 0.25, z, r * (0.9 + R() * 0.5), r * (0.6 + R() * 0.3), r * (0.9 + R() * 0.4), [0.50 + R() * 0.06, 0.49 + R() * 0.05, 0.46], R, 0.22, fine); block(x, z, r * 0.9); };
  S.shrub = (x, z, fern = R() < 0.4) => {
    const y = heightAt(x, z), r = 0.35 + R() * 0.5;
    mb.leaves([x, y + r * 0.6, z], r, fern ? 26 : 44, fern ? [[0.30, 0.44, 0.22], [0.38, 0.52, 0.26]] : [[0.26, 0.38, 0.22], [0.34, 0.46, 0.25], [0.22, 0.32, 0.20]], R, 0.5, { len: fern ? 0.42 : 0.2, wid: fern ? 0.06 : 0.08, squash: fern ? 0.5 : 0.8, droop: fern ? 0.5 : 0.1 });
  };
  S.flower = (x, z, col) => mb.leaves([x, heightAt(x, z) + 0.32 + R() * 0.2, z], 0.06, 5, [col || (R() < 0.5 ? [0.96, 0.93, 0.84] : [0.93, 0.80, 0.36])], R, 0.8, { len: 0.07, wid: 0.035 });
  S.iris = (x, z) => {
    const y = heightAt(x, z), n = 5 + (R() * 5 | 0), G1 = [0.30, 0.43, 0.27], G2 = [0.42, 0.55, 0.32];
    for (let i = 0; i < n; i++) { const a = R() * 6.28, ox = x + (R() - 0.5) * 0.3, oz = z + (R() - 0.5) * 0.3, h = 0.45 + R() * 0.45, lx = Math.cos(a) * 0.25, lz = Math.sin(a) * 0.25, w = 0.035; mb.tri([ox - lz * w * 4, y, oz + lx * w * 4], [ox + lz * w * 4, y, oz - lx * w * 4], [ox + lx, y + h, oz + lz], [G1, G1, G2], 0, 0, 0.8); }
    const f = 1 + (R() * 3 | 0);
    for (let i = 0; i < f; i++) { const ox = x + (R() - 0.5) * 0.3, oz = z + (R() - 0.5) * 0.3, h = 0.6 + R() * 0.3; mb.leaves([ox, y + h, oz], 0.09, 6, [[0.36, 0.33, 0.72], [0.48, 0.44, 0.84], [0.30, 0.26, 0.62]], R, 0.8, { len: 0.13, wid: 0.05, droop: 0.5 }); mb.tri([ox - 0.012, y, oz], [ox + 0.012, y, oz], [ox, y + h, oz], G1, 0, 0, 0.8); }
  };
  // a post-and-rail fence between two points
  S.fence = (x0, z0, x1, z1, col = BAMBOO) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.25));
    for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), y = heightAt(x, z); mb.box(x, y + 0.5, z, 0.11, 1.05, 0.11, col); block(x, z, 0.5); }
    for (let i = 0; i < n; i++) { const xa = lerp(x0, x1, i / n), za = lerp(z0, z1, i / n), xb = lerp(x0, x1, (i + 1) / n), zb = lerp(z0, z1, (i + 1) / n); for (const hh of [0.42, 0.82]) mb.limb([xa, heightAt(xa, za) + hh, za], [xb, heightAt(xb, zb) + hh, zb], 0.035, 0.035, col, 4); }
  };
  S.finish = () => mb.finish();
  return S;
}

// A scatter of grass for E.grass(): tufts wherever keep(x, z) allows, inside a square of half-width `half` around the origin.
// Each instance is x, y, z, height, yaw, seed, r, g, b.
export function scatterGrass(count, o = {}) {
  const R = rng(o.seed ?? 909), out = new Float32Array(count * 9), half = o.half ?? 40, heightAt = o.heightAt || (() => 0), keep = o.keep || (() => true);
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const vn = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
  let n = 0, tries = 0;
  while (n < count && tries++ < count * 5) {
    const x = (R() * 2 - 1) * half, z = (R() * 2 - 1) * half; if (!keep(x, z)) continue;
    const patch = 0.5 + 0.5 * Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.6), dry = Math.max(0, Math.sin(x * 0.09 + 4) * Math.sin(z * 0.11 + 2));
    if (R() > 0.5 + 0.5 * patch) continue;
    const h = ((0.24 + 0.32 * R()) * (0.8 + 0.6 * patch) + dry * 0.25 * R()) * (o.tall ?? 1);
    let c = mix3([0.30, 0.42, 0.19], [0.46, 0.54, 0.25], vn(Math.floor(x * 0.4), Math.floor(z * 0.4)));
    c = mix3(c, [0.70, 0.66, 0.42], Math.max(dry * 0.7, R() < 0.1 ? 0.7 : 0) * (0.6 + 0.4 * R()));
    const j = 0.88 + R() * 0.24, k = n * 9;
    out[k] = x; out[k + 1] = heightAt(x, z) - 0.02; out[k + 2] = z; out[k + 3] = h; out[k + 4] = R() * 6.2832; out[k + 5] = R() * 6.2832; out[k + 6] = c[0] * j; out[k + 7] = c[1] * j; out[k + 8] = c[2] * j;
    n++;
  }
  return { data: out, count: n };
}
