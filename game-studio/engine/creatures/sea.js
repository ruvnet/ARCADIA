// Who lives in the sea and over it: a dolphin, a whale, a gull. Bodies as the smaller company's are (bodies.js): a mesh that bends (hide.js), and a pose of a few numbers. No drawing here
// (render/herd.js), and no will (surf/life.js). Shapes of my own, after no photograph: a dolphin is a spindle with a beak, a sickle on its back and a tail that lies flat; a whale is
// a long head with a pleated throat, flippers a third of its length and broad flukes; a gull is a white boat with long bent wings.
//
//   SEA.dolphin -> { mesh(), bones, pose(M, o, s), long }      s: { x, y, z, yaw, pitch, roll, size, beat, amp, bow }      long: metres, nose to tail, of one that is full grown
// All face +z and are one long; y = 0 is the middle of the body.
import { Hide } from './hide.js';
import { hull, frame, hang } from './bodies.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// which bones a place along the back follows: joints: where the back bends, from the head on
const along = (joints) => (z) => { if (z >= joints[0]) return [0, 0, 0]; for (let k = 0; k < joints.length; k++) { const a = joints[k], b = joints[k + 1] ?? -9; if (z >= b) return [k, k + 1, clamp((a - z) / (a - Math.max(b, a - 0.16)), 0, 1)]; } return [joints.length, joints.length, 0]; };
// a fin as a thin skin: rows from its root to its tip, each [place, half thickness, half width]
const fin = (h, rows, bone, col, up, n = 6) => hull(h, rows.map(([c, w, wide]) => ({ c, w, h: wide, bone, up })), n, typeof col === 'function' ? col : () => col);

// ------------------------------------------------------------------------------------------------ a dolphin: seven bones (the head, four down the back to the flukes, two flippers)
const DJ = [0.18, -0.05, -0.27, -0.43];
const dolphin = {
  bones: 7, long: 2.5, mesh() {
    const h = new Hide(), back = [0.085, 0.10, 0.125], side = [0.17, 0.195, 0.23], belly = [0.60, 0.60, 0.58], bone = along(DJ);
    hull(h, [[0.500, 0.010, 0.010, 0.010, -0.012], [0.470, 0.024, 0.020, 0.020, -0.012], [0.425, 0.034, 0.028, 0.026, -0.010], [0.400, 0.052, 0.062, 0.036, 0.000], [0.350, 0.074, 0.088, 0.060, 0.004], [0.270, 0.092, 0.104, 0.082, 0.006], [0.150, 0.104, 0.112, 0.096, 0.004], [0.020, 0.106, 0.112, 0.100, 0.000], [-0.110, 0.094, 0.102, 0.090, -0.002], [-0.230, 0.072, 0.084, 0.072, -0.002], [-0.330, 0.046, 0.064, 0.056, 0.000], [-0.410, 0.024, 0.046, 0.042, 0.002], [-0.465, 0.013, 0.028, 0.026, 0.004], [-0.500, 0.008, 0.012, 0.012, 0.004]]
      .map(([z, w, up, low, y]) => ({ c: [0, y, z], w, h: up, low, bone: bone(z) })), 12, (k, a) => (a < 0.40 ? back : a < 0.64 ? side.map((v, i) => lerp(v, back[i], k < 3 ? 0.5 : 0)) : belly));
    for (const s of [1, -1]) h.egg([s * 0.068, 0.012, 0.352], [0.007, 0.008, 0.009], [0, 0, 0], [0, 0], [0.01, 0.01, 0.012], 3, 5);
    fin(h, [[[0, 0.100, -0.055], 0.012, 0.085], [[0, 0.150, -0.100], 0.009, 0.058], [[0, 0.195, -0.155], 0.005, 0.030], [[0, 0.222, -0.195], 0.002, 0.008]], bone(-0.07), back, [0, 0, 1]);
    [1, -1].forEach((s, i) => { fin(h, [[[s * 0.080, -0.045, 0.225], 0.010, 0.045], [[s * 0.140, -0.085, 0.175], 0.007, 0.040], [[s * 0.195, -0.120, 0.120], 0.004, 0.022], [[s * 0.215, -0.135, 0.090], 0.002, 0.006]], [5 + i, 5 + i, 0], back, [0, 0, 1]);
      fin(h, [[[s * 0.012, 0.004, -0.487], 0.030, 0.010], [[s * 0.060, 0.004, -0.505], 0.042, 0.008], [[s * 0.110, 0.004, -0.535], 0.028, 0.005], [[s * 0.140, 0.004, -0.560], 0.006, 0.002]], [4, 4, 0], back, [0, 1, 0]); });
    return h.done(); },
  // beat: where its tail is in its stroke (it goes up and down, as a whale's does and a fish's does not); amp: how hard it swims; bow: bent over the top of a leap, nose and tail down
  pose(M, o, s) { frame(M, o, s, s.size); const a = s.amp ?? 0.5, b = s.beat || 0, c = s.bow || 0; hang(M, o, 1, 0, [0, 0, DJ[0]], Math.sin(b) * a * 0.10 - c * 0.22, 0, 0); hang(M, o, 2, 1, [0, 0, DJ[1]], Math.sin(b - 0.9) * a * 0.22 - c * 0.28, 0, 0); hang(M, o, 3, 2, [0, 0, DJ[2]], Math.sin(b - 1.8) * a * 0.38 - c * 0.28, 0, 0); hang(M, o, 4, 3, [0, 0, DJ[3]], Math.sin(b - 2.7) * a * 0.55 - c * 0.12, 0, 0);
    const f = s.fins || 0; hang(M, o, 5, 0, [0.08, -0.045, 0.225], 0, 0, -f); hang(M, o, 6, 0, [-0.08, -0.045, 0.225], 0, 0, f); },
};

