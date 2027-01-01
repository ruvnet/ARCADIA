// Cloth and soft balls in a game: each thing with the Soft behaviour is given its simulation where the world's physics has one (Jolt), and
// the wind blows on it. With no screen it is the same; on a screen the host is told, so that it is drawn where it really hangs.
//   const S = createSoftThings(G, host, list)  -> null when nothing here is soft, or nothing can move it      S.step(dt)   S.of: Map(id -> simulation)
import { sheetOf, netOf, windAt, WAY } from '../soft/sheet.js';

const RAD = Math.PI / 180;
const turned = (rot) => { const [rx, ry, rz] = rot.map((v) => v * RAD / 2), c = [Math.cos(rx), Math.cos(ry), Math.cos(rz)], s = [Math.sin(rx), Math.sin(ry), Math.sin(rz)]; return { x: c[1] * s[0] * c[2] + s[1] * c[0] * s[2], y: s[1] * c[0] * c[2] - c[1] * s[0] * s[2], z: c[1] * c[0] * s[2] - s[1] * s[0] * c[2], w: c[1] * c[0] * c[2] + s[1] * s[0] * s[2] }; };      // (yaw, then pitch, then roll: as everything is turned)
export function createSoftThings(G, host, list) {
  const P = host.P, soft = list.filter((T) => T.e.c.soft && /^shape:(cloth|softball)$/.test(T.e.kind)); if (!soft.length || !P.can?.soft) return null;
  const of = new Map(), look = host.doc.settings.look || {}, force = look.wind ?? 1, air = [0, 0, 0], NEAR = host.reach ?? 20, FAR = NEAR * 1.2; let t = 0;
  // A thing is given its simulation as soon as it is there (what is hidden is not, until something brings it) and the technique is on. Switched off,
  // or taken away, it has none: a cloth hangs as it was put, and a ball is the firm one that stood in for it, where the soft one had got to.
  function give(T) {
    const e = T.e, ball = e.kind === 'shape:softball', at = ball && T.body ? T.body.translation() : { x: e.pos[0], y: e.pos[1], z: e.pos[2] };
    T.soft = P.soft({ made: ball ? netOf(e.p.radius) : sheetOf(e.p), pos: [at.x, at.y + (ball ? e.p.radius : 0), at.z], quat: turned(e.rot), firm: e.c.soft.firm, mass: ball ? e.p.mass : undefined, owner: { data: { id: T.id }, docId: T.id } }); if (ball) T.body?.setEnabled(false); of.set(T.id, T.soft); host.soft?.(T, T.soft);
  }
  function drop(T) { const S = T.soft; if (T.body && S.made.kind === 'net' && !T.gone) { const m = S.middle(); T.body.setEnabled(true); T.body.setTranslation({ x: m[0], y: m[1] - T.e.p.radius, z: m[2] }, true); } S.destroy(); T.soft = null; of.delete(T.id); host.soft?.(T, null); }
  const tend = () => { const on = host.softens?.() !== false; for (const T of soft) if (T.soft ? T.gone || !on : on && !T.gone) (T.soft ? drop : give)(T); }; tend();
  return { of, step(dt) {
    tend(); if (!of.size) return;
    // the wind blows on what hangs within reach of the player (NEAR); farther off a cloth is let hang as it is, and is drawn swaying (render/soft.js)
    t += dt; const p = G.player && !G.player.gone ? G.at(G.player) : null, blows = host.windy?.() === false ? 0 : force;
    for (const T of soft) { const S = T.soft; if (!S || S.made.kind !== 'sheet') continue; const m = T.e.pos, d = p ? Math.hypot(m[0] - p[0], m[1] - p[1], m[2] - p[2]) : 0; if (S.far ? d > NEAR : d > FAR) { if (!S.far) { S.far = true; S.rest(); } continue; } S.far = false; const k = blows * (T.e.c.soft.wind ?? 1); if (k > 0) { windAt(t, m[0], m[2], k, WAY, air); S.wind(air[0], air[1], air[2]); } else S.wind(0, 0, 0); } } };
}
