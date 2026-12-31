// The poses somebody is looked at in, by the engine's own skeleton, clips, walk and filmed moves. For look.mjs (Node) and look.html (the engine itself).
//   posed(info, name) -> { quat, move }      info: a person as persons.js knows one. name: rest, stand, step, step2, run, down, up, tee, sit, talk, guard, punch, hook, kick, spin, flying, duck, block, fall,
//   wave, turn, or <clip>:<frame> of the filmed ones
import { createPose, poseFromChannels, makeRig, BONE } from '../../engine/figure/rig.js'; import { createPlayer } from '../../engine/figure/anim.js'; import { createGait } from '../../engine/figure/gait.js'; import { sample } from '../../engine/figure/moves.js'; import { BONES } from '../../engine/figure/moves-data.js'; import { keepOut } from '../../engine/figure/keep.js';

const RIG = makeRig(), qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)], D = Math.PI / 180;
const FILMED = { guard: ['d', 5], punch: ['d', 53], hook: ['d', 17], kick: ['b', 36], spin: ['b', 55], flying: ['c', 35], duck: ['d', 30], block: ['c', 8], leap: ['a', 40], reel: ['reel', 9], fall: ['fall', 24] };
export function posed(info, name) {
  const rig = { bones: info.bones, scale: info.scale, height: info.height, joints: Object.fromEntries(info.bones.map((b) => [b.name, b.pos])) }, pose = createPose(rig); let fist = 0.4; const put = (b, q) => pose.quat.set(q, BONE[b] * 4);
  const film = FILMED[name] || (/^\w+:\d+$/.test(name) ? [name.split(':')[0], +name.split(':')[1]] : null);
  if (film) { const s = sample(film[0], film[1]); BONES.forEach((b, i) => pose.quat.set(s.q.slice(i * 4, i * 4 + 4), BONE[b] * 4)); pose.move[1] = s.m[1] * rig.joints.hips[1] / RIG.joints.hips[1]; fist = name === 'fall' ? 0.2 : name === 'block' ? 0.6 : 1; }
  else if (name === 'rest') { /* as the skeleton stands */ }
  else if (name === 'up' || name === 'tee' || name === 'down' || name === 'turn') { const g = createGait(rig); g.step(1 / 60, { x: 0, y: 0, z: 0, yaw: 0 }); g.step(1 / 60, { x: 0, y: 0, z: 0, yaw: 0 }); g.lay(pose, 1, 0); if (name === 'up') { put('upperArmR', qx(-172 * D)); put('upperArmL', qx(-172 * D)); } if (name === 'tee') { put('upperArmR', qz(85 * D)); put('upperArmL', qz(-85 * D)); } if (name === 'turn') { put('head', qy(60 * D)); put('chest', qy(24 * D)); } }
  else {
    const P = createPlayer({ idle: 'hero_idle', walk: 'hero_walk', run: 'hero_run' }); P.t = 1; P.seed = 0; const act = { sit: 'sit', wave: 'wave', cheer: 'cheer', work: 'work', talk: 'talk' }[name], v = { step: 1.4, step2: 1.4, run: 4.4, walk: 1.4 }[name] || 0, ch = P.pose(act ? 1 : 0, { amp: Math.min(1.3, v / 4), phase: 0, act: act || null, look: 0 }); poseFromChannels(rig, act ? P.pose(1, { act, look: 0 }) : ch, pose);
    if (!act) { const g = createGait(rig); let t = 0; const step = (dt) => { t += dt; g.step(dt, { x: 0, y: 0, z: v * t, yaw: 0 }); }; for (let i = 0; i < 480; i++) step(1 / 120); if (v) { const want = name === 'step2' ? 0.3 : name === 'run' ? 0.12 : 0.02; for (let i = 0; i < 400 && Math.abs(((g.phase - want) % 1 + 1) % 1) > 0.012; i++) step(1 / 240); } g.lay(pose, 1, v ? 1 : 0); }
  }
  for (const c of info.curl || []) { const h = c.angle * fist / 2, s = Math.sin(h); pose.quat.set([c.axis[0] * s, c.axis[1] * s, c.axis[2] * s, Math.cos(h)], c.bone * 4); }
  if (info.keep) keepOut({ ...rig, keep: info.keep }, pose); return pose;
}