// ------------------------------------------------------------------------------------------------ a whale: seven bones as well. A humpback in its build: knobbly head, long flippers, a small hump for a fin
const WJ = [0.10, -0.12, -0.32, -0.45];
const whale = {
  bones: 7, long: 12.5, mesh() {
    const h = new Hide(), back = [0.030, 0.036, 0.048], side = [0.055, 0.065, 0.08], pale = [0.50, 0.50, 0.48], groove = [0.20, 0.21, 0.225], bone = along(WJ);
    hull(h, [[0.500, 0.012, 0.008, 0.010, 0.005], [0.470, 0.045, 0.022, 0.030, 0.004], [0.410, 0.078, 0.042, 0.062, 0.002], [0.330, 0.098, 0.066, 0.096, 0.000], [0.220, 0.110, 0.090, 0.118, 0.000], [0.090, 0.114, 0.104, 0.116, 0.000], [-0.040, 0.104, 0.104, 0.100, 0.000], [-0.170, 0.082, 0.092, 0.080, 0.000], [-0.290, 0.054, 0.072, 0.060, 0.002], [-0.390, 0.030, 0.050, 0.044, 0.004], [-0.455, 0.016, 0.030, 0.028, 0.006], [-0.490, 0.010, 0.014, 0.014, 0.006]]
      .map(([z, w, up, low, y]) => ({ c: [0, y, z], w, h: up, low, bone: bone(z) })), 16, (k, a, s) => (a < 0.46 ? back : a < 0.60 ? side : k < 6 ? (Math.round(Math.abs(s) * 9) % 2 ? groove : pale) : k < 9 ? pale.map((v) => v * 0.8) : side));      // (the throat is pleated, from the chin to the navel)
    for (const s of [1, -1]) { h.egg([s * 0.088, -0.004, 0.335], [0.006, 0.007, 0.008], [0, 0, 0], [0, 0], [0.01, 0.01, 0.012], 3, 5); for (const [z, y, x] of [[0.455, 0.024, 0.02], [0.43, 0.034, 0.04], [0.40, 0.043, 0.05], [0.44, 0.02, 0.045]]) h.egg([s * x, y, z], [0.009, 0.007, 0.009], [0, 0, 0], [0, 0], side, 3, 5); }
    fin(h, [[[0, 0.090, -0.190], 0.012, 0.040], [[0, 0.110, -0.215], 0.006, 0.020], [[0, 0.121, -0.235], 0.002, 0.005]], bone(-0.2), back, [0, 0, 1]);
    [1, -1].forEach((s, i) => { fin(h, [[[s * 0.100, -0.060, 0.205], 0.014, 0.045], [[s * 0.180, -0.100, 0.150], 0.011, 0.048], [[s * 0.270, -0.140, 0.080], 0.008, 0.036], [[s * 0.335, -0.165, 0.025], 0.003, 0.012]], [5 + i, 5 + i, 0], (k, a) => (a < 0.5 ? back : pale), [0, 0, 1], 8);
      fin(h, [[[s * 0.015, 0.006, -0.490], 0.035, 0.012], [[s * 0.080, 0.006, -0.515], 0.055, 0.009], [[s * 0.140, 0.006, -0.545], 0.040, 0.006], [[s * 0.175, 0.006, -0.580], 0.008, 0.002]], [4, 4, 0], (k, a) => (a < 0.5 ? back : pale.map((v) => v * 0.7)), [0, 1, 0], 8); });
    return h.done(); },
  pose(M, o, s) { frame(M, o, s, s.size); const a = s.amp ?? 0.3, b = s.beat || 0, c = s.bow || 0; hang(M, o, 1, 0, [0, 0, WJ[0]], Math.sin(b) * a * 0.06 - c * 0.16, 0, 0); hang(M, o, 2, 1, [0, 0, WJ[1]], Math.sin(b - 0.9) * a * 0.14 - c * 0.22, 0, 0); hang(M, o, 3, 2, [0, 0, WJ[2]], Math.sin(b - 1.8) * a * 0.26 - c * 0.26, 0, 0); hang(M, o, 4, 3, [0, 0, WJ[3]], Math.sin(b - 2.7) * a * 0.40 - c * 0.2 + (s.fluke || 0), 0, 0);
    const f = s.fins || 0; hang(M, o, 5, 0, [0.10, -0.06, 0.205], 0, f * 0.5, -f); hang(M, o, 6, 0, [-0.10, -0.06, 0.205], 0, -f * 0.5, f); },
};

