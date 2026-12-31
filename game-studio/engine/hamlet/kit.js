// Kawabe's building kit: house, storehouse, watchtower, bridge, rice field, workshop, market, school, mill, and the road-side lantern.
// Each is built in stages (mb.part(stage, key)), which is how a building can be shown half built.
// Lifted from Kawabe (js/geo.js) by tools/pipeline/lift_hamlet.py: Kawabe's own code, unchanged but for its imports. Do not edit here.
import { M, rng } from '../math.js';
import { MB } from '../mesh.js';

// Every structure is authored in a stable local frame: origin at the footprint
// centre, y = 0 at the finished floor, +Z towards the entrance. Footprint,
// entrance and steps live in that frame; placement applies one translation,
// yaw and elevation to all of them together.
const C = {
  stone: [0.52, 0.52, 0.49], stoneD: [0.40, 0.41, 0.39], wood: [0.36, 0.27, 0.20], woodD: [0.24, 0.18, 0.14], woodL: [0.52, 0.42, 0.30], woodL2: [0.47, 0.37, 0.26],
  plaster: [0.74, 0.71, 0.63], thatch: [0.55, 0.49, 0.36], thatch2: [0.50, 0.44, 0.32], thatchD: [0.36, 0.31, 0.23], tile: [0.27, 0.29, 0.31], tile2: [0.31, 0.33, 0.36], tileD: [0.18, 0.19, 0.21],
  tatami: [0.60, 0.60, 0.40], red: [0.60, 0.23, 0.17], paper: [0.95, 0.90, 0.74], white: [0.78, 0.77, 0.73], bamboo: [0.55, 0.57, 0.36], dark: [0.10, 0.09, 0.08],
};
// material ids read by the shader for surface detail
const MATS = new Map([[C.thatch, 2], [C.thatch2, 2], [C.thatchD, 2], [C.wood, 3], [C.woodD, 3], [C.woodL, 3], [C.woodL2, 3], [C.red, 3], [C.bamboo, 3], [C.stone, 4], [C.stoneD, 4], [C.plaster, 5], [C.white, 5], [C.tile, 6], [C.tile2, 6], [C.tileD, 6]]);


export const KIT = {
  house: {
    name: 'House', w: 6, d: 5, h: 5.0, tiers: 2, dur: 9,
    cost: [{ wood: 12, stone: 4 }, { wood: 16, stone: 8, rice: 10 }],
    tierName: ['Thatched house', 'Two-tier house'], change: ['', 'Adds a stepped upper roof and a veranda. Houses 2 villagers.'],
    stageNames: ['Foundation', 'Posts', 'Beams', 'Walls', 'Roof', 'Veranda', 'Upper frame', 'Upper roof'],
  },
  store: {
    name: 'Storehouse', w: 5, d: 6, h: 5.2, tiers: 2, dur: 10,
    cost: [{ wood: 16, stone: 10 }, { wood: 20, stone: 14 }],
    tierName: ['Storehouse', 'Vented storehouse'], change: ['', 'Adds a ridge vent cupola and rain barrels. Doubles stone income.'],
    stageNames: ['Foundation', 'Posts', 'Beams', 'Walls', 'Roof', 'Barrels', 'Cupola frame', 'Cupola roof'],
  },
  tower: {
    name: 'Watchtower', w: 3, d: 3, h: 7.4, tiers: 2, dur: 8,
    cost: [{ wood: 14, stone: 8 }, { wood: 12, stone: 12 }],
    tierName: ['Watchtower', 'Bannered watchtower'], change: ['', 'Adds a skirt roof and a signal banner.'],
    stageNames: ['Foundation', 'Posts', 'Bracing', 'Gallery', 'Roof', 'Skirt roof', 'Banner pole', 'Banner'],
  },
  bridge: {
    name: 'Bridge', w: 10, d: 2.4, h: 1.6, tiers: 1, dur: 9, cost: [{ wood: 18, stone: 6 }],
    tierName: ['Timber bridge'], change: [''], stageNames: ['Abutments', 'Beams', 'Deck', 'Rails'],
  },
  // what a village builds once it has learned how (js/society.js): each is unlocked by a discovery, and most are paid for partly from the treasury
  field: {
    name: 'Rice field', w: 7, d: 6, h: 1.9, tiers: 1, dur: 5, cost: [{ wood: 4, stone: 2 }],
    tierName: ['Rice field'], change: [''], stageNames: ['Banks', 'Water', 'Shoots', 'Scarecrow'],
  },
  workshop: {
    name: 'Workshop', w: 5, d: 5, h: 4.4, tiers: 2, dur: 9,
    cost: [{ wood: 14, stone: 6, mon: 40 }, { wood: 8, stone: 16, mon: 60 }],
    tierName: ['Weaving shed', 'Weaving shed and forge'], change: ['', 'Adds a stone hearth, a chimney and an anvil. Smiths can work here.'],
    stageNames: ['Foundation', 'Posts', 'Beams', 'Walls', 'Roof', 'Hearth', 'Anvil', 'Chimney cap'],
  },
  market: {
    name: 'Market', w: 7, d: 5, h: 4.6, tiers: 2, dur: 10,
    cost: [{ wood: 20, stone: 8, mon: 80 }, { wood: 12, stone: 6, mon: 120 }],
    tierName: ['Market hall', 'Bannered market'], change: ['', 'Adds a banner mast and a row of lanterns. Caravans carry more.'],
    stageNames: ['Foundation', 'Posts', 'Beams', 'Stalls', 'Roof', 'Mast', 'Banner', 'Lanterns'],
  },
  school: {
    name: 'School', w: 6, d: 5, h: 5.6, tiers: 1, dur: 10, cost: [{ wood: 18, stone: 10, mon: 100 }],
    tierName: ['Schoolhouse'], change: [''], stageNames: ['Foundation', 'Posts', 'Beams', 'Walls', 'Roof', 'Turret', 'Bell', 'Turret roof'],
  },
  mill: {
    name: 'Mill', w: 5, d: 5, h: 4.6, tiers: 1, dur: 10, cost: [{ wood: 22, stone: 12, mon: 80 }],
    tierName: ['Water mill'], change: [''], stageNames: ['Foundation', 'Posts', 'Beams', 'Walls', 'Roof', 'Axle', 'Spokes', 'Rim'],
  },
};

