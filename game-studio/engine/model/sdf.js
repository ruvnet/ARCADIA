// A model document made into one field: a function that says, for any point, how far it is from the model's surface (negative
// inside), and which shapes made the surface there and in what shares. Shapes are folded in order: add is a minimum, cut and keep
// are maximums, a blend rounds the join with a polynomial smooth minimum. Groups are folded on their own and then joined as one.
//
// The field never over-states a distance (it is 1-Lipschitz), and that is what makes the mesher fast: from the value at the middle
// of a block of space it is known which shapes cannot matter anywhere in the block, and whether the block can hold surface at all.
// `prune` does that, handing back a shorter programme that gives exactly the same numbers inside the block.
//
//   const C = compileModel(doc);                         // doc: a whole document (model.js: repairModel)
//   evalDist(C, C.prog, 0, C.progLen, x, y, z)           // the field
//   prune(C, src, s, e, x, y, z, radius, dst, at)        // -> end of the programme written to dst; C.val is the field at (x, y, z)
//   evalAttr(C, prog, s, e, x, y, z)                     // fills C.aN, C.aSlot, C.aWc (colour shares), C.aWg (shape shares), and the nearest crisp border
import { STRIDE, primDist, pushPoly, pushTube, pushPyramid, latheOutline, smoothPath, K_BOX, K_BALL, K_ELLIPSOID, K_CAPSULE, K_ROUNDCONE, K_CYLINDER, K_CONE, K_TORUS, K_POLY, K_LATHE, K_PLANES, K_TUBE, W_BEND, W_TWIST, W_TAPER } from './prims.js';

export const ADD = 0, CUT = 1, KEEP = 2, PAINT = 3;
export const OPS = ['add', 'cut', 'keep', 'paint'];
const I_PRIM = 0, I_PUSH = 1, I_POP = 2, DOM = 4;      // programme words: [code | DOM, index]; DOM: within this block the result is this operand alone
const RAD = Math.PI / 180;
// what each finish looks like to a renderer unless the shape says otherwise: [roughness, metalness, glow]
export const FINISHES = { matte: [0.9, 0, 0], gloss: [0.22, 0, 0], metal: [0.38, 1, 0], wood: [0.72, 0, 0], stone: [0.95, 0, 0], fabric: [1, 0, 0], skin: [0.55, 0, 0], rubber: [0.82, 0, 0], glass: [0.06, 0, 0], glow: [0.5, 0, 1] };
export const FINISH_NAMES = Object.keys(FINISHES);

// ---- small matrices: a 3x4 affine as 12 numbers, row by row ----
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) { const a0 = a[r * 4], a1 = a[r * 4 + 1], a2 = a[r * 4 + 2]; for (let c = 0; c < 4; c++) o[r * 4 + c] = a0 * b[c] + a1 * b[4 + c] + a2 * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); } return o; };
const translate = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const scaleM = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
// the house order (math.js: eulerQuat): roll about z, then pitch about x, then yaw about y
export function rotM(r) {
  const cx = Math.cos(r[0] * RAD), sx = Math.sin(r[0] * RAD), cy = Math.cos(r[1] * RAD), sy = Math.sin(r[1] * RAD), cz = Math.cos(r[2] * RAD), sz = Math.sin(r[2] * RAD);
  return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, 0, cx * sz, cx * cz, -sx, 0, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx, 0];
}
const axisRot = (axis, deg) => rotM(axis === 'x' ? [deg, 0, 0] : axis === 'z' ? [0, 0, deg] : [0, deg, 0]);
function invert(m) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], A = e * i - f * h, B = f * g - d * i, Cc = d * h - e * g, det = a * A + b * B + c * Cc, k = det ? 1 / det : 0;
  const o = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, Cc * k, (b * g - a * h) * k, (a * e - b * d) * k, 0];
  for (let r = 0; r < 3; r++) o[r * 4 + 3] = -(o[r * 4] * m[3] + o[r * 4 + 1] * m[7] + o[r * 4 + 2] * m[11]);
  return o;
}
// eigenvalues and vectors of a symmetric 3x3 [xx, xy, xz, yy, yz, zz] by Jacobi turns; out: { l: [3], v: 9 numbers, a column per vector }
export function eigSym3(m, out) {
  let a00 = m[0], a01 = m[1], a02 = m[2], a11 = m[3], a12 = m[4], a22 = m[5]; const v = out.v; v[0] = v[4] = v[8] = 1; v[1] = v[2] = v[3] = v[5] = v[6] = v[7] = 0;
  for (let sweep = 0; sweep < 8; sweep++) {
    const off = a01 * a01 + a02 * a02 + a12 * a12; if (off < 1e-30 * (a00 * a00 + a11 * a11 + a22 * a22 + 1e-300)) break;
    for (let p = 0; p < 3; p++) {
      const apq = p === 0 ? a01 : p === 1 ? a02 : a12; if (apq === 0) continue;
      const app = p === 2 ? a11 : a00, aqq = p === 0 ? a11 : a22, th = (aqq - app) / (2 * apq), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      const P = p === 2 ? 1 : 0, Q = p === 0 ? 1 : 2;                                           // the pair of axes being turned: (0,1), (0,2), (1,2)
      if (p === 0) { const b02 = c * a02 - s * a12, b12 = s * a02 + c * a12; a00 -= t * apq; a11 += t * apq; a01 = 0; a02 = b02; a12 = b12; }
      else if (p === 1) { const b01 = c * a01 - s * a12, b12 = s * a01 + c * a12; a00 -= t * apq; a22 += t * apq; a02 = 0; a01 = b01; a12 = b12; }
      else { const b01 = c * a01 - s * a02, b02 = s * a01 + c * a02; a11 -= t * apq; a22 += t * apq; a12 = 0; a01 = b01; a02 = b02; }
      for (let r = 0; r < 3; r++) { const vp = v[r * 3 + P], vq = v[r * 3 + Q]; v[r * 3 + P] = c * vp - s * vq; v[r * 3 + Q] = s * vp + c * vq; }
    }
  }
  out.l[0] = a00; out.l[1] = a11; out.l[2] = a22; return out;
}
const EIG = { l: [0, 0, 0], v: new Float64Array(9) };
// the least and greatest stretch of a matrix's turning-and-scaling part
function stretch(m) {
  const s = [m[0] * m[0] + m[4] * m[4] + m[8] * m[8], m[0] * m[1] + m[4] * m[5] + m[8] * m[9], m[0] * m[2] + m[4] * m[6] + m[8] * m[10], m[1] * m[1] + m[5] * m[5] + m[9] * m[9], m[1] * m[2] + m[5] * m[6] + m[9] * m[10], m[2] * m[2] + m[6] * m[6] + m[10] * m[10]];
  eigSym3(s, EIG); return [Math.sqrt(Math.max(0, Math.min(EIG.l[0], EIG.l[1], EIG.l[2]))), Math.sqrt(Math.max(EIG.l[0], EIG.l[1], EIG.l[2]))];
}
export function hexToLinear(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')), n = m ? parseInt(m[1], 16) : 0xb0b0b0, f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)];
}
const swapSide = (bone) => /L$/.test(bone) ? bone.slice(0, -1) + 'R' : /R$/.test(bone) ? bone.slice(0, -1) + 'L' : bone;
const num = (v, d) => Number.isFinite(+v) ? +v : d;
const vec3 = (v, d) => Array.isArray(v) ? [num(v[0], d), num(v[1], d), num(v[2], d)] : [num(v, d), num(v, d), num(v, d)];

