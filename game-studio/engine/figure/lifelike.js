// Lifelike people: the open character kit of the Kawabe page, taken as its makers published it (engine/figure/kawabe/kit.js and the
// three files in assets/lifelike/cast/, all unchanged: assets/lifelike/docs/kit.md) and stood on Arcadia's skeleton. The kit shapes,
// paints and dresses one body from a look (character/look.js: sliders and choices); here that body is handed to the engine as
// somebody of its own (figure/persons.js), so every clip, every filmed move and every game works on it as on anybody else.
//
// The kit was written for a renderer that draws 32-byte points on a GPUDevice. It is given one here that keeps what it is handed
// (R below); nothing of the kit is changed. After every look the two byte buffers the kit fills (the body, and all that is worn) are read:
//   - the kit's 26 joints are folded onto Arcadia's bones (FOLD): a point that hung on Spine01 and Spine hangs on the chest. The kit's
//     left is at +x, which is the side Arcadia's skeleton calls R (rig.js);
//   - the skeleton at rest, with this body's own lengths, comes from where the kit's joints are (fit.js skeletonOf): the kit is made in
//     a T, Arcadia's people hang their arms, and what ties the two is how each bone was turned when the surface was made;
//   - each point keeps the centre it turns about (lod.C), and is drawn turned about it (render/materials.js centred), as on the Kawabe page;
//   - the kit's two painted sheets (skin; hair, eyes and cloth) lie side by side in one picture, shared by all whose paint is the same.
// One copy of the kit serves everybody: it is shaped for one look, read, and shaped for the next.
//
//   E.lifelike.idOf(look)            the name such a body has among the people (the same look, the same name)
//   await E.lifelike.want(look)      -> that name, once the body is known to E.people (the kit is fetched the first time: 1.3 MB)
//   E.lifelike.failed                the kit could not be fetched: whoever was to be lifelike stays as they were sculpted
//   E.lifelike.about(look)           { height, face: { center, radius } } of a body that is known, or null
//   E.lifelike.coming()              how many are on their way      E.lifelike.stats
import { THREE } from '../render/lib.js';
import { createKit, BOTTOMS } from './kawabe/kit.js';
import { createPuppet, loadMoves, moves, ACTS } from './kawabe/puppet.js';
import { suitFor } from './kawabe/suits.js';
import { answerWith } from './kawabe/again.js';
import { skeletonOf, grow } from './fit.js';
import { patient } from '../net.js';
import { cleanLook, lookKey, tallOf, TALL } from '../character/look.js';

export const DIR = 'assets/lifelike/cast/', FILES = ['kit.js', 'kitshapes.js', 'kitwear.js', 'kitface2.js', 'moves.js'], ALSO = ['assets/lifelike/cast/kit-LICENSE.txt', 'assets/lifelike/cast/kit-NOTICE.txt', 'assets/lifelike/LICENSE-kit.txt', 'assets/lifelike/docs/kit.md'];
// the kit's joints, in its order, and the bone of Arcadia's that stands for each: every joint has one of its own. Nine are grown for it: the fingers of each hand, in two lengths; the upper chest
// and the toes, which Arcadia's clips leave as they are; and the two collar bones, which under Arcadia's clips follow their arm a little (SHARE of how far the arm is from level), so that the
// shoulders sink when the arms hang and rise when they are lifted. Under the Kawabe page's own movements (kawabe/puppet.js) every one of the 26 is moved as it is there
export const JOINTS = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftFingers', 'LeftTips', 'RightFingers', 'RightTips'];
export const FOLD = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'collarR', 'upperArmR', 'forearmR', 'handR', 'collarL', 'upperArmL', 'forearmL', 'handL', 'upperLegR', 'lowerLegR', 'footR', 'toeR', 'upperLegL', 'lowerLegL', 'footL', 'toeL', 'fingersR', 'tipsR', 'fingersL', 'tipsL'];
const S16 = 32767 / 2, RAD = Math.PI / 180, KEPT = 2, SHARE = 0.15, CLOSE = [62, 84];      // (how far the two lengths of the fingers close in a fist, in degrees)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const turned = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const fixed = (v, n) => +v.toFixed(n);
const hash = (s) => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + 0x9e3779b9 | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
// a ball through points and the ways out of it: its middle and how large it is
export function ballOf(P, N, from, to) { const pm = [0, 0, 0], nm = [0, 0, 0], n = to - from; for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { pm[k] += P[i * 3 + k] / n; nm[k] += N[i * 3 + k] / n; } let a = 0, b = 0; for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { const d = N[i * 3 + k] - nm[k]; a += (P[i * 3 + k] - pm[k]) * d; b += d * d; } const r = a / (b || 1); return [...pm.map((v, k) => v - r * nm[k]), r]; }
export const idOf = (look) => 'lifelike-' + hash(lookKey(look));