const W3 = -3;                                             // wood material id, for limbs and balls (they bypass the colour lookup)
const rotXm = (x, y, z, ang) => { const m = M.ident(), c = Math.cos(ang), s = Math.sin(ang); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; m[12] = x; m[13] = y; m[14] = z; return m; };
function plinthAndSteps(mb, w, d, f, porch) {
  const SR = rng(11);                      // fixed seed: a rebuilt mesh (ghost, upgrade) matches the first one exactly
  mb.part(0, 0); mb.box(0, -f.pd / 2, 0, w + 0.5, f.pd, d + 0.5, C.stone, C.stone);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.stone(sx * (w / 2 + 0.28), -f.pd + 0.3, sz * (d / 2 + 0.28), 0.34, 0.26, 0.34, [0.50, 0.50, 0.47], SR, 0.12);   // corner stones
  mb.part(0, 1); mb.box(0, 0.03, 0, w - 0.1, 0.06, d - 0.1, C.tatami);
  const n = Math.max(1, Math.ceil(f.drop / 0.2)), rise = f.drop / n;
  for (let i = 0; i < n; i++) {           // steps descend from the threshold to the surveyed ground
    mb.part(0, 2 + i);
    const top = -(i + 1) * rise + 0.001, hgt = f.pd - (i + 1) * rise + 0.3;
    mb.box(0, top - Math.max(0.2, hgt) / 2, d / 2 + 0.25 + 0.17 + i * 0.34, 1.5, Math.max(0.2, hgt), 0.34, C.stoneD, C.stone);
  }
  if (porch) {                             // a plank veranda either side of the steps, on short posts
    let k = 20;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) { mb.part(0, k++); mb.box(sx * (1.0 + 0.42 * i), -0.07, d / 2 + 0.62, 0.4, 0.08, 0.95, i % 2 ? C.woodL : C.woodL2); }
      mb.part(0, k++); mb.box(sx * 1.85, -0.16, d / 2 + 1.05, 2.1, 0.1, 0.1, C.wood);
      for (const px of [0.85, 2.85]) mb.box(sx * px, -0.16 - f.pd / 2, d / 2 + 1.05, 0.12, f.pd, 0.12, C.wood);
    }
  }
}
// timber frame: sills, posts and top plates, then rails that sit proud of the plaster
function frame(mb, w, d, hgt, cols, sideZ = [0]) {
  const zs = [-d / 2 + 0.15, d / 2 - 0.15], xe = w / 2 - 0.11; let k = 0;
  mb.part(1, k++); for (const z of zs) mb.box(0, 0.09, z, w, 0.18, 0.24, C.woodD); for (const sx of [-1, 1]) mb.box(sx * xe, 0.09, 0, 0.24, 0.18, d - 0.3, C.woodD);
  for (const z of zs) for (const x of cols) { mb.part(1, k++); mb.box(x, hgt / 2, z, 0.2, hgt, 0.2, C.wood); }
  for (const sx of [-1, 1]) for (const z of sideZ) { mb.part(1, k++); mb.box(sx * xe, hgt / 2, z, 0.2, hgt, 0.2, C.wood); }
  mb.part(2, 0); mb.box(0, hgt, zs[0], w, 0.2, 0.24, C.woodD);
  mb.part(2, 1); mb.box(0, hgt, zs[1], w, 0.2, 0.24, C.woodD);
  mb.part(2, 2); mb.box(-xe, hgt, 0, 0.24, 0.2, d - 0.3, C.woodD);
  mb.part(2, 3); mb.box(xe, hgt, 0, 0.24, 0.2, d - 0.3, C.woodD);
}
function walls(mb, w, d, hgt, col, doorW, skirt, rails = [0.72, 1.95]) {
  const t = 0.1, zf = d / 2 - 0.15, x = w / 2 - 0.11; let k = 0;
  const panel = (cx, cy, cz, sx, sy, sz) => {
    mb.part(3, k++);
    if (skirt) { mb.box(cx, 0.45, cz, sx + (sx > sz ? 0 : 0.06), 0.9, sz + (sz > sx ? 0 : 0.06), skirt); mb.box(cx, cy + 0.45, cz, sx, sy - 0.9, sz, col); }
    else mb.box(cx, cy, cz, sx, sy, sz, col);
  };
  panel(0, hgt / 2, -zf, w - 0.4, hgt - 0.1, t);
  panel(-x, hgt / 2, 0, t, hgt - 0.1, d - 0.5);
  panel(x, hgt / 2, 0, t, hgt - 0.1, d - 0.5);
  const side = (w - 0.4 - doorW) / 2;
  panel(-(doorW / 2 + side / 2), hgt / 2, zf, side, hgt - 0.1, t);
  panel(doorW / 2 + side / 2, hgt / 2, zf, side, hgt - 0.1, t);
  mb.part(3, k++); mb.box(0, 2.0 + (hgt - 2.0) / 2, zf, doorW, hgt - 2.0, t, C.woodD);      // lintel above a 2.0 m opening
  mb.part(3, k++); mb.box(0, 1.0, -zf + 0.2, w - 0.6, 2.0, 0.05, C.dark);                    // interior shadow
  for (const yy of rails) {                                                                  // horizontal rails tie the posts together
    mb.part(3, k++); mb.box(0, yy, -zf, w - 0.3, 0.11, 0.15, C.wood);
    for (const sx of [-1, 1]) mb.box(sx * x, yy, 0, 0.15, 0.11, d - 0.4, C.wood);
    if (yy < 2) for (const sx of [-1, 1]) mb.box(sx * (doorW / 2 + side / 2), yy, zf, side, 0.11, 0.15, C.wood); else mb.box(0, yy, zf, w - 0.3, 0.11, 0.15, C.wood);
  }
}
// A hipped roof laid in courses from the eaves up. t runs 0 at the eave to 1 at the ridge (along X).
// convex gives a rounded thatch; otherwise the slope is concave, with eaves that kick out.
function hipRoof(mb, stage, key, y0, W, D, h, o) {
  const rings = o.rings || 5, inset = o.inset ?? D / 2, t1 = o.tMax ?? 1, pw = o.pow || 1.5;
  const R = (i) => { const t = t1 * i / rings, prof = o.convex ? 1 - Math.pow(1 - t, pw) : Math.pow(t, pw); return { hx: W / 2 - t * inset, hz: D / 2 * (1 - t), y: y0 + h * prof }; };
  const r0 = R(0), th = o.thick ?? 0.25, yb = r0.y - th;
  mb.part(stage, key);                                       // eave edge and the underside
  mb.quad([-r0.hx, yb, r0.hz], [r0.hx, yb, r0.hz], [r0.hx, r0.y, r0.hz], [-r0.hx, r0.y, r0.hz], o.under);
  mb.quad([r0.hx, yb, -r0.hz], [-r0.hx, yb, -r0.hz], [-r0.hx, r0.y, -r0.hz], [r0.hx, r0.y, -r0.hz], o.under);
  mb.quad([r0.hx, yb, r0.hz], [r0.hx, yb, -r0.hz], [r0.hx, r0.y, -r0.hz], [r0.hx, r0.y, r0.hz], o.under);
  mb.quad([-r0.hx, yb, -r0.hz], [-r0.hx, yb, r0.hz], [-r0.hx, r0.y, r0.hz], [-r0.hx, r0.y, -r0.hz], o.under);
  mb.quad([-r0.hx, yb, -r0.hz], [r0.hx, yb, -r0.hz], [r0.hx, yb, r0.hz], [-r0.hx, yb, r0.hz], o.soffit || o.under);
  for (let i = 0; i < rings; i++) {
    const a = R(i), b = R(i + 1), col = i % 2 ? (o.col2 || o.col) : o.col;
    mb.part(stage, key + 1 + i);
    mb.quad([-a.hx, a.y, a.hz], [a.hx, a.y, a.hz], [b.hx, b.y, b.hz], [-b.hx, b.y, b.hz], col);
    mb.quad([a.hx, a.y, -a.hz], [-a.hx, a.y, -a.hz], [-b.hx, b.y, -b.hz], [b.hx, b.y, -b.hz], col);
    mb.quad([a.hx, a.y, a.hz], [a.hx, a.y, -a.hz], [b.hx, b.y, -b.hz], [b.hx, b.y, b.hz], col);
    mb.quad([-a.hx, a.y, -a.hz], [-a.hx, a.y, a.hz], [-b.hx, b.y, b.hz], [-b.hx, b.y, -b.hz], col);
  }
  const top = R(rings);
  if (o.ribs) {                                              // raised tile ribs running up the two long slopes
    mb.part(stage, key + rings + 1);
    for (let x = -top.hx; x <= top.hx + 0.01; x += o.ribs) for (const sz of [-1, 1]) for (let i = 0; i < rings; i++) { const a = R(i), b = R(i + 1); mb.limb([x, a.y + 0.03, sz * a.hz], [x, b.y + 0.03, sz * b.hz], 0.045, 0.045, o.col2 || o.col, 4, -6, -6); }
  }
  return top;
}

