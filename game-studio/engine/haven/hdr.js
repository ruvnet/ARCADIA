// A photograph of a whole sky with all its light in it (.hdr), made into something a world can carry: a small picture of the sky without its sun, and the sun by itself. Pure: no page, no network.
//
//   readHdr(bytes) -> { w, h, data: Float32Array rgb, the top row first }
//   skyFrom(photo, { width }) -> { w, h, sheet: RGBA bytes (coded: SHOWN), sun: { dir, color, strength } | null, fog: [r, g, b], night, light }
//        A sun is found where one small place is far brighter than the sky round it. What it gives beyond that is taken out of the picture and handed to a light of its own,
//        which can throw shadows. And the whole is brought to one brightness: some photographs are measured, others are not.
//   checkSky(s) -> { sky, why }      a world's sky, whole and within bounds: { name, by, image: 'data:image/jpeg;base64,...', sun, fog, night }
//   LIGHT                             256 numbers: how much light a byte of the sheet stands for
const TAU = Math.PI * 2, lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const SKY = { text: 640 * 1024, width: 2048, cap: 24 };
// a byte v holds x where v = 255 * (x / (1 + x)) ^ (1 / 2.2): fine in the dark, and still something left for what is 24 times as bright as white
export const LIGHT = Float32Array.from({ length: 256 }, (_, i) => { const v = Math.min(0.97, (i / 255) ** 2.2); return v / (1 - v); });
const code = (x) => Math.round(255 * (x / (1 + x)) ** (1 / 2.2));

