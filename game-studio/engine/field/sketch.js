// A small picture of a page of maths, drawn by a processor: a ray for every pixel, the sun, its soft shadow, and the dark in hollows. For the cheat sheet, for the page as it is written, and for whoever has no screen (tools/mcp).
//   sketch(F, S, { w, h, yaw, pitch, near }) -> Uint8ClampedArray, four numbers a pixel      sketchSteps(...): the same a row at a time
import { coloursAt } from './mesh.js';
const { sqrt, max, min, abs, sin, cos, hypot } = Math, clamp = (v, a, b) => max(a, min(b, v)), show = (v) => { const c = clamp(v / (1 + v * 0.22), 0, 1); return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); };
export function* sketchSteps(F, S, o = {}) {
  const w = o.w || 144, h = o.h || 108, out = new Uint8ClampedArray(w * h * 4), box = S.box || [-9, -1, -9, 9, 7, 9], mid = [0, 1, 2].map((i) => (box[i] + box[i + 3]) / 2), r = max(0.05, hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2) * (S.box ? 1 : 0.62), yaw = o.yaw ?? 0.7, pitch = o.pitch ?? 0.42, f = 2.3, far = r * f * (o.near || 1.12), eye = [mid[0] + sin(yaw) * cos(pitch) * far, mid[1] + sin(pitch) * far, mid[2] + cos(yaw) * cos(pitch) * far];
  const fw = [0, 1, 2].map((i) => (mid[i] - eye[i]) / far), rt = [-fw[2], 0, fw[0]], rl = hypot(rt[0], rt[2]) || 1; rt[0] /= rl; rt[2] /= rl; const up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]], sun = [0.52, 0.72, 0.46], paint = coloursAt(F), c = [0, 0, 0, 0, 0, 0], floor = S.box ? box[1] - r * 0.02 : -1e9, sky = [0.30, 0.33, 0.38], end = far * (S.box ? 2.6 : 5);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5 - w / 2) / (h / 2), v = (h / 2 - j - 0.5) / (h / 2), d = [0, 1, 2].map((k) => fw[k] * f + rt[k] * u + up[k] * v), l = hypot(...d); for (let k = 0; k < 3; k++) d[k] /= l; let t = 0.01, hit = false, p = [0, 0, 0];
      for (let n = 0; n < 90 && t < end; n++) { for (let k = 0; k < 3; k++) p[k] = eye[k] + d[k] * t; const q = S.at(p[0], p[1], p[2]); if (q < t * 0.0022) { hit = true; break; } t += q; } let col = sky.map((q) => q * (0.75 + 0.35 * (1 - j / h))), ground = false, N = [0, 1, 0]; if (!hit && d[1] < 0) { t = (floor - eye[1]) / d[1]; if (t > 0 && t < end * 2) { ground = true; for (let k = 0; k < 3; k++) p[k] = eye[k] + d[k] * t; } }
      if (hit) N = S.normal(p[0], p[1], p[2], r * 0.004);
      if (hit || ground) {
        let s = 1; for (let k = 0, q = r * 0.02; k < 26 && q < r * 3; k++) { const g = S.at(p[0] + N[0] * r * 0.008 + sun[0] * q, p[1] + N[1] * r * 0.008 + sun[1] * q, p[2] + N[2] * r * 0.008 + sun[2] * q); s = min(s, g * 10 / q); if (s < 0.01) { s = 0; break; } q += max(g, r * 0.012); } s = clamp(s, 0, 1);
        let a = 0; for (const q of [0.05, 0.14, 0.3]) a += max(0, q * r - S.at(p[0] + N[0] * q * r, p[1] + N[1] * q * r, p[2] + N[2] * q * r)) / (q * r); a = clamp(1 - a * 0.42, 0.15, 1); const lit = max(0, N[0] * sun[0] + N[1] * sun[1] + N[2] * sun[2]) * s;
        if (hit) { paint(p[0], p[1], p[2], S, N[1], c); const R = [0, 1, 2].map((k) => sun[k] - d[k]), rn = hypot(...R), sp = max(0, (N[0] * R[0] + N[1] * R[1] + N[2] * R[2]) / rn) ** (8 + 90 * (1 - c[3])) * (1.1 - c[3]) * 0.8 * s; col = [0, 1, 2].map((k) => c[k] * (lit * [2.5, 2.35, 2.1][k] + a * [0.55, 0.62, 0.75][k] * (0.6 + 0.4 * N[1])) + sp * (c[4] > 0.5 ? c[k] * 2 : 1) + c[k] * c[5]); if (!S.box) { const g = 1 - Math.exp(-((t / end) ** 2) * 3); col = col.map((q, k) => q + (sky[k] * 1.5 - q) * g); } }
        else { const g = Math.exp(-hypot(p[0] - mid[0], p[2] - mid[2]) / r * 0.55); col = col.map((q) => q * (1 - g) + g * (0.10 + 0.34 * s) * (0.5 + 0.5 * a)); }
      }
      const o4 = (j * w + i) * 4; out[o4] = show(col[0]); out[o4 + 1] = show(col[1]); out[o4 + 2] = show(col[2]); out[o4 + 3] = 255;
    } yield j / h;
  } void sqrt; void abs; return out;
}
export function sketch(F, S, o) { const g = sketchSteps(F, S, o); let r; do r = g.next(); while (!r.done); return r.value; }
