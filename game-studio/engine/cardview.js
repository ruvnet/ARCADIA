// How a game is seen behind its title, and in the picture that stands for it: the place, with whoever is played small in it, and not somebody's front in the middle of a lawn.
//
//   cardView(E, scene, doc, { tall }) -> { eye, target, fov, sway, how }      as E.fixedCam wants it (fov in degrees). tall: the picture is higher than wide (left out: as the canvas is)
//     1  the view its maker chose for the card: settings.camera.card (the Publish sheet writes it when the picture is taken from a view turned to by hand)
//     2  a baked place's own first camera (the shots of a set)
//     3  as the game begins, but from further off and lower, from behind whoever is played, and from the side where nothing stands between
//   readCard(text) -> { eye, target, fov } | null      writeCard({ eye, target, fov }) -> "x y z, x y z, degrees"
//   orbitOf(view) -> { tx, ty, tz, dist, yaw, pitch, fov }      the same view as the studio's own camera has it (fov in radians), to go on turning it
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), SPREAD = /^(tree:wood|nature:|world:|water:)/;

export function readCard(text) {
  const l = String(text || '').split(',').map((p) => p.trim().split(/\s+/).map(Number)); if (l.length !== 3 || l[0].length !== 3 || l[1].length !== 3 || l[2].length !== 1 || !l.flat().every((v) => Number.isFinite(v) && Math.abs(v) < 6000)) return null;
  const [eye, target, [fov]] = l; return fov >= 8 && fov <= 100 && Math.hypot(...eye.map((v, i) => v - target[i])) > 0.2 ? { eye, target, fov } : null;
}
const short = (v) => String(Math.round(v * 100) / 100);
export const writeCard = ({ eye, target, fov }) => `${eye.map(short).join(' ')}, ${target.map(short).join(' ')}, ${Math.round(fov * 10) / 10}`;
export function orbitOf({ eye, target, fov }) { const d = eye.map((v, i) => v - target[i]), dist = Math.hypot(...d) || 1; return { tx: target[0], ty: target[1], tz: target[2], dist, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(clamp(d[1] / dist, -1, 1)), fov: fov * RAD }; }

export function cardView(E, scene, doc, o = {}) {
  const c = doc.settings.camera, tall = o.tall ?? E.canvas.clientHeight > E.canvas.clientWidth, open = (fov) => (tall ? Math.min(72, fov * 1.35) : fov);      // (an upright picture shows less to either side: it is opened a little, as the game's own is)
  const own = readCard(c.card); if (own) return { ...own, fov: open(own.fov), sway: 0.02, how: 'chosen' };
  const shot = Object.values(scene.set?.info?.shots || {})[0], stands = shot && [...scene.nodes.values()].find((n) => n.set)?.ent?.pos; if (shot) { const at = (p) => (stands ? [p[0] + stands.x, p[1] + stands.y, p[2] + stands.z] : p.slice()); return { eye: at(shot.eye), target: at(shot.target), fov: open(shot.fov || 40), sway: 0.012, how: 'the place' }; }

  const all = doc.order.map((id) => doc.entities[id]).filter((e) => e && !e.hidden), G = scene.mode === 'play' ? scene.game : null, me = G?.player || null, who = me ? me.e : all.find((e) => e.c?.player) || all.find((e) => e.kind === 'figure:wayfarer'), given = (c.yaw || 0) * RAD, ground = (x, z) => E.heightAt?.(x, z) ?? 0;
  if (!who || c.mode === 'top') {      // nobody to be, or a game seen from above: the place as a whole
    const l = all.filter((e) => !SPREAD.test(e.kind)), side = (i, f) => (l.length ? f(...l.map((e) => e.pos[i])) : 0), x = (side(0, Math.min) + side(0, Math.max)) / 2, z = (side(2, Math.min) + side(2, Math.max)) / 2, far = clamp(Math.hypot(side(0, Math.max) - side(0, Math.min), side(2, Math.max) - side(2, Math.min)) * 0.62 + 7, 10, 90), up = 24 * RAD, y = ground(x, z) + 0.8;
    const eye = [x + Math.sin(given) * Math.cos(up) * far, y + Math.sin(up) * far, z + Math.cos(given) * Math.cos(up) * far]; eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 2); return { eye, target: [x, y, z], fov: open(clamp(c.fov || 34, 30, 50)), sway: 0.1, how: 'the whole' };
  }
  const p = me ? G.at(me) : who.pos, facing = me?.walker ? me.walker.yaw : (who.rot?.[1] || 0) * RAD, back = facing + Math.PI, iso = c.mode === 'iso', side = c.mode === 'side';
  // (the maker's own camera, where it stands behind whoever is played; else from behind, a little to one side)
  const yaw0 = side ? 0.12 : iso ? given : apart(given, back) < 1.3 ? given : back + 0.32, pitch = iso ? c.pitch * RAD : clamp(c.pitch * 0.6, 7, 15) * RAD, near = c.dist * 0.9, far = iso ? c.dist * 1.15 : clamp(c.dist * 2.1, 12, 30), from = [p[0], p[1] + 1.5, p[2]];
  const n = scene.nodes.get(who.id), body = n?.hero?.body?.body || n?.fig?.body || n?.ent?.body || null, reach = (yaw) => { const d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], hit = E.P?.ray?.(from, d, far + 0.6, body, true, false); return { yaw, d, dist: hit ? clamp(hit.dist - 0.5, near, far) : far }; };
  E.P?.refresh?.(); let best = null; for (const turn of side || iso ? [0] : [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const r = reach(yaw0 + turn); if (!best || r.dist > best.dist + 0.5) best = r; if (best.dist > far * 0.9) break; }
  const { d, dist, yaw } = best, eye = from.map((v, i) => v + d[i] * dist); eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.8);
  // (upright, whoever is played stands in the middle, between the name above and the button below; lying, to the left of both)
  const aside = tall || side ? 0 : dist * 0.2, target = [p[0] + Math.cos(yaw) * aside, p[1] + 1 + dist * 0.05, p[2] - Math.sin(yaw) * aside]; return { eye, target, fov: open(clamp(c.fov || 34, 34, 50)), sway: 0.06, how: 'from further off' };
}
