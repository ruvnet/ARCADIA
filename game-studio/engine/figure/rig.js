// The skeleton every Arcadia character stands on. It is Kawabe's rig (tools/blender/rig.py, the joints the old vertex shader posed
// from) made into real bones, so one set of clips moves Kawabe's people, anything modelled in the studio, and whatever comes later.
// Nothing here knows about a renderer: bones are names, parents and rest positions in metres; a pose is one quaternion a bone.
//
//   const rig = makeRig();                       // an adult, 1.75 m. makeRig({ height, legs, arms, shoulders, head }) for other builds
//   rig.bones[i] = { name, parent (index, -1 for the root), pos [x, y, z] (where the joint is at rest, in the figure's own space) }
//   poseFromChannels(rig, j, out)                // the 24 numbers of a frame (anim.js) -> out.quat (4 a bone), out.move (the hips' offset)
//
// The figure faces +z and stands on y = 0. 'R' is Kawabe's R: the side at +x.
export const BONE_NAMES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR',
  'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR', 'trail',
  // what hangs loose and is moved by the wind and by its owner's going (body.js): the rest of long hair, a cloak in three lengths, a sash's tails
  'trail2', 'cape1', 'cape2', 'cape3', 'sash'];
export const LOOSE = ['trail2', 'cape1', 'cape2', 'cape3', 'sash'];
export const BONE = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));
const PARENT = { root: null, hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperArmL: 'chest', upperArmR: 'chest', forearmL: 'upperArmL', forearmR: 'upperArmR',
  handL: 'forearmL', handR: 'forearmR', upperLegL: 'hips', upperLegR: 'hips', lowerLegL: 'upperLegL', lowerLegR: 'upperLegR', footL: 'lowerLegL', footR: 'lowerLegR', trail: 'head',
  trail2: 'trail', cape1: 'chest', cape2: 'cape1', cape3: 'cape2', sash: 'hips' };

// Kawabe's joints, in the units its people were modelled in; FIG brings them to metres (an adult stands 1.75 m).
export const KAWABE = { knee: 0.42, hip: 0.78, elbow: 0.96, shoulder: 1.22, neck: 1.3, hand: 0.7, legX: 0.085, shoulderX: 0.17, handX: 0.215, eyeY: 1.475, top: 1.5625 };
export const FIG = 1.12;

// p: { height (m, 1.75), legs, arms, shoulders, head (each a factor about 1) }. The joints move; the clips, being turns, still fit.
export function makeRig(p = {}) {
  const K = KAWABE, s = (p.height || 1.75) / (K.top * FIG) * FIG, legs = p.legs || 1, arms = p.arms || 1, wide = p.shoulders || 1;
  // legs longer or shorter take the trunk up or down with them; the whole is then brought back to the height asked for
  const hip = K.hip * legs, knee = K.knee * legs, lift = hip - K.hip, top = K.top + lift, k = s * (K.top / top);
  const shoulder = K.shoulder + lift, neck = K.neck + lift, armLen = (K.shoulder - K.hand) * arms, elbow = shoulder - (K.shoulder - K.elbow) * arms, hand = shoulder - armLen;
  const sx = K.shoulderX * wide, hx = sx + (K.handX - K.shoulderX) * arms, ex = sx + (hx - sx) * ((shoulder - elbow) / (shoulder - hand));
  const at = {
    root: [0, 0, 0], hips: [0, hip, 0], spine: [0, hip, 0], chest: [0, hip + (shoulder - hip) * 0.5, 0], neck: [0, neck, 0], head: [0, neck, 0],
    upperArmL: [-sx, shoulder, 0], upperArmR: [sx, shoulder, 0], forearmL: [-ex, elbow, 0], forearmR: [ex, elbow, 0], handL: [-hx, hand, 0], handR: [hx, hand, 0],
    upperLegL: [-K.legX, hip, 0], upperLegR: [K.legX, hip, 0], lowerLegL: [-K.legX, knee, 0], lowerLegR: [K.legX, knee, 0], footL: [-K.legX, 0.07, 0], footR: [K.legX, 0.07, 0],
    trail: [0, neck + 0.1, -0.1], trail2: [0, neck - 0.17, -0.13],
    cape1: [0, shoulder + 0.015, -0.085], cape2: [0, shoulder - 0.32, -0.115], cape3: [0, shoulder - 0.64, -0.13], sash: [0, hip + 0.095, -0.1],
  };
  const bones = BONE_NAMES.map((name) => ({ name, parent: PARENT[name] == null ? -1 : BONE[PARENT[name]], pos: at[name].map((v) => +(v * k).toFixed(5)) }));
  return { bones, scale: k, height: top * k, eye: (K.eyeY + lift) * k, joints: Object.fromEntries(bones.map((b) => [b.name, b.pos])), head: p.head || 1 };
}

