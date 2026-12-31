// The numbers a meadow is made of. Every blade is worked out from its place in a list and never kept: which square it grows in, which
// one of that square's it is. The same sums are done here in JavaScript (tests, the tour, a check with no screen) and on the graphics
// card (blade.js), so they are whole-number sums of 32 bits, which come out alike everywhere.
//
//   mix(h)                 stirs a whole number until nothing of its order is left          cell(i, j, salt)   a number for a square of a grid
//   part(h, k)             the k-th byte of it as 0..1                                      half(h, k)         the k-th half as 0..1
//   lump(x, z, size, salt) smooth lumps `size` metres across, 0..1
//   spot(tx, tz, i, out)   where the i-th blade of a square stands: out = [x, z, a number of its own]
//
// The order. The blades of a square (TILE metres a side) come in an order in which any first part of them is spread evenly: of the first
// four one stands in each quarter, of the first sixteen one in each sixteenth, and so on; which corner of each comes first is left to
// chance. So a square is thinned by drawing fewer from its list, and those that stay do not move. (Points in base four with every digit
// shuffled by the ones before it: A. Owen's scrambling, done with a hash as B. Burley does it, "Practical Hash-based Owen Scrambling", 2020.)
// The same list serves the quarters of the square, and theirs: the blades of a quarter are every fourth one.
export const TILE = 16, DIGITS = 9, FINE = 1 << DIGITS;      // metres; how often a square is quartered; finest places a side
export const PER_M2 = FINE * FINE / (TILE * TILE);           // how many blades a square metre has in the list (1024)
export const FULL = FINE * FINE, SQ = TILE * TILE;           // blades in a square's list; its area

export const A = 0x9E3779B1, B = 0x85EBCA77, C = 0xC2B2AE3D, D = 0x27D4EB2F, E = 0x165667B1;      // (odd numbers with their ones and noughts well spread: Y. Collet's, of xxHash)
export const mix = (h) => { h = Math.imul(h ^ (h >>> 15), B); h = Math.imul(h ^ (h >>> 13), C); return (h ^ (h >>> 16)) >>> 0; };
export const cell = (i, j, salt) => mix((Math.imul(i, D) ^ Math.imul(j, E)) + Math.imul(salt, A) | 0);
export const part = (h, k) => ((h >>> (8 * k)) & 255) / 255;
export const half = (h, k) => ((h >>> (16 * k)) & 65535) / 65536;

const ease = (t) => t * t * (3 - 2 * t);
export function lump(x, z, size, salt) {
  const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j), w = 1 / 4294967296;
  const p = cell(i, j, salt) * w, q = cell(i + 1, j, salt) * w, r = cell(i, j + 1, salt) * w, s = cell(i + 1, j + 1, salt) * w;
  return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b;
}
// (lumps are oftener middling than high or low; evened out, every value is as likely as any other)
export const even = (v) => { const t = Math.max(0, Math.min(1, (v - 0.16) / 0.68)); return ease(t) * 0.5 + t * 0.5; };

// one step down the list's order: s, what chance has made of the way so far; q, the quarter that was taken
export const deeper = (s, q) => (Math.imul(s ^ (s >>> 15), A) + Math.imul(q + 1, B)) >>> 0;
export const begin = (tx, tz, seed) => cell(tx, tz, seed + 11);
export function spot(tx, tz, i, seed, out) {
  let s = begin(tx, tz, seed), x = 0, z = 0;
  for (let l = 0; l < DIGITS; l++) { const q = ((i >>> (2 * l)) & 3) ^ (s >>> 30); x = x * 2 + (q & 1); z = z * 2 + (q >> 1); s = deeper(s, q); }
  s = mix(s); out[0] = tx * TILE + (x + half(s, 0)) * (TILE / FINE); out[1] = tz * TILE + (z + half(s, 1)) * (TILE / FINE); out[2] = mix(s + i | 0); return out;
}