// What the kit asks of a renderer, kept instead of drawn: the bytes it hands over are remembered, and read when a look is done
export const keeper = () => ({ device: { queue: { writeBuffer(buf, at, data) { buf.data = data; buf.rev++; } } },
  skinned(points, corners, count, stride, canvas) { return { buf: { data: points, rev: 0 }, ib: { data: new Uint16Array(corners.buffer, corners.byteOffset, corners.byteLength >> 1), rev: 0 }, count, stride, canvas, painted: 0, repaint(cv) { this.canvas = cv; this.painted++; } }; } });

// The body the kit has just been shaped to, as a person of Arcadia's: { info (arcadia.person/1, without files), lod: { P, N, U, J, W, C, I } }
//   kit: after kit.apply(look);  fine: which of its four lists of triangles (0 the finest);  tall: how tall this one stands, in metres (the kit's body is 1.66)
//   suit: armour cut to this body (armourOf), or null
export function personOf(kit, look, fine = 0, name = idOf(look), suit = null) {
  const D = kit.inside(), body = kit.body, wear = kit.wear, k = tallOf(look) / TALL, nB = D.nP, nW = D.hair.base + D.hair.nv, nA = suit ? suit.buf.data.length / 32 : 0, n = nB + nW + nA, j = body.joints, at = (i) => [j[i * 3] * k, j[i * 3 + 1] * k, j[i * 3 + 2] * k];
  // the skeleton: hips and spine at the height of the legs' own joints, the chest halfway to the shoulders, as every person of Arcadia's has them (fit.js); limbs where the kit has them
  const hipY = (j[43] + j[55]) / 2 * k, hipZ = (j[44] + j[56]) / 2 * k, shY = (j[22] + j[34]) / 2 * k;
  const rec = { name, depth: 1, joints: { hips: [0, hipY, hipZ], spine: [0, hipY, hipZ], chest: [0, (hipY + shY) / 2, hipZ], neck: at(4), head: at(5), upperArmR: at(7), forearmR: at(8), handR: at(9), upperArmL: at(11), forearmL: at(12), handL: at(13), upperLegR: at(14), lowerLegR: at(15), footR: at(16), upperLegL: at(18), lowerLegL: at(19), footL: at(20) } };
  const S = skeletonOf(rec), curl = [], collar = []; grow(S, 'chest2', 'chest', at(3)); grow(S, 'toeR', 'footR', at(17)); grow(S, 'toeL', 'footL', at(21));
  for (const [s, c, g] of [['R', 6, 1], ['L', 10, -1]]) { const A = 'upperArm' + s, bone = grow(S, 'collar' + s, 'chest', at(c)), off = sub(S.R[A], S.R['collar' + s]); collar.push({ bone, arm: S.at(A), side: g, share: SHARE, off: [fixed(off[0], 4), fixed(off[1], 4)], dir: unit(sub(S.R['forearm' + s], S.R[A])).map((v) => fixed(v, 4)) }); }
  for (const [s, f, t] of [['R', 22, 23], ['L', 24, 25]]) {      // fingers that close: towards the palm, which looks down in the kit's T
    const H = 'hand' + s, fb = grow(S, 'fingers' + s, H, at(f)), tb = grow(S, 'tips' + s, 'fingers' + s, at(t)), axis = unit(turned([-S.turn[H][0], -S.turn[H][1], -S.turn[H][2], S.turn[H][3]], cross(unit(sub(at(t), at(f))), [0, -1, 0]))).map((v) => fixed(v, 4));
    curl.push({ bone: fb, axis, angle: fixed(CLOSE[0] * RAD, 4) }, { bone: tb, axis, angle: fixed(CLOSE[1] * RAD, 4) });
  }
  const MAP = FOLD.map((b) => S.at(b)), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), H = new Float32Array(n), tj = [0, 0, 0, 0], tw = [0, 0, 0, 0]; let top = 0;
  // u0, us, v0, vs: where a sheet lies in the one picture (the skin on the left two thirds; what is worn on the right, in the upper half; armour under it); k: how much larger than its own measure it is drawn
  const take = (bytes, count, base, u0, us, v0, vs, k) => {
    const i16 = new Int16Array(bytes.buffer, bytes.byteOffset, count * 16), u16 = new Uint16Array(bytes.buffer, bytes.byteOffset, count * 16), i8 = new Int8Array(bytes.buffer, bytes.byteOffset, count * 32);
    for (let i = 0; i < count; i++) {
      const o = base + i, h = i * 16, b = i * 32; let nx = i8[b + 8], ny = i8[b + 9], nz = i8[b + 10]; const nl = Math.hypot(nx, ny, nz) || 1;
      P[o * 3] = i16[h] / S16 * k; P[o * 3 + 1] = i16[h + 1] / S16 * k; P[o * 3 + 2] = i16[h + 2] / S16 * k; C[o * 3] = i16[h + 12] / S16 * k; C[o * 3 + 1] = i16[h + 13] / S16 * k; C[o * 3 + 2] = i16[h + 14] / S16 * k;
      N[o * 3] = nx / nl; N[o * 3 + 1] = ny / nl; N[o * 3 + 2] = nz / nl; U[o * 2] = u0 + u16[h + 6] / 65535 * us; U[o * 2 + 1] = v0 + u16[h + 7] / 65535 * vs;
      let m = 0, sum = 0; for (let q = 0; q < 4; q++) { const w = bytes[b + 20 + q]; if (!w) continue; const bone = MAP[bytes[b + 16 + q]]; let f = -1; for (let e = 0; e < m; e++) if (tj[e] === bone) f = e; if (f < 0) { tj[m] = bone; tw[m] = w; m++; } else tw[f] += w; sum += w; }
      for (let e = 1; e < m; e++) for (let g = e; g > 0 && tw[g] > tw[g - 1]; g--) { const a = tw[g], c = tj[g]; tw[g] = tw[g - 1]; tj[g] = tj[g - 1]; tw[g - 1] = a; tj[g - 1] = c; }      // (the bone that holds it most comes first: its turn is what the others are measured against)
      if (!m) { tj[0] = MAP[0]; tw[0] = sum = 1; m = 1; } for (let e = 0; e < 4; e++) { J[o * 4 + e] = e < m ? tj[e] : 0; W[o * 4 + e] = e < m ? tw[e] / sum : 0; }
      if (base === 0 && P[o * 3 + 1] > top) top = P[o * 3 + 1];
    }
  };
  take(body.buf.data, nB, 0, 0, 2 / 3, 0, 1, k); take(wear.buf.data, nW, nB, 2 / 3, 1 / 3, 0, 1 / 2, k);
  { const free = new Int8Array(wear.buf.data.buffer, wear.buf.data.byteOffset, nW * 32), mark = (from, to) => { for (let i = from; i < to; i++) H[nB + i] = Math.max(0, free[i * 32 + 11]) / 127; }; for (const p of D.pieces) if (p.kind === 'hair') mark(p.base, p.base + p.v); mark(D.hair.base, nW); }      // (which points are hair, and how freely each may swing: render/hair.js)
  if (suit) take(suit.buf.data, nA, nB + nW, 2 / 3, 1 / 3, 1 / 2, 1 / 2, k * ROOM);
  // (under wide trousers the body from the waist to the knees is left out: where their front opens in a stride, the dark inside of the cloth is seen, and not the under-clothes)
  let [from, count] = body.lods[Math.min(fine, body.lods.length - 1)], bi = body.ib.data; if (BOTTOMS[look.bottom]?.[1]?.length && !look.armour?.legs) { const keep = [], lo = 0.52 * k, hi = 0.97 * k, in1 = (v) => P[v * 3 + 1] > lo && P[v * 3 + 1] < hi && Math.abs(P[v * 3]) < 0.3 * k; for (let i = from; i < from + count; i += 3) if (!(in1(bi[i]) && in1(bi[i + 1]) && in1(bi[i + 2]))) keep.push(bi[i], bi[i + 1], bi[i + 2]); bi = Uint16Array.from(keep); from = 0; count = keep.length; }
  const wi = wear.ib.data, wn = wear.count, an = suit ? suit.count : 0, I = new Uint16Array(count + wn + an); for (let i = 0; i < count; i++) I[i] = bi[from + i]; for (let i = 0; i < wn; i++) I[count + i] = wi[i] + nB; for (let i = 0; i < an; i++) I[count + wn + i] = suit.ib.data[i] + nB + nW;
  // (the plates say by their points which way they face, and not by the order of their corners, which the page's renderer does not look at. This one does, and would light the inside of half of them: such a corner list is turned round)
  // (so do trousers, soles and hat since the kit's second round)
  for (let t = count; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; } }
  const mk = D.kit.marks, lift = j[16] - D.J0[16], face = { center: [0, fixed((mk.EYE[1] + lift - 0.012) * k, 4), fixed(0.03 * k, 4)], radius: fixed(0.118 * k * (1 + 0.06 * Math.max(-1, Math.min(1, +look.s?.head || 0))), 4) };      // (lift: how far the head's joint stands from where the kit keeps it: the face goes with it)
  const info = { format: 'arcadia.person/1', name, label: 'Lifelike', credit: 'The open character kit of Kawabe (MIT, (c) 2026 rUv); its body is derived from Meta\u2019s Momentum Human Rig (Apache 2.0)', height: fixed(top, 3), bones: S.names.map((b, i) => ({ name: b, parent: S.parent[i], pos: S.R[b].map((v) => fixed(v, 4)) })), scale: fixed(S.hip / 0.78, 4),
    bind: { pos: S.names.map((b) => S.place[b].map((v) => fixed(v, 4))), turn: S.names.map((b) => S.turn[b].map((v) => fixed(v, 5))) }, material: {}, cloth: null, curl, collar, cor: true, whole: true, lifelike: true, face,
    // (kit: this body as the Kawabe page's puppet knows it: its 26 joints and the two places a hand holds, in the kit's own measure; grown: how much larger it stands here; bones: which bone stands for each joint)
    eyes: D.pieces.filter((p) => p.kind === 'eye').map((p) => ballOf(P, N, nB + p.base, nB + p.base + p.v).map((v) => fixed(v, 5))).sort((a, b) => b[0] - a[0]),      // (the middle of each eye and how large it is: render/eyes.js)
    kit: { joints: Array.from(j, (v) => fixed(v, 5)), grip: body.grip.map((g) => g.map((v) => fixed(v, 5))), tall: body.tall, grown: fixed(k, 5), bones: MAP.slice() }, lods: [{ name: 'lod' + fine, triangles: I.length / 3, vertices: n }] };
  return { info, lod: { P, N, U, J, W, C, I, H }, skeleton: S };
}

