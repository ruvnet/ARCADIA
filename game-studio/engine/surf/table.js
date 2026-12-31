// A breaking wave as a table: the line of its surface, from a low swell to the last of its white water, seen from the side. The first forty rows are worked out from how
// water moves (tools/surf/breaker.c, packed in waves-data.js); the lip has then landed, no simple sum goes on from there, and the rest is a shape made here: the tube
// that the lip has closed runs on and falls in, water is thrown up before it, and what is left rolls in as white water, lower and lower.
//
//   const T = waveTable(0.5);        // character: 0 crumbles, 0.5 curls, 1 is hollow, and what lies between
//   T.rows, T.cols; T.pos[(row * T.cols + col) * 4] -> x, y, rest, white;  T.aux[...] -> thick, open, u, v
//   T.row(tau) -> which row (with a fraction) a moment is;  T.steps: the same as numbers for a shader ([tau, row], straight between them)
//   T.land, T.shut, T.end: when the lip lands, when the tube is gone, when all is still;  T.speed: how fast the wave goes
//
// Measures: lengths in heights of the wave (its crest over still water as its front stands upright), times in roots of (height / g), 0 as it stands upright. x goes along
// with the wave (forward is positive). rest: where the water of that point lies when there is no wave, so that whatever floats on it, a net of foam, is drawn out as the
// water is. white: how much of it is white water. thick: how much water lies behind it. open: how much of the sky it sees. u, v: how the water there moves, over the ground.
// Columns keep to their places in the wave: T.at says which are the crest, the tip of the lip, the deepest place under it, and the foot of the face.
import { HEAD, WAVES } from './waves-data.js';
import { clamp } from '../math.js';

const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const AFTER = [12, 10, 6], LAST = 26, N = HEAD.cols, WORKED = HEAD.rows.reduce((a, b) => a + b, 0), ROWS = WORKED + AFTER.reduce((a, b) => a + b, 0);
export const COLS = N, AT = HEAD.at, RUN = [HEAD.before[0], LAST];

let raw = null;      // each of the waves as it was packed: one Float32Array, seven numbers a point (x, y, rest, u, v, thick, open)
function* unpack() {
  const bin = atob(WAVES), b = new Uint8Array(bin.length); for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i); const v = new DataView(b.buffer); let o = 0;
  const out = []; for (const w of HEAD.waves) { yield; const a = new Float32Array(WORKED * N * 7); for (let r = 0; r < WORKED; r++, o += N * 10) for (let i = 0; i < N; i++) { const q = (r * N + i) * 7, e = o + N * 6 + i; for (let k = 0; k < 3; k++) a[q + k] = v.getInt16(o + (k * N + i) * 2, true) / 2000; a[q + 3] = v.getInt8(e) / 40; a[q + 4] = v.getInt8(e + N) / 40; a[q + 5] = (b[e + N * 2] / 255) ** 2 * 4; a[q + 6] = b[e + N * 3] / 255; } out.push({ ...w, a }); } return out;
}

// the line at the landing, point by point, asked for between two of its columns
const between = (L, q) => { const i = clamp(Math.floor(q), 0, L.length - 2), u = q - i, a = L[i], b = L[i + 1]; return a.map((v, k) => v + (b[k] - v) * u); };

