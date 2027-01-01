// From a photograph of a floor to a material, in the page and in a moment. The same steps as tools/pbr/pbr.py, with the same names and
// the same numbers (that is what makes the library; this is for a picture somebody brings), small and quick: 512 pixels a side, done
// in slices so that the page stays awake.
//
//   const pic = await fromPicture(file, { what: 'stone', tile: 1.2 }, { onProgress });     // in a browser: a file, a blob, a picture on the page
//   store.apply([{ op: 'set', id: 'world', path: 'materials.floor', value: { name: 'My floor', ...madeOf('stone'), picture: pic } }]);
//   const out = fromPixels(rgba, width, height, { what: 'stone' });                         // anywhere: pixels in, pixels out
//
//   even     the slow light is taken out of it (a lamp to one side, dark corners)
//   join     it is made to repeat: its border healed, or its ends laid over one another and cut along the line where they differ least
//   lift     what is only shade in cracks is taken out of the colour: the light in the game makes its own
//   bands    how high each point lies, read from the picture at several scales; lean, shut: which way it leans, how much sky it sees
//
// A plane is { w, h, a: Float32Array }, 0..1 as shown on a screen; a picture is three of them. Lengths called px are pixels of a
// picture 512 wide and grow with the picture.
export const SIZE = 512;
// What a person says it is, and how it is then read. bands: how much each scale counts (grain, small, middling, broad, widest); level: as
// much relief in dark places as in light ones; slope: shade read as slope (lit from the top); relief: centimetres from lowest to highest, for a picture a metre wide; plain: it
// is of one colour all over, so whatever changes slowly, over more than this much of the picture, can only be the light.
export const WHAT = {
  stone: { label: 'Stone or concrete', feel: 'stone', group: 'stone', lay: 'strewn', rough: 0.84, metal: 0, relief: 0.6, bands: [0.4, 0.7, 0.7, 0.4, 0.1], level: 0.4, slope: 0.15, lift: 0.4, roughLow: 0.05 },
  brick: { label: 'Bricks, tiles or paving', feel: 'stone', group: 'brick', lay: 'laid', rough: 0.82, metal: 0, relief: 1, bands: [0.2, 0.5, 1.0, 0.8, 0.2], level: 0.0, slope: 0, lift: 0.4, roughLow: 0.06, joints: true },
  wood: { label: 'Wood', feel: 'wood', group: 'wood', lay: 'laid', run: 'long', rough: 0.55, metal: 0, relief: 0.3, bands: [0.5, 0.8, 0.5, 0.2, 0], level: 0.2, slope: 0, lift: 0.2, roughLight: -0.05 },
  cloth: { label: 'Cloth, carpet or leather', feel: 'plain', group: 'cloth', lay: 'drawn', rough: 0.93, metal: 0, relief: 0.4, bands: [0.6, 1.0, 0.4, 0.1, 0], level: 0.8, slope: 0, lift: 0.3, sheen: 0.35, plain: 0.08 },
  metal: { label: 'Metal', feel: 'metal', group: 'metal', lay: 'strewn', rough: 0.38, metal: 1, relief: 0.06, bands: [0.6, 0.6, 0.4, 0.1, 0], level: 0.5, slope: 0, lift: 0.1, even: 0.95, roughLight: -0.06, plain: 0.08 },
  ground: { label: 'Earth, sand or leaves', feel: 'plain', group: 'ground', lay: 'strewn', rough: 0.92, metal: 0, relief: 1.6, bands: [0.35, 0.7, 0.9, 0.5, 0.2], level: 0.4, slope: 0.3, lift: 0.4 },
  plaster: { label: 'Plaster, paper or paint', feel: 'plaster', group: 'made', lay: 'strewn', rough: 0.86, metal: 0, relief: 0.2, bands: [0.4, 0.6, 0.6, 0.4, 0.1], level: 0.4, slope: 0.2, lift: 0.3, plain: 0.1 },
};
const DEFAULT = { what: 'stone', tile: 1, even: 0.85, evenAt: 0.2, join: 'auto', least: 0.7, liftAt: 3, roughLight: 0, roughLow: 0, shut: 1, strength: 1 };      // (strength: how strong its relief is. And dark: what is dark lies high; left out, that is so only where light joints run between darker bricks)
// what a material made from such a picture is besides its pictures
export const madeOf = (what) => { const K = WHAT[what] || WHAT.stone; return { feel: K.feel, ...(K.sheen ? { sheen: K.sheen } : {}) }; };

