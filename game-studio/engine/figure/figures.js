// People who stand where they are put: the wayfarer at rest in the editor, and the valley's villagers. Each plays one of the clips
// keyframed for Kawabe (idle, talk, listen, wave, work, forage, sit, cheer) and can be picked by a ray. The one the player walks as
// is in wayfarer.js.
import { createBody } from './body.js';
import { createPlayer } from './anim.js';
import { createRigged } from './rigged.js';

const REST = new Float32Array(24), STAND0 = { label: 'Figure', size: [0.64, 1.75, 0.64], mass: 70, friction: 0.5, restitution: 0, collider: { type: 'cylinder', axis: 'y', halfHeight: 0.875, radius: 0.32, center: [0, 0.875, 0] } };

// o: { who: 'wayfarer' | 'villager', role, hue, tone, act, pos [x, y, z], yaw (radians), solid, owner }
// o.made: { doc, models } for a character designed in the studio; it stands as tall as it was made
export function createFigure(E, o = {}) {
  const rigged = !o.made && E.heroes?.has(o.who);      // one who arrives as a rigged file, with clips of its own
  const person = !o.made && !rigged && E.people?.has(o.who) ? o.who : null, hero = o.who === 'wayfarer' || !!o.made || !!person, still = o.who === 'still', body = rigged ? createRigged(E, o.who) : createBody(E, person ? { person, cloth: o.cloth, tall: o.tall, onReady: o.onReady , staff: o.staff === true, rim: o.rim } : o), tall = rigged ? body.height : person ? body.rig.height * (o.tall || 1) : body.made ? body.rig.height * Math.max(1, 0.9 + 0.12 * body.rig.head) : 1.75, k = tall / 1.75;
  const STAND = { ...STAND0, size: [0.64 * k, tall, 0.64 * k], mass: 70 * k * k * k, collider: { type: 'cylinder', axis: 'y', halfHeight: tall / 2, radius: 0.32 * k, center: [0, tall / 2, 0] } };
  const anim = createPlayer(hero ? { idle: 'hero_idle', walk: 'hero_walk', run: 'hero_run' } : still ? { idle: 'still_rest', walk: 'still_walk' } : {}), p = o.pos || [0, 0, 0];
  const F = { x: p[0], y: p[1], z: p[2], yaw: o.yaw || 0, act: o.act || 'idle', hidden: false, body3: body, person, def: { ...STAND, label: rigged ? (E.heroes.about(o.who).label || o.who) : person ? (o.label || E.people.about(person).label || person) : o.made ? o.made.doc.name : hero ? 'Wayfarer' : still ? 'Still one' : 'Villager' } };
  Object.defineProperty(F, 'tint', { get: () => body.tint, set: (v) => { body.tint = v; } });
  F.body = E.P.body(STAND, { pos: p, fixed: true, sensor: !o.solid, owner: o.owner || F });
  F.place = (x, y, z, yaw) => { F.x = x; F.y = y; F.z = z; if (yaw != null) F.yaw = yaw; F.body.setTranslation({ x, y, z }, false); };
  // called from E.onDraw: play the clip and stand the body where the figure is
  F.draw = (dt) => {
    body.hidden = F.hidden; if (rigged) { body.place(F.x, F.y, F.z, F.yaw); body.move(dt); return; }
    if (F.hidden) { body.pose(null); return; }
    body.place(F.x, F.y, F.z, F.yaw); if (body.rig?.still) { body.pose(REST, 0); return; }      // (a clock that may come alive stands like a clock)
    body.pose(anim.pose(dt, { amp: 0, phase: 0, act: F.act && F.act !== 'idle' ? F.act : null }), 0);
  };
  F.destroy = () => { E.P.remove(F.body); body.destroy(); };
  return F;
}