function paperWin(mb, x, y, z, w, h, alongX, bars = 1) {
  const t = 0.05, sx = alongX ? w : t, sz = alongX ? t : w;
  mb.sw = -1; mb.box(x, y, z, sx, h, sz, C.paper); mb.sw = 0;
  const e = 0.035, ox = alongX ? 0 : Math.sign(x) * e, oz = alongX ? Math.sign(z) * e : 0;
  for (let i = 1; i <= bars; i++) { const q = -w / 2 + w * i / (bars + 1); mb.box(x + ox + (alongX ? q : 0), y, z + oz + (alongX ? 0 : q), alongX ? 0.04 : t, h, alongX ? t : 0.04, C.woodD); }   // lattice
  mb.box(x + ox, y, z + oz, alongX ? w : t, 0.05, alongX ? t : w, C.woodD);
  mb.box(x + ox, y + h / 2, z + oz, alongX ? w + 0.1 : t, 0.07, alongX ? t : w + 0.1, C.woodD);
  mb.box(x + ox, y - h / 2, z + oz, alongX ? w + 0.1 : t, 0.07, alongX ? t : w + 0.1, C.woodD);
}
function lantern(mb, x, y, z, s, col) {
  mb.box(x, y + s * 0.62, z, s * 1.25, s * 0.18, s * 1.25, C.woodD);
  mb.sw = -1; mb.box(x, y, z, s, s * 1.1, s, col || C.paper); mb.sw = 0;
  mb.box(x, y - s * 0.62, z, s * 0.9, s * 0.14, s * 0.9, C.woodD);
}
function buildHouse(mb, tier, f) {
  const w = 6, d = 5, H = 2.4, zf = d / 2 - 0.15;
  plinthAndSteps(mb, w, d, f, true);
  frame(mb, w, d, H, [-2.85, -0.7, 0.7, 2.85]);
  walls(mb, w, d, H, C.plaster, 1.2);
  mb.part(3, 30); paperWin(mb, -1.85, 1.35, d / 2 - 0.08, 1.0, 0.85, true, 3);
  mb.part(3, 31); paperWin(mb, 1.85, 1.35, d / 2 - 0.08, 1.0, 0.85, true, 3);
  mb.part(3, 32); paperWin(mb, -w / 2 + 0.04, 1.35, 1.2, 1.3, 0.85, false, 3);
  mb.part(3, 33); paperWin(mb, w / 2 - 0.04, 1.35, 1.2, 1.3, 0.85, false, 3);
  mb.part(3, 34); paperWin(mb, 0, 1.35, -d / 2 + 0.08, 1.6, 0.85, true, 4);
  // a sliding door stands half open: timber kick panel below, papered lattice above
  mb.part(3, 35); mb.box(-0.3, 0.3, zf + 0.06, 0.6, 0.56, 0.05, C.woodL); mb.sw = -1; mb.box(-0.3, 1.27, zf + 0.06, 0.6, 1.36, 0.04, C.paper); mb.sw = 0;
  for (const dx of [-0.3, 0, 0.3]) mb.box(-0.3 + dx, 1.0, zf + 0.085, 0.04, 1.95, 0.03, C.woodD);
  for (const yy of [0.6, 1.05, 1.5, 1.95]) mb.box(-0.3, yy, zf + 0.085, 0.62, 0.04, 0.03, C.woodD);
  mb.part(3, 36); mb.sw = 0.3; for (let i = 0; i < 3; i++) mb.box(-0.4 + i * 0.4, 1.78, zf + 0.13, 0.36, 0.46, 0.02, [0.18, 0.24, 0.40]); mb.sw = 0;   // door curtain
  mb.box(0, 2.03, zf + 0.13, 1.3, 0.05, 0.05, C.woodD);
  mb.part(3, 37); lantern(mb, 0.95, 1.8, d / 2 + 0.12, 0.24);
  mb.part(3, 39); for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) { const z0 = -1.7 + i * 0.19 + r * 0.095; mb.limb([w / 2 - 0.02, 0.1 + r * 0.165, z0], [w / 2 + 0.24, 0.1 + r * 0.165, z0], 0.09, 0.09, i % 2 ? C.woodL : C.wood, 6, W3, W3); }   // firewood stacked against the wall
  mb.part(3, 40); mb.box(1.9, 0.22, d / 2 + 0.72, 0.9, 0.06, 0.3, C.woodL); for (const sx of [-1, 1]) mb.box(1.9 + sx * 0.36, 0.08, d / 2 + 0.72, 0.06, 0.24, 0.26, C.wood);   // bench on the veranda
  // thatch laid in courses, rounded and thick at the eaves
  const top = hipRoof(mb, 4, 0, H - 0.3, w + 1.7, d + 2.1, 2.55, { rings: 6, inset: 2.05, convex: true, pow: 1.65, thick: 0.4, col: C.thatch, col2: C.thatch2, under: C.thatchD, soffit: C.woodD });
  mb.part(4, 20); mb.box(0, top.y + 0.06, 0, top.hx * 2 + 0.5, 0.26, 0.6, C.thatchD);
  for (let i = 0; i < 5; i++) {                                         // crossed ridge poles hold the cap down
    const x = -top.hx + top.hx * 2 * i / 4; mb.part(4, 21 + i);
    for (const sg of [-1, 1]) { mb.push(rotXm(x, top.y + 0.12, 0, sg * 0.62)); mb.box(0, 0.12, 0, 0.09, 0.95, 0.09, C.woodL); mb.pop(); }
  }
  if (tier >= 2) {
    let k = 0;
    for (let i = 0; i < 9; i++) { mb.part(5, k++); mb.box(-w / 2 - 0.62, -0.07, -1.9 + i * 0.5, 0.95, 0.08, 0.46, i % 2 ? C.woodL : C.woodL2); }   // side veranda
    mb.part(5, k++); mb.box(-w / 2 - 1.05, -0.16, 0.1, 0.1, 0.1, 4.5, C.wood); for (const z of [-2, 0.1, 2.2]) mb.box(-w / 2 - 1.05, -0.16 - f.pd / 2, z, 0.12, f.pd, 0.12, C.wood);
    k = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mb.part(6, k++); mb.box(sx * 1.35, H + 2.0, sz * 0.8, 0.16, 1.6, 0.16, C.wood); }
    mb.part(6, k++); mb.box(0, H + 2.25, 0.8, 2.7, 1.0, 0.08, C.plaster); paperWin(mb, 0, H + 2.3, 0.84, 1.3, 0.5, true, 3);
    mb.part(6, k++); mb.box(0, H + 2.25, -0.8, 2.7, 1.0, 0.08, C.plaster); paperWin(mb, 0, H + 2.3, -0.84, 1.3, 0.5, true, 3);
    mb.part(6, k++); mb.box(-1.35, H + 2.25, 0, 0.08, 1.0, 1.6, C.plaster);
    mb.part(6, k++); mb.box(1.35, H + 2.25, 0, 0.08, 1.0, 1.6, C.plaster);
    const t2 = hipRoof(mb, 7, 0, H + 2.74, 4.3, 3.2, 1.0, { rings: 4, inset: 1.2, pow: 1.5, thick: 0.14, col: C.tile, col2: C.tile2, under: C.tileD, soffit: C.woodD, ribs: 0.45 });
    mb.part(7, 12); mb.box(0, t2.y + 0.05, 0, t2.hx * 2 + 0.3, 0.14, 0.22, C.tileD); for (const sx of [-1, 1]) mb.box(sx * (t2.hx + 0.15), t2.y + 0.14, 0, 0.14, 0.26, 0.26, C.tileD);
  }
}