const plane = (w, h, a = new Float32Array(w * h)) => ({ w, h, a });
const map1 = (p, f) => { const o = plane(p.w, p.h), a = p.a, b = o.a; for (let i = 0; i < a.length; i++) b[i] = f(a[i], i); return o; };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mean = (p) => { let s = 0; for (const v of p.a) s += v; return s / p.a.length; };
const spread = (p) => { const m = mean(p); let s = 0; for (const v of p.a) s += (v - m) * (v - m); return Math.sqrt(s / p.a.length); };
// which side of its middle has the few: above 0 where a little that is bright stands in much that is dark (mortar between bricks)
const skew = (p) => { const m = mean(p), d = spread(p) + 1e-9; let s = 0; for (const v of p.a) s += ((v - m) / d) ** 3; return s / p.a.length; };
export const luma = ([r, g, b]) => map1(r, (v, i) => v * 0.299 + g.a[i] * 0.587 + b.a[i] * 0.114);
const turned = (p) => { const { w, h, a } = p, o = plane(h, w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.a[x * h + y] = a[y * w + x]; return o; };

// ---- a soft blur of deviation s pixels: three passes of a running mean, or for the finest a few of 1-2-1. wrap: the picture repeats; else its edges are mirrored
const reach = (s) => Math.max(1, Math.floor((Math.sqrt(1 + 4 * s * s) - 1) / 2 + 0.5));
function across(p, r, wrap) {      // the mean of 2r + 1 along each line
  const { w, h, a } = p, o = plane(w, h), k = 1 / (2 * r + 1), at = new Int32Array(w + 2 * r + 1); for (let i = 0; i < at.length; i++) { let x = i - r; x = wrap ? ((x % w) + w) % w : x < 0 ? -x - 1 : x >= w ? 2 * w - 1 - x : x; at[i] = Math.min(w - 1, Math.max(0, x)); }
  for (let y = 0; y < h; y++) { const l = y * w; let s = 0; for (let i = 0; i < 2 * r + 1; i++) s += a[l + at[i]]; for (let x = 0; x < w; x++) { o.a[l + x] = s * k; s += a[l + at[x + 2 * r + 1]] - a[l + at[x]]; } }
  return o;
}
function down(p, r, wrap) {      // and down each column, a whole line at a time
  const { w, h, a } = p, o = plane(w, h), k = 1 / (2 * r + 1), s = new Float64Array(w), row = (y) => (wrap ? ((y % h) + h) % h : Math.min(h - 1, Math.max(0, y < 0 ? -y - 1 : y >= h ? 2 * h - 1 - y : y))) * w;
  for (let i = -r; i <= r; i++) { const l = row(i); for (let x = 0; x < w; x++) s[x] += a[l + x]; }
  for (let y = 0; y < h; y++) { const l = y * w, n = row(y + r + 1), f = row(y - r); for (let x = 0; x < w; x++) { o.a[l + x] = s[x] * k; s[x] += a[n + x] - a[f + x]; } }
  return o;
}
function fine(p, wrap) {      // 1-2-1 both ways
  const { w, h, a } = p, t = plane(w, h), o = plane(w, h);
  for (let y = 0; y < h; y++) { const l = y * w; for (let x = 0; x < w; x++) t.a[l + x] = a[l + x] * 0.5 + (a[l + (x ? x - 1 : wrap ? w - 1 : 0)] + a[l + (x < w - 1 ? x + 1 : wrap ? 0 : w - 1)]) * 0.25; }
  for (let y = 0; y < h; y++) { const l = y * w, u = (y ? y - 1 : wrap ? h - 1 : 0) * w, d = (y < h - 1 ? y + 1 : wrap ? 0 : h - 1) * w; for (let x = 0; x < w; x++) o.a[l + x] = t.a[l + x] * 0.5 + (t.a[u + x] + t.a[d + x]) * 0.25; }
  return o;
}
export function blur(p, s, wrap = true) {
  if (s < 0.35) return p; if (s < 1.4) { for (let n = Math.max(1, Math.round(s * s / 0.5)); n > 0; n--) p = fine(p, wrap); return p; }
  let r = reach(s); if (3 * r >= Math.min(p.w, p.h)) r = Math.floor(Math.min(p.w, p.h) / 4); for (let i = 0; i < 3; i++) p = down(across(p, r, wrap), r, wrap); return p;
}
const along = (p, s) => { const r = reach(s); for (let i = 0; i < 3; i++) p = across(p, r, true); return p; };

// ---- the steps. (Those that take longest are done in pieces, each a generator; run() does one through.)
const run = (g) => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
function even1(c, amount, at) { const slow = map1(blur(c, at * c.w, false), (v) => Math.max(v, 0.02)), m = mean(slow); return map1(c, (v, i) => clamp01(v * Math.exp(amount * Math.log(m / slow.a[i])))); }
export const even = (p, amount = 0.85, at = 0.2) => (amount <= 0 ? p : p.map((c) => even1(c, amount, at)));
// how far the left edge is from meeting the right one: the step across the border over the usual step between neighbours (1: it repeats already)
export function meets(p) {
  const { w, h } = p[0], d = new Float64Array(w - 1); let edge = 0;
  for (const { a } of p) for (let y = 0; y < h; y++) { const l = y * w; edge += Math.abs(a[l] - a[l + w - 1]); for (let x = 0; x < w - 1; x++) d[x] += Math.abs(a[l + x + 1] - a[l + x]); }
  const n = h * 3, s = Array.from(d, (v) => v / n).sort((a, b) => a - b), mid = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return edge / n / Math.max(1e-4, mid);
}
// the width at which it best repeats itself across, in pixels
function period(p, least) {
  const g0 = luma(p), { w: W, h: H } = g0, k = Math.max(1, Math.floor(W / 256)), less = (g) => { const b = blur(g, g.w * 0.06, false); return map1(g, (v, i) => v - b.a[i]); };
  const cost = (g, P) => { const { w, h, a } = g; let s = 0; for (let y = 0; y < h; y++) { const l = y * w; for (let x = 0; x < w - P; x++) { const d = a[l + x] - a[l + x + P]; s += d * d; } } return s / (h * (w - P)); };
  const g = less(sized(g0, Math.floor(W / k), Math.floor(H / k))), w = g.w; let best = 0, low = Infinity; for (let P = Math.floor(w * least); P <= Math.floor(w * 0.94); P++) { const c = cost(g, P) * (1 + 0.25 * (1 - P / w)); if (c < low) { low = c; best = P; } }
  best *= k; if (k === 1) return best; const G = less(g0); let at = best; low = Infinity; for (let P = best - k; P <= Math.min(W - Math.floor(W / 32), best + k); P++) { const c = cost(G, P); if (c < low) { low = c; at = P; } } return at;
}
// the cheapest way down through a strip of costs, a step to the side at most from line to line. ring: it must end where it began
function path(e, ring) {
  const { w, h, a } = e, way = (start) => {
    const c = Float64Array.from(a), out = new Int32Array(h); if (start != null) for (let x = 0; x < w; x++) if (x !== start) c[x] = 1e9;
    for (let y = 1; y < h; y++) { const l = y * w, q = l - w; for (let x = 0; x < w; x++) { let m = c[q + x]; if (x && c[q + x - 1] < m) m = c[q + x - 1]; if (x < w - 1 && c[q + x + 1] < m) m = c[q + x + 1]; c[l + x] += m; } }
    const least = (y, x0, x1) => { let b = x0; for (let x = x0 + 1; x <= x1; x++) if (c[y * w + x] < c[y * w + b]) b = x; return b; };
    let x = start == null ? least(h - 1, 0, w - 1) : least(h - 1, Math.max(0, start - 1), Math.min(w - 1, start + 1)); out[h - 1] = x; for (let y = h - 2; y >= 0; y--) out[y] = x = least(y, Math.max(0, x - 1), Math.min(w - 1, x + 1)); return out;
  }, first = way(null); return ring ? way(first[0]) : first;
}
// made P wide, its right end carried on under its left: cut where the two differ least; the slow part goes over across the whole overlap
function layOver(p, P, ring) {
  const { w: W, h: H } = p[0], w = W - P, part = (c, x0) => { const o = plane(w, H); for (let y = 0; y < H; y++) o.a.set(c.a.subarray(y * W + x0, y * W + x0 + w), y * w); return o; }, A = p.map((c) => part(c, P)), B = p.map((c) => part(c, 0));
  let e = plane(w, H); for (let i = 0; i < e.a.length; i++) for (let c = 0; c < 3; c++) e.a[i] += (A[c].a[i] - B[c].a[i]) ** 2; e = map1(blur(e, W / 512, false), (v) => v + 1e-5);
  const cut = path(e, ring), f = Math.max(1, 3 * W / 512), s = 6 * W / 512;
  return p.map((c, k) => { const o = plane(P, H), la = blur(A[k], s, false).a, lb = blur(B[k], s, false).a, a = A[k].a, b = B[k].a; for (let y = 0; y < H; y++) { o.a.set(c.a.subarray(y * W, y * W + P), y * P); for (let x = 0; x < w; x++) { const i = y * w + x, n = smooth(-f, f, x - cut[y]), g = smooth(0, 1, (x + 0.5) / w); o.a[y * P + x] = clamp01(la[i] * (1 - g) + lb[i] * g + (a[i] - la[i]) * (1 - n) + (b[i] - lb[i]) * n); } } return o; });
}
// it nearly meets itself: the slow part of the step across its border is shared out on either side
function heal(p, far = 0.06) {
  const { w: W, h: H } = p[0], w = Math.max(4, Math.floor(far * W)), n = Math.max(1, Math.floor(W / 170));
  return p.map((c) => { const d = plane(3, H), o = plane(W, H, c.a.slice()); for (let y = 0; y < H; y++) { let s = 0; for (let i = 0; i < n; i++) s += c.a[y * W + i] - c.a[y * W + W - 1 - i]; d.a[y * 3] = d.a[y * 3 + 1] = d.a[y * 3 + 2] = s / n; }
    const t = down3(d, 10 * W / 512); for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const k = (1 - x / w) ** 2 * 0.5 * t[y]; o.a[y * W + x] = clamp01(o.a[y * W + x] - k); o.a[y * W + W - 1 - x] = clamp01(o.a[y * W + W - 1 - x] + k); } return o; });
}
const down3 = (d, s) => { let p = d; const r = Math.min(reach(s), Math.floor(d.h / 4)); for (let i = 0; i < 3; i++) p = down(p, r, true); return Float32Array.from({ length: d.h }, (_, y) => p.a[y * 3 + 1]); };
export function* join(p, how = 'auto', least = 0.7) {
  for (const axis of [0, 1]) { let q = axis ? p.map(turned) : p; const cut = how === 'cut' || (how === 'auto' && meets(q) > 2.2); if (cut) { const P = period(q, least); yield; q = layOver(q, P, axis === 1); } else q = heal(q); yield; p = axis ? q.map(turned) : q; } return p;
}
// the largest (sign 1) or smallest (-1) value within r pixels either way, on a picture that repeats
function most(p, r, sign) {
  const { w, h, a } = p, t = plane(w, h), o = plane(w, h);
  for (let y = 0; y < h; y++) { const l = y * w; for (let x = 0; x < w; x++) { let m = -Infinity; for (let i = -r; i <= r; i++) { const v = a[l + (x + i + w) % w] * sign; if (v > m) m = v; } t.a[l + x] = m; } }
  for (let y = 0; y < h; y++) { const l = y * w; for (let x = 0; x < w; x++) { let m = -Infinity; for (let i = -r; i <= r; i++) { const v = t.a[((y + i + h) % h) * w + x]; if (v > m) m = v; } o.a[l + x] = m * sign; } } return o;
}
function* lifting(p, amount, px) {
  if (amount <= 0) return p; const k = p[0].w / 512, r = Math.max(1, Math.floor(px * k + 0.5)), L = map1(luma(p), (v) => Math.max(v, 0.004)); let q = most(L, r, 1); yield; const up = blur(most(q, r, -1), 0.7 * k).a; yield; q = most(L, r, -1); yield; const dn = blur(most(q, r, 1), 0.7 * k).a; yield;
  const g = map1(L, (v, i) => { const a = up[i] > v ? up[i] / v : 1, b = dn[i] < v ? dn[i] / v : 1; return a === 1 && b === 1 ? 1 : Math.min(4, Math.exp(amount * (Math.log(a) + 0.5 * Math.log(b)))); }).a; yield; return p.map((c) => map1(c, (v, i) => clamp01(v * g[i])));
}
export const lift = (p, amount = 0.4, px = 3) => run(lifting(p, amount, px));
const BANDS = [0.6, 1.5, 3.75, 9.4, 23.5, 59.0];      // where one scale ends and the next begins, in px
function* scales(v, weights, level = 0) {
  const k = v.w / 512, out = plane(v.w, v.h); let prev = blur(v, BANDS[0] * k);
  for (let i = 0; i < weights.length; i++) {
    yield; const next = blur(v, BANDS[i + 1] * k), w = weights[i]; let b = map1(prev, (x, j) => x - next.a[j]); prev = next; if (!w) continue;
    if (level > 0) { yield; const sd = spread(b), s = blur(map1(b, (x) => x * x), BANDS[i + 1] * 2.5 * k).a; b = map1(b, (x, j) => x * Math.exp(level * Math.log((sd + 1e-6) / (Math.sqrt(Math.max(0, s[j])) + 0.35 * sd + 1e-6)))); } for (let j = 0; j < b.a.length; j++) out.a[j] += w * b.a[j];
  } return out;
}
export const bands = (v, weights, level = 0) => run(scales(v, weights, level));
// shade read as slope: where the light comes from the top of the picture, what faces it is bright, and that is a slope rising as one goes down
export function climb(v, px = 20, wide = 5) {
  const { w, h } = v, k = w / 512, slow = blur(v, 40 * k), s = along(map1(v, (x, i) => x - slow.a[i]), wide * k).a, keep = Math.exp(-1 / (px * 4 * k)), o = plane(w, h), run = new Float32Array(w);
  for (let y = 0; y < 2 * h; y++) { const l = (y % h) * w; for (let x = 0; x < w; x++) { run[x] = run[x] * keep + s[l + x]; if (y >= h) o.a[l + x] = run[x] * 0.5; } } run.fill(0);
  for (let y = 2 * h - 1; y >= 0; y--) { const l = (y % h) * w; for (let x = 0; x < w; x++) { run[x] = run[x] * keep - s[l + x]; if (y < h) o.a[l + x] += run[x] * 0.5; } }
  const b = blur(o, px * 3 * k); return blur(map1(o, (x, i) => x - b.a[i]), k);
}
const unit = (b) => { const s = 2.2 * spread(b) + 1e-6; return map1(b, (v) => Math.tanh(v / s)); };
// the height put on 0..1: its lowest and highest few parts in a thousand are the ends, met softly
export function settle(p, low = 0.004, high = 0.996) {
  const s = []; for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x += 2) s.push(p.a[y * p.w + x]); const q = Float32Array.from(s).sort(), at = (f) => { const x = f * (q.length - 1), i = Math.floor(x); return q[i] + (q[Math.min(q.length - 1, i + 1)] - q[i]) * (x - i); }, a = at(low), b = at(high), m = (a + b) / 2, r = Math.max(1e-6, (b - a) / 2);
  return map1(p, (v) => { const x = (v - m) / r, y = Math.abs(x); return (y < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((y - 0.7) / 0.3))) * 0.5 + 0.5; });
}
// the value that a part f of a plane does not reach above (looked at in every other pixel of every other line)
const high = (p, f) => { const s = []; for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x += 2) s.push(p.a[y * p.w + x]); const q = Float32Array.from(s).sort(); return q[Math.min(q.length - 1, Math.round(f * (q.length - 1)))]; };
// the height (0..1, worth `relief` metres) on a repeat `tile` metres wide, as leans: x to the right, y up the picture
export function lean(p, relief, tile, tall = 1) {
  const { w, h, a } = p, X = plane(w, h), Y = plane(w, h), kx = relief / (2 * tile / w), ky = relief / (2 * tile * tall / h);
  for (let y = 0; y < h; y++) { const u = ((y + h - 1) % h) * w, l = y * w, d = ((y + 1) % h) * w; for (let x = 0; x < w; x++) { const e = (x + w - 1) % w, f = (x + 1) % w;
    const dx = ((a[u + f] - a[u + e]) * 0.25 + (a[l + f] - a[l + e]) * 0.5 + (a[d + f] - a[d + e]) * 0.25) * kx, dy = ((a[d + e] - a[u + e]) * 0.25 + (a[d + x] - a[u + x]) * 0.5 + (a[d + f] - a[u + f]) * 0.25) * ky, n = 1 / Math.sqrt(dx * dx + dy * dy + 1); X.a[l + x] = -dx * n; Y.a[l + x] = dy * n; } }
  return [X, Y];
}
// how open each point is to the sky, 1 to 0: at four widths, how far it lies below the ground round it, against that width
export function shut(p, relief, tile, strength = 1) {
  const k = p.w / 512, px = tile / p.w, o = plane(p.w, p.h); o.a.fill(1); for (const r of [1.6, 4, 10, 25]) { const b = blur(p, r * k).a, f = strength * 1.6 * relief / (r * k * px); for (let i = 0; i < b.length; i++) o.a[i] *= 1 / (1 + f * Math.max(0, b[i] - p.a[i])); } return o;
}
// another size: by the mean of what each new pixel covers when it grows smaller, in between neighbours when it grows larger
function wide(p, n) {
  const { w, h, a } = p; if (n === w) return p; const o = plane(n, h), k = w / n, from = new Int32Array(n + 1), at = [], by = [];
  for (let x = 0; x < n; x++) { from[x] = at.length; const x0 = x * k, x1 = x0 + k; if (k > 1) for (let i = Math.floor(x0); i < x1 - 1e-6; i++) { at.push(Math.min(w - 1, i)); by.push((Math.min(i + 1, x1) - Math.max(i, x0)) / k); } else { const c = x0 + k / 2 - 0.5, i = Math.floor(c); at.push((i + w) % w, (i + 1) % w); by.push(1 - c + i, c - i); } } from[n] = at.length;
  const A = Int32Array.from(at), B = Float32Array.from(by); for (let y = 0; y < h; y++) { const l = y * w, m = y * n; for (let x = 0; x < n; x++) { let s = 0; for (let i = from[x]; i < from[x + 1]; i++) s += a[l + A[i]] * B[i]; o.a[m + x] = s; } } return o;
}
const sized = (p, w, h) => turned(wide(turned(wide(p, w)), h));
// which way it runs: '' as much one way as the other, 'up' (streaks from top to bottom) or 'across'
export function grainOf(v) { const s = blur(v, 1.2 * v.w / 512); let gx = 0, gy = 0; const { w, h, a } = s; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { gx += (a[y * w + (x + 1) % w] - a[y * w + x]) ** 2; gy += (a[((y + 1) % h) * w + x] - a[y * w + x]) ** 2; } const r = (gx + 1e-9) / (gy + 1e-9); return r > 2.2 ? 'up' : r < 1 / 2.2 ? 'across' : ''; }

