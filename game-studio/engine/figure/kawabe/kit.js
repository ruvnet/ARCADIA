// The kit: the game's own open character body, and the builder that shapes it (docs/adr/0047).
// The body's shape and skeleton come from Meta's Momentum Human Rig (Apache 2.0; cast/kit-NOTICE.txt), turned into the game's pose and joints by tools/kit. Everything else is ours and
// under the MIT licence (LICENSE-kit.txt): the paint, the eyes, the hair and clothes, the sculpting, and this file. Others may take the kit: cast/kit.js, cast/kitshapes.js,
// cast/kitwear.js and this file are all it needs besides a renderer that draws 32-byte skinned points (js/gfx.js skinned).
//
// What a look is: numbers. Sliders (each from -1 to 1) move the body three ways: by the open body's own shape components and by our sculpting of single features (both kept as
// lists of moved points, cast/kitshapes.js), and by making bones longer, broader or thicker (worked out here from the joints, so nothing is kept for it). Choices pick paint and pieces.
import { importAgain } from './again.js';
import { groom, sow, GROOMS, HAIR_SLIDERS, strands } from './hair.js';
import { layMane, maneKey } from '../mane.js';      // (Arcadia's own: hair that came from a model)

const bin = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const gunzip = async (s) => new Uint8Array(await new Response(new Blob([bin(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const picture = (s) => createImageBitmap(new Blob([bin(s)], { type: 'image/webp' }));
const S16 = 32767 / 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
const BONE = { Hips: 0, Spine02: 1, Spine01: 2, Spine: 3, neck: 4, Head: 5, LeftShoulder: 6, LeftArm: 7, LeftForeArm: 8, LeftHand: 9, RightShoulder: 10, RightArm: 11, RightForeArm: 12, RightHand: 13, LeftUpLeg: 14, LeftLeg: 15, LeftFoot: 16, LeftToeBase: 17, RightUpLeg: 18, RightLeg: 19, RightFoot: 20, RightToeBase: 21, LeftFingers: 22, LeftTips: 23, RightFingers: 24, RightTips: 25 };
const both = (...n) => n.flatMap(k => [BONE['Left' + k], BONE['Right' + k]]);

export const TONES = [['Porcelain', [218, 184, 164]], ['Fair', [204, 166, 142]], ['Light', [190, 148, 121]], ['Medium', [168, 124, 97]], ['Olive', [152, 117, 84]], ['Tan', [136, 95, 71]], ['Brown', [106, 71, 52]], ['Deep', [78, 51, 39]], ['Ebony', [56, 37, 31]]];
export const EYES = [['Brown', [84, 48, 24]], ['Dark', [42, 26, 16]], ['Hazel', [118, 88, 42]], ['Amber', [156, 104, 38]], ['Green', [74, 112, 62]], ['Blue', [72, 112, 164]], ['Grey', [122, 132, 142]]];
export const HAIRS = [['Black', [24, 20, 18]], ['Dark brown', [50, 33, 24]], ['Brown', [88, 58, 38]], ['Chestnut', [116, 64, 40]], ['Auburn', [138, 56, 32]], ['Blond', [190, 154, 98]], ['Grey', [146, 144, 142]], ['White', [224, 222, 218]]];
export const LIPS = [['Natural', null], ['Rose', [172, 84, 84]], ['Red', [158, 40, 44]], ['Plum', [112, 52, 70]]];
export const CLOTHS = [['Undyed', [212, 204, 184]], ['Indigo', [48, 66, 116]], ['Deep indigo', [30, 38, 68]], ['Pine', [52, 92, 68]], ['Moss', [106, 112, 62]], ['Madder', [150, 58, 46]], ['Persimmon', [196, 104, 48]], ['Mustard', [190, 150, 62]], ['Plum', [96, 58, 92]], ['Grey', [112, 112, 116]], ['Charcoal', [48, 46, 50]], ['White', [232, 228, 218]]];
// the ways of wearing hair: a name, the shell that lies on the scalp (and a knot), and how the cards over it grow (GROOMS in js/hair.js)
export const STYLES = [['Shaved', []], ['Cropped', ['crop'], 'crop'], ['Short', ['short'], 'short'], ['Topknot', ['sleek', 'knot'], 'topknot'], ['Tail', ['sleek'], 'tail'], ['Long', ['full'], 'long']];
export const FACES = ['Rugged', 'Smooth'], HATS = ['Bare', 'Straw hat'], SANDALS = ['None', 'Straw sandals'];
export const TOPS = [['Under-shirt', []], ['Jacket', ['jacket']]], BOTTOMS = [['Under-trousers', []], ['Wide trousers', ['hakama_top', 'hakama_L', 'hakama_R']]], SOCKS = ['Bare feet', 'White socks', 'Dyed socks'];
// the sliders. m: shapes of cast/kitshapes.js and how far each goes at 1;  b: bones, and what each of their three measures is multiplied by at 1 (x, y, z in the T-pose: an arm lies along x, a leg along y)
const U = (k) => [k, k, k];
export const SLIDERS = [
  ['height', 'Height', 'body', {}], ['weight', 'Weight', 'body', { m: { m0: 1.5 } }], ['figure', 'Figure', 'body', { m: { m1: 1.7 } }], ['belly', 'Belly', 'body', { m: { m2: 1.9 } }],
  ['shoulders', 'Shoulders', 'body', { b: [[[BONE.Spine], [0.07, 0, 0]], [both('Shoulder'), [0.16, 0, 0]]] }], ['chest', 'Chest', 'body', { b: [[[BONE.Spine, BONE.Spine01], [0.03, 0, 0.10]]] }], ['waist', 'Waist', 'body', { b: [[[BONE.Spine02, BONE.Spine01], [0.08, 0, 0.08]]] }], ['hips', 'Hips', 'body', { b: [[[BONE.Hips], [0.09, 0, 0.06]]] }],
  ['torso', 'Torso length', 'body', { b: [[[BONE.Spine02, BONE.Spine01, BONE.Spine], [0, 0.08, 0]]] }], ['legs', 'Leg length', 'body', { b: [[both('UpLeg', 'Leg'), [0, 0.09, 0]]] }], ['arms', 'Arm length', 'body', { b: [[both('Arm', 'ForeArm'), [0.09, 0, 0]]] }], ['neck', 'Neck', 'body', { b: [[[BONE.neck], [0, 0.22, 0]]] }],
  ['armg', 'Arms', 'body', { b: [[both('Arm', 'ForeArm'), [0, 0.13, 0.13]]] }], ['legg', 'Legs', 'body', { b: [[both('UpLeg', 'Leg'), [0.12, 0, 0.12]]] }], ['hands', 'Hands', 'body', { b: [[both('Hand', 'Fingers', 'Tips'), U(0.10)]] }], ['feet', 'Feet', 'body', { b: [[both('Foot', 'ToeBase'), U(0.10)]] }],
  ['head', 'Head size', 'face', { b: [[[BONE.Head], U(0.06)]] }], ['strong', 'Soft or strong', 'face', { m: { m21: 2.2 } }], ['long', 'Round or long', 'face', { m: { m22: 2.2 } }], ['flat', 'Deep or flat', 'face', { m: { m24: 2.2 } }], ['jowl', 'Lean or full', 'face', { m: { m25: 2.2, m20: 0.25 } }], ['skull', 'Skull', 'face', { m: { m23: 2.2 } }],
  ['jaw', 'Jaw', 'face', { m: { jaw_wide: 1 } }], ['chin', 'Chin length', 'face', { m: { chin_long: 1 } }], ['chino', 'Chin forward', 'face', { m: { chin_out: 1 } }], ['chinw', 'Chin width', 'face', { m: { chin_wide: 1 } }], ['cheekb', 'Cheekbones', 'face', { m: { cheekbone: 1 } }], ['cheek', 'Cheeks', 'face', { m: { cheek_full: 1 } }],
  ['nose', 'Nose', 'face', { m: { nose_out: 1 } }], ['nosew', 'Nose width', 'face', { m: { nose_wide: 1 } }], ['bridge', 'Nose bridge', 'face', { m: { nose_bridge: 1 } }], ['nosel', 'Nose length', 'face', { m: { nose_long: 1 } }], ['noseu', 'Nose tip', 'face', { m: { nose_up: 1 } }],
  ['lips', 'Lips', 'face', { m: { lips_full: 1 } }], ['mouth', 'Mouth width', 'face', { m: { mouth_wide: 1 } }], ['mouthu', 'Mouth height', 'face', { m: { mouth_up: 1 } }],
  ['eyes', 'Eye size', 'face', { m: { eye_size: 1 } }], ['eyea', 'Eyes apart', 'face', { m: { eye_apart: 1 } }], ['eyet', 'Eye tilt', 'face', { m: { eye_tilt: 1 } }], ['eyed', 'Eye depth', 'face', { m: { eye_deep: 1 } }], ['brow', 'Brow height', 'face', { m: { brow_up: 1 } }], ['browo', 'Brow ridge', 'face', { m: { brow_out: 1 } }], ['fore', 'Forehead', 'face', { m: { forehead: 1 } }],
  ['ears', 'Ears', 'face', { m: { ear_size: 1 } }], ['earo', 'Ears out', 'face', { m: { ear_out: 1 } }], ['wide', 'Head width', 'face', { m: { head_wide: 1 } }],
  ...HAIR_SLIDERS.map(([k, label]) => [k, label, 'hair', {}])];      // (the hair's own: they move no point of the body; js/hair.js reads them)
const HAIRY = new Set(HAIR_SLIDERS.map(s => s[0]));
const HIDDEN = ['m3', 'm4', 'm26', 'm27', 'm28', 'm29', 'm30', 'm31', 'm40'];      // shape components with no slider of their own: "Surprise me" still draws from them, which is what makes two faces differ as real ones do
export const freshLook = () => ({ s: { weight: -0.4, belly: -0.3 }, x: {}, face: 0, hat: 0, sandals: 1, tone: 3, eye: 0, lip: 0, hair: 2, hairCol: 0, brows: 1, top: 1, topCol: 1, trim: 2, sash: 5, bottom: 1, botCol: 10, socks: 0, under: 0 });

export function createKit(R, o = {}) {
  const K = { body: null, wear: null, ready: null, rev: 0, failed: false, eyeY: 1.56, joints: null }, small = !!o.small, HV = small ? 6600 : 13000, HI = small ? 20400 : 40002; let D = null, done = { shape: '', paint: '', wear: '', worn: '', hair: '' }, armour = {}, last = null;      /* (HV, HI: room for the points and corners of the cards of hair) */
  K.load = () => K.ready || (K.ready = (async () => {
    const [a, b, c] = await Promise.all([importAgain('../cast/kit.js'), importAgain('../cast/kitshapes.js'), importAgain('../cast/kitwear.js')]), BODY = a.BODY, kit = BODY.kit;
    const [raw, more, sdat, wdat, skin, mask, sheet, scalp] = await Promise.all([gunzip(BODY.mesh), gunzip(a.MORE), gunzip(b.SHAPES.data), gunzip(c.WEAR.data), picture(BODY.skin), picture(a.MASK), picture(c.SHEETS.jacket), picture(a.SCALP)]);
    const nP = BODY.v, nV = kit.nv, cut = nP * 32; if (raw.length !== cut + BODY.i.reduce((x, y) => x + y, 0) * 2) throw new Error('the kit body is not the expected size');
    const points = raw.slice(0, cut), i16 = new Int16Array(points.buffer), pv = new Uint16Array(more.slice(0, nP * 2).buffer), sole = new Uint16Array(more.slice(nP * 2, nP * 2 + kit.sole * 2).buffer), lists = []; let at = cut; for (const n of BODY.i) { lists.push(new Uint16Array(raw.slice(at, at + n * 2).buffer)); at += n * 2; }
    const P0 = new Float32Array(nV * 3), C0 = new Float32Array(nP * 3), VJ = new Uint8Array(nV * 4), VW = new Float32Array(nV * 4); for (let i = 0; i < nP; i++) { const v = pv[i]; for (let k = 0; k < 3; k++) { P0[v * 3 + k] = i16[i * 16 + k] / S16; C0[i * 3 + k] = i16[i * 16 + 12 + k] / S16; } for (let k = 0; k < 4; k++) { VJ[v * 4 + k] = points[i * 32 + 16 + k]; VW[v * 4 + k] = points[i * 32 + 20 + k] / 255; } }
    const F = new Uint16Array(lists[0].length); for (let i = 0; i < F.length; i++) F[i] = pv[lists[0][i]];
    const shapes = new Map(); { let q = 0; for (const t of b.SHAPES.list) { const ix = new Uint16Array(sdat.slice(q, q + t.n * 2).buffer); q += t.n * 2; const d = new Int8Array(sdat.slice(q, q + t.n * 3).buffer); q += t.n * 3; shapes.set(t.id, { ix, d, n: t.n, s: t.s }); } }
    // what is worn: all of it in one mesh, of which the pieces now on are drawn
    const pieces = [], WP = c.WEAR.pieces, total = WP.reduce((x, p) => x + p.v, 0), wpts = new Uint8Array((total + HV) * 32); { let q = 0, base = 0; for (const p of WP) {
      const rec = wdat.slice(q, q + p.v * 32); q += p.v * 32; const bind = new DataView(wdat.buffer, wdat.byteOffset + q, p.v * 14); q += p.v * 14; const idx = new Uint16Array(wdat.slice(q, q + p.i * 2).buffer); q += p.i * 2; const cover = new Uint16Array(wdat.slice(q, q + p.cover * 2).buffer); q += p.cover * 2;
      const u = new Uint16Array(rec.buffer), [ox, oy, wide, kh] = p.box, kw = p.kind === 'hair' ? wide / 2 : wide /* (Arcadia's mend: the shell is painted on the left half of its box, and the cards' strands on the right. Read across all of it, the back of every head was cut away between them) */, hv = new Float32Array(p.v); for (let i = 0; i < p.v; i++) { hv[i] = u[i * 16 + 7] / 65535; if (p.kind === 'hair') rec[i * 32 + 11] = 1; }      /* (a shell of hair: how far inside the hairline each of its points lies, which the cards are rooted by; and the mark by which the shader knows hair) */ for (let i = 0; i < p.v; i++) { u[i * 16 + 6] = ((0.006 + u[i * 16 + 6] / 65535 * 0.988) * kw + ox) * 65535; u[i * 16 + 7] = ((0.006 + u[i * 16 + 7] / 65535 * 0.988) * kh + oy) * 65535; }      /* (each piece has its box on the one sheet they share) */ wpts.set(rec, base * 32);
      const r16 = new Int16Array(rec.buffer), rest = new Float32Array(p.v * 3), nrm = new Int8Array(p.v * 3); for (let i = 0; i < p.v; i++) for (let k2 = 0; k2 < 3; k2++) { rest[i * 3 + k2] = r16[i * 16 + k2] / S16; nrm[i * 3 + k2] = rec[i * 32 + 8 + k2] << 24 >> 24; }
      pieces.push({ ...p, base, bind, idx, cover, rest, nrm, hv }); base += p.v; } }
    const W = small ? 1024 : 2048, cv = document.createElement('canvas'); cv.width = cv.height = W; cv.getContext('2d', { willReadFrequently: true }).drawImage(skin, 0, 0, W, W);      /* (said at its first use, or it does not count: this sheet is read back at every repaint) */
    const body = R.skinned(points, raw.slice(cut), BODY.i[0], 32, cv); { let q = 0; body.lods = BODY.i.map(n => { const r = [q, n]; q += n; return r; }); } body.painted = BODY.painted; body.heavy = 1; body.parts = null; body.joints = Float32Array.from(BODY.joints); body.grip = BODY.grip.map(g => g.slice()); body.tall = BODY.tall; body.rig = null; body.kit = true;
    const wcv = document.createElement('canvas'); wcv.width = wcv.height = 1024; const allIdx = new Uint16Array(WP.reduce((x, p) => x + p.i, 0) + HI), wear = R.skinned(wpts, new Uint8Array(allIdx.buffer), 0, 32, wcv); wear.count = 0;
    D = { kit, nP, nV, pv, sole, lists, P0, C0, VJ, VW, F, shapes, pieces, points, wpts, skin, mask, sheet, scalp, cv, wcv, W, J0: Float32Array.from(BODY.joints), P: new Float32Array(nV * 3), N: new Float32Array(nV * 3), C: new Float32Array(nP * 3), S: new Float32Array(26 * 3), J: new Float32Array(26 * 3), lift: 0, allIdx, ib: new Uint16Array(BODY.i.reduce((x, y) => x + y, 0) + 1), hair: { base: total, nv: 0, ni: 0, cast: 0, cards: 0, idx: null, sc: null, roots: new Map() } };
    K.body = body; K.wear = wear; K.joints = body.joints; return body;
  })().catch(e => { K.failed = true; console.warn('the character kit could not be read; the old wayfarer stands in:', e?.message || e); return null; }));

  // ---------------------------------------------------------------- shape
  function shape(L) {
    const { nV, nP, pv, P0, P, N, C, C0, VJ, VW, F, S, J, J0, shapes, sole } = D, par = D.kit.parent, co = new Map(), add = (id, v) => { if (v) co.set(id, (co.get(id) || 0) + v); }; S.fill(1);
    for (const [key, , , def] of SLIDERS) { const v = clamp(+L.s[key] || 0, -1, 1); if (!v) continue; if (def.m) for (const id in def.m) add(id, def.m[id] * v); if (def.b) for (const [bones, k] of def.b) for (const b of bones) for (let c = 0; c < 3; c++) S[b * 3 + c] *= 1 + k[c] * v; }
    for (const id of HIDDEN) add(id, clamp(+L.x[id] || 0, -2.5, 2.5)); P.set(P0);
    for (const [id, a] of co) { const t = shapes.get(id); if (!t) continue; const { ix, d, n } = t, k = t.s * a; for (let q = 0; q < n; q++) { const v = ix[q] * 3, e = q * 3; P[v] += d[e] * k; P[v + 1] += d[e + 1] * k; P[v + 2] += d[e + 2] * k; } }
    // bones made longer, broader, thicker: each joint goes where its parent's measure puts it, and a point goes with the joints it hangs on
    J.set(J0.subarray(0, 3), 0); for (let b = 1; b < 26; b++) { const p = par[b]; for (let c = 0; c < 3; c++) J[b * 3 + c] = J[p * 3 + c] + S[p * 3 + c] * (J0[b * 3 + c] - J0[p * 3 + c]); }
    const bend = (src, o3, wj, wo, out, oo) => { let x = 0, y = 0, z = 0; const px = src[o3], py = src[o3 + 1], pz = src[o3 + 2]; for (let k = 0; k < 4; k++) { const w = VW[wo + k]; if (!w) continue; const b = wj[wo + k] * 3; x += w * (J[b] + S[b] * (px - J0[b])); y += w * (J[b + 1] + S[b + 1] * (py - J0[b + 1])); z += w * (J[b + 2] + S[b + 2] * (pz - J0[b + 2])); } out[oo] = x; out[oo + 1] = y; out[oo + 2] = z; };
    for (let v = 0; v < nV; v++) bend(P, v * 3, VJ, v * 4, P, v * 3);
    let low = 1e9; for (let i = 0; i < sole.length; i++) low = Math.min(low, P[sole[i] * 3 + 1]); const lift = D.lift = 0.0005 - low; for (let v = 0; v < nV; v++) P[v * 3 + 1] += lift; for (let b = 0; b < 26; b++) J[b * 3 + 1] += lift;
    N.fill(0); for (let f = 0; f < F.length; f += 3) { const a = F[f] * 3, b = F[f + 1] * 3, c = F[f + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
    for (let v = 0; v < nV; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
    const i16 = new Int16Array(D.points.buffer), i8 = new Int8Array(D.points.buffer); for (let i = 0; i < nP; i++) { const v = pv[i] * 3, h = i * 16, b8 = i * 32; bend(C0, i * 3, VJ, pv[i] * 4, C, i * 3); C[i * 3 + 1] += lift; for (let k = 0; k < 3; k++) { i16[h + k] = clamp(P[v + k] * S16, -32767, 32767); i8[b8 + 8 + k] = N[v + k] * 127; i16[h + 12 + k] = clamp(C[i * 3 + k] * S16, -32767, 32767); } }
    R.device.queue.writeBuffer(K.body.buf, 0, D.points); K.body.joints.set(J); K.body.grip[0] = [J[72] + 0.012, J[73] - 0.030, J[74]]; K.body.grip[1] = [J[66] - 0.012, J[67] - 0.030, J[68]]; K.eyeY = D.kit.marks.EYE[1] + (J[BONE.Head * 3 + 1] - J0[BONE.Head * 3 + 1]);
    // and what is worn goes with the skin it is tied to
    const w16 = new Int16Array(D.wpts.buffer), w8 = new Int8Array(D.wpts.buffer), at = (i, k) => P[pv[i] * 3 + k], q = [0, 0, 0], n = [0, 0, 0];
    for (const p of D.pieces) {
      let eye = null; if (p.kind === 'eye') { let cx = 0, cy = 0, cz = 0, ox = 0, oy = 0, oz = 0; const m = p.rim.length; for (const i of p.rim) { cx += at(i, 0); cy += at(i, 1); cz += at(i, 2); ox += P0[pv[i] * 3]; oy += P0[pv[i] * 3 + 1]; oz += P0[pv[i] * 3 + 2]; } cx /= m; cy /= m; cz /= m; ox /= m; oy /= m; oz /= m; let r1 = 0, r0 = 0; for (const i of p.rim) { r1 += Math.hypot(at(i, 0) - cx, at(i, 1) - cy, at(i, 2) - cz); r0 += Math.hypot(P0[pv[i] * 3] - ox, P0[pv[i] * 3 + 1] - oy, P0[pv[i] * 3 + 2] - oz); } eye = { k: r1 / r0, c: [cx, cy, cz], o: [ox, oy, oz] }; }
      for (let i = 0; i < p.v; i++) { const g = (p.base + i), h = g * 16, b8 = g * 32, bo = i * 14, a = p.bind.getUint16(bo, true), b = p.bind.getUint16(bo + 2, true), t = p.bind.getUint8(bo + 4) / 255, own = p.bind.getUint8(bo + 5), off = p.bind.getInt16(bo + 6, true) / 20000;
        if (eye) { for (let k = 0; k < 3; k++) q[k] = eye.c[k] + eye.k * (p.rest[i * 3 + k] - eye.o[k]); }
        else { for (let k = 0; k < 3; k++) { q[k] = at(a, k) * (1 - t) + at(b, k) * t + p.bind.getInt16(bo + 8 + k * 2, true) / 20000; n[k] = N[pv[a] * 3 + k] * (1 - t) + N[pv[b] * 3 + k] * t; } const l = Math.hypot(n[0], n[1], n[2]) || 1; for (let k = 0; k < 3; k++) { n[k] /= l; q[k] += n[k] * off; } }
        for (let k = 0; k < 3; k++) { w16[h + k] = clamp(q[k] * S16, -32767, 32767); if (!own && !eye) w8[b8 + 8 + k] = n[k] * 127; w16[h + 12 + k] = eye || own ? w16[h + k] : clamp((C[a * 3 + k] * (1 - t) + C[b * 3 + k] * t) * S16, -32767, 32767); } }
    }
    R.device.queue.writeBuffer(K.wear.buf, 0, D.wpts); K.rev++;
  }
  // ---------------------------------------------------------------- hair: the cards that lie over its shell, grown again for this head and this way of wearing it (js/hair.js)
  // (Arcadia's: hair from a model, L.mane, lies over the close scalp of whichever style it names, in place of that style's own cards)
  const shellOf = (L) => STYLES[L.mane ? L.mane.shell : L.hair]?.[1] || [];
  function grow(L) {
    if (L.mane && !armour.head) { maned(L); return; }
    const H = D.hair, st = STYLES[L.hair], G = st && st[2] && !armour.head ? GROOMS[st[2]] : null, p = G && D.pieces.find(q => q.id === st[1][0]); H.nv = H.ni = H.cast = H.cards = 0; if (!p) return;
    const n = p.v, w16 = new Int16Array(D.wpts.buffer), w8 = new Int8Array(D.wpts.buffer), sc = H.sc && H.sc.n === n ? H.sc : (H.sc = { n, P: new Float32Array(n * 3), N: new Float32Array(n * 3), C: new Float32Array(n * 3) });
    for (let i = 0; i < n; i++) { const h = (p.base + i) * 16, b = (p.base + i) * 32; for (let k = 0; k < 3; k++) { sc.P[i * 3 + k] = w16[h + k] / S16; sc.N[i * 3 + k] = w8[b + 8 + k] / 127; sc.C[i * 3 + k] = w16[h + 12 + k] / S16; } } sc.V = p.hv; sc.F = p.idx;
    const cards = Math.round((small ? 340 : 560) * (G.share || 1)), rk = p.id + cards; let roots = H.roots.get(rk); if (!roots) H.roots.set(rk, roots = sow(sc, cards, 7));      // (the roots are sown once: they are places on the shell's triangles, and hold whatever shape the head is given)
    const hat = hatOf(L);
    const g = groom(sc, G, roots, { J: D.J, s: L.s, fine: !small, hat, maxV: HV, maxI: HI - 2, base: H.base, seed: 11 + L.hair, box: [0.25, 0.5, 0.25, 0.5], strands: !!o.strands });
    if (o.strands) grown(g);
    D.wpts.set(g.rec, H.base * 32); if (g.nv) R.device.queue.writeBuffer(K.wear.buf, H.base * 32, D.wpts, H.base * 32, g.nv * 32); H.idx = g.idx; H.nv = g.nv; H.ni = g.ni; H.cast = g.cast; H.cards = g.cards;
  }
  function hatOf(L) {
    const w16 = new Int16Array(D.wpts.buffer); let hat = null; if (L.hat === 1) { const k = D.pieces.find(q => q.id === 'kasa'); let ax = 0, ay = -9, az = 0, lo = 9, r = 0; for (let i = 0; i < k.v; i++) { const h = (k.base + i) * 16, y = w16[h + 1] / S16; if (y > ay) { ay = y; ax = w16[h] / S16; az = w16[h + 2] / S16; } if (y < lo) lo = y; } for (let i = 0; i < k.v; i++) { const h = (k.base + i) * 16; r = Math.max(r, Math.hypot(w16[h] / S16 - ax, w16[h + 2] / S16 - az)); } hat = { y: ay, drop: ay - lo, r, z: az }; }      /* (the straw hat as it now sits: a cone the hair must stay under) */
    return hat;
  }
  function maned(L) {
    const H = D.hair, kd = D.kit; if (!D.skull) { const head = [], J = BONE.Head; for (let v = 0; v < D.nV; v++) { let w = 0; for (let k = 0; k < 4; k++) if (D.VJ[v * 4 + k] === J) w += D.VW[v * 4 + k]; if (w > 0.5) head.push(v); } const c = kd.marks.CHIN; let chin = head[0], best = 9; for (const v of head) { const d = Math.hypot(D.P0[v * 3] - c[0], D.P0[v * 3 + 1] - c[1], D.P0[v * 3 + 2] - c[2]); if (d < best) { best = d; chin = v; } } D.skull = { head, chin }; }
    const w16 = new Int16Array(D.wpts.buffer), on = D.pieces.filter(q => q.kind === 'hair' && shellOf(L).includes(q.id)), shell = new Float32Array(on.reduce((n, q) => n + q.v + q.idx.length / 3 * 4, 0) * 3); { let n = 0; for (const q of on) { const at = (i, k) => w16[(q.base + i) * 16 + k] / S16; for (let i = 0; i < q.v; i++) for (let k = 0; k < 3; k++) shell[n++] = at(i, k); for (let i = 0; i < q.idx.length; i += 3) for (const [a, b, c] of [[2, 2, 2], [3, 3, 0], [0, 3, 3], [3, 0, 3]]) for (let k = 0; k < 3; k++) shell[n++] = (at(q.idx[i], k) * a + at(q.idx[i + 1], k) * b + at(q.idx[i + 2], k) * c) / 6; } }      /* (its points, and four places on each of its triangles) */
    const g = layMane(L.mane, { P: D.P, shell, head: D.skull.head, chin: D.skull.chin, J: D.J, s: L.s, fine: !small, hat: hatOf(L), maxV: HV, maxI: HI - 2, base: H.base, box: [0.25, 0.5, 0.25, 0.5] });
    D.wpts.set(g.rec, H.base * 32); if (g.nv) R.device.queue.writeBuffer(K.wear.buf, H.base * 32, D.wpts, H.base * 32, g.nv * 32); H.idx = g.idx; H.nv = g.nv; H.ni = g.ni; H.cast = g.cast; H.cards = g.cards;
  }
  // strands, on a computer: a mesh of their own, drawn when the eye is near in place of the cards above the lowest (js/gfx.js)
  const SV = 250000, SI = SV * 3;
  function grown(g) {
    if (!D.strands) { const pts = new Uint8Array(SV * 32), idx = new Uint32Array(SI), c = document.createElement('canvas'); c.width = c.height = 16; const mesh = R.skinned(pts, new Uint8Array(idx.buffer), 0, 32, c); mesh.paint = K.wear.paint; mesh.smp = K.wear.smp; mesh.format = 'uint32'; mesh.strands = true; D.strands = { pts, idx, mesh }; }
    const S = D.strands, n = strands(g, { box: [0.25, 0.5, 0.25, 0.5], seed: 23 }, S.pts, S.idx); if (n.nv) R.device.queue.writeBuffer(S.mesh.buf, 0, S.pts, 0, n.nv * 32); if (n.ni) R.device.queue.writeBuffer(S.mesh.ib, 0, S.idx, 0, n.ni); S.mesh.count = n.ni; S.n = n;
  }
  // ---------------------------------------------------------------- which pieces are on, and what of the skin they hide
  const onNow = (L) => { const hat = L.hat === 1 && !armour.head, ids = ['eye0', 'eye1', ...(armour.head ? [] : shellOf(L).filter(id => !(hat && id === 'knot'))), ...(hat ? ['kasa'] : []), ...(TOPS[L.top]?.[1] || []), ...(armour.legs ? [] : BOTTOMS[L.bottom]?.[1] || []), ...(L.sandals ? ['sole_L', 'sole_R'] : [])]; return ids; };      /* (a helmet takes the place of hair and hat; a knot of hair would stand through a straw hat) */
  function worn(L) {
    const ids = onNow(L), tucked = ids.includes('hakama_top'), hid = new Uint8Array(D.nP); let n = 0; for (const p of D.pieces) { if (!ids.includes(p.id)) continue; const m = p.tuck && tucked ? p.tuck : p.i; for (let i = 0; i < m; i++) D.allIdx[n++] = p.idx[i] + p.base; for (const c of p.cover) hid[c] |= p.coarse ? 2 : 1; }
    const H = D.hair; K.wear.cast = n + H.cast; K.wear.thin = D.strands?.mesh.count ? n + H.cast : 0; if (H.ni) { D.allIdx.set(H.idx, n); n += H.ni; }      /* (after the pieces, the cards of hair; of them the first, close-packed ones throw the hair's shadow, with everything before them) */
    R.device.queue.writeBuffer(K.wear.ib, 0, D.allIdx, 0, n + (n & 1)); K.wear.count = n;
    let q = 0; K.body.lods = D.lists.map((list, lod) => { const at = q, bit = lod ? 3 : 1; for (let i = 0; i < list.length; i += 3) { const a = list[i], b = list[i + 1], c = list[i + 2]; if (hid[a] & hid[b] & hid[c] & bit) continue; D.ib[q++] = a; D.ib[q++] = b; D.ib[q++] = c; } return [at, q - at]; }); R.device.queue.writeBuffer(K.body.ib, 0, D.ib, 0, q + (q & 1)); K.body.count = K.body.lods[0][1];
  }
  // ---------------------------------------------------------------- paint
  const rgb = (c, k = 1) => `rgb(${c.map(v => clamp(Math.round(v * k), 0, 255)).join(',')})`;
  function paintSkin(L) {
    const W = D.W, x = D.cv.getContext('2d', { willReadFrequently: true }), f2 = L.face === 1 ? D.face2 : null; x.globalCompositeOperation = 'copy'; x.drawImage(D.skin, 0, 0, W, W); x.globalCompositeOperation = 'source-over'; if (f2) x.drawImage(f2.skin, 0, 0, W * f2.box[0], W * f2.box[1]);      /* (the second face lies over the first: head and neck only) */
    const im = x.getImageData(0, 0, W, W), d = im.data; const mc = document.createElement('canvas'); mc.width = mc.height = W; const mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(D.mask, 0, 0, W, W); if (f2) { mx.clearRect(0, 0, W * f2.box[0], W * f2.box[1]); mx.drawImage(f2.mask, 0, 0, W * f2.box[0], W * f2.box[1]); } const m = mx.getImageData(0, 0, W, W).data; mx.globalCompositeOperation = 'copy'; mx.drawImage(D.scalp, 0, 0, W, W); const sc = mx.getImageData(0, 0, W, W).data, grown = L.hair || L.mane ? 0.86 : 0.26;
    const mean = D.kit.mean, tone = TONES[L.tone]?.[1] || TONES[3][1], mul = tone.map((v, i) => v / mean[i]), hair = HAIRS[L.hairCol]?.[1] || HAIRS[0][1], lip = LIPS[L.lip]?.[1], under = CLOTHS[L.under]?.[1] || CLOTHS[0][1], cords = L.sandals ? 1 : 0, sock = L.socks === 1 ? [226, 222, 212] : L.socks === 2 ? CLOTHS[L.botCol]?.[1] || CLOTHS[1][1] : null, brows = clamp(+L.brows || 0, 0, 2), half = W / 2, headY = W * 0.5;
    const knee = (v) => (v < 200 ? v : 200 + (v - 200) * 55 / (v - 200 + 55));
    for (let p = 0, i = 0; i < d.length; p++, i += 4) {
      const cl = m[i] / 255, br = m[i + 1] / 255, bl = m[i + 2] / 255; let r = d[i], g = d[i + 1], b = d[i + 2], a = 158;
      if (cl < 1) { r = knee(r * mul[0]); g = knee(g * mul[1]); b = knee(b * mul[2]); }
      if (bl > 0.02) { const px = p % W, py = (p / W) | 0; if (px < half && py < headY) { if (lip) { const k = bl * 0.62, lum = (r + g + b) / 3 / 140; r += (lip[0] * lum - r) * k; g += (lip[1] * lum - g) * k; b += (lip[2] * lum - b) * k; } a -= 46 * bl; } else if (px >= half && py < headY) a -= 54 * bl; else if (sock) { const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 150; r += (sock[0] * lum - r) * bl; g += (sock[1] * lum - g) * bl; b += (sock[2] * lum - b) * bl; a += (255 - a) * bl; } }
      if (br > 0.02 && cl < 0.5) { const k = clamp(br * brows, 0, 1); r += (hair[0] - r) * k; g += (hair[1] - g) * k; b += (hair[2] - b) * k; }
      if (sc[i] > 5 && cl < 0.5) { const k = sc[i] / 255 * grown; r += (hair[0] * 0.85 - r) * k; g += (hair[1] * 0.85 - g) * k; b += (hair[2] * 0.85 - b) * k; }      /* (where hair grows: its colour on the skin, strongly under a head of hair, faintly on a shaved one) */
      if (cords && sc[i + 1] > 8) { const k = sc[i + 1] / 255, tw = 0.82 + 0.3 * (((p % W) * 3 + ((p / W) | 0) * 5) % 7) / 7; r += (176 * tw - r) * k; g += (146 * tw - g) * k; b += (88 * tw - b) * k; a += (235 - a) * k; }      /* (a sandal's straw cords) */
      if (cl > 0) { const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 200; r += (under[0] * lum - r) * cl; g += (under[1] * lum - g) * cl; b += (under[2] * lum - b) * cl; a += (255 - a) * cl; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
    }
    x.putImageData(im, 0, 0); K.body.repaint(D.cv);
  }
  function eyePaint(x, ox, oy, n, c) {                                // an eye, by rule: the white and its veins, the iris with its fibres and its ring, the pupil, a catch of light
    const cx = ox + n / 2, cy = oy + n / 2, ri = n * 0.5 * Math.asin(0.0052 / 0.0156) / 1.10, rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(91);
    let g = x.createRadialGradient(cx, cy, n * 0.1, cx, cy, n * 0.5); g.addColorStop(0, 'rgb(238,233,226)'); g.addColorStop(0.55, 'rgb(226,214,204)'); g.addColorStop(1, 'rgb(170,140,132)'); x.fillStyle = g; x.fillRect(ox, oy, n, n);
    x.lineWidth = n / 300; for (let k = 0; k < 22; k++) { let a = rnd() * TAU, r = n * 0.5; x.strokeStyle = `rgba(168,70,64,${0.10 + 0.22 * rnd()})`; x.beginPath(); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); const end = n * (0.19 + 0.12 * rnd()); while (r > end) { r -= n * 0.02; a += (rnd() - 0.5) * 0.22; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.stroke(); }
    g = x.createRadialGradient(cx, cy, ri * 0.3, cx, cy, ri * 1.04); g.addColorStop(0, rgb(c, 1.25)); g.addColorStop(0.42, rgb([c[0] * 1.18 + 14, c[1] * 1.1 + 8, c[2]])); g.addColorStop(0.8, rgb(c, 0.82)); g.addColorStop(0.96, rgb(c, 0.34)); g.addColorStop(1, 'rgba(60,44,40,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, ri * 1.04, 0, TAU); x.fill();
    for (let k = 0; k < 150; k++) { const a = rnd() * TAU, r0 = ri * (0.34 + 0.1 * rnd()), r1 = ri * (0.62 + 0.34 * rnd()), lit = rnd() < 0.5; x.strokeStyle = lit ? `rgba(255,236,200,${0.05 + 0.13 * rnd()})` : `rgba(10,6,4,${0.06 + 0.16 * rnd()})`; x.lineWidth = n / 260 * (0.5 + rnd()); x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a + (rnd() - 0.5) * 0.08) * r1, cy + Math.sin(a + (rnd() - 0.5) * 0.08) * r1); x.stroke(); }
    x.fillStyle = 'rgb(6,5,5)'; x.beginPath(); x.arc(cx, cy, ri * 0.36, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(cx - n * 0.030, cy - n * 0.034, n * 0.013, n * 0.010, -0.5, 0, TAU); x.fill();
  }
  function paintWear(L) {
    const x = D.wcv.getContext('2d', { willReadFrequently: true }), rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(57); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#777'; x.fillRect(0, 0, 1024, 1024);
    // the jacket, on the body's own sheet: cloth, its bands, the sash
    { const top = CLOTHS[L.topCol]?.[1] || CLOTHS[1][1], trim = CLOTHS[L.trim]?.[1] || CLOTHS[2][1], sash = CLOTHS[L.sash]?.[1] || CLOTHS[5][1]; x.drawImage(D.sheet, 0, 0, 512, 512); x.drawImage(D.sheet, 512 * 0.006, 512 * 0.006, 512 * 0.988, 512 * 0.988);      /* (drawn where the pieces' own places on the sheet put it, a little in from the box's edge, over one that fills the box so that no edge is left bare) */ const im = x.getImageData(0, 0, 512, 512), d = im.data; for (let i = 0; i < d.length; i += 4) { const sh = d[i] / 255 / 0.78, bd = d[i + 1] / 255, sa = d[i + 2] / 255; let r = top[0] * sh, g = top[1] * sh, b = top[2] * sh; r += (trim[0] - r) * bd; g += (trim[1] - g) * bd; b += (trim[2] - b) * bd; r += (sash[0] - r) * sa; g += (sash[1] - g) * sa; b += (sash[2] - b) * sa; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } x.putImageData(im, 0, 0); }
    // wide trousers: the band at the waist, then pleats that fall from it
    { const c = CLOTHS[L.botCol]?.[1] || CLOTHS[10][1]; x.fillStyle = rgb(c); x.fillRect(512, 0, 512, 512); x.fillStyle = rgb(c, 0.86); x.fillRect(512, 0, 512, 26); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(512, 26, 512, 2); for (let i = 0; i < 14; i++) { const px = 512 + (i + 0.5) * 512 / 14; const g = x.createLinearGradient(px - 9, 0, px + 9, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,.26)'); g.addColorStop(0.55, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - 9, 30, 18, 482); } for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 * rnd()})`; x.fillRect(512 + rnd() * 512, rnd() * 512, 1, 6 + rnd() * 30); } }
    // hair. On the left of its box the shell's paint: darker than the cards that lie over it, strands running from the crown down
    { const c = HAIRS[L.hairCol]?.[1] || HAIRS[0][1], lit = (k) => [0, 1, 2].map(i => Math.round(Math.min(255, c[i] * k + (k > 1 ? (k - 1) * 26 : 0)))).join(',');
      x.fillStyle = rgb(c, 0.70); x.fillRect(0, 512, 256, 512); { const g = x.createLinearGradient(0, 512, 0, 1024); g.addColorStop(0, 'rgba(0,0,0,.20)'); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = g; x.fillRect(0, 512, 256, 512); }
      for (let i = 0; i < 1300; i++) { const px = rnd() * 256, y0 = 512 + rnd() * 470, len = 30 + rnd() * 160; x.strokeStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.10 + 0.25 * rnd()})` : `rgba(${lit(1.4)},${0.05 + 0.15 * rnd()})`; x.lineWidth = 0.6 + rnd() * 1.3; x.beginPath(); x.moveTo(px, y0); x.bezierCurveTo(px + (rnd() - 0.5) * 5, y0 + len * 0.3, px + (rnd() - 0.5) * 7, y0 + len * 0.7, px + (rnd() - 0.5) * 8, y0 + len); x.stroke(); }
      // on the right the cards' paint (js/hair.js): four columns of strands, the root at the top, from close-packed to a few loose ones. Between the strands nothing is painted, and there nothing is drawn
      x.clearRect(256, 512, 256, 512); x.lineCap = 'round'; x.lineJoin = 'round';
      for (let k = 0; k < 4; k++) {
        const X = 256 + k * 64, n = [15, 11, 7, 3][k], wide = [6.4, 5.0, 3.6, 2.4][k]; x.save(); x.beginPath(); x.rect(X + 2, 512, 60, 512); x.clip();
        if (k === 0) { x.fillStyle = rgb(c, 0.80); x.beginPath(); x.moveTo(X + 5, 512); for (let i = 0; i <= 12; i++) x.lineTo(X + 5 + i * 54 / 12, 512 + 512 * (0.48 + 0.40 * rnd())); x.lineTo(X + 59, 512); x.fill(); }      /* (the lowest cards are whole near the root, and fray below) */
        for (let i = 0; i < n; i++) {
          const x0 = X + 7 + (i + 0.5 + (rnd() - 0.5) * 0.7) / n * 50, len = 512 * (k === 0 ? 0.80 + 0.2 * rnd() : k === 3 ? 0.6 + 0.4 * rnd() : 0.52 + 0.48 * rnd()), lean = (rnd() - 0.5) * (k === 3 ? 22 : 12), bow = (rnd() - 0.5) * 9, sh = 0.80 + 0.5 * rnd() * rnd() + (rnd() < 0.07 ? 0.35 : 0), P = [];
          for (let q = 0; q <= 14; q++) { const t = q / 14; P.push([x0 + lean * t + bow * Math.sin(t * 3.1416), 512 + len * t]); }
          for (const [part, w, kk] of [[1, 0.34, sh * 1.06], [0.82, 0.62, sh], [0.56, 1, sh * 0.94]]) { x.strokeStyle = `rgb(${lit(kk)})`; x.lineWidth = Math.max(1.1, wide * w); x.beginPath(); x.moveTo(P[0][0], 510); const m = Math.round(14 * part); for (let q = 1; q <= m; q++) x.lineTo(P[q][0], P[q][1]); x.stroke(); }      /* (a strand tapers: drawn three times, each time shorter and broader) */
        }
        x.globalCompositeOperation = 'source-atop'; { const g = x.createLinearGradient(0, 512, 0, 1024); g.addColorStop(0, 'rgba(0,0,0,.30)'); g.addColorStop(0.22, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(255,238,214,0)'); g.addColorStop(1, 'rgba(255,238,214,.03)'); x.fillStyle = g; x.fillRect(X, 512, 64, 512); } x.globalCompositeOperation = 'source-over'; x.restore();
      } x.lineCap = 'butt'; x.lineJoin = 'miter'; }
    eyePaint(x, 512, 512, 256, EYES[L.eye]?.[1] || EYES[0][1]);
    // straw: the hat's (rings of plaited straw from its point to its brim) and the soles'
    { x.fillStyle = 'rgb(190,160,98)'; x.fillRect(512, 768, 512, 256); for (let j = 0; j < 256; j += 5) { x.fillStyle = `rgba(70,48,16,${0.16 + 0.14 * rnd()})`; x.fillRect(512, 768 + j, 512, 1.4); x.fillStyle = 'rgba(255,240,200,.10)'; x.fillRect(512, 768 + j + 2, 512, 1.5); } for (let i = 0; i < 512; i += 4) { x.fillStyle = `rgba(60,40,12,${0.10 + 0.12 * rnd()})`; x.fillRect(512 + i, 768, 1, 256); } x.fillStyle = 'rgba(50,34,12,.5)'; x.fillRect(512, 1016, 512, 8);
      x.fillStyle = 'rgb(168,138,84)'; x.fillRect(768, 512, 256, 256); for (let i = 0; i < 256; i += 3) { x.fillStyle = `rgba(60,40,12,${0.14 + 0.2 * rnd()})`; x.fillRect(768 + i, 512, 1.2, 256); } for (let j = 0; j < 256; j += 9) { x.fillStyle = 'rgba(40,26,8,.22)'; x.fillRect(768, 512 + j, 256, 1.5); } }
    // how smooth each thing is goes in the paint's alpha; but for hair it is how much of each place is covered: the shader draws that share of it and no more (js/gfx.js), which is how a shell's edge is cut into ends and a card into strands
    const ends = new Float32Array(512); { let clump = 0; for (let px = 0; px < 512; px++) { if (px % 22 === 0) clump = rnd(); ends[px] = 0.02 + 0.075 * clump + 0.075 * rnd() * ((px >> 1) % 2 ? 1 : 0.55); } }
    const im = x.getImageData(0, 512, 1024, 512), d = im.data; for (let p = 0, i = 3; i < d.length; p++, i += 4) { const px = p % 1024, py = (p / 1024) | 0;
      if (px < 256) { if (py / 512 < ends[px]) d[i - 3] = d[i - 2] = d[i - 1] = d[i] = 0; else d[i] = 255; }      /* the shell: whole, but for the ends of its strands at the hairline */
      else if (px < 512) { const a = d[i] / 255; d[i - 3] *= a; d[i - 2] *= a; d[i - 1] *= a; }      /* the cards: each colour is kept multiplied by its cover (the shader divides it out again), so that the edge of a strand has the strand's colour and is not a dark line */
      else d[i] = px < 768 && py < 256 ? 72 : 255; }
    x.putImageData(im, 0, 512); K.wear.repaint(D.wcv);
  }
  // ---------------------------------------------------------------- what the game asks of it
  /* L: a look (freshLook). Only what has changed since the last call is done again. */
  K.apply = (L, arm = {}) => {
    if (!D || !L) return false; armour = arm; last = L; if (L.face === 1 && !D.face2 && !D.face2Asked) { D.face2Asked = true; importAgain('../cast/kitface2.js').then(async (m) => { D.face2 = { skin: await picture(m.FACE), mask: await picture(m.FMASK), box: m.BOX }; done.paint = ''; if (last) K.apply(last, armour); }).catch(e => console.warn('the second face could not be read; the first stays:', e?.message || e)); }
    const sb = {}; for (const k in L.s) if (!HAIRY.has(k)) sb[k] = L.s[k]; const sk = JSON.stringify([sb, L.x]), hk = [L.hair, L.hat, maneKey(L.mane), armour.head ? 1 : 0, ...HAIR_SLIDERS.map(q => L.s[q[0]] || 0)].join(), pk = [L.tone, L.lip, L.hairCol, L.brows, L.under, L.socks, L.socks === 2 ? L.botCol : 0, L.hair || L.mane ? 1 : 0, L.sandals ? 1 : 0, L.face === 1 && D.face2 ? 1 : 0].join(), wk = [L.topCol, L.trim, L.sash, L.botCol, L.hairCol, L.eye].join(), ok = onNow(L).join() + (onNow(L).includes('hakama_top') ? 't' : '');
    if (sk !== done.shape) { done.shape = sk; shape(L); done.hair = ''; } if (hk !== done.hair) { done.hair = hk; grow(L); done.worn = ''; } if (ok !== done.worn) { done.worn = ok; worn(L); K.rev++; } if (pk !== done.paint) { done.paint = pk; paintSkin(L); } if (wk !== done.wear) { done.wear = wk; paintWear(L); } return true;
  };
  K.layers = () => (K.wear && K.wear.count ? (D.strands?.mesh.count && !armour.head ? [K.wear, D.strands.mesh] : [K.wear]) : null); K.inside = () => D;      /* (for tests) */
  // armour cut to the old wayfarer's measure (js/suits.js), carried over to this body as it now is: p is a point of a shell that hangs on joint j
  K.fit = (p, j) => { const f = D.kit.fit[j], S = D.S, J = D.J, J0 = D.J0; return [f[3] + (J[j * 3] - J0[j * 3]) + f[6] * S[j * 3] * (p[0] - f[0]), f[4] + (J[j * 3 + 1] - J0[j * 3 + 1]) + f[7] * S[j * 3 + 1] * (p[1] - f[1]), f[5] + (J[j * 3 + 2] - J0[j * 3 + 2]) + f[8] * S[j * 3 + 2] * (p[2] - f[2])]; };
  K.any = (L) => { const g = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) / 0.58; }; for (const [key, , tab] of SLIDERS) L.s[key] = +clamp(g() * (key === 'height' ? 0.4 : tab === 'face' ? 0.42 : 0.34), -1, 1).toFixed(2); for (const id of HIDDEN) L.x[id] = +clamp(g() * 0.8, -2, 2).toFixed(2); L.tone = (Math.random() * TONES.length) | 0; L.eye = (Math.random() * EYES.length) | 0; L.hair = 1 + ((Math.random() * (STYLES.length - 1)) | 0); L.hairCol = Math.random() < 0.55 ? (Math.random() * 3) | 0 : (Math.random() * HAIRS.length) | 0; L.topCol = (Math.random() * CLOTHS.length) | 0; L.botCol = (Math.random() * CLOTHS.length) | 0; L.sash = (Math.random() * CLOTHS.length) | 0; L.trim = (Math.random() * CLOTHS.length) | 0; L.face = Math.random() < 0.5 ? 0 : 1; L.hat = Math.random() < 0.2 ? 1 : 0; for (const o of [L.s, L.x]) for (const k in o) if (!o[k]) delete o[k]; return L; };
  return K;
}
