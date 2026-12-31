// How far back the view may stand from whoever it follows. What stands between them for good (a house, a wall, a hillside) brings it nearer, to this
// side of it: quickly, and out again at leisure, once the way has been free for a moment. A post, a trunk or a lantern does not: it hides no more
// than the middle of three lines of sight. What can be pushed and who walks are looked past.
//   const B = createBoom();   B.start();   cam.dist = B.step(P, dt, from [x, y, z], yaw, pitch, want)      (P: the physics, for P.wall)
const ASIDE = 0.5, SHORT = 0.35, LEAST = 1.3, LOOKS_OVER = 0.66;      // metres beside the middle line; how far short of a wall it stops; the nearest it comes; and from this steep on (38 degrees) it looks over walls
export function createBoom() {
  let now = 0, free = 1, begun = false;
  // how far the way back is free: want, or less
  function room(P, p, yaw, pitch, want) {
    if (pitch > LOOKS_OVER || want <= LEAST) return want; const cp = Math.cos(pitch), d = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp], sx = Math.cos(yaw) * ASIDE, sz = -Math.sin(yaw) * ASIDE, far = want + SHORT;
    const mid = P.wall(p, d, far); if (mid === null) return want; if (P.wall([p[0] + sx, p[1], p[2] + sz], d, far) === null && P.wall([p[0] - sx, p[1], p[2] - sz], d, far) === null) return want;
    return Math.max(LEAST, Math.min(want, mid - SHORT));
  }
  return {
    start() { begun = false; },
    get dist() { return now; },
    step(P, dt, p, yaw, pitch, want) {
      const r = room(P, p, yaw, pitch, want); if (!begun) { begun = true; free = 1; return (now = r); }
      if (r < want - 0.01) free = 0; else free += dt;
      if (r < now) now += (r - now) * Math.min(1, dt * 18); else if (r < want - 0.01 || free > 0.35 || now > want - 0.4) now += (r - now) * Math.min(1, dt * (free > 0.35 && now > want - 0.6 ? 12 : 3));
      return now;
    },
  };
}
