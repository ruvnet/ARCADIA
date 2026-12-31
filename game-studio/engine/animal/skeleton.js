// The skeleton of an animal on four legs, as data: which bones there are, what each hangs from, and where its joints lie at rest. One
// set of bones does for a horse, a dog, a deer or a cow: what differs is the lengths, how far each joint bends, and the paces it has.
// Nothing here knows about a renderer.
//
//   BONES                      [[name, parent], ...], every bone after its parent
//   makeBeast(d)               a skeleton out of a manifest's entry { bones, marks, height, kind }, or out of beastOf(...) below
//   beastOf('dog', { ... })    an animal by its measures alone, for one that has no model yet (and for the tests)
//   createStance(rig)          a pose: a turn for each bone, and how far the hips are from where they rest
//
// It faces +z and stands on y = 0. L is the animal's own left, the side at +x (riders say near), R its right (off): LF is the left fore
// leg, RH the right hind. (The people's skeleton in figure/rig.js names its sides the other way round: its R is the side at +x.)
//
// A leg is five pieces and six joints, the same in front and behind, though the makers of words gave them other names:
//            blade      upper                  fore                 cannon             pastern            hoof
//   in front shoulder   shoulder to elbow      elbow to knee        knee to fetlock    fetlock to hoof    the hoof
//   behind   (pelvis)   hip to stifle          stifle to hock       hock to fetlock    fetlock to hoof    the hoof
// In a dog what is called cannon here is the bones of its hand or foot, and hoof its toes: it stands on them all the same.
export const LEGS = ['LF', 'RF', 'LH', 'RH'];
export const sideOf = (leg) => (leg[0] === 'L' ? 1 : -1), isFore = (leg) => leg[1] === 'F';
const PIECES = ['upper', 'fore', 'cannon', 'pastern', 'hoof'];
export const BONES = [['root', null], ['hips', 'root'], ['loin', 'hips'], ['back', 'loin'], ['withers', 'back'], ['neck1', 'withers'], ['neck2', 'neck1'], ['neck3', 'neck2'], ['head', 'neck3'], ['jaw', 'head'], ['earL', 'head'], ['earR', 'head'],
  ['tail1', 'hips'], ['tail2', 'tail1'], ['tail3', 'tail2'], ['tail4', 'tail3'],
  ...LEGS.flatMap((l) => [...(isFore(l) ? [['blade' + l, 'withers']] : []), ...PIECES.map((p, i) => [p + l, i ? PIECES[i - 1] + l : isFore(l) ? 'blade' + l : 'hips'])]),
  ['stirrupL', 'back'], ['stirrupR', 'back']];      // (what hangs from a saddle; an animal without one never moves them)
export const BONE = Object.fromEntries(BONES.map(([n], i) => [n, i]));

// d: { bones: [{ name, parent (index), pos }], marks: { toeLF, heelLF, ..., nose, tip }, height (to the withers), kind }
export function makeBeast(d) {
  const joints = Object.fromEntries(d.bones.map((b) => [b.name, b.pos]));
  return { kind: d.kind || 'horse', bones: d.bones, joints, marks: d.marks, height: d.height, has: (n) => n in joints };
}

// An animal by its measures: how high the withers and the croup stand, how far apart fore and hind legs are, and the pieces of a leg as
// shares of its height. What is not given is a horse's.
const HORSE = { withers: 1.62, croup: 1.6, base: 1.30, chest: 0.17, hips: 0.22, neck: 0.95, head: 0.6, foot: 0.17 };
export function beastOf(kind = 'horse', m = {}) {
  const q = { ...HORSE, ...m }, k = q.withers / 1.62, zf = q.base / 2, zh = -q.base / 2, at = {}, marks = {}, put = (n, x, y, z) => { at[n] = [x, y, z]; };
  put('root', 0, 0, 0); put('hips', 0, q.croup * 0.845, zh + 0.03 * k); put('loin', 0, q.croup * 0.895, zh + 0.29 * k); put('back', 0, q.withers * 0.885, zh + 0.52 * k); put('withers', 0, q.withers * 0.885, zf - 0.24 * k); put('neck1', 0, q.withers * 0.84, zf);
  const up = [0, Math.sin(0.86), Math.cos(0.86)]; for (let i = 0; i < 3; i++) { const l = q.neck * 0.33 * i; put('neck' + (i + 1), 0, at.neck1[1] + up[1] * l, at.neck1[2] + up[2] * l); }
  put('head', 0, at.neck1[1] + up[1] * q.neck, at.neck1[2] + up[2] * q.neck); const h = at.head; put('jaw', 0, h[1] - q.head * 0.2, h[2] + q.head * 0.06); put('earL', 0.07 * k, h[1] + 0.1 * k, h[2] + 0.02 * k); put('earR', -0.07 * k, h[1] + 0.1 * k, h[2] + 0.02 * k); marks.nose = [0, h[1] - q.head * 0.62, h[2] + q.head * 0.72];
  const t = [0, q.croup * 0.92, zh - 0.2 * k]; ['tail1', 'tail2', 'tail3', 'tail4'].forEach((n, i) => put(n, 0, t[1] - 0.32 * k * i * (i > 1 ? 1 : 0.4), t[2] - [0, 0.18, 0.24, 0.25][i] * k)); marks.tip = [0, at.tail4[1] - 0.35 * k, at.tail4[2] - 0.04 * k];
  for (const leg of LEGS) {
    const s = sideOf(leg), W = q.withers, C = q.croup; let z0, p;
    if (isFore(leg)) { z0 = zf; const x = s * q.chest; put('blade' + leg, x * 0.6, W * 0.95, z0 - 0.22 * k); p = [['upper', 0.727, 0.135], ['fore', 0.604, -0.05], ['cannon', 0.317, -0.065], ['pastern', 0.125, -0.09], ['hoof', 0.053, -0.02]].map(([n, y, z]) => [n, x, W * y, z0 + z * k]); }
    else { z0 = zh; const x = s * q.hips; p = [['upper', 0.83, -0.02], ['fore', 0.625, 0.14], ['cannon', 0.372, -0.135], ['pastern', 0.126, -0.12], ['hoof', 0.054, -0.02]].map(([n, y, z], i) => [n, x * (i ? 1 : 0.68), C * y, z0 + z * k]); }
    for (const [n, x, y, z] of p) put(n + leg, x, y, z); const c = at['hoof' + leg]; marks['toe' + leg] = [c[0], 0, c[2] + q.foot * 0.62 * k]; marks['heel' + leg] = [c[0], 0, c[2] - q.foot * 0.38 * k];
  }
  put('stirrupL', 0.29 * k, q.withers * 0.78, zf - 0.28 * k); put('stirrupR', -0.29 * k, q.withers * 0.78, zf - 0.28 * k);
  return makeBeast({ kind, height: q.withers, marks, bones: BONES.map(([name, parent]) => ({ name, parent: parent == null ? -1 : BONE[parent], pos: at[name].map((v) => +v.toFixed(4)) })) });
}

export function createStance(rig) { const n = rig.bones.length, quat = new Float32Array(n * 4); for (let i = 0; i < n; i++) quat[i * 4 + 3] = 1; return { quat, move: [0, 0, 0], stretch: 0 }; }      // (stretch: how much longer the neck is than at rest: its curve straightens as it goes down)
export const NECK = [BONE.neck2, BONE.neck3, BONE.head];