function buildStore(mb, tier, f) {
  const w = 5, d = 6, H = 3.0, zf = d / 2 - 0.15;
  plinthAndSteps(mb, w, d, f);
  frame(mb, w, d, H, [-2.35, 2.35], [-1.5, 1.5]);
  walls(mb, w, d, H, C.white, 1.3, [0.26, 0.28, 0.31], [2.55]);
  mb.part(3, 30); paperWin(mb, -w / 2 + 0.04, 2.1, 0, 0.8, 0.5, false, 4);
  mb.part(3, 31); paperWin(mb, w / 2 - 0.04, 2.1, 0, 0.8, 0.5, false, 4);
  // heavy double doors, banded with iron
  mb.part(3, 32); for (const sx of [-1, 1]) { mb.box(sx * 0.325, 1.0, zf + 0.07, 0.63, 1.96, 0.09, C.woodD); for (const yy of [0.35, 1.0, 1.65]) mb.box(sx * 0.325, yy, zf + 0.125, 0.63, 0.07, 0.03, C.tileD); mb.box(sx * 0.07, 1.0, zf + 0.14, 0.05, 0.14, 0.04, C.tile2); }
  mb.part(3, 33); lantern(mb, -1.0, 1.85, d / 2 + 0.12, 0.26);
  mb.part(3, 34); lantern(mb, 1.0, 1.85, d / 2 + 0.12, 0.26);
  mb.part(4, 0); for (let i = 0; i <= 12; i++) { const z = -d / 2 - 0.6 + (d + 1.2) * i / 12; for (const sx of [-1, 1]) mb.box(sx * (w / 2 + 0.45), H + 0.02, z, 1.1, 0.1, 0.1, C.wood); }   // rafter tails under the eaves
  // broad tiled roof, ridge along the long axis
  mb.push(M.trs(0, 0, 0, Math.PI / 2));
  const top = hipRoof(mb, 4, 1, H + 0.1, d + 2.1, w + 2.1, 1.75, { rings: 5, inset: 2.1, pow: 1.55, thick: 0.2, col: C.tile, col2: C.tile2, under: C.tileD, soffit: C.woodD });
  mb.part(4, 12); mb.box(0, top.y + 0.06, 0, top.hx * 2 + 0.4, 0.2, 0.3, C.tileD); for (const sx of [-1, 1]) mb.box(sx * (top.hx + 0.2), top.y + 0.2, 0, 0.16, 0.34, 0.34, C.tileD);
  mb.pop();
  mb.part(4, 13); for (let z = -top.hx; z <= top.hx + 0.01; z += 0.5) for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {   // tile ribs
    const R = (q) => { const t = q / 5; return [sx * (w + 2.1) / 2 * (1 - t), H + 0.13 + 1.75 * Math.pow(t, 1.55)]; }, a = R(i), b = R(i + 1);
    mb.limb([a[0], a[1], z], [b[0], b[1], z], 0.045, 0.045, C.tile2, 4, -6, -6);
  }
  if (tier >= 2) {
    mb.part(5, 0); mb.cyl(-1.7, 0, d / 2 + 0.35, 0.3, 0.34, 0.75, 10, C.woodL); mb.cyl(-1.7, 0.75, d / 2 + 0.35, 0.36, 0.36, 0.05, 10, C.woodD);
    mb.part(5, 1); mb.cyl(1.7, 0, d / 2 + 0.35, 0.3, 0.34, 0.75, 10, C.woodL); mb.cyl(1.7, 0.75, d / 2 + 0.35, 0.36, 0.36, 0.05, 10, C.woodD);
    let k = 0;
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { mb.part(6, k++); mb.box(sx * 0.5, top.y + 0.4, sz * 0.9, 0.12, 0.8, 0.12, C.wood); }
    mb.part(6, k++); mb.box(0, top.y + 0.4, 0, 0.9, 0.5, 1.7, C.white);
    mb.push(M.trs(0, 0, 0, Math.PI / 2)); hipRoof(mb, 7, 0, top.y + 0.8, 3.0, 2.0, 0.55, { rings: 3, inset: 0.9, pow: 1.4, thick: 0.1, col: C.tile, col2: C.tile2, under: C.tileD }); mb.pop();
  }
}