const LINEAR = Float32Array.from({ length: 1025 }, (_, i) => { const c = i / 1024; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), linear = (c) => LINEAR[(c * 1024 + 0.5) | 0], shown = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
// ---- all of it, as a generator: yields how far along it is (0..1), returns { size, color, normal, orm (four bytes a pixel, the way a canvas has
// them), tile, tall, grain, lay, run, mean, rough, metal, relief (cm), face (the height, 0..1, that lies level with the face of what wears it: three quarters of it are no higher) }
export function* steps(rgba, W, H, o = {}) {
  const K = WHAT[o.what] || WHAT.stone, R = { ...DEFAULT, ...K, ...o }, N = o.size || SIZE, side = Math.min(W, H), x0 = (W - side) >> 1, y0 = (H - side) >> 1;      // (the middle of it, square)
  let p = [0, 1, 2].map((c) => { const q = plane(side, side); for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) q.a[y * side + x] = rgba[((y + y0) * W + x + x0) * 4 + c] / 255; return q; }); yield 0.04;
  if (side > N * 1.3) { const n = Math.round(N * 1.25); for (let c = 0; c < 3; c++) { p[c] = sized(p[c], n, n); yield 0.06 + c * 0.02; } }      // (a little more than is wanted: cutting costs some of it)
  const whole = p[0].w; if (R.even > 0) for (let c = 0; c < 3; c++) { p[c] = even1(p[c], R.even, R.evenAt); yield 0.12 + c * 0.04; if (R.plain) { p[c] = even1(p[c], 1, R.plain); yield 0.14 + c * 0.04; } } const J = join(p, R.join, R.least); let s = J.next(); while (!s.done) { yield 0.3; s = J.next(); } p = s.value;
  const tall = p[0].h / p[0].w, tile = R.tile * p[0].w / whole; if (p[0].w !== N || p[0].h !== N) p = p.map((c) => sized(c, N, N)); yield 0.42;
  const v = luma(p), S = scales(v, R.bands, R.level); s = S.next(); while (!s.done) { yield 0.5; s = S.next(); } const b = s.value; yield 0.6; let h = unit(b); if (R.slope) { const c = unit(climb(blur(v, N / 512))); h = map1(h, (x, i) => x * (1 - R.slope) + R.slope * c.a[i]); yield 0.66; }
  // (a picture with next to nothing in it is left flat: what is found in it then is the grain of the camera)
  const dark = o.dark ?? !!(K.joints && skew(b) > 0.12);
  const there = smooth(0.001, 0.006, spread(b)), sign = dark ? -1 : 1; h = map1(settle(h), (x) => 0.5 + (x - 0.5) * there * sign); yield 0.72;
  const relief = R.relief * tile * R.strength, [nx, ny] = lean(h, relief / 100, tile, tall); yield 0.78; const open = shut(h, relief / 100, tile, R.shut); yield 0.86; const Q = lifting(p, dark ? 0 : R.lift, R.liftAt); s = Q.next(); while (!s.done) { yield 0.9; s = Q.next(); } p = s.value; yield 0.94;
  const light = R.roughLight ? unit(bands(luma(p), [0.2, 0.7, 1, 1, 0.6])).a : null, n = N * N, color = new Uint8ClampedArray(n * 4), normal = new Uint8ClampedArray(n * 4), orm = new Uint8ClampedArray(n * 4), sum = [0, 0, 0]; let rough = 0;
  for (let i = 0; i < n; i++) { const j = i * 4, r = Math.min(1, Math.max(0.04, R.rough + (light ? R.roughLight * light[i] * there : 0) + R.roughLow * (0.5 - h.a[i]) * 2)); rough += r;
    for (let c = 0; c < 3; c++) { color[j + c] = p[c].a[i] * 255; sum[c] += linear(p[c].a[i]); } normal[j] = nx.a[i] * 127.5 + 127.5; normal[j + 1] = ny.a[i] * 127.5 + 127.5; normal[j + 2] = h.a[i] * 255; orm[j] = open.a[i] * 255; orm[j + 1] = r * 255; orm[j + 2] = R.metal * 255; color[j + 3] = normal[j + 3] = orm[j + 3] = 255; }
  const grain = grainOf(v), three = (x) => +x.toFixed(3);
  return { size: N, color, normal, orm, tile: three(tile), tall: three(tall), grain, run: K.run || 'up', lay: K.lay === 'strewn' && grain ? 'drawn' : K.lay, mean: '#' + sum.map((x) => Math.round(clamp01(shown(x / n)) * 255).toString(16).padStart(2, '0')).join(''), rough: three(rough / n), metal: R.metal, relief: three(relief), face: three(high(h, 0.75)), dark };
}
export const fromPixels = (rgba, W, H, o) => run(steps(rgba, W, H, o));