// The Kawabe page's armour (kawabe/suits.js, taken as it is), cut to the body the kit has just been shaped to: one more surface on the same joints, with a sheet of paint of its own.
// (Its points are kept as steps of a sixteen-thousandth within two metres of the ground, and the banner on the back of a tall one goes past that: the shells are made ROOM times smaller, and drawn as much larger.)
const ROOM = 1.25; let cut = 0; export const armourOf = (kit, look) => (look.armour ? suitFor(keeper(), { ...look.armour, fitKey: ++cut, fit: (p, j) => kit.fit(p, j).map((v) => v / ROOM) }) : null);
export const under = (look) => ({ head: !!look.armour?.head, body: !!look.armour?.body, legs: !!look.armour?.legs });      // (what the kit leaves off beneath it: hair under a helmet, wide trousers under shin guards)

// which paint a look has: two looks that agree in this wear the same picture
const paintKey = (L) => [L.face, L.sandals ? 1 : 0, L.tone, L.lip, L.hairCol, Math.min(2, L.brows), L.under, L.socks, L.botCol, L.hair || L.mane ? 1 : 0, L.topCol, L.trim, L.sash, L.eye, L.armour ? JSON.stringify(L.armour) : ''].join();

export function createLifelike(E, o = {}) {
  const base = o.base || '', wait = o.patience, texture = o.texture, people = o.people || E.people, small = !!o.small, fine = o.fine | 0;
  const kit = createKit(keeper(), { small }), known = new Map(), paints = new Map(), wanted = new Map(); let loading = null, clock = 0, flat = null;
  const L = { failed: false, stats: { fetched: 0, made: 0, painted: 0, known: 0, pictures: 0, moves: 0 }, idOf, kit, acts: ACTS, own: !o.plain };
  answerWith(async (name) => (await patient(base + DIR + name, { wait, name })).text());
  // The Kawabe page's own movements (kawabe/puppet.js: 33 of them, a quarter of a megabyte): fetched with the body, and played on it wherever the page has the action that is asked for (figure/body.js).
  // Without them, and where own is off (opts.off has 'kawabe'), a lifelike body moves by Arcadia's clips like everybody else.
  let moving = null; L.moves = () => moving || (moving = loadMoves().then((m) => { L.stats.moves = Object.keys(m).length; E.wake?.(); return true; }, (err) => { console.warn('the movements of the character kit could not be read; Arcadia\u2019s own are used:', err?.message || err); return false; }));
  Object.defineProperty(L, 'moving', { get: () => L.own && !!moves() }); L.puppet = () => (L.moving ? createPuppet() : null);
  const load = () => loading || (loading = (async () => {
    // (the kit reads its paint back at every change of colour, and asks for a canvas made for that only after it has drawn on it once: while it makes its canvases, each is made so from the start)
    const C = globalThis.HTMLCanvasElement?.prototype, was = C?.getContext; if (C) C.getContext = function (kind, opts) { return was.call(this, kind, kind === '2d' ? { willReadFrequently: true, ...opts } : opts); };
    let body; try { [body] = await Promise.all([kit.load(), L.own ? L.moves() : null]); } finally { if (C) C.getContext = was; } if (!body) { L.failed = true; throw new Error('the lifelike body could not be fetched'); } L.stats.fetched = 1; return kit;
  })());
  // the one picture a paint is: the skin on the left, hair, eyes and cloth on the right; and a small one of how rough each place is (the kit keeps that in the paint's fourth number)
  function pictureOf(look, suit) {
    const key = paintKey(look); let p = paints.get(key); if (p) { p.users++; return p; }
    const D = kit.inside(), Wd = D.W, cv = document.createElement('canvas'); cv.width = Wd * 1.5; cv.height = Wd; const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(D.cv, 0, 0, Wd, Wd); x.drawImage(D.wcv, Wd, 0, Wd / 2, Wd / 2); if (suit) x.drawImage(suit.canvas, Wd, Wd / 2, Wd / 2, Wd / 2);
    let orm = null; if (!E.SOFT) { const w = cv.width >> 2, h = cv.height >> 2, a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = w; a.height = b.height = h; const ax = a.getContext('2d'), bx = b.getContext('2d');
      ax.drawImage(cv, 0, 0, w, h); ax.globalCompositeOperation = 'source-in'; ax.fillStyle = 'rgb(0,204,0)'; ax.fillRect(0, 0, w, h);      // (green as strong as the paint's fourth number: roughness, 0.8 of it as on the Kawabe page)
      bx.fillStyle = 'rgb(255,0,0)'; bx.fillRect(0, 0, w, h); bx.globalCompositeOperation = 'lighter'; bx.drawImage(a, 0, 0);
      bx.globalCompositeOperation = 'source-over'; bx.fillStyle = 'rgb(255,176,0)'; bx.fillRect(Wd / 4, Wd / 16, Wd / 16, Wd / 16);      // (the hair's quarter of the worn sheet: under this engine's sky the kit's own number makes a helmet of a head of hair, so it is rougher here)
      orm = texture(b, false); a.width = a.height = 0; }
    if (!flat && !E.SOFT) { flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true; }
    p = { key, users: 1, tex: { albedo: texture(cv, true), normal: E.SOFT ? null : flat, orm }, release() { if (--p.users > 0) return; paints.delete(key); p.tex.albedo.dispose(); p.tex.orm?.dispose(); cv.width = cv.height = 0; L.stats.pictures = paints.size; } };
    paints.set(key, p); L.stats.painted++; L.stats.pictures = paints.size; return p;
  }
  // shaped, read and painted for one look (the kit does again only what differs from the look before)
  function make(look, name) { kit.apply(look, under(look)); const suit = armourOf(kit, look), made = personOf(kit, look, fine, name, suit), paint = pictureOf(look, suit); if (suit) suit.canvas.width = suit.canvas.height = 0; L.stats.made++; return { ...made, paint }; }
  function know(id, look) {
    // (spare: the surface and the picture as they were made just now, for the first who wears this body; whoever wears it after it was let go of has it made again. The picture is taken here
    // and not when it is first worn, so that a look that differs from the last only in shape goes on wearing the same one: the last body is let go of below, and its picture with its last wearer)
    const made = make(look, id), about = { look, used: ++clock, height: made.info.height, face: made.info.face, spare: { lod: made.lod, paint: made.paint } }; known.set(id, about);
    people.know({ [id]: { ...made.info, own: async () => { about.used = ++clock; about.asked = 0; let s = about.spare; about.spare = null; if (!s) { const m = make(look, id); s = { lod: m.lod, paint: m.paint }; } return { lod: s.lod, tex: s.paint.tex, release: s.paint.release }; } } });
    L.stats.known = known.size;
    // (whoever was asked for by a world, L.want, and has not been worn yet is on their way to somebody: a world with many of them asks for all at once, and none may be let go of before the last is made)
    // (a hand on a slider leaves a body behind at every step. Those nobody wears give back their surface and their picture at once; the last two stay known, since an undo may want them back, and are made again if it does)
    const idle = [...known].filter(([old, a]) => old !== id && !people.used?.(old) && !(a.asked && performance.now() - a.asked < 30000)).sort((p, q) => q[1].used - p[1].used); idle.forEach(([old, a], i) => { a.spare?.paint.release(); a.spare = null; if (i < KEPT) people.shed?.(old); else { people.forget(old); known.delete(old); } }); L.stats.known = known.size;
  }
  // the second face is a file of its own, which the kit asks for by itself when a look first has it, and paints again when it is here: nobody is read before that
  let second = null; const faced = (look) => (look.face !== 1 || kit.inside().face2 ? null : second || (second = (async () => { kit.apply(look, under(look)); const t = performance.now(); while (!kit.inside().face2 && performance.now() - t < 9000) await new Promise((go) => setTimeout(go, 40)); })()));
  L.want = (given) => { const look = cleanLook(given), id = idOf(look); if (known.has(id) && people.has(id)) { const a = known.get(id); a.used = ++clock; if (!people.used?.(id)) a.asked = performance.now(); return Promise.resolve(id); } if (!wanted.has(id)) wanted.set(id, load().then(() => faced(look)).then(() => { if (!known.has(id) || !people.has(id)) know(id, look); if (!people.used?.(id)) known.get(id).asked = performance.now(); return id; }).finally(() => wanted.delete(id))); return wanted.get(id); };
  // the same, at once, where the kit is already here: the name, or null (the designer's bench, under a hand on a slider)
  L.now = (given) => { if (!kit.body) return null; const look = cleanLook(given), id = idOf(look); if (look.face === 1 && !kit.inside().face2 && !second) return null; if (!known.has(id) || !people.has(id)) know(id, look); else known.get(id).used = ++clock; return id; };
  L.known = (look) => { const id = idOf(cleanLook(look)); return known.has(id) && people.has(id) ? id : null; };      // its name among the people, if it is there already
  L.about = (look) => known.get(idOf(cleanLook(look))) || null;
  L.coming = () => wanted.size;
  L.load = load; Object.defineProperty(L, 'here', { get: () => !!kit.body });
  return L;
}