export function readHdr(bytes) {
  const B = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); let at = 0; const line = () => { let s = ''; while (at < B.length && B[at] !== 10) { s += String.fromCharCode(B[at++]); if (s.length > 400) throw new Error('this is not an .hdr picture'); } at++; return s; };
  if (!/^#\?/.test(line())) throw new Error('this is not an .hdr picture'); let gain = 1, form = ''; for (let i = 0; i < 100; i++) { const l = line(); if (!l.trim()) break; const m = /^(FORMAT|EXPOSURE)\s*=\s*(.+)$/.exec(l); if (m) { if (m[1] === 'FORMAT') form = m[2].trim(); else gain /= parseFloat(m[2]) || 1; } }
  if (form && form !== '32-bit_rle_rgbe') throw new Error(`this .hdr is written as ${form.slice(0, 30)}, which is not read here`); const r = /^-Y (\d+) \+X (\d+)$/.exec(line().trim()); if (!r) throw new Error('this .hdr lies another way than usual, and is not read here'); const h = +r[1], w = +r[2]; if (w < 8 || h < 4 || w > 16384 || h > 8192) throw new Error('an .hdr of 1K to 8K is read here');
  const out = new Float32Array(w * h * 3), row = new Uint8Array(w * 4), cut = () => { throw new Error('the file ends too soon: was it fetched whole?'); };
  for (let y = 0; y < h; y++) {
    if (at + 4 > B.length) cut(); if (w < 32768 && B[at] === 2 && B[at + 1] === 2 && ((B[at + 2] << 8) | B[at + 3]) === w) { at += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { if (at >= B.length) cut(); let n = B[at++]; if (n > 128) { n -= 128; if (x + n > w) cut(); const v = B[at++]; while (n--) row[x++ * 4 + c] = v; } else { if (!n || x + n > w || at + n > B.length) cut(); while (n--) row[x++ * 4 + c] = B[at++]; } } }
    else { for (let x = 0; x < w;) { if (at + 4 > B.length) cut(); const a = B[at], b = B[at + 1], c = B[at + 2], e = B[at + 3]; at += 4; if (a === 1 && b === 1 && c === 1 && x) { let n = e; while (n-- && x < w) { row.copyWithin(x * 4, x * 4 - 4, x * 4); x++; } } else { row[x * 4] = a; row[x * 4 + 1] = b; row[x * 4 + 2] = c; row[x * 4 + 3] = e; x++; } } }
    for (let x = 0, i = y * w * 3; x < w; x++, i += 3) { const e = row[x * 4 + 3]; if (!e) continue; const k = 2 ** (e - 136) * gain; out[i] = row[x * 4] * k; out[i + 1] = row[x * 4 + 1] * k; out[i + 2] = row[x * 4 + 2] * k; }
  }
  return { w, h, data: out };
}
// smaller, by the mean of what falls into each new place (light adds up: a sun two points wide must not be lost)
function shrink(P, w) {
  const h = Math.round(w / 2); if (P.w === w && P.h === h) return { w, h, data: Float32Array.from(P.data) }; const o = new Float32Array(w * h * 3), kx = P.w / w, ky = P.h / h;
  for (let y = 0; y < h; y++) { const y0 = y * ky, y1 = (y + 1) * ky; for (let x = 0; x < w; x++) { const x0 = x * kx, x1 = (x + 1) * kx; let r = 0, g = 0, b = 0, n = 0; for (let j = Math.floor(y0); j < y1 && j < P.h; j++) { const v = Math.min(j + 1, y1) - Math.max(j, y0); for (let i = Math.floor(x0); i < x1 && i < P.w; i++) { const k = v * (Math.min(i + 1, x1) - Math.max(i, x0)), q = (j * P.w + i) * 3; r += P.data[q] * k; g += P.data[q + 1] * k; b += P.data[q + 2] * k; n += k; } } const p = (y * w + x) * 3; o[p] = r / n; o[p + 1] = g / n; o[p + 2] = b / n; } }
  return { w, h, data: o };
}
// where a place on the picture lies: x to the right goes round the compass, the top row is straight up (as three's equirectUV has it)
export const toward = (x, y, w, h) => { const a = ((x + 0.5) / w - 0.5) * TAU, e = (0.5 - (y + 0.5) / h) * Math.PI; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
export function skyFrom(P, o = {}) {
  if (Math.abs(P.w / P.h - 2) > 0.02) throw new Error('a sky is twice as wide as it is high: this picture is not of all of it'); const w = Math.min(o.width || SKY.width, P.w), S = shrink(P, w), { h, data: D } = S, dA = (TAU / w) * (Math.PI / h); let top = 0, where = 0, mean = 0, area = 0; for (let i = 0; i < D.length; i++) if (!(D[i] >= 0) || D[i] === Infinity) D[i] = 0;
  for (let y = 0; y < h; y++) { const k = Math.cos((0.5 - (y + 0.5) / h) * Math.PI) * dA; for (let x = 0; x < w; x++) { const p = (y * w + x) * 3, l = lum(D[p], D[p + 1], D[p + 2]); if (y < h / 2) { mean += Math.min(l, 1e4) * k; area += k; } if (l > top) { top = l; where = y * w + x; } } }
  mean = mean / area || 1e-6; const hot = []; let sun = null; const px = where % w, py = Math.floor(where / w);
  // the sky round the brightest place, from 8 to 20 degrees away from it: a sun is far brighter than that, a bright cloud is not
  const s0 = toward(px, py, w, h); let ring = 0, rn = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const d = toward(x, y, w, h), c = d[0] * s0[0] + d[1] * s0[1] + d[2] * s0[2]; if (c < 0.9903 && c > 0.9397) { const p = (y * w + x) * 3; ring += lum(D[p], D[p + 1], D[p + 2]); rn++; } } ring = ring / rn || mean;
  if (py < h * 0.52 && top > ring * 12 && top > mean * 8) {
    const cap = ring * 2.5, sum = [0, 0, 0], dir = [0, 0, 0]; for (let y = 0; y < h; y++) { const k = Math.cos((0.5 - (y + 0.5) / h) * Math.PI) * dA; for (let x = 0; x < w; x++) { const p = (y * w + x) * 3, l = lum(D[p], D[p + 1], D[p + 2]); if (l <= cap) continue; const d = toward(x, y, w, h); if (d[0] * s0[0] + d[1] * s0[1] + d[2] * s0[2] < 0.985) continue; const q = cap / l, e = (l - cap) * k; if (l > cap * 12) hot.push(p, k); for (let c = 0; c < 3; c++) { sum[c] += D[p + c] * (1 - q) * k; D[p + c] *= q; dir[c] += d[c] * e; } } }
    const m = Math.max(...sum), n = Math.hypot(...dir) || 1; if (m > 0) sun = { dir: dir.map((v) => +(v / n).toFixed(4)), color: sum.map((v) => +(v / m).toFixed(3)), strength: m };
  }
  // how much falls on level ground, and what that is brought to: a day to about what this engine's noon gives, a night to a fifth of it
  let down = 0; const band = [0, 0, 0]; let bn = 0; for (let y = 0; y < h; y++) { const e = (0.5 - (y + 0.5) / h) * Math.PI, k = Math.cos(e) * dA; for (let x = 0; x < w; x++) { const p = (y * w + x) * 3; if (e > 0) down += lum(D[p], D[p + 1], D[p + 2]) * k * Math.sin(e); if (e > 0 && e < 0.12) { for (let c = 0; c < 3; c++) band[c] += D[p + c]; bn++; } } }
  const of = sun ? lum(...sun.color) * sun.strength * Math.max(0.05, sun.dir[1]) : 0, all = down + of || 1e-6, day = Math.min(1, Math.max(0, Math.log10(all / 0.02) / 1.6)), k = (0.8 + 3.2 * day) / all, sheet = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < D.length; i += 3, j += 4) { for (let c = 0; c < 3; c++) sheet[j + c] = code(Math.min(SKY.cap, D[i + c] * k)); sheet[j + 3] = 255; }
  // (the disc itself is still to be seen, as bright as the sheet can say, unless it is so large that it would light the world a second time)
  if (sun) { let all = 0; for (let i = 1; i < hot.length; i += 2) all += hot[i]; if (all * SKY.cap < 0.06) for (let i = 0; i < hot.length; i += 2) { const j = hot[i] / 3 * 4; for (let c = 0; c < 3; c++) sheet[j + c] = Math.max(sheet[j + c], code(SKY.cap * sun.color[c])); } }
  if (sun) sun.strength = +(sun.strength * k).toFixed(3); return { w, h, sheet, sun: sun && sun.strength > 0.02 ? sun : null, fog: band.map((v) => +(v / bn * k).toFixed(4)), night: +(1 - day).toFixed(2), light: all };
}
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d), trio = (a, lo, hi, d) => (Array.isArray(a) && a.length === 3 ? a.map((v, i) => num(v, lo, hi, d[i])) : d.slice());
export function checkSky(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return { sky: null, why: 'a sky is { name, image, sun, fog }' }; if (typeof s.image !== 'string' || !JPEG.test(s.image)) return { sky: null, why: 'its picture is not a JPEG kept as text' }; if (s.image.length > SKY.text) return { sky: null, why: `its picture is ${Math.round(s.image.length / 1024)} KB of text; a sky may have ${SKY.text / 1024}` };
  const sun = s.sun && typeof s.sun === 'object' ? { dir: trio(s.sun.dir, -1, 1, [0.4, 0.7, 0.4]), color: trio(s.sun.color, 0, 1, [1, 1, 1]), strength: num(s.sun.strength, 0, 40, 3) } : null; if (sun && Math.hypot(...sun.dir) < 0.1) sun.dir = [0.4, 0.7, 0.4];
  return { sky: { name: String(s.name || 'Sky').slice(0, 60), ...(s.by ? { by: String(s.by).slice(0, 80) } : {}), image: s.image, sun, fog: trio(s.fog, 0, 20, [0.6, 0.65, 0.7]), night: num(s.night, 0, 1, 0) }, why: '' };
}