function buildTower(mb, tier, f) {
  const w = 3, d = 3, H = 5.2, G = 3.7;
  plinthAndSteps(mb, w, d, f);
  let k = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mb.part(1, k++); mb.box(sx * 1.2, H / 2, sz * 1.2, 0.24, H, 0.24, C.wood); }
  k = 0;
  for (const yy of [0.3, 1.9, 3.3]) {
    mb.part(2, k++); mb.box(0, yy, -1.2, 2.4, 0.14, 0.14, C.woodD);
    mb.part(2, k++); mb.box(-1.2, yy, 0, 0.14, 0.14, 2.4, C.woodD);
    mb.part(2, k++); mb.box(1.2, yy, 0, 0.14, 0.14, 2.4, C.woodD);
  }
  for (const [y0, y1] of [[0.35, 1.85], [1.95, 3.25]]) {                // cross-bracing on the back and both sides
    mb.part(2, k++); mb.limb([-1.15, y0, -1.2], [1.15, y1, -1.2], 0.05, 0.05, C.woodL, 4, W3, W3); mb.limb([1.15, y0, -1.2], [-1.15, y1, -1.2], 0.05, 0.05, C.woodL, 4, W3, W3);
    for (const sx of [-1, 1]) { mb.part(2, k++); mb.limb([sx * 1.2, y0, -1.15], [sx * 1.2, y1, 1.15], 0.05, 0.05, C.woodL, 4, W3, W3); mb.limb([sx * 1.2, y0, 1.15], [sx * 1.2, y1, -1.15], 0.05, 0.05, C.woodL, 4, W3, W3); }
  }
  for (let i = 0; i < 9; i++) { mb.part(2, k++); mb.box(0, 0.35 + i * 0.4, 1.28, 0.7, 0.07, 0.07, C.woodL); }     // ladder rungs
  mb.part(2, k++); mb.box(-0.38, G / 2, 1.28, 0.08, G, 0.08, C.woodL);
  mb.part(2, k++); mb.box(0.38, G / 2, 1.28, 0.08, G, 0.08, C.woodL);
  mb.part(3, 0); for (let i = 0; i < 8; i++) mb.box(-1.54 + i * 0.44, G, 0, 0.42, 0.14, 3.5, i % 2 ? C.woodL : C.woodL2);   // gallery floor
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.limb([sx * 1.2, G - 0.9, sz * 1.2], [sx * 1.7, G - 0.08, sz * 1.7], 0.06, 0.06, C.wood, 4, W3, W3);   // brackets
  k = 1;
  for (const s of [-1, 1]) {
    mb.part(3, k++); mb.box(0, G + 0.9, s * 1.7, 3.5, 0.1, 0.1, C.woodD); mb.box(0, G + 0.45, s * 1.7, 3.4, 0.06, 0.06, C.woodD); for (let i = 1; i < 8; i++) mb.box(-1.7 + i * 0.425, G + 0.48, s * 1.7, 0.05, 0.82, 0.05, C.wood);
    mb.part(3, k++); mb.box(s * 1.7, G + 0.9, 0, 0.1, 0.1, 3.5, C.woodD); mb.box(s * 1.7, G + 0.45, 0, 0.06, 0.06, 3.4, C.woodD); for (let i = 1; i < 8; i++) mb.box(s * 1.7, G + 0.48, -1.7 + i * 0.425, 0.05, 0.82, 0.05, C.wood);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mb.part(3, k++); mb.box(sx * 1.7, G + 0.5, sz * 1.7, 0.12, 1.0, 0.12, C.woodD); mb.ball(sx * 1.7, G + 1.05, sz * 1.7, 0.09, 0.1, 0.09, C.woodD, W3, 3, 6); }
  const top = hipRoof(mb, 4, 0, H - 0.05, 4.7, 4.7, 1.9, { rings: 5, inset: 2.3, convex: true, pow: 1.5, thick: 0.3, col: C.thatch, col2: C.thatch2, under: C.thatchD, soffit: C.woodD });
  mb.part(4, 10); mb.box(0, top.y + 0.2, 0, 0.16, 0.5, 0.16, C.woodD); mb.ball(0, top.y + 0.5, 0, 0.13, 0.15, 0.13, C.woodD, W3, 3, 6);
  mb.part(4, 11); lantern(mb, 0, H - 0.6, 0, 0.42, [1.0, 0.62, 0.42]);
  if (tier >= 2) {
    hipRoof(mb, 5, 0, 1.95, 4.4, 4.4, 1.5, { rings: 2, inset: 2.2, tMax: 0.45, pow: 1.4, thick: 0.12, col: C.tile, col2: C.tile2, under: C.tileD, soffit: C.woodD });
    mb.part(6, 0); mb.limb([1.85, G, -1.85], [1.85, G + 4.0, -1.85], 0.045, 0.035, C.bamboo, 5, W3, W3);
    mb.part(7, 0); mb.sw = 0.3; mb.box(1.85, G + 3.3, -1.42, 0.03, 1.2, 0.82, C.red); mb.sw = 0; mb.box(1.85, G + 3.92, -1.42, 0.05, 0.05, 0.9, C.woodD);
  }
}