// ---- a frame of Kawabe's 24 channels as turns of these bones ----
// The old shader turned points about joints in a fixed order; the same turns, written as quaternions on a hierarchy:
//   spine  = Rx(lean) Ry(twist a) Rz(bend)   chest = Ry(twist b)        head = Rx(nod) Rz(tilt) Ry(turn)
//   arm    = Rx(shoulder) Rz(raised)         forearm = Rx(elbow)        hand R = Rx(wrist)
//   leg    = Rx(hip) Rz(spread)              shin = Rx(knee)            hips move by (side, -drop, forward)
const CH = { hipL: 0, hipR: 1, kneeL: 2, kneeR: 3, shL: 4, shR: 5, elL: 6, elR: 7, abL: 8, abR: 9, lean: 10, twist: 11, nod: 12, turn: 13, tilt: 14, bend: 15, drop: 16, fwd: 17, spreadL: 18, spreadR: 19, wrist: 20, side: 21, spare: 22, flags: 23 };
const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const TWIST_LOW = 0.4;                                       // how much of a twist the lower back takes; the chest takes the rest

export function createPose(rig) { const n = rig.bones.length, quat = new Float32Array(n * 4); for (let i = 0; i < n; i++) quat[i * 4 + 3] = 1; return { quat, move: [0, 0, 0], flags: 0 }; }
export function poseFromChannels(rig, j, out = createPose(rig)) {
  const q = out.quat, put = (name, v) => q.set(v, BONE[name] * 4), k = rig.scale;
  put('spine', mul(mul(qx(j[CH.lean]), qy(j[CH.twist] * TWIST_LOW)), qz(j[CH.bend]))); put('chest', qy(j[CH.twist] * (1 - TWIST_LOW)));
  put('head', mul(mul(qx(j[CH.nod]), qz(j[CH.tilt])), qy(j[CH.turn])));
  put('upperArmL', mul(qx(j[CH.shL]), qz(-j[CH.abL]))); put('upperArmR', mul(qx(j[CH.shR]), qz(j[CH.abR])));
  put('forearmL', qx(j[CH.elL])); put('forearmR', qx(j[CH.elR])); put('handR', qx(j[CH.wrist]));
  put('upperLegL', mul(qx(j[CH.hipL]), qz(-j[CH.spreadL]))); put('upperLegR', mul(qx(j[CH.hipR]), qz(j[CH.spreadR])));
  put('lowerLegL', qx(j[CH.kneeL])); put('lowerLegR', qx(j[CH.kneeR]));
  out.move[0] = j[CH.side] * k; out.move[1] = -j[CH.drop] * k; out.move[2] = j[CH.fwd] * k; out.flags = j[CH.flags] | 0;
  return out;
}

// ---- which bones a vertex of one of Kawabe's people follows ----
// Their meshes tag every vertex with the part it belongs to (see people.js); knees, elbows and the waist bend over a short span.
// p: the vertex at rest, in Kawabe's units; part: its tag. Returns up to four [bone, weight] pairs that sum to one.
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function kawabeSkin(p, part) {
  const K = KAWABE, limb = Math.floor(part + 0.2), y = p[1];
  const legR = limb === 2 || limb === 6, isLeg = legR || limb === 1 || limb === 5, armR = limb === 4 || limb === 8 || limb === 9 || limb === 10 || limb === 12, armL = limb === 3 || limb === 7 || limb === 13 || limb === 15;
  const held = limb === 9 || limb === 10 || limb === 12 || limb === 13 || limb === 15;
  if (isLeg) { const up = ss(K.knee - 0.06, K.knee + 0.06, y); return [[BONE[legR ? 'upperLegR' : 'upperLegL'], up], [BONE[legR ? 'lowerLegR' : 'lowerLegL'], 1 - up]]; }
  if (held) return [[BONE[armR ? 'handR' : 'handL'], 1]];
  if (armL || armR) { const up = ss(K.elbow - 0.05, K.elbow + 0.05, y); return [[BONE[armR ? 'upperArmR' : 'upperArmL'], up], [BONE[armR ? 'forearmR' : 'forearmL'], 1 - up]]; }
  if (limb === 11) return [[BONE.head, 1]];
  if (limb === 14) { const hw = ss(K.neck + 0.10, K.neck + 0.26, y), w = Math.max(0, Math.min(1, (-p[2] - 0.11) * 2.6)); return [[BONE.trail, hw * w + (1 - hw) * w * 0.6], [BONE.head, hw * (1 - w)], [BONE.chest, (1 - hw) * (1 - w * 0.6)]]; }
  // the trunk: the hips stay with the legs, the small of the back leans, the chest turns
  const a = ss(K.hip - 0.05, K.hip + 0.13, y), b = ss(K.hip + 0.04, K.hip + 0.36, y);
  return [[BONE.hips, 1 - a], [BONE.spine, a * (1 - b)], [BONE.chest, a * b]];
}