// ---- a shape's own numbers: kind code, parameters, outline or path, and the box it fits in (before any deforming) ----
function primitive(kind, p, s, pool) {
  // s: the shape's own scale where it can be taken into the numbers exactly (so the distance stays true), else [1, 1, 1]
  const P = [0, 0, 0, 0, 0, 0, 0, 0], sm = Math.min(s[0], s[1], s[2]), sxz = Math.min(s[0], s[2]); let code = 0, ptr = 0, cnt = 0, h = [0.5, 0.5, 0.5], tubeMin = 0;
  switch (kind) {
    case 'box': { const z = vec3(p.size, 1), hx = z[0] * s[0] / 2, hy = z[1] * s[1] / 2, hz = z[2] * s[2] / 2, r = Math.min(num(p.round, 0) * sm, hx, hy, hz); code = K_BOX; P[0] = hx - r; P[1] = hy - r; P[2] = hz - r; P[3] = r; h = [hx, hy, hz]; break; }
    case 'ball': { const r = num(p.radius, 0.5); if (s[0] === s[1] && s[1] === s[2]) { code = K_BALL; P[0] = r * s[0]; h = [P[0], P[0], P[0]]; } else { code = K_ELLIPSOID; P[0] = r * s[0]; P[1] = r * s[1]; P[2] = r * s[2]; h = [P[0], P[1], P[2]]; } break; }
    case 'ellipsoid': { const z = vec3(p.size, 1); P[0] = z[0] * s[0] / 2; P[1] = z[1] * s[1] / 2; P[2] = z[2] * s[2] / 2; h = [P[0], P[1], P[2]]; code = P[0] === P[1] && P[1] === P[2] ? K_BALL : K_ELLIPSOID; break; }
    case 'capsule': { const r1 = num(p.radius, 0.25) * sxz, r2 = (num(p.top, 0) > 0 ? num(p.top, 0) : num(p.radius, 0.25)) * sxz, H = Math.max(num(p.height, 1) * s[1], r1 + r2), seg = H - r1 - r2;
      if (Math.abs(r1 - r2) < 1e-9) { code = K_CAPSULE; P[0] = seg / 2; P[1] = r1; } else if (seg <= Math.abs(r1 - r2) + 1e-9) { code = K_BALL; P[0] = Math.max(r1, r2); } else { const b = (r1 - r2) / seg; code = K_ROUNDCONE; P[0] = H / 2 - r1; P[1] = r1; P[2] = r2; P[3] = b; P[4] = Math.sqrt(1 - b * b); P[5] = seg; }
      const R = Math.max(r1, r2); h = [R, H / 2, R]; break; }
    case 'cylinder': { const R = num(p.radius, 0.5) * sxz, hh = num(p.height, 1) * s[1] / 2, r = Math.min(num(p.round, 0) * sm, R, hh); code = K_CYLINDER; P[0] = R - r; P[1] = hh - r; P[2] = r; h = [R, hh, R]; break; }
    case 'cone': { const r1 = num(p.radius, 0.5) * sxz, r2 = num(p.top, 0) * sxz, hh = num(p.height, 1) * s[1] / 2, r = Math.min(num(p.round, 0) * sm, Math.max(r1, r2) * 0.9, hh * 0.9); code = K_CONE; P[0] = Math.max(0, r1 - r); P[1] = Math.max(0, r2 - r); P[2] = hh - r; P[3] = r; const R = Math.max(r1, r2); h = [R, hh, R]; break; }
    case 'torus': { const R = num(p.radius, 0.5) * sxz, r = num(p.tube, 0.15) * sm; code = K_TORUS; P[0] = R; P[1] = r; h = [R + r, r, R + r]; break; }
    case 'wedge': { const z = vec3(p.size, 1), hx = z[0] * s[0] / 2, hy = z[1] * s[1] / 2, hz = z[2] * s[2] / 2, r = Math.min(num(p.round, 0) * sm, hx / 2, hy / 3, hz / 3); code = K_POLY; P[0] = hx; P[3] = 2; P[4] = r;
      ({ ptr, cnt } = pushPoly(pool, [[hz, -hy], [-hz, -hy], [-hz, hy]])); h = [hx, hy, hz]; break; }
    case 'prism': { const n = Math.max(3, Math.min(16, Math.round(num(p.sides, 6)))), R = num(p.radius, 0.5), hh = num(p.height, 1) * s[1] / 2, r = Math.min(num(p.round, 0) * sm, R * sxz * 0.5, hh), pts = [];
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * Math.PI; pts.push([Math.sin(a) * R * s[0], Math.cos(a) * R * s[2]]); }
      code = K_POLY; P[0] = hh; P[3] = 1; P[4] = r; ({ ptr, cnt } = pushPoly(pool, pts)); h = [R * s[0], hh, R * s[2]]; break; }
    case 'pyramid': { const z = vec3(p.size, 1), n = Math.max(3, Math.min(16, Math.round(num(p.sides, 4)))), hx = z[0] * s[0] / 2, hy = z[1] * s[1] / 2, hz = z[2] * s[2] / 2, k = n === 4 ? Math.SQRT2 : 1, pts = [];
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * Math.PI; pts.push([Math.sin(a) * hx * k, Math.cos(a) * hz * k]); }
      code = K_PLANES; ({ ptr, cnt } = pushPyramid(pool, pts, hy * 2)); h = [hx, hy, hz]; break; }
    case 'lathe': { const pts = latheOutline(Array.isArray(p.points) && p.points.length >= 2 ? p.points : [[0.3, 0], [0.3, 0.6]], !!p.smooth).map((q) => [q[0] * sxz, q[1] * s[1]]); let R = 0, y0 = 1e300, y1 = -1e300;
      for (const q of pts) { R = Math.max(R, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } const yc = (y0 + y1) / 2; for (const q of pts) q[1] -= yc;              // a lathe is centred on its own height, like every other shape
      code = K_LATHE; ({ ptr, cnt } = pushPoly(pool, pts, true)); h = [R, (y1 - y0) / 2, R]; break; }
    case 'extrude': { let pts = (Array.isArray(p.points) && p.points.length >= 3 ? p.points : [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]).map((q) => [num(q[0], 0) * s[0], num(q[1], 0) * s[1]]); if (p.smooth) pts = smoothPath(pts, true, 64);
      let x0 = 1e300, x1 = -1e300, y0 = 1e300, y1 = -1e300; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hd = num(p.depth, 0.2) * s[2] / 2; for (const q of pts) { q[0] -= cx; q[1] -= cy; }
      code = K_POLY; P[0] = hd; P[1] = Math.min(num(p.bevel, 0) * sm, hd); P[3] = 0; P[4] = Math.min(num(p.round, 0) * sm, hd, (x1 - x0) / 4, (y1 - y0) / 4); ({ ptr, cnt } = pushPoly(pool, pts)); h = [(x1 - x0) / 2, (y1 - y0) / 2, hd]; break; }
    case 'tube': { const src = Array.isArray(p.points) && p.points.length ? p.points : [[0, 0, 0], [0, 0.5, 0]], n = src.length, r0 = num(p.radius, 0.08), r1 = num(p.end, 0) > 0 ? num(p.end, 0) : r0, radii = Array.isArray(p.radii) && p.radii.length === n ? p.radii : null;
      let len = 0; const along = [0]; for (let i = 1; i < n; i++) { len += Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1], src[i][2] - src[i - 1][2]); along.push(len); }
      let j = src.map((q, i) => [num(q[0], 0) * s[0], num(q[1], 0) * s[1], num(q[2], 0) * s[2], Math.max(1e-4, (radii ? num(radii[i], r0) : r0 + (r1 - r0) * (len > 0 ? along[i] / len : 0)) * sm)]);
      if (p.smooth !== false && n > 2) j = smoothPath(j, false, 48).map((q) => [q[0], q[1], q[2], Math.max(1e-4, q[3])]);
      const lo = [1e300, 1e300, 1e300], hi = [-1e300, -1e300, -1e300]; for (const q of j) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - q[3]); hi[k] = Math.max(hi[k], q[k] + q[3]); }
      const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]; for (const q of j) { q[0] -= c[0]; q[1] -= c[1]; q[2] -= c[2]; }                                      // centred on its own box
      tubeMin = Math.min(...j.map((q) => q[3])); code = K_TUBE; ({ ptr, cnt } = pushTube(pool, j)); h = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2]; break; }
  }
  // how thin its thinnest part is, where that is simple to say (0: not known): a part thinner than a cell or two cannot be meshed well
  const thin = kind === 'ball' || kind === 'ellipsoid' || kind === 'box' || kind === 'wedge' || kind === 'pyramid' || kind === 'cylinder' || kind === 'cone' || kind === 'prism' ? 2 * Math.min(h[0], h[1], h[2]) : kind === 'capsule' ? 2 * Math.min(P[1], code === K_ROUNDCONE ? P[2] : P[1]) || 2 * P[0] : kind === 'torus' ? 2 * P[1] : kind === 'extrude' ? 2 * P[0] : kind === 'tube' ? 2 * tubeMin : 0;
  return { code, P, ptr, cnt, h, thin };
}
// kinds whose numbers can take a lopsided scale exactly; cylinders and the like only when x and z agree
const TAKES_SCALE = { box: 1, ball: 1, ellipsoid: 1, wedge: 1, prism: 1, pyramid: 1, lathe: 2, extrude: 1, cylinder: 2, cone: 2, capsule: 3, torus: 3, tube: 3 };
const scaleFits = (kind, s) => { const t = TAKES_SCALE[kind]; return t === 1 || (t === 2 && s[0] === s[2]) || (t === 3 && s[0] === s[1] && s[1] === s[2]); };