// What comes after. L: the line as the lip lands; t: how long ago that was; shut: how long the tube lasts; hard: 0 for a wave that crumbles, 1 for a hollow one
function carriedOn(L, t, shut, speed, hard) {
  const P0 = L[AT.tip], ends = N - 1, top = L[AT.crest][1], fall = top - P0[1], out = []; let ip = AT.deep; while (ip < ends - 6 && L[ip][0] < P0[0]) ip++; let foot = ip; while (foot < ends && L[foot][1] > 0.045) foot++;
  const ground = (x) => { let j = ip; while (j < ends && L[j][0] < x) j++; return j > ip ? lerp(L[j - 1][1], L[j][1], clamp((x - L[j - 1][0]) / (L[j][0] - L[j - 1][0] || 1), 0, 1)) : L[ip][1]; };      // (the face, or the water before the wave, as it lay)
  // the splash that the lip throws up before the wave: up and down again as a stone goes, and a heap of foam that stays a little longer
  const might = lerp(0.34, 0.50, clamp(hard * 1.6, 0, 1)) * fall, thrown = Math.max(0, 1.9 * t - 0.82 * t * t) * might, heaped = (thrown + 0.42 * might * sm(0, 0.7, t) * (1 - sm(1.9, 4.4, t))), wide = 0.34 + 0.16 * Math.min(t, 3);
  // where the lip comes down: high on the face it slides down to the foot; before the wave it is pushed along
  const far = foot - ip > 4, slide = 1 - Math.exp(-t / (far ? 1.7 : 0.7)), C0 = between(L, ip + (foot - ip) * slide), Px = C0[0] + 0.5 * (1 - Math.exp(-t / 2.2)), Pl = Math.max(0.015, C0[1] * (1 - 0.6 * slide)), mid = Px + 0.36 + 0.24 * Math.min(t, 2.4), heap = (x) => { const d = (x - mid) / wide; return heaped * Math.exp(-(d < 0 ? 0.7 : 1.25) * d * d); }, melt = sm(0.10 * shut, 1.15 * shut, t), Py = lerp(Pl + 0.55 * heap(Px), 0.02, sm(0.7 * shut, 1.5 * shut, t)), k = 1 - Math.pow(sm(0.05, 1, t / shut), 1.25);
  // the columns go to where they are wanted: from the inside of the tube, as it draws in, to the front of the white water
  const cA = lerp(AT.tip, 82, sm(0.12 * shut, 0.98 * shut, t)), cB = lerp(ip, 84.5, sm(0, 0.9 * shut, t));
  // the bore: how high it stands, and how long its front is
  const gone = 1 - sm(LAST * 0.6, LAST, t + 1), h = (0.27 + 0.40 * Math.exp(-t / 3.0)) * lerp(1.1, 1, hard), front = 0.75 + 1.05 * h, xTop = Px - front, x0 = L[0][0], up = lerp(-0.1, 1.5, t / (0.85 * shut)), low = lerp(1, 0.70, sm(0, 0.85 * shut, t));
  const roof = (x) => { for (let i = sheet.length - 1; i > 0; i--) if (sheet[i - 1][0] <= x && sheet[i][0] > x) return lerp(sheet[i - 1][1], sheet[i][1], (x - sheet[i - 1][0]) / (sheet[i][0] - sheet[i - 1][0])); return 9; }; let sheet = null;      // (how high the outside of the lip lies over x)
  for (let c = 0; c < N; c++) {
    if (c <= cA) {      // over the back and the crest and down the outside of the lip
      const s = c / cA, q = between(L, s * AT.tip), e = sm(0.5, 1, s), x1 = q[0] + (Px - P0[0]) * sm(0.3, 1, s), y1 = q[1] * low + (Py - P0[1] * low) * e, tc = 0.50; let bx, by;
      if (s > tc) { const g = (s - tc) / (1 - tc) * Math.PI / 2; bx = xTop + front * Math.pow(Math.sin(g), 0.94); by = Py + (h - Py) * Math.pow(Math.cos(g), 1.02); } else { const a = 1 - s / tc, d = (xTop - x0) * (0.5 * a + 0.5 * a * a); bx = xTop - d; by = h * (0.5 * Math.exp(-d * d / 2.4) + 0.5 * Math.exp(-d / 6.5)) * sm(0, 0.45, 1 - a); }
      const x = lerp(x1, bx, melt), y = lerp(y1, by, melt) * gone, risen = sm(-0.12, 0.3, up - (y - Py) / Math.max(0.2, top)), behind = Math.max(0, xTop + 0.2 - x), trail = 0.3 + 0.42 * Math.max(0, t - 0.5 * shut), w = risen * (1 - sm(trail * 0.35, trail, behind)), white = w * sm(0, 0.3, t);
      out.push([x, y, lerp(q[2] + (x - q[0]), x, melt), white * gone, q[5] + 1.4 * sm(0, shut, t), lerp(q[6], 1, melt), w * speed * 0.95 + (1 - w) * q[3] * 0.6 * Math.exp(-t / 5), q[4] * (1 - melt)]);
    } else if (c < cB) {      // round the inside of the tube, which draws in upon the place where the lip comes down
      const s = (c - cA) / Math.max(1e-6, cB - cA), q = between(L, AT.tip + s * (ip - AT.tip)), e = Math.max(1 - sm(0, 0.16, s), sm(0.86, 1, s)), x = Px + (q[0] - P0[0]) * k; sheet ||= out.slice(); const y = Math.min(lerp(q[1] * Math.pow(k, 0.7) + Pl * (1 - k), Py, e) * gone, roof(x) - 0.03 * (1 - e));
      out.push([x, y, x - (q[0] - q[2]) * k, Math.max(sm(0.55, 0.08, k), 0.9 * e * sm(0, 0.35, t)), lerp(1.5, q[5], k), q[6] * lerp(0.6, 1, k), q[3], q[4] * k]);
    } else {      // before the wave: what is thrown up, and the water it will run over
      const s = clamp((c - cB) / (ends - cB), 0, 1), edge = L[ends][0], near = mid + wide * 2.1 - Px, x = Px + (s < 0.74 ? near * s / 0.74 : lerp(near, edge - Px, Math.pow((s - 0.74) / 0.26, 1.35))), m = heap(x), y = lerp(Py, Math.min(ground(x), lerp(ground(x), 0.03, melt)) + m, sm(0, 0.12, x - Px)) * gone, w = Math.max(clamp(m * 6, 0, 1), 0.9 * (1 - sm(0.05, 0.55, x - Px))) * sm(0, 0.12, t) * gone;
      out.push([x, y, x, w, 0.5 + m, lerp(between(L, clamp(ip + (ends - ip) * (x - P0[0]) / (edge - P0[0]), ip, ends))[6], 1, 0.7), w * speed, m > 0.02 ? (1.9 - 1.64 * t) * might * 0.5 * w : 0]);
    }
  }
  return out;
}

