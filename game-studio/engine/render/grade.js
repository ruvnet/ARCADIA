// The grade: what is done to the colours once the picture is taken. All of it is worked out here as plain numbers, for one colour at a
// time, and handed to the graphics card as one table (33 by 33 by 33 colours, each saying what it becomes). So however much a world
// asks for, a look costs the same single lookup a pixel, a look can be saved as a .cube file that other programs read, and a .cube
// file made elsewhere can be part of a look. No graphics card and no page in here: node reads it too.
//
//   amounts(look)            a world's settings.look as the numbers below use them
//   gradeColor(rgb, A, lut)  one colour through all of it (0..1, as the screen shows it)
//   bake(A, lut, n)          the table: Float32Array, red running fastest          same(A): nothing but what the plain path can do
//   parseCube(text)          a .cube file, 1D or 3D -> { title, size, data }          writeCube(title, table, n) -> text
//   packLut(lut, n) / unpackLut(entry)      as a world file holds one: { name, size, data }, 8 bits a value in base64
//   GRADES                   finished looks: { id: { label, note, look: { warmth, tint, ... } } }; each sets every key of the grade
export const LUMA = [0.2126, 0.7152, 0.0722];
export const GRADE_KEYS = ['warmth', 'tint', 'contrast', 'saturation', 'vibrance', 'split', 'fade', 'lift', 'gamma', 'gain'];
const GREY = [0.5, 0.5, 0.5], clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// k: settings.look. extra: what a world's creative style adds ({ contrast, saturation, fade })
export function amounts(k, extra = {}) {
  const w = k.warmth || 0, t = k.tint || 0, sp = k.split || 0, by = (v) => (Array.isArray(v) ? v : GREY).map((x) => x - 0.5);
  return { balance: [(1 + 0.14 * w) * (1 + 0.05 * t), (1 + 0.02 * w) * (1 - 0.09 * t), (1 - 0.14 * w) * (1 + 0.05 * t)], contrast: (k.contrast ?? 1) * (extra.contrast ?? 1), saturation: (k.saturation ?? 1) * (extra.saturation ?? 1), vibrance: k.vibrance || 0,
    shadows: [-0.028 * sp, 0.006 * sp, 0.018 * sp], highlights: [0.018 * sp, 0.004 * sp, -0.02 * sp], fade: Math.min(0.9, (k.fade || 0) + (extra.fade || 0)), lift: by(k.lift), gamma: by(k.gamma), gain: by(k.gain), mix: k.lutMix ?? 1 };
}
const none = (a) => a.every((v) => Math.abs(v) < 0.002);
// is this something the plain path does as it is (balance, contrast, saturation, split, fade), with no table?
export const plain = (A, lut) => !lut && Math.abs(A.vibrance) < 0.002 && none(A.lift) && none(A.gamma) && none(A.gain);