// The document compiled. Hidden shapes take no part. opts.only: an id, to compile that shape (or group) alone, as if it were added.
export function compileModel(doc, opts = {}) {
  const shapes = Array.isArray(doc?.shapes) ? doc.shapes : [], byId = new Map(shapes.map((s, i) => [s.id, i])), kids = new Map(), top = [];
  shapes.forEach((s, i) => { if (s.parent != null && byId.has(s.parent) && shapes[byId.get(s.parent)].kind === 'group' && s.parent !== s.id) { if (!kids.has(s.parent)) kids.set(s.parent, []); kids.get(s.parent).push(i); } else top.push(i); });
  const rows = [], pool = [], iKind = [], iWarp = [], iPtr = [], iCnt = [], iOp = [], iK = [], iShape = [], iBone = [], iBox = [], iPure = [], iRatio = [], iPaint = [], iThin = [], gPaint = [], gOp = [], gK = [], gInflate = [], gShell = [], gShape = [], prog = [], bones = [], boneIx = new Map();
  const boneOf = (name) => { if (!name) return -1; if (!boneIx.has(name)) { boneIx.set(name, bones.length); bones.push(name); } return boneIx.get(name); };
  let bulge = 0, maxDepth = 0, painting = 0; const problems = [];
  const mods = (s) => s.mods && typeof s.mods === 'object' ? s.mods : {};
  // every place a shape is put: its own, its copies along a line and round an axis, and each of those again mirrored
  function placements(s, parent) {
    const m = mods(s), rep = m.repeat && m.repeat.count > 1 ? m.repeat : null, rad = m.radial && m.radial.count > 1 ? m.radial : null, R = rotM(vec3(s.rot, 0)), pos = vec3(s.pos, 0), out = [];
    const nRep = rep ? Math.min(64, Math.round(rep.count)) : 1, nRad = rad ? Math.min(64, Math.round(rad.count)) : 1;
    for (let a = 0; a < nRad; a++) for (let i = 0; i < nRep; i++) {
      let M = mul(translate(pos[0], pos[1], pos[2]), R);
      if (rep) { const d = (rep.center ? i - (nRep - 1) / 2 : i) * num(rep.spacing, 1), ax = rep.axis || 'x'; M = mul(M, translate(ax === 'x' ? d : 0, ax === 'y' ? d : 0, ax === 'z' ? d : 0)); }
      if (rad && a > 0) M = mul(axisRot(rad.axis || 'y', a * num(rad.angle, 360) / (num(rad.angle, 360) >= 359.999 ? nRad : Math.max(1, nRad - 1))), M);
      out.push({ M: mul(parent.M, M), flip: parent.flip });
      if (s.mirror === 'x') out.push({ M: mul(parent.M, mul(scaleM(-1, 1, 1), M)), flip: !parent.flip });
    }
    return out;
  }
  function leaf(s, si, place, op, k, pure, bone) {
    // when the kind can take the shape's scale into its own numbers it does, and the distance stays exact; otherwise the scale
    // goes into the frame and distances are measured short (never long) by the frame's least stretch
    const m = mods(s), sc = vec3(s.scale, 1).map((v) => Math.max(1e-4, Math.abs(v))), fits = scaleFits(s.kind, sc), M = fits ? place.M : mul(place.M, scaleM(sc[0], sc[1], sc[2])), [smin, smax] = stretch(M);
    const pr = primitive(s.kind, s.p || {}, fits ? sc : [1, 1, 1], pool), i = iKind.length, row = new Float64Array(STRIDE);
    row.set(invert(M), 0); row[12] = smin; row[13] = num(m.inflate, 0); row[14] = Math.max(0, num(m.shell, 0)); row[15] = smin; for (let j = 0; j < 8; j++) row[34 + j] = pr.P[j];
    const h = pr.h.slice(), H = h[1] * 2, R = Math.hypot(h[0], h[2]); let warp = 0;
    const taper = Math.max(-0.95, Math.min(0.95, num(m.taper, 0))), twist = num(m.twist, 0) * RAD; let bend = num(m.bend, 0) * RAD;
    if (taper !== 0 && H > 0) { warp |= W_TAPER; row[24] = taper; row[25] = -h[1]; row[26] = 1 / H; row[27] = 1 / Math.sqrt(1 + (Math.abs(taper) * R / H) ** 2); }
    if (twist !== 0 && H > 0) { warp |= W_TWIST; row[21] = twist / H; row[22] = -h[1]; row[23] = h[1]; h[0] = h[2] = R; }
    if (bend !== 0 && H > 0) {
      const zAxis = m.bendAxis === 'z', thick = zAxis ? h[2] : h[0], most = Math.min(2 * Math.PI, H / (1.15 * thick));        // tighter than this and the inside of the curve would fold through itself
      if (Math.abs(bend) > most) { problems.push({ id: s.id, path: 'mods.bend', message: `"${s.name || s.id}" is too thick to bend ${Math.round(Math.abs(bend) / RAD)} degrees; it was bent ${Math.round(most / RAD)}` }); bend = Math.sign(bend) * most; }
      const rho = H / Math.abs(bend), sg = bend > 0 ? 1 : -1; warp |= W_BEND; row[16] = rho; row[17] = Math.abs(bend) / 2; row[18] = 0; row[19] = sg; row[20] = zAxis ? 1 : 0;
      // the box the bent shape fits in, found by bending a lattice of points over the straight one
      let x0 = 1e300, x1 = -1e300, y0 = 1e300, y1 = -1e300;
      for (let a = 0; a <= 32; a++) for (let b = -1; b <= 1; b++) { const phi = (-h[1] + H * a / 32) / rho, X = (rho - (rho - b * thick) * Math.cos(phi)) * sg, Y = (rho - b * thick) * Math.sin(phi); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      const pad = 0.02 * Math.hypot(x1 - x0, y1 - y0); x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
      row[28] = zAxis ? -h[0] : x0; row[31] = zAxis ? h[0] : x1; row[29] = y0; row[32] = y1; row[30] = zAxis ? x0 : -h[2]; row[33] = zAxis ? x1 : h[2];
    } else { row[28] = -h[0]; row[29] = -h[1]; row[30] = -h[2]; row[31] = h[0]; row[32] = h[1]; row[33] = h[2]; }
    const grow = Math.max(0, row[13]) / smin; for (let j = 0; j < 3; j++) { row[28 + j] -= grow; row[31 + j] += grow; }
    rows.push(row); iKind.push(pr.code); iWarp.push(warp); iPtr.push(pr.ptr); iCnt.push(pr.cnt); iOp.push(op); iK.push(k); iShape.push(si); iBone.push(boneOf(place.flip ? swapSide(bone) : bone));
    // where it reaches in the model's space: the corners of its box carried out
    const b = [1e300, 1e300, 1e300, -1e300, -1e300, -1e300];
    for (let c = 0; c < 8; c++) { const x = row[c & 1 ? 31 : 28], y = row[c & 2 ? 32 : 29], z = row[c & 4 ? 33 : 30]; for (let r = 0; r < 3; r++) { const v = M[r * 4] * x + M[r * 4 + 1] * y + M[r * 4 + 2] * z + M[r * 4 + 3]; if (v < b[r]) b[r] = v; if (v > b[3 + r]) b[3 + r] = v; } }
    iBox.push(b); iPure.push(pure); iRatio.push(smax / smin); iPaint.push(painting > 0); iThin.push(m.shell > 0 ? Math.min(pr.thin * smin, +m.shell) : Math.max(0, pr.thin * smin + 2 * num(m.inflate, 0)));
    return i;
  }
  const node = (op, k, si, inflate = 0, shell = 0) => { gOp.push(op); gK.push(k); gInflate.push(inflate); gShell.push(Math.max(0, shell)); gShape.push(si); gPaint.push(painting > 0 || op === PAINT); return gOp.length - 1; };
  function emit(si, parent, pure, bone, depth, forceAdd) {
    const s = shapes[si]; if (s.hidden || depth > 12) return; maxDepth = Math.max(maxDepth, depth);
    const op = forceAdd ? ADD : Math.max(0, OPS.indexOf(s.op)), k = Math.max(0, num(s.blend, 0)), places = placements(s, parent), m = mods(s), mine = s.bone || bone, isAdd = pure && op === ADD;
    if (op === ADD) bulge += k / 4 * places.length;                                         // a blend swells the join by up to a quarter of its width
    if (op === PAINT) painting++;                                                           // whatever is under a paint is a stencil, not substance
    if (s.kind === 'group') {
      const ch = kids.get(s.id) || [], many = places.length > 1, outer = many ? node(op, k, si) : -1; if (many) prog.push(I_PUSH, outer);
      const gs = vec3(s.scale, 1).map((v) => Math.max(1e-4, Math.abs(v))); if (gs[0] !== 1 || gs[1] !== 1 || gs[2] !== 1) for (const pl of places) pl.M = mul(pl.M, scaleM(gs[0], gs[1], gs[2]));      // a group's size carries to its children
      for (const pl of places) { const g = many ? node(ADD, op === PAINT ? 0 : k, si, num(m.inflate, 0), num(m.shell, 0)) : node(op, k, si, num(m.inflate, 0), num(m.shell, 0)); prog.push(I_PUSH, g); for (const ci of ch) emit(ci, pl, isAdd, mine, depth + 1, false); prog.push(I_POP, g); }
      if (many) prog.push(I_POP, outer);
    } else if (places.length === 1) prog.push(I_PRIM, leaf(s, si, places[0], op, k, isAdd, mine));
    else { const g = node(op, k, si); prog.push(I_PUSH, g); places.forEach((pl, j) => prog.push(I_PRIM, leaf(s, si, pl, ADD, j && op !== PAINT ? k : 0, isAdd, mine))); prog.push(I_POP, g); }
    if (op === PAINT) painting--;
  }
  const root = { M: IDENT, flip: false };
  if (opts.only != null && byId.has(opts.only)) emit(byId.get(opts.only), root, true, null, 0, true); else for (const si of top) emit(si, root, true, null, 0, false);
  const n = iKind.length, F = new Float64Array(Math.max(1, n) * STRIDE); rows.forEach((r, i) => F.set(r, i * STRIDE));
  const C = { n, F, kind: Int32Array.from(iKind), warp: Int32Array.from(iWarp), ptr: Int32Array.from(iPtr), cnt: Int32Array.from(iCnt), pool: Float64Array.from(pool),
    iOp: Int32Array.from(iOp), iK: Float64Array.from(iK), iShape: Int32Array.from(iShape), iBone: Int32Array.from(iBone), iBox,
    gOp: Int32Array.from(gOp), gK: Float64Array.from(gK), gInflate: Float64Array.from(gInflate), gShell: Float64Array.from(gShell), gShape: Int32Array.from(gShape),
    prog: Int32Array.from(prog), progLen: prog.length, bones, shapes, problems, depth: maxDepth, bulge, pure: Uint8Array.from(iPure, (v) => v ? 1 : 0), ratio: Float64Array.from(iRatio), thin: Float64Array.from(iThin), paints: Uint8Array.from(iPaint, (v) => v ? 1 : 0),
    stack: new Float64Array(64), lvl: new Int32Array(64), val: 0, band: 0, hardK: 0,
    aN: 0, aSlot: new Int32Array(Math.max(16, n + gOp.length + 4)), aWc: new Float64Array(Math.max(16, n + gOp.length + 4)), aWg: new Float64Array(Math.max(16, n + gOp.length + 4)), bI: -1, bDf: 0, wantI: -1, wantDf: 0 };
  // deformed shapes: measure how steep the undone field really gets inside its box, and flatten it until it never over-states a distance
  for (let i = 0; i < n; i++) if (C.warp[i]) {
    const o = i * STRIDE, inv = F.subarray(o, o + 12), fwd = invert(Array.from(inv)), keep = [F[o + 13], F[o + 14]]; F[o + 13] = 0; F[o + 14] = 0; let L = 1;
    const ex = F[o + 31] - F[o + 28], ey = F[o + 32] - F[o + 29], ez = F[o + 33] - F[o + 30], e = 1e-4 * Math.max(ex, ey, ez), w = (x, y, z) => primDist(C, i, fwd[0] * x + fwd[1] * y + fwd[2] * z + fwd[3], fwd[4] * x + fwd[5] * y + fwd[6] * z + fwd[7], fwd[8] * x + fwd[9] * y + fwd[10] * z + fwd[11]);
    const s = F[o + 15];                                                                       // metres per unit of the shape's frame, at least
    for (let a = 0; a < 9; a++) for (let b = 0; b < 13; b++) for (let c = 0; c < 9; c++) {
      const x = F[o + 28] + ex * (a + 0.5) / 9, y = F[o + 29] + ey * (b + 0.5) / 13, z = F[o + 30] + ez * (c + 0.5) / 9, f0 = w(x, y, z), g = Math.hypot(w(x + e, y, z) - f0, w(x, y + e, z) - f0, w(x, y, z + e) - f0) / (e * s);
      if (g > L) L = g;
    }
    F[o + 12] /= Math.min(8, L) * 1.08; F[o + 13] = keep[0]; F[o + 14] = keep[1];
  }
  // plain: nothing but simple shapes added hard, so the shapes themselves say what the model is (collider.js)
  C.plain = gOp.every((op, g) => gPaint[g] || (op === ADD && gK[g] === 0 && gInflate[g] === 0 && gShell[g] === 0)) && iOp.every((op, i) => iPaint[i] || op === PAINT || (op === ADD && iK[i] === 0 && iPure[i]));
  // the room the model can take up: every added shape's box, let out by what blends can swell
  const lo = [1e300, 1e300, 1e300], hi = [-1e300, -1e300, -1e300], clo = lo.slice(), chi = hi.slice();
  for (let i = 0; i < n; i++) if (iPure[i]) { const b = iBox[i], g = bulge * iRatio[i]; for (let r = 0; r < 3; r++) { clo[r] = Math.min(clo[r], b[r]); chi[r] = Math.max(chi[r], b[3 + r]); lo[r] = Math.min(lo[r], b[r] - g); hi[r] = Math.max(hi[r], b[3 + r] + g); } }
  C.empty = lo[0] > hi[0]; C.lo = C.empty ? [0, 0, 0] : lo; C.hi = C.empty ? [0, 0, 0] : hi; C.core = C.empty ? [[0, 0, 0], [0, 0, 0]] : [clo, chi];
  return C;
}

// ---- the field ----
export function evalDist(C, P, s, e, x, y, z) {
  const st = C.stack, iOp = C.iOp, iK = C.iK; let sp = 0, acc = Infinity;
  for (let i = s; i < e; i += 2) {
    const w = P[i], a = P[i + 1], c = w & 3; let d, op, k;
    if (c === I_PRIM) { op = iOp[a]; if (op === PAINT) continue; d = primDist(C, a, x, y, z); k = iK[a]; }
    else if (c === I_PUSH) {
      if (C.gOp[a] === PAINT) { let depth = 1; while (depth > 0) { i += 2; const c2 = P[i] & 3; if (c2 === I_PUSH) depth++; else if (c2 === I_POP) depth--; } continue; }      // paint is not geometry: step over all of it
      st[sp++] = acc; acc = Infinity; continue;
    } else { d = acc - C.gInflate[a]; const sh = C.gShell[a]; if (sh > 0 && -d - sh > d) d = -d - sh; acc = st[--sp]; op = C.gOp[a]; k = C.gK[a]; }
    if (op !== ADD) { if (op === CUT) d = -d; if (w & DOM) { acc = d; continue; } if (k > 0) { const h = k - Math.abs(acc - d); acc = h > 0 ? Math.max(acc, d) + h * h / (4 * k) : Math.max(acc, d); } else if (d > acc) acc = d; }
    else if (w & DOM) acc = d;
    else if (k > 0) { const h = k - Math.abs(acc - d); acc = h > 0 ? Math.min(acc, d) - h * h / (4 * k) : Math.min(acc, d); } else if (d < acc) acc = d;
  }
  return acc;
}

// The programme for a ball of space (centre x, y, z, radius r): every step that cannot change the field anywhere in the ball is left
// out, and a step that alone decides it there is marked so (DOM) and whatever came before it at its level is dropped. Written to
// Q from q0; returns where it ends. C.val is the field at the centre, so |C.val| > r means the ball holds no surface.
export function prune(C, P, s, e, x, y, z, r, Q, q0) {
  const st = C.stack, lv = C.lvl, iOp = C.iOp, iK = C.iK, r2 = 2 * r; let sp = 0, acc = Infinity, q = q0, lvl = q0;
  for (let i = s; i < e; i += 2) {
    const a = P[i + 1], c = P[i] & 3; let d, op, k, from;
    if (c === I_PRIM) {
      op = iOp[a]; d = primDist(C, a, x, y, z); k = iK[a];
      if (op === PAINT) { if (d - r < k * 0.5 + C.band) { Q[q++] = I_PRIM; Q[q++] = a; } continue; }
      if (P[i] & DOM) { q = lvl; Q[q++] = I_PRIM | DOM; Q[q++] = a; acc = op === CUT ? -d : d; continue; }
      from = q; Q[q++] = I_PRIM; Q[q++] = a;
    } else if (c === I_PUSH) { st[sp] = acc; lv[sp++] = lvl; Q[q++] = I_PUSH; Q[q++] = a; lvl = q; acc = Infinity; continue; }
    else {
      d = acc - C.gInflate[a]; const sh = C.gShell[a]; if (sh > 0 && -d - sh > d) d = -d - sh; from = lvl - 2; acc = st[--sp]; lvl = lv[sp]; op = C.gOp[a]; k = C.gK[a];
      if (op === PAINT) { if (d - r < k * 0.5 + C.band && q > from + 2) { Q[q++] = I_POP; Q[q++] = a; } else q = from; continue; }
      if (q === from + 2) { q = from; if (op === KEEP && !(P[i] & DOM)) { /* keeping only what overlaps nothing: nothing is left */ q = lvl; Q[q++] = I_PUSH; Q[q++] = a; Q[q++] = I_POP | DOM; Q[q++] = a; acc = Infinity; } continue; }      // an empty group adds and cuts nothing
      Q[q++] = I_POP; Q[q++] = a;
      if (P[i] & DOM) { Q.copyWithin(lvl, from, q); q = lvl + (q - from); Q[q - 2] = I_POP | DOM; acc = op === CUT ? -d : d; continue; }
    }
    const m = r2 + k;
    if (op === ADD) {
      if (d - acc >= m) q = from;                                                             // too far outside what is already there to matter
      else if (acc - d >= m) { if (from > lvl) { Q.copyWithin(lvl, from, q); q = lvl + (q - from); } Q[q - 2] |= DOM; acc = d; }
      else if (k > 0) { const h = k - Math.abs(acc - d); acc = h > 0 ? Math.min(acc, d) - h * h / (4 * k) : Math.min(acc, d); } else if (d < acc) acc = d;
    } else {
      if (op === CUT) d = -d;
      if (acc - d >= m) q = from;
      else if (d - acc >= m) { if (from > lvl) { Q.copyWithin(lvl, from, q); q = lvl + (q - from); } Q[q - 2] |= DOM; acc = d; }
      else if (k > 0) { const h = k - Math.abs(acc - d); acc = h > 0 ? Math.max(acc, d) + h * h / (4 * k) : Math.max(acc, d); } else if (d > acc) acc = d;
    }
  }
  C.val = acc; return q;
}

// Who made the surface at this point. Fills C.aSlot[0..aN): a slot is a placed shape (an index below C.n) or a painted group
// (C.n + its node); C.aWc are the shares of colour and finish, C.aWg the shares of substance (what bones follow: paint, cuts and
// keeps colour a surface but do not own it).
//
// Where two shapes join with a blend wider than C.hardK the colour is shared out across the blend. A join with less blend than that,
// or paint without a soft edge, is a crisp border: each side is wholly its own colour here, and the mesher brings vertices onto the
// border so the line between them is clean (mesher.js). For that the nearest crisp border within C.band is reported: C.bI is the
// step of the programme it belongs to (C.bId names it the same from any block), C.bDf how far past it this point is, in the field's
// terms, and C.bA and C.bB the shapes that colour its two sides most (-1: not known). C.wantI names a step whose
// "how far past" is wanted back in C.wantDf.
export function evalAttr(C, P, s, e, x, y, z) {
  const st = C.stack, lv = C.lvl, iOp = C.iOp, iK = C.iK, S = C.aSlot, Wc = C.aWc, Wg = C.aWg, hardK = C.hardK, wantI = C.wantI; let sp = 0, acc = Infinity, n = 0, lvl = 0, near = C.band, bI = -1, bDf = 0, bA = -1, bB = -1;
  for (let i = s; i < e; i += 2) {
    const w = P[i], a = P[i + 1], c = w & 3; let d, op, k, from, slot;
    if (c === I_PRIM) { op = iOp[a]; d = primDist(C, a, x, y, z); k = iK[a]; from = n; slot = a; }
    else if (c === I_PUSH) { st[sp] = acc; lv[sp++] = lvl; lvl = n; acc = Infinity; continue; }
    else { d = acc - C.gInflate[a]; const sh = C.gShell[a]; if (sh > 0 && -d - sh > d) d = -d - sh; from = lvl; acc = st[--sp]; lvl = lv[sp]; op = C.gOp[a]; k = C.gK[a]; slot = -1; if (op === PAINT) { n = from; slot = C.n + a; } }
    let h;                                                                                    // the newcomer's share
    if (op === PAINT) {
      if (i === wantI) C.wantDf = -d;
      if (k < hardK) { h = d < 0 ? 1 : 0; if (d < near && d > -near) { near = Math.abs(d); bI = i; bDf = -d; bB = slot < C.n ? C.iShape[slot] : C.gShape[slot - C.n]; bA = -1; let m = 0; for (let j = lvl; j < from; j++) if (Wc[j] > m) { m = Wc[j]; bA = S[j] < C.n ? C.iShape[S[j]] : C.gShape[S[j] - C.n]; } } } else { const t = Math.max(0, Math.min(1, 0.5 - d / k)); h = t * t * (3 - 2 * t); }
      if (h <= 0) continue; for (let j = lvl; j < from; j++) Wc[j] *= 1 - h; S[n] = slot; Wc[n] = h; Wg[n] = 0; n++; continue;
    }
    if (op === CUT) d = -d;
    const df = op === ADD ? acc - d : d - acc;                                                // how far the newcomer is past what was there
    if (i === wantI) C.wantDf = df;
    if (w & DOM) h = 1;
    else if (k < hardK) { h = df > 0 ? 1 : 0; if (df < near && df > -near) { near = Math.abs(df); bI = i; bDf = df; bA = bB = -1; let m = 0; for (let j = lvl; j < from; j++) if (Wc[j] > m) { m = Wc[j]; bA = S[j] < C.n ? C.iShape[S[j]] : C.gShape[S[j] - C.n]; }
      if (slot >= 0) bB = C.iShape[slot]; else { m = 0; for (let j = from; j < n; j++) if (Wc[j] > m) { m = Wc[j]; bB = S[j] < C.n ? C.iShape[S[j]] : C.gShape[S[j] - C.n]; } } } }
    else h = Math.max(0, Math.min(1, 0.5 + 0.5 * df / k));
    if (w & DOM) acc = d;
    else if (op === ADD) { if (k > 0) { const t = k - Math.abs(df); acc = t > 0 ? Math.min(acc, d) - t * t / (4 * k) : Math.min(acc, d); } else if (d < acc) acc = d; }
    else if (k > 0) { const t = k - Math.abs(df); acc = t > 0 ? Math.max(acc, d) + t * t / (4 * k) : Math.max(acc, d); } else if (d > acc) acc = d;
    if (h > 0) { const keepG = op === ADD ? 1 - h : 1; for (let j = lvl; j < from; j++) { Wc[j] *= 1 - h; Wg[j] *= keepG; } }
    if (slot >= 0) { if (h > 0) { S[n] = slot; Wc[n] = h; Wg[n] = op === ADD ? h : 0; n++; } }
    else if (h <= 0) n = from; else if (h < 1 || op !== ADD) { const g = op === ADD ? h : 0; for (let j = from; j < n; j++) { Wc[j] *= h; Wg[j] *= g; } }
  }
  C.aN = n; C.bI = bI; C.bDf = bDf; C.bA = bA; C.bB = bB; C.bId = bI < 0 ? -1 : (P[bI] & 3) === I_PRIM ? P[bI + 1] : C.n + P[bI + 1]; C.val = acc; return n;
}