// Bridge frame: X runs along the span, origin at the midpoint, y = 0 at the
// level of the two surveyed endpoints. The same arc() gives the walking height.
export function bridgeArc(s) { return 0.55 * (1 - 4 * s * s); }       // s in [-0.5, 0.5]
function buildBridge(mb, tier, f) {
  const L = f.L, W = 2.4, R = rng(Math.round(L * 100));
  mb.part(0, 0); mb.box(-L / 2 - 0.5, -f.dA / 2 + 0.02, 0, 1.6, f.dA, W + 0.6, C.stone, C.stone);
  for (let i = 0; i < 5; i++) mb.stone(-L / 2 - 0.5 + (R() - 0.5) * 1.6, -f.dA * (0.3 + R() * 0.6), (i % 2 ? 1 : -1) * (W / 2 + 0.3), 0.3 + R() * 0.2, 0.24, 0.3, [0.5, 0.5, 0.47], R, 0.14);
  mb.part(0, 1); mb.box(L / 2 + 0.5, -f.dB / 2 + 0.02, 0, 1.6, f.dB, W + 0.6, C.stone, C.stone);
  for (let i = 0; i < 5; i++) mb.stone(L / 2 + 0.5 + (R() - 0.5) * 1.6, -f.dB * (0.3 + R() * 0.6), (i % 2 ? 1 : -1) * (W / 2 + 0.3), 0.3 + R() * 0.2, 0.24, 0.3, [0.5, 0.5, 0.47], R, 0.14);
  const seg = Math.max(6, Math.round(L / 1.2)); let k = 0;
  const along = (i, fn) => {
    const s0 = i / seg - 0.5, s1 = (i + 1) / seg - 0.5, x0 = s0 * L, x1 = s1 * L, y0 = bridgeArc(s0), y1 = bridgeArc(s1);
    const ang = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
    const m = M.ident(), c = Math.cos(ang), sn = Math.sin(ang);
    m[0] = c; m[1] = sn; m[4] = -sn; m[5] = c; m[12] = (x0 + x1) / 2; m[13] = (y0 + y1) / 2;
    mb.push(m); fn(len); mb.pop();
  };
  for (const tx of [-0.22, 0.22]) {                                   // two trestles standing in the stream, braced to the beams
    mb.part(1, k++);
    for (const sz of [-1, 1]) mb.box(tx * L, bridgeArc(tx) - f.deckH / 2 - 0.5, sz * 0.9, 0.22, f.deckH + 1.2, 0.22, C.woodD);
    mb.box(tx * L, bridgeArc(tx) - 0.3, 0, 0.2, 0.2, W, C.woodD);
    mb.limb([tx * L, bridgeArc(tx) - f.deckH, -0.9], [tx * L, bridgeArc(tx) - 0.4, 0.9], 0.05, 0.05, C.wood, 4, W3, W3); mb.limb([tx * L, bridgeArc(tx) - f.deckH, 0.9], [tx * L, bridgeArc(tx) - 0.4, -0.9], 0.05, 0.05, C.wood, 4, W3, W3);
    for (const sz of [-1, 1]) for (const dir of [-1, 1]) mb.limb([tx * L, bridgeArc(tx) - 1.0, sz * 0.9], [tx * L + dir * 0.9, bridgeArc(tx + dir * 0.9 / L) - 0.28, sz * 0.85], 0.05, 0.05, C.wood, 4, W3, W3);
  }
  for (let i = 0; i < seg; i++) { mb.part(1, k++); along(i, len => { mb.box(0, -0.2, -0.85, len + 0.02, 0.2, 0.2, C.wood); mb.box(0, -0.2, 0.85, len + 0.02, 0.2, 0.2, C.wood); mb.box(0, -0.2, 0, len + 0.02, 0.16, 0.16, C.wood); }); }
  const planks = seg * 3;
  for (let i = 0; i < planks; i++) {                                   // deck planks, laid from one bank to the other
    const s = (i + 0.5) / planks - 0.5, sA = i / planks - 0.5, sB = (i + 1) / planks - 0.5;
    const ang = Math.atan2(bridgeArc(sB) - bridgeArc(sA), (sB - sA) * L);
    const m = M.ident(), c = Math.cos(ang), sn = Math.sin(ang);
    m[0] = c; m[1] = sn; m[4] = -sn; m[5] = c; m[12] = s * L; m[13] = bridgeArc(s);
    mb.part(2, i); mb.push(m); mb.box(0, -0.05, 0, L / planks - 0.03, 0.1, W, i % 2 ? C.woodL : C.woodL2); mb.pop();
  }
  k = 0;
  for (let i = 0; i <= seg; i += 2) {                                  // rail posts with rounded caps
    const s = i / seg - 0.5;
    for (const sz of [-1, 1]) { mb.part(3, k++); mb.box(s * L, bridgeArc(s) + 0.5, sz * (W / 2 - 0.08), 0.15, 1.05, 0.15, C.red); mb.ball(s * L, bridgeArc(s) + 1.1, sz * (W / 2 - 0.08), 0.1, 0.12, 0.1, C.woodD, W3, 3, 6); }
  }
  for (let i = 0; i < seg; i++) for (const sz of [-1, 1]) {            // top rail, lower rail, and balusters between
    mb.part(3, k++); along(i, len => { mb.box(0, 0.88, sz * (W / 2 - 0.08), len + 0.02, 0.1, 0.1, C.red); mb.box(0, 0.3, sz * (W / 2 - 0.08), len + 0.02, 0.07, 0.07, C.red); for (const q of [-0.25, 0.25]) mb.box(q * len, 0.59, sz * (W / 2 - 0.08), 0.05, 0.52, 0.05, C.red); });
  }
  for (const s of [-0.5, 0.5]) for (const sz of [-1, 1]) { mb.part(3, k++); lantern(mb, s * L, 1.34, sz * (W / 2 - 0.08), 0.22); }
}

