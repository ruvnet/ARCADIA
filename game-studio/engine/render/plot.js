// Where a house would stand, while the player has it in hand (play/raise.js: R.ghost): its outline on the ground, a post at each corner as high as it will be, the line of its roof, and an arrow
// where its door is. Green where it may stand, red where it may not. Drawn over the picture, so that a wall or a hedge does not hide it.
//
//   const M = createPlot(E);      M.show(ghost | null)      every frame: ghost is { T, x, y, z, yaw, size: [w, h, d], ok }
import { MB } from '../mesh.js';

export function createPlot(E) {
  let made = null; const off = () => { if (made) for (const m of made.all) m.visible = false; };
  // the frame of one size: lines as flat strips, two of them on the ground and lying under the posts
  function frame(w, h, d) {
    const line = new MB(), floor = new MB(), t = 0.09, x = w / 2, z = d / 2, C = [1, 1, 1], bar = (a, b, c, p, q, r) => line.box(a, b, c, p, q, r, C); floor.quad([-x, 0.03, z], [x, 0.03, z], [x, 0.03, -z], [-x, 0.03, -z], C);
    for (const s of [-1, 1]) { bar(0, 0.05, s * z, w + t, 0.04, t); bar(s * x, 0.05, 0, t, 0.04, d + t); bar(0, h, s * z, w, t * 0.7, t * 0.7); bar(s * x, h, 0, t * 0.7, t * 0.7, d); for (const u of [-1, 1]) bar(s * x, h / 2, u * z, t, h, t); }
    const k = Math.min(1.1, w * 0.16); line.tri([-k, 0.06, z + 0.35], [k, 0.06, z + 0.35], [0, 0.06, z + 0.35 + k * 1.25], C); line.tri([k, 0.06, z + 0.35], [-k, 0.06, z + 0.35], [0, 0.06, z + 0.35 + k * 1.25], C);
    const may = [E.overlayMesh(floor.finish(), [0.50, 0.86, 0.50, 0.24], 1), E.overlayMesh(line.finish(), [0.66, 0.96, 0.62, 0.92], 2)], not = [E.overlayMesh(floor.finish(), [0.95, 0.36, 0.26, 0.24], 1), E.overlayMesh(line.finish(), [1, 0.50, 0.38, 0.92], 2)]; return { may, not, all: [...may, ...not] };
  }
  return { show(g) {
    if (!g) { off(); return; } const key = g.size.map((v) => v.toFixed(1)).join(); if (made?.key !== key) { off(); if (made) for (const m of made.all) { m.removeFromParent(); m.geometry.dispose(); } made = { key, ...frame(g.size[0], Math.min(g.size[1], 5.5), g.size[2]) }; }
    for (const [list, on] of [[made.may, g.ok], [made.not, !g.ok]]) for (const m of list) { m.visible = on; m.position.set(g.x, g.y + 0.06, g.z); m.rotation.y = g.yaw; }
  } };
}