// ---- in a browser: a file (or anything that can be drawn) in, a picture for a material out, small enough to be kept in the world
const breathe = () => new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export async function fromPicture(source, o = {}, { onProgress, signal, most: MOST = 262144 } = {}) {
  let bm = source; if (source instanceof Blob) { try { bm = await createImageBitmap(source, { imageOrientation: 'from-image' }); } catch { throw new Error('That file is not a picture this browser can open'); } }
  const w0 = bm.width || bm.naturalWidth, h0 = bm.height || bm.naturalHeight; if (!(Math.min(w0, h0) >= 64)) throw new Error('That picture is too small: it should be 64 pixels or more each way');
  const side = Math.min(w0, h0), n = Math.min(side, 1024), cv = canvas(n, n), cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high'; cx.drawImage(bm, (w0 - side) / 2, (h0 - side) / 2, side, side, 0, 0, n, n); if (source instanceof Blob) bm.close?.();
  const g = steps(cx.getImageData(0, 0, n, n).data, n, n, o); let r, last = performance.now(); for (;;) { const s = g.next(); if (s.done) { r = s.value; break; } if (performance.now() - last > 12) { onProgress?.(s.value); await breathe(); last = performance.now(); if (signal?.aborted) throw new Error('stopped'); } }
  // three JPEG pictures as text, each within its share: the colour and the lean need more than the rest
  const pic = (name, share, q0) => { const c = canvas(r.size, r.size); c.getContext('2d').putImageData(new ImageData(r[name], r.size, r.size), 0, 0); let u = ''; for (let q = q0; q >= 0.3; q -= 0.06) { u = c.toDataURL('image/jpeg', q); if (u.length <= MOST * share) break; } return u; };
  const out = { color: pic('color', 0.42, 0.88), normal: pic('normal', 0.42, 0.88), orm: pic('orm', 0.15, 0.8) }; onProgress?.(1); const { color, normal, orm, ...rest } = r; return { ...out, ...rest };
}
