// What stands on a slope to be used by a board, worked out from the things of a world: kickers, which are part of the snow, and rails, which are held on to.
//   featuresOf(things, height) -> [{ kind, rise(x, z) -> height | null } | { kind, yaw, way [x, y, z], long, on(metres) -> [x, y, z], catches(x, y, z) -> { along } | null }]
//   kickerAt(p, u) -> how high a kicker is at u (0 at its foot, 1 at its lip): a curve that grows steeper, flattened a little at the end
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const kickerAt = (high, u) => (u <= 0 ? 0 : high * Math.pow(Math.min(1, u), 1.75));
export function featuresOf(things, height) {
  const out = [];
  for (const e of things) {
    const a = (e.rot?.[1] || 0) * RAD, s = Math.sin(a), c = Math.cos(a), [x0, , z0] = e.pos, p = e.p || {};      // (it is ridden towards where it looks)
    if (e.kind === 'slope:kicker') { const L = p.long ?? 7, W = (p.wide ?? 5) / 2, H = p.high ?? 1.8, foot = height(x0 - s * L / 2, z0 - c * L / 2), top = height(x0 + s * L / 2, z0 + c * L / 2);
      out.push({ kind: 'kicker', id: e.id, x: x0, z: z0, yaw: a, rise(x, z, on) { const dx = x - x0, dz = z - z0, u = (dx * s + dz * c) / L + 0.5, v = dx * c - dz * s; if (!on && (u < 0 || u > 1 || Math.abs(v) > W)) return null; return foot + (top - foot) * u + (u > 1 ? H * (1 + 1.75 * (u - 1)) : kickerAt(H, u)); } }); }
    else if (e.kind === 'slope:rail') { const L = p.long ?? 9, H = p.high ?? 0.55, ax = x0 - s * L / 2, az = z0 - c * L / 2, bx = x0 + s * L / 2, bz = z0 + c * L / 2, ay = height(ax, az) + H, by = height(bx, bz) + H, m = Math.hypot(L, by - ay), way = [(bx - ax) / m, (by - ay) / m, (bz - az) / m];
      out.push({ kind: 'rail', id: e.id, x: x0, z: z0, yaw: a, way, long: m, on: (d) => [ax + way[0] * d, ay + way[1] * d, az + way[2] * d], catches(x, y, z) { const d = (x - ax) * way[0] + (y - ay) * way[1] + (z - az) * way[2]; if (d < -0.5 || d > m - 0.6) return null; const px = ax + way[0] * d, py = ay + way[1] * d, pz = az + way[2] * d; return Math.hypot(x - px, z - pz) < 0.75 && y - py < 0.35 && y - py > -0.7 ? { along: clamp(d, 0, m) } : null; } }); }
  }
  return out;
}