export function gradeColor(c, A, lut = null, out = [0, 0, 0]) {
  let r = c[0] * A.balance[0], g = c[1] * A.balance[1], b = c[2] * A.balance[2];
  // the three ranges. Gain scales (it moves the bright end most), lift raises the dark end and leaves white where it is, gamma bends the middle
  r *= 1 + A.gain[0] * 1.2; g *= 1 + A.gain[1] * 1.2; b *= 1 + A.gain[2] * 1.2;
  r += A.lift[0] * 0.6 * (1 - r); g += A.lift[1] * 0.6 * (1 - g); b += A.lift[2] * 0.6 * (1 - b);
  r = Math.pow(Math.max(0, r), Math.pow(2, -2 * A.gamma[0])); g = Math.pow(Math.max(0, g), Math.pow(2, -2 * A.gamma[1])); b = Math.pow(Math.max(0, b), Math.pow(2, -2 * A.gamma[2]));
  const l = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
  // vibrance: colour for what has little of it; what is strong already is left alone. (Skin sits in between, and is spared too.)
  const strong = Math.max(r, g, b) - Math.min(r, g, b), s = A.saturation * (1 + A.vibrance * (A.vibrance > 0 ? (1 - clamp(strong * 1.25, 0, 1)) ** 1.5 : 1 - clamp(strong, 0, 1) * 0.3));
  r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
  r = (r - 0.5) * A.contrast + 0.5; g = (g - 0.5) * A.contrast + 0.5; b = (b - 0.5) * A.contrast + 0.5;
  const dark = 1 - sm(0, 0.5, l), bright = sm(0.5, 1, l);
  r += A.shadows[0] * dark + A.highlights[0] * bright; g += A.shadows[1] * dark + A.highlights[1] * bright; b += A.shadows[2] * dark + A.highlights[2] * bright;
  if (lut) { r = clamp(r, 0, 1); g = clamp(g, 0, 1); b = clamp(b, 0, 1); const q = sampleLut(lut, r, g, b, tmp), m = A.mix ?? 1; r += (q[0] - r) * m; g += (q[1] - g) * m; b += (q[2] - b) * m; }
  const f = A.fade || 0; out[0] = clamp(r * (1 - f) + f, 0, 1); out[1] = clamp(g * (1 - f) + f, 0, 1); out[2] = clamp(b * (1 - f) + f, 0, 1); return out;
}
const tmp = [0, 0, 0];

// a colour looked up in a table, blended between the eight nearest entries as a graphics card does it
export function sampleLut(lut, r, g, b, out = [0, 0, 0]) {
  const n = lut.size, D = lut.data, x = clamp(r, 0, 1) * (n - 1), y = clamp(g, 0, 1) * (n - 1), z = clamp(b, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), j = Math.min(n - 2, Math.floor(y)), k = Math.min(n - 2, Math.floor(z)), u = x - i, v = y - j, w = z - k, o = (i + n * (j + n * k)) * 3, dx = 3, dy = 3 * n, dz = 3 * n * n;
  for (let c = 0; c < 3; c++) {
    const q = o + c, a = D[q] + (D[q + dx] - D[q]) * u, b2 = D[q + dy] + (D[q + dy + dx] - D[q + dy]) * u, c2 = D[q + dz] + (D[q + dz + dx] - D[q + dz]) * u, d = D[q + dz + dy] + (D[q + dz + dy + dx] - D[q + dz + dy]) * u, e = a + (b2 - a) * v, f = c2 + (d - c2) * v; out[c] = e + (f - e) * w; }
  return out;
}

export function bake(A, lut = null, n = 33) {
  const T = new Float32Array(n * n * n * 3), c = [0, 0, 0], q = [0, 0, 0]; let o = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { c[0] = i / (n - 1); c[1] = j / (n - 1); c[2] = k / (n - 1); gradeColor(c, A, lut, q); T[o++] = q[0]; T[o++] = q[1]; T[o++] = q[2]; }
  return T;
}