const kept = new Map(), atOnce = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
// (tableSteps: the same in steps of a few milliseconds, for a page that is being looked at: ahead.js)
export const waveTable = (character = 0.5) => kept.get(Math.round(clamp(character, 0, 1) * 40) / 40) || atOnce(tableSteps(character));
export function* tableSteps(character = 0.5) {
  const c = Math.round(clamp(character, 0, 1) * 40) / 40; if (kept.has(c)) return kept.get(c); raw ||= yield* unpack(); yield;
  const q = c * (raw.length - 1), i = Math.min(raw.length - 2, Math.floor(q)), u = q - i, A = raw[i], B = raw[i + 1], land = lerp(A.land, B.land, u), speed = lerp(A.speed, B.speed, u), shut = lerp(0.9, 3.0, clamp(c * 1.35, 0, 1));
  const pos = new Float32Array(ROWS * N * 4), aux = new Float32Array(ROWS * N * 4), put = (r, k, p) => { const o = (r * N + k) * 4; pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2]; pos[o + 3] = p[3]; aux[o] = p[4]; aux[o + 1] = p[5]; aux[o + 2] = p[6]; aux[o + 3] = p[7]; };
  const last = []; for (let r = 0; r < WORKED; r++) { if (r % 10 === 9) yield; for (let k = 0; k < N; k++) { const o = (r * N + k) * 7, v = [0, 1, 2, 3, 4, 5, 6].map((e) => lerp(A.a[o + e], B.a[o + e], u)); put(r, k, [v[0], v[1], v[2], 0, v[5], v[6], v[3], v[4]]); if (r === WORKED - 1) last.push(v); } }
  const steps = [], [n0, n1] = HEAD.rows, T1 = land + shut * 1.25, T2 = T1 + 7, T3 = land + LAST; steps.push([HEAD.before[0], 0], [HEAD.before[1], n0], [HEAD.before[2], n0 + n1], [land, WORKED - 1], [T1, WORKED - 1 + AFTER[0]], [T2, WORKED - 1 + AFTER[0] + AFTER[1]], [T3, ROWS - 1]);
  const T = { character: c, rows: ROWS, cols: N, pos, aux, steps, land, shut: land + shut, end: T3, begin: HEAD.before[0], speed, at: AT, worked: WORKED };
  T.row = (tau) => { let r = 0; for (let k = 0; k + 1 < steps.length; k++) r += clamp((tau - steps[k][0]) / (steps[k + 1][0] - steps[k][0]), 0, 1) * (steps[k + 1][1] - steps[k][1]); return r; };
  T.tau = (row) => { for (let k = 0; k + 1 < steps.length; k++) if (row <= steps[k + 1][1]) return lerp(steps[k][0], steps[k + 1][0], (row - steps[k][1]) / (steps[k + 1][1] - steps[k][1])); return T3; };
  for (let r = WORKED; r < ROWS; r++) { if (r % 7 === 0) yield; carriedOn(last, T.tau(r) - land, shut, speed, c).forEach((p, k) => put(r, k, p)); }
  if (kept.size > 12) kept.delete(kept.keys().next().value); kept.set(c, T); return T;
}
