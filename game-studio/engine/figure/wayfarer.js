// The figure drawn for someone who walks (play/walker.js has the motion). The body is Kawabe's (people.js, modelled in Blender)
// and so are the clips (anim.js playing actions.js): the wayfarer with their staff, a villager of any trade, or one of the still.
import { createBody } from './body.js';
import { createPlayer, LAN_L } from './anim.js';
import { clamp, lerp } from '../math.js';
import { createWalker, angDiff, STAFF } from '../play/walker.js';
import { createRigged } from './rigged.js';
import { createGait } from './gait.js';
import { createRider } from '../animal/rider.js';
export { angDiff, STAFF };

const LOOKS = {
  wayfarer: { clips: { idle: 'hero_idle', walk: 'hero_walk', run: 'hero_run' }, swing: true },
  villager: { clips: {}, swing: false },
  still: { clips: { idle: 'still_rest', walk: 'still_walk' }, swing: false, strike: 'still_strike', stun: 'still_stun' },
};

// Give a walker a body to be seen in. H: from createWalker. look: { who: 'wayfarer' | 'villager' | 'still', role, hue, tone }, or
// { made: { doc, models } } for a character designed in the studio, who moves as the wayfarer does
export function dress(E, H, look = {}) {
  if (!look.made && E.heroes?.has(look.who)) {          // one who arrives as a rigged file: it brings its own clips, and plays them by how fast the walker really goes
    const body = createRigged(E, look.who), halt = H.destroy; H.hidden = false; H.act = null; H.body3 = body; H.armed = false; H.rides = false;      // (its clips know nothing of a saddle)
   
    Object.defineProperty(H, 'tint', { get: () => body.tint, set: (v) => { body.tint = v; }, configurable: true });
    H.draw = (dt) => { const a = E.alpha ?? 1, x = lerp(H.px, H.x, a), y = lerp(H.py, H.y, a), z = lerp(H.pz, H.z, a); body.hidden = H.hidden || !!E.crowds?.(x, y, z, body.height, 0.42); body.place(x, y, z, H.yaw); body.move(dt); };
    H.destroy = () => { halt(); body.destroy(); };
    return H;
  }
  const person = !look.made && E.people?.has(look.who) ? look.who : null;      // (persons.js: a surface of its own on the common skeleton)
  const who = look.made || person ? 'wayfarer' : LOOKS[look.who] ? look.who : 'wayfarer', L = look.made ? { ...LOOKS.wayfarer, swing: look.made.doc.abilities?.strike !== false } : LOOKS[who], body = createBody(E, person ? { person, cloth: look.cloth, tall: look.tall, staff: look.staff === true, rim: look.rim } : { ...look, who }), anim = createPlayer(L.clips), halt = H.destroy;
  // Whoever was designed here or came as a file walks by setting feet down (gait.js); Kawabe's own people keep the walk they were drawn with.
  // (G.ground, G.air: for a body that has movements of another making, which finds the ground itself and has a leap of its own: body.js kawabe. air: how far through a jump, 0 to 1)
  const G = look.made || person ? { g: createGait(body.rig), legs: 1, upper: 0 } : null, ground = G ? (x, z, y) => {      // what is under a foot: the baked place's own floor, or what the physics finds there (nobody's head)
    if (E.place?.heightAt && E.groundAt) return E.groundAt(x, y, z);
    const hit = E.P?.ray?.([x, y + 0.45, z], [0, -1, 0], 0.9, H.body?.body, true); return hit && hit.dist > 0.01 && !hit.walker && hit.normal[1] > 0.5 ? hit.point[1] : y;
  } : null; H.gait = G?.g || null; if (G) G.ground = ground; const REST = new Float32Array(24); let thing = -1;      // (thing: a clock or a wardrobe that waits to be set going stands like one, and wakes in half a second)
  H.hidden = false; H.act = null; H.body3 = body; H.tall = look.tall || 1; H.posed = () => body.posed;      // (somebody who goes limp falls out of the pose they are drawn in: play/limp.js)
  Object.defineProperty(H, 'tint', { get: () => body.tint, set: (v) => { body.tint = v; }, configurable: true });
  // called from E.onDraw: pose the figure where the walker is between the last two steps
  H.draw = (dt) => {
    if (H.riding) return;      // (drawn by the animal they are on, once it is known where its saddle is: drawRiding)
    if (H.surf && H.drawSurf) { H.drawSurf(dt, body); return; }      // (on a surfboard: ../surf/surfers.js)
    body.hidden = H.hidden; if (H.hidden) { body.pose(null); return; }
    let act = null, u, fade;
    if (H.st === 'attack') { act = L.swing ? STAFF.acts[H.combo] : L.strike || 'work'; u = clamp(H.t / H.dur * 1.2, 0, 1); fade = 0.05; } else if (H.stun > 0 && L.stun) act = L.stun; else if (H.emote) act = H.emote; else if (H.act) act = H.act;
    body.carry?.(!(act && H.st !== 'attack' && /^(sit|work|forage)/.test(act))); body.light?.(!!H.lantern && !H.limp?.on);
    const j = anim.pose(dt, { amp: H.amp, phase: H.phase, act, u, fade, props: H.lantern && H.st !== 'attack' ? LAN_L : 0 }), a = E.alpha ?? 1;
    const x = lerp(H.px, H.x, a), y = lerp(H.py, H.y, a), z = lerp(H.pz, H.z, a); body.place(x, y, z, H.yaw);
    if (G) {      // a clip that has the whole body (sitting, working) takes the legs back; a swing of the staff takes only the arms
      const k = Math.min(1, dt * 9), whole = act && H.st !== 'attack' ? 0 : 1; G.legs += (whole - G.legs) * k; G.upper += ((whole && H.st !== 'attack' && !body.grip ? clamp(H.amp * 3.2, 0, 1) : 0) - G.upper) * k;      // (arms that carry something keep to the clip, which holds it upright)
      G.g.step(dt, { x, y, z, yaw: H.yaw, tall: look.tall || 1, grounded: H.grounded !== false && !(H.vy > 1), ground }); G.air = H.grounded === false && H.jump > 0 ? clamp((H.jump - H.vy) / (2 * H.jump), 0, 1) : null; for (const s of G.g.struck) H.onFoot?.(s);
    }
    if (E.crowds?.(x, y, z, (body.rig?.height || 1.75) * (look.tall || 1), 0.42)) body.hidden = true;
    if (body.rig?.still) { const want = H.waits?.() ? 1 : 0; thing = thing < 0 ? want : thing + (want - thing) * Math.min(1, dt * 5); }
    const limp = H.limp?.on ? H.limp : null; limp?.see(x, y, z, a);
    if (thing > 0.004 && !limp) { for (let i = 0; i < 23; i++) REST[i] = j[i] * (1 - thing); body.pose(REST, H.amp, H.mover, G && { g: G.g, legs: G.legs * (1 - thing), upper: G.upper * (1 - thing) }); return; }
    body.pose(j, H.amp, limp || H.mover, limp ? null : G);
  };
  // on an animal's back (animal/rider.js): S its steed, V how it is drawn. Returns where the hands are, for the reins
  let rides = null;
  H.drawRiding = (dt, S, V, at) => {
    body.carry?.(false); rides ||= createRider(body.rig); body.hidden = H.hidden || S.hidden; if (body.hidden) { body.pose(null); return null; } const tall = look.tall || 1, up = H.riding?.up ?? 1, r = rides.step(dt, { steed: V.stride, about: V.about, x: at.x, y: at.y, z: at.z, yaw: at.yaw, size: S.size, tall, up }); if (G) G.g.reset();
    body.place(r.x, r.y, r.z, r.yaw); body.pose(anim.pose(dt, { amp: 0, phase: 0 }), Math.min(1.3, Math.abs(S.speed) / 6), null, { g: rides, legs: 1, upper: 1 }); return up > 0.75 ? rides.hands : null;
  };
  H.destroy = () => { halt(); body.destroy(); };
  return H;
}

// Kawabe's wayfarer, as a figure any Arcadia game can put a player in.
export const createWayfarer = (E, o = {}) => dress(E, createWalker(E.P, o), { who: 'wayfarer' });