// ---- files
const bad = (m) => { throw new Error(m); };
// A .cube file is text: a size, perhaps a title and the range the colours run over, then one colour a line, red fastest.
export function parseCube(text) {
  if (typeof text !== 'string' || !text.trim()) bad('The file is empty.'); if (text.length > 12e6) bad('That table is too large: at most 12 MB.');
  let title = '', n3 = 0, n1 = 0, lo = [0, 0, 0], hi = [1, 1, 1]; const rows = [];
  for (const raw of text.split(/\r\n|\n|\r/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue; const m = /^([A-Z][A-Z0-9_]*)\s*(.*)$/.exec(line);
    if (m) { const [, key, rest] = m, nums = rest.split(/\s+/).map(Number);
      if (key === 'TITLE') title = rest.replace(/^"|"$/g, '').slice(0, 60); else if (key === 'LUT_3D_SIZE') n3 = nums[0]; else if (key === 'LUT_1D_SIZE') n1 = nums[0]; else if (key === 'DOMAIN_MIN') lo = nums.slice(0, 3); else if (key === 'DOMAIN_MAX') hi = nums.slice(0, 3);
      else if (key === 'LUT_3D_INPUT_RANGE' || key === 'LUT_1D_INPUT_RANGE') { lo = [nums[0], nums[0], nums[0]]; hi = [nums[1], nums[1], nums[1]]; } continue; }
    const v = line.split(/\s+/).map(Number); if (v.length < 3 || !v.slice(0, 3).every(Number.isFinite)) bad(`This line is not a colour: ${line.slice(0, 40)}`); rows.push(v[0], v[1], v[2]);
  }
  if (!n3 && !n1) bad('This does not look like a .cube file: it does not say how large its table is.'); if (n3 && n1) bad('A file with both a curve and a table is not read. Save it as a 3D table alone.');
  const n = n3 || n1; if (!Number.isInteger(n) || n < 2 || n > (n3 ? 65 : 4096)) bad(`A table of ${n} is not read: ${n3 ? '2 to 65' : '2 to 4096'}.`); const want = n3 ? n ** 3 : n; if (rows.length !== want * 3) bad(`The file says ${want} colours and holds ${rows.length / 3}.`);
  if (![...lo, ...hi].every(Number.isFinite) || lo.some((v, i) => hi[i] - v < 1e-6)) bad('The range the colours run over makes no sense.');
  const wide = lo.some((v) => v !== 0) || hi.some((v) => v !== 1);
  if (n3) { const T = { title, size: n, data: Float32Array.from(rows) }; if (!wide) return T; const q = [0, 0, 0], s = Math.min(33, n); return { title, size: s, data: fill(s, (r, g, b) => sampleLut(T, (r - lo[0]) / (hi[0] - lo[0]), (g - lo[1]) / (hi[1] - lo[1]), (b - lo[2]) / (hi[2] - lo[2]), q)) }; }
  const curve = (c, v) => { const x = clamp((v - lo[c]) / (hi[c] - lo[c]), 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)); return rows[i * 3 + c] + (rows[i * 3 + 3 + c] - rows[i * 3 + c]) * (x - i); };
  return { title, size: 33, data: fill(33, (r, g, b) => [curve(0, r), curve(1, g), curve(2, b)]) };
}
const fill = (n, f) => { const T = new Float32Array(n ** 3 * 3); let o = 0; for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = f(i / (n - 1), j / (n - 1), k / (n - 1)); T[o++] = c[0]; T[o++] = c[1]; T[o++] = c[2]; } return T; };