// ---------------------------------------------------------------- what a growing village adds: a rice field, a workshop, a market, a school, a mill
const THATCH = { rings: 5, inset: 1.9, pow: 1.5, thick: 0.22, col: C.thatch, col2: C.thatch2, under: C.thatchD, soffit: C.woodD };
const TILE = { rings: 5, inset: 2.1, pow: 1.5, thick: 0.2, col: C.tile, col2: C.tile2, under: C.tileD, soffit: C.woodD };
function buildField(mb, tier, f) {
  const w = 7, d = 6, SR = rng(23), bank = [0.40, 0.36, 0.24], turf = [0.44, 0.47, 0.26];
  mb.part(0, 0); mb.box(0, -f.pd / 2 - 0.02, 0, w, f.pd + 0.06, d, [0.36, 0.30, 0.22]);                     // the bed
  let k = 1; for (const [x, z, sx, sz] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d], [-w / 2 + 0.15, 0, 0.3, d]]) { mb.part(0, k++); mb.box(x, 0.09, z, sx, 0.22, sz, bank, turf); }
  mb.part(1, 0); mb.box(0, 0.045, 0, w - 0.6, 0.03, d - 0.6, [0.30, 0.42, 0.46]);                            // standing water
  for (let r = 0; r < 9; r++) {                                                                               // rows of shoots
    mb.part(2, r); mb.sw = 0.5;
    for (let c = 0; c < 12; c++) { const x = -w / 2 + 0.7 + c * 0.51 + (SR() - 0.5) * 0.1, z = -d / 2 + 0.7 + r * 0.575 + (SR() - 0.5) * 0.08, hgt = 0.40 + SR() * 0.16, col = c % 3 ? [0.42, 0.60, 0.24] : [0.50, 0.66, 0.28]; mb.box(x, hgt / 2 + 0.04, z, 0.045, hgt, 0.045, col); mb.box(x + 0.05, hgt * 0.4 + 0.04, z + 0.03, 0.035, hgt * 0.8, 0.035, col); mb.box(x - 0.04, hgt * 0.35 + 0.04, z - 0.04, 0.035, hgt * 0.7, 0.035, col); }
    mb.sw = 0;
  }
  const sx = w / 2 - 0.6, sz = -d / 2 + 0.6;                                                                  // a scarecrow in the corner
  mb.part(3, 0); mb.box(sx, 0.9, sz, 0.08, 1.8, 0.08, C.wood); mb.box(sx, 1.35, sz, 1.1, 0.07, 0.07, C.wood);
  mb.sw = 0.3; mb.box(sx, 1.2, sz, 0.5, 0.5, 0.16, [0.62, 0.30, 0.22]); mb.sw = 0; mb.ball(sx, 1.72, sz, 0.17, 0.17, 0.17, C.thatch); mb.cyl(sx, 1.82, sz, 0.34, 0.02, 0.16, 8, C.thatch2);
}
function buildWorkshop(mb, tier, f) {
  const w = 5, d = 5, H = 2.5;
  plinthAndSteps(mb, w, d, f);
  frame(mb, w, d, H, [-2.35, 2.35]);
  walls(mb, w, d, H, C.woodL, 2.6, C.woodD, [1.2]);                                                           // a wide doorway: the front stands open
  mb.part(3, 40);                                                                                             // inside, a loom with cloth on it
  for (const sx of [-1, 1]) { mb.box(-1.1 + sx * 0.55, 0.75, -0.6, 0.1, 1.4, 0.1, C.wood); mb.box(-1.1 + sx * 0.55, 0.45, 0.2, 0.1, 0.8, 0.1, C.wood); }
  mb.box(-1.1, 1.4, -0.6, 1.2, 0.08, 0.08, C.wood); mb.box(-1.1, 0.8, -0.2, 1.0, 0.04, 0.9, [0.86, 0.80, 0.66]);
  mb.part(3, 41); for (let i = 0; i < 3; i++) mb.box(1.3, 0.25 + i * 0.3, -1.4 + i * 0.1, 0.9, 0.26, 0.5, [[0.30, 0.38, 0.62], [0.74, 0.34, 0.26], [0.80, 0.66, 0.34]][i]);   // bolts of cloth
  mb.part(3, 42); lantern(mb, 0, 2.0, d / 2 + 0.12, 0.26);
  hipRoof(mb, 4, 1, H + 0.1, w + 1.9, d + 1.9, 1.5, THATCH);
  if (tier >= 2) {                                                                                            // the forge: a stone hearth with its chimney, embers, an anvil
    const X = w / 2 + 0.75;
    mb.part(5, 0); mb.box(X, 0.5, -0.6, 1.3, 1.0, 1.5, C.stone, C.stoneD);
    mb.part(5, 1); mb.box(X, 2.4, -0.9, 0.8, 2.8, 0.8, C.stoneD);
    mb.part(5, 2); mb.sw = -1; mb.box(X, 1.03, -0.4, 0.7, 0.06, 0.6, [1.6, 0.7, 0.2]); mb.sw = 0;
    mb.part(6, 0); mb.box(X, 0.3, 0.9, 0.4, 0.6, 0.4, C.woodD); mb.box(X, 0.68, 0.9, 0.7, 0.16, 0.3, C.tileD);
    mb.part(7, 0); mb.box(X, 3.9, -0.9, 1.0, 0.14, 1.0, C.stone);
  }
}
function buildMarket(mb, tier, f) {
  const w = 7, d = 5, H = 2.7, cloth = [[0.72, 0.26, 0.20], [0.24, 0.34, 0.58], [0.82, 0.66, 0.30], [0.36, 0.52, 0.34]], goods = [[0.90, 0.86, 0.70], [0.62, 0.42, 0.24], [0.52, 0.62, 0.30]];
  plinthAndSteps(mb, w, d, f);
  frame(mb, w, d, H, [-3.35, -1.15, 1.15, 3.35]);
  let k = 0;                                                                                                  // no walls: stalls under one roof, each with its awning
  for (const [x, z, ci] of [[-2.2, -1.2, 0], [0, -1.2, 1], [2.2, -1.2, 2], [-2.2, 1.1, 3], [2.2, 1.1, 0]]) {
    mb.part(3, k++); mb.box(x, 0.45, z, 1.5, 0.9, 0.8, C.woodL, C.woodL2);
    for (let i = 0; i < 3; i++) mb.box(x - 0.45 + i * 0.45, 1.0, z, 0.32, 0.2, 0.5, goods[(i + ci) % 3]);
    for (const sx of [-1, 1]) mb.box(x + sx * 0.8, 1.45, z + 0.6, 0.06, 1.1, 0.06, C.wood);
    mb.sw = 0.25; mb.box(x, 1.98, z + 0.1, 1.7, 0.06, 1.2, cloth[ci]); mb.sw = 0;
  }
  mb.part(3, 20); lantern(mb, -1.15, 2.15, d / 2 + 0.1, 0.28); mb.part(3, 21); lantern(mb, 1.15, 2.15, d / 2 + 0.1, 0.28);
  hipRoof(mb, 4, 1, H + 0.1, w + 2.2, d + 2.2, 1.6, TILE);
  if (tier >= 2) {                                                                                            // a banner mast, and lanterns along the front
    mb.part(5, 0); mb.box(-w / 2 - 0.5, 2.6, d / 2 + 0.4, 0.12, 5.2, 0.12, C.wood);
    mb.part(6, 0); mb.sw = 0.6; mb.box(-w / 2 - 0.05, 4.3, d / 2 + 0.4, 0.8, 1.5, 0.04, C.red); mb.sw = 0;
    for (let i = 0; i < 5; i++) { mb.part(7, i); lantern(mb, -2.4 + i * 1.2, 2.25, d / 2 + 0.75, 0.2); }
  }
}
function buildSchool(mb, tier, f) {
  const w = 6, d = 5, H = 2.6, zf = d / 2 - 0.15;
  plinthAndSteps(mb, w, d, f, true);
  frame(mb, w, d, H, [-2.85, -1.0, 1.0, 2.85]);
  walls(mb, w, d, H, C.white, 1.4, [0.30, 0.24, 0.20]);
  let k = 30; for (const x of [-1.95, 1.95]) { mb.part(3, k++); paperWin(mb, x, 1.4, d / 2 - 0.08, 1.2, 1.0, true, 4); }
  for (const sx of [-1, 1]) { mb.part(3, k++); paperWin(mb, sx * (w / 2 - 0.04), 1.4, 0, 2.2, 1.0, false, 5); }
  mb.part(3, k++); mb.box(0, 2.25, zf + 0.12, 1.5, 0.34, 0.06, C.woodD); mb.sw = -1; mb.box(0, 2.25, zf + 0.16, 1.3, 0.2, 0.02, C.paper); mb.sw = 0;   // the board over the door
  mb.push(M.trs(0, 0, 0, Math.PI / 2)); const top = hipRoof(mb, 4, 1, H + 0.1, d + 2.0, w + 2.0, 1.7, TILE); mb.pop();
  mb.part(5, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 0.35, top.y + 0.45, sz * 0.35, 0.1, 0.9, 0.1, C.wood);                  // a bell turret on the ridge
  mb.part(6, 0); mb.cyl(0, top.y + 0.35, 0, 0.2, 0.12, 0.3, 8, [0.80, 0.62, 0.24]);
  hipRoof(mb, 7, 0, top.y + 0.9, 1.5, 1.5, 0.5, { rings: 3, inset: 0.7, pow: 1.3, thick: 0.1, col: C.tile, col2: C.tile2, under: C.tileD });
}
function buildMill(mb, tier, f) {
  const w = 5, d = 5, H = 2.8, X = -w / 2 - 0.6, Y = 1.25, RW = 1.55, TAU = 6.2832;
  plinthAndSteps(mb, w, d, f);
  frame(mb, w, d, H, [-2.35, 2.35]);
  walls(mb, w, d, H, C.plaster, 1.2, C.stoneD);
  mb.part(3, 30); paperWin(mb, 1.5, 1.6, d / 2 - 0.08, 0.9, 0.7, true, 3);
  hipRoof(mb, 4, 1, H + 0.1, w + 1.8, d + 1.8, 1.7, THATCH);
  mb.part(5, 0); mb.limb([X - 0.5, Y, 0], [-w / 2 + 0.2, Y, 0], 0.11, 0.11, C.woodD, 6);                     // the wheel on the side wall: axle, spokes, then rim and paddles
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; mb.part(6, i); for (const dx of [-0.28, 0.28]) mb.limb([X + dx, Y, 0], [X + dx, Y + Math.sin(a) * RW, Math.cos(a) * RW], 0.045, 0.045, C.wood, 4); }
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, b = (i + 1) / 16 * TAU, ya = Y + Math.sin(a) * RW, za = Math.cos(a) * RW; mb.part(7, i);
    for (const dx of [-0.28, 0.28]) mb.limb([X + dx, ya, za], [X + dx, Y + Math.sin(b) * RW, Math.cos(b) * RW], 0.05, 0.05, C.woodD, 4);
    mb.limb([X - 0.3, ya, za], [X + 0.3, ya, za], 0.035, 0.035, C.woodL, 4);
  }
}

