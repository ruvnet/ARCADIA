// Who throws how much dark on what lies under them: the reckoning for render/underfoot.js, without anything to draw it with.

// The patch under something that moves, from where it is, how it is turned and how large it is. floor(x, y, z): the height of what lies under a point, or null if
// that is too far down. thing: { pos, quat, size [w, h, d], mid (how high its middle is over pos), scale }
export function patchOf(t, floor) {
  const k = t.scale || 1, q = t.quat, hx = t.size[0] * k / 2, hy = t.size[1] * k / 2, hz = t.size[2] * k / 2, xx = 1 - 2 * (q.y * q.y + q.z * q.z), xy = 2 * (q.x * q.y - q.z * q.w), xz = 2 * (q.x * q.z + q.y * q.w), yx = 2 * (q.x * q.y + q.z * q.w), yy = 1 - 2 * (q.x * q.x + q.z * q.z), yz = 2 * (q.y * q.z - q.x * q.w), zx = 2 * (q.x * q.z - q.y * q.w), zy = 2 * (q.y * q.z + q.x * q.w), zz = 1 - 2 * (q.x * q.x + q.y * q.y);
  const m = (t.mid ?? t.size[1] / 2) * k, x = t.pos.x + xy * m, y = t.pos.y + yy * m, z = t.pos.z + zy * m, low = y - Math.abs(yx) * hx - Math.abs(yy) * hy - Math.abs(yz) * hz, f = floor(x, low + 0.15, z); if (f === null) return null; const up = Math.max(0, low - f), dark = 0.62 * Math.max(0, 1 - up / 0.7) ** 2; if (dark < 0.02) return null;
  if (Math.abs(yy) > 0.94) { const yaw = Math.atan2(xz, zz); return { x, y: f, z, hx: hx * 0.94, hz: hz * 0.94, c: Math.cos(yaw), s: Math.sin(yaw), r: 0, soft: 0.16 + Math.min(0.3, hy * 0.35) + up * 0.6, dark }; }
  return { x, y: f, z, hx: (Math.abs(xx) * hx + Math.abs(xy) * hy + Math.abs(xz) * hz) * 0.8, hz: (Math.abs(zx) * hx + Math.abs(zy) * hy + Math.abs(zz) * hz) * 0.8, c: 1, s: 0, r: 0, soft: 0.2 + Math.min(0.25, hy * 0.3) + up * 0.6, dark };      // (lying on its side: the shade of the box round it)
}