export function writeCube(title, table, n = 33) {
  const L = ['# Made in Arcadia', `TITLE "${String(title || 'Arcadia grade').replace(/["\r\n]/g, ' ').slice(0, 60)}"`, `LUT_3D_SIZE ${n}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
  for (let o = 0; o < table.length; o += 3) L.push(`${table[o].toFixed(6)} ${table[o + 1].toFixed(6)} ${table[o + 2].toFixed(6)}`); return L.join('\n') + '\n';
}

// ---- in a world file: worlds stay small, so a table is kept at 17 a side, eight bits a value (20,000 characters)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function packLut(lut, name, n = 17) {
  const s = Math.min(n, lut.size), q = [0, 0, 0], T = s === lut.size ? lut.data : fill(s, (r, g, b) => sampleLut(lut, r, g, b, q)), by = new Uint8Array(T.length); for (let i = 0; i < T.length; i++) by[i] = Math.round(clamp(T[i], 0, 1) * 255);
  let data = ''; for (let i = 0; i < by.length; i += 3) { const v = (by[i] << 16) | (by[i + 1] << 8) | by[i + 2]; data += B64[v >> 18] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63]; }
  return { name: String(name || lut.title || 'Table').slice(0, 40), size: s, data };
}
export function unpackLut(e) {
  if (!checkLut(e)) return null; const n = e.size ** 3 * 3, D = new Float32Array(n), at = unpackLut.at ||= Object.fromEntries([...B64].map((c, i) => [c, i])); let o = 0;
  for (let i = 0; i < e.data.length; i += 4) { const v = (at[e.data[i]] << 18) | (at[e.data[i + 1]] << 12) | (at[e.data[i + 2]] << 6) | at[e.data[i + 3]]; D[o++] = (v >> 16) / 255; D[o++] = ((v >> 8) & 255) / 255; D[o++] = (v & 255) / 255; }
  return { title: e.name, size: e.size, data: D };
}
export const checkLut = (e) => !!e && typeof e === 'object' && Number.isInteger(e.size) && e.size >= 2 && e.size <= 33 && typeof e.data === 'string' && e.data.length === e.size ** 3 * 4 && /^[A-Za-z0-9+/]*$/.test(e.data);

// ---- looks to start from. Each says every key, so going from one to another leaves nothing of the first behind.
const L = (o) => ({ warmth: 0, tint: 0, contrast: 1, saturation: 1, vibrance: 0, split: 0, fade: 0, lift: [0.5, 0.5, 0.5], gamma: [0.5, 0.5, 0.5], gain: [0.5, 0.5, 0.5], ...o });
export const GRADES = {
  clean: { label: 'Clean', note: 'As the light left it', look: L({}) },
  golden: { label: 'Golden hour', note: 'Low sun: amber lights, soft dark', look: L({ warmth: 0.42, contrast: 1.05, vibrance: 0.22, split: 0.25, lift: [0.515, 0.5, 0.505], gain: [0.525, 0.505, 0.475] }) },
  amber: { label: 'Teal and amber', note: 'Cool shade against warm skin', look: L({ contrast: 1.12, saturation: 1.02, vibrance: 0.25, split: 0.95, lift: [0.485, 0.503, 0.52], gain: [0.525, 0.505, 0.48] }) },
  moon: { label: 'Moonlight', note: 'Day turned to night', look: L({ warmth: -0.5, contrast: 1.04, saturation: 0.6, lift: [0.497, 0.505, 0.53], gamma: [0.36, 0.385, 0.43], gain: [0.33, 0.37, 0.43] }) },
  silver: { label: 'Silver', note: 'Hard and half drained of colour', look: L({ contrast: 1.34, saturation: 0.42, gain: [0.51, 0.51, 0.505] }) },
  print: { label: 'Old print', note: 'Faded, a little yellow', look: L({ warmth: 0.22, tint: -0.14, contrast: 0.94, saturation: 0.78, fade: 0.06, lift: [0.525, 0.515, 0.5], gain: [0.505, 0.5, 0.46] }) },
  noir: { label: 'Noir', note: 'No colour, deep blacks', look: L({ contrast: 1.24, saturation: 0, lift: [0.53, 0.53, 0.53], gamma: [0.485, 0.485, 0.485] }) },
  candy: { label: 'Candy', note: 'Bright, clean colour', look: L({ contrast: 1.04, saturation: 1.1, vibrance: 0.6, gamma: [0.545, 0.54, 0.55] }) },
  overcast: { label: 'Overcast', note: 'Flat grey light', look: L({ warmth: -0.14, contrast: 0.92, saturation: 0.76, lift: [0.512, 0.515, 0.52] }) },
  forest: { label: 'Deep wood', note: 'Green dark, pale lights', look: L({ tint: -0.3, contrast: 1.08, saturation: 0.9, lift: [0.485, 0.505, 0.49], gain: [0.505, 0.51, 0.485] }) },
  neon: { label: 'Neon', note: 'Magenta lights over blue shade', look: L({ tint: 0.34, contrast: 1.16, vibrance: 0.4, lift: [0.5, 0.48, 0.545], gain: [0.535, 0.485, 0.53] }) },
  dust: { label: 'Dust', note: 'Dry heat, pale and brown', look: L({ warmth: 0.32, contrast: 1.1, saturation: 0.66, lift: [0.52, 0.507, 0.485], gamma: [0.52, 0.51, 0.49] }) },
};