// ------------------------------------------------------------------------------------------------ a gull: five bones (the body, and two to each wing). One long from bill to tail; its wings reach 1.3 to either side
const WING = [0.07, 0.04, 0.08], WRIST = 0.685;
const gull = {
  bones: 5, long: 0.48, mesh(variant = 'gull') {
    const dark = variant === 'tern', h = new Hide(), white = [0.90, 0.90, 0.88], grey = dark ? [0.30, 0.32, 0.36] : [0.56, 0.60, 0.65], ink = [0.03, 0.03, 0.035], bill = [0.78, 0.60, 0.10];
    hull(h, [[0.500, 0.004, 0.004, 0.020], [0.440, 0.016, 0.016, 0.020], [0.400, 0.045, 0.048, 0.030], [0.330, 0.052, 0.055, 0.030], [0.250, 0.045, 0.048, 0.010], [0.120, 0.085, 0.085, 0.000], [-0.050, 0.095, 0.090, 0.000], [-0.220, 0.070, 0.065, 0.005], [-0.360, 0.038, 0.022, 0.012], [-0.500, 0.055, 0.004, 0.015]]
      .map(([z, w, y, at]) => ({ c: [0, at, z], w, h: y })), 9, (k, a) => (k < 2 ? bill : k > 4 && k < 9 && a < 0.36 ? grey : k === 9 ? white : dark && k < 4 && a < 0.5 ? ink : white));
    for (const s of [1, -1]) h.egg([s * 0.04, 0.045, 0.385], [0.008, 0.009, 0.009], [0, 0, 0], [0, 0], ink, 3, 5);
    // each wing a strip of five stations from the shoulder to the tip, bent at the wrist: the leading edge, the middle, the trailing edge
    const U = [0, 0.25, 0.5, 0.75, 1], lead = [0.16, 0.20, 0.22, 0.13, -0.05], trail = [-0.15, -0.11, -0.05, -0.07, -0.11];
    [1, -1].forEach((s, i) => { const inner = 1 + i * 2, outer = inner + 1, rows = U.map((u, k) => { const x = s * (WING[0] + u * 1.23), b = u < 0.5 ? [inner, inner, 0] : u === 0.5 ? [inner, outer, 0.5] : [outer, outer, 0], tip = u > 0.86; return [h.at([x, WING[1] + 0.012 * (1 - u), lead[k]], [0, 0], b, 1, tip ? ink : grey), h.at([x, WING[1] + 0.02 * (1 - u), (lead[k] + trail[k]) / 2], [0, 0], b, 1, tip ? ink : grey), h.at([x, WING[1], trail[k]], [0, 0], b, 1, tip ? ink : white)]; });
      for (let k = 1; k < rows.length; k++) for (let j = 1; j < 3; j++) if (s > 0) h.quad(rows[k - 1][j - 1], rows[k][j - 1], rows[k][j], rows[k - 1][j]); else h.quad(rows[k - 1][j - 1], rows[k - 1][j], rows[k][j], rows[k][j - 1]); });
    return h.done(); },
  // flap: where the wings are in their beat; amp: how hard they beat (a glide: hardly); fold: 0 spread, 1 laid along the body (sat on the water)
  pose(M, o, s) { frame(M, o, s, s.size); const a = s.amp ?? 0.5, b = s.flap || 0, fold = s.fold || 0, up = 0.10 + Math.sin(b) * a * 0.62, out = -0.22 + Math.sin(b - 1.0) * a * 0.75;
    [1, -1].forEach((g, i) => { const inner = 1 + i * 2; hang(M, o, inner, 0, [g * WING[0], WING[1], WING[2]], 0, -g * fold * 1.15, g * up * (1 - fold)); hang(M, o, inner + 1, inner, [g * WRIST, WING[1], 0.10], 0, g * fold * 2.5, g * out * (1 - fold)); }); },
};

export const SEA = { dolphin, whale, gull };