export function buildStructure(kind, tier, fit) {
  const mb = new MB(); mb.ao = 0.38; mb.mats = MATS;
  ({ house: buildHouse, store: buildStore, tower: buildTower, bridge: buildBridge, field: buildField, workshop: buildWorkshop, market: buildMarket, school: buildSchool, mill: buildMill })[kind](mb, tier, fit);
  return mb.finish();
}

// temporary bamboo scaffolding around a footprint (never part of the finished model)
export function buildScaffold(kind, fit) {
  const k = KIT[kind], mb = new MB(); mb.mats = MATS; const w = (kind === 'bridge' ? fit.L : k.w) + 1.4, d = k.d + 1.4, h = kind === 'bridge' ? 1.6 : k.h * 0.8;
  const nx = Math.max(2, Math.round(w / 2.2)), nz = Math.max(2, Math.round(d / 2.2));
  const base = kind === 'bridge' ? -fit.deckH - 1 : -fit.pd;
  for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) mb.box(-w / 2 + w * i / nx, (h + base) / 2, sz * d / 2, 0.09, h - base, 0.09, C.bamboo);
  for (let i = 1; i < nz; i++) for (const sx of [-1, 1]) mb.box(sx * w / 2, (h + base) / 2, -d / 2 + d * i / nz, 0.09, h - base, 0.09, C.bamboo);
  for (let yy = 1.2; yy < h; yy += 1.5) {
    for (const sz of [-1, 1]) mb.box(0, yy, sz * d / 2, w + 0.3, 0.08, 0.08, C.bamboo);
    for (const sx of [-1, 1]) mb.box(sx * w / 2, yy, 0, 0.08, 0.08, d + 0.3, C.bamboo);
  }
  return mb.finish();
}


export function buildMarker() {                                         // road-side stone lantern where villagers arrive
  const mb = new MB(); mb.ao = 0.3; mb.mats = MATS;
  mb.box(0, 0.12, 0, 0.9, 0.24, 0.9, C.stoneD); mb.box(0, 0.7, 0, 0.36, 0.95, 0.36, C.stone); mb.box(0, 1.2, 0, 0.7, 0.1, 0.7, C.stoneD); mb.sw = -1; mb.box(0, 1.45, 0, 0.42, 0.4, 0.42, C.paper); mb.sw = 0; mb.frustum(0, 1.65, 0, 0.95, 0.95, 0.12, 0.12, 0.4, C.stoneD);
  return mb.finish();
}
