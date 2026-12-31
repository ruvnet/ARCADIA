// What a working quay is made of, for the worlds that lie by the water: cranes put together from beams, stacks of containers, bollards, boats at their moorings.
//   const { crane, hang, stack } = harbour(still);      still(kind, [x, y, z], more): puts a thing there that is part of the place (fixed, locked)
export const COL = { red: [0.56, 0.23, 0.17], teal: [0.15, 0.37, 0.41], yellow: [0.74, 0.56, 0.19], white: [0.80, 0.78, 0.72], blue: [0.20, 0.30, 0.52], green: [0.24, 0.42, 0.30], grey: [0.42, 0.43, 0.45] };
export const TOP = 2.591, LEN = 6.058;      // a container: how high its roof is, how long it is
const STEEL = [0.74, 0.30, 0.09], DARK = [0.20, 0.22, 0.24];

export function harbour(still) {
  const H = {};
  // containers one on the other, each a hand's breadth off the last
  H.stack = (x, z, ...c) => c.forEach((k, i) => still('build:container', [x + ((i * 37) % 5 - 2) * 0.05, i * TOP, z], { name: 'Stacked container', p: { color: COL[k].map((v) => v * 0.88) } }));
  // a crane on four legs, its boom in the plane of x (dir: 1 to the east, -1 to the west), leaning so many degrees and reaching so far -> where its rope hangs from
  H.crane = (x, z, dir, lean, reach) => {
    const beam = (x, y, z, size, rot = 0, color = STEEL, name = 'Crane') => still('shape:box', [x, y, z], { name, rot: [0, 0, rot], p: { size, color, mat: 'paint' } });
    const top = 5.2, a = lean * Math.PI / 180, ux = Math.cos(a) * dir, uy = Math.sin(a), foot = [x + dir * 1.7, top + 1.1];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(x + sx * 3.4, 0, z + sz * 2.6, [0.46, top, 0.46]);
    for (const sz of [-1, 1]) { beam(x, top - 0.6, z + sz * 2.6, [7.6, 0.6, 0.4]); beam(x, 0.7, z + sz * 2.6, [6.8, 0.24, 0.24]); }
    for (const sx of [-1, 1]) beam(x + sx * 3.4, top - 0.6, z, [0.4, 0.6, 5.2]);
    beam(x, top, z, [5.4, 0.3, 4.4], 0, DARK); beam(x - dir * 1.3, top + 0.3, z, [2.8, 2.0, 2.6], 0, [0.80, 0.76, 0.66], 'Engine house'); beam(x + dir * 1.5, top + 0.3, z + 1.5, [1.4, 1.8, 1.3], 0, [0.30, 0.42, 0.47], 'Cabin'); beam(x - dir * 3.9, top + 0.8, z, [2.4, 1.1, 2.2], 0, DARK, 'Counterweight');
    // the boom: two chords and what holds them apart, each a beam laid along it (a box stands on its middle, so it is put half its own height lower, along its own up)
    const along = (u, v) => [foot[0] + ux * u - uy * dir * v, foot[1] + uy * u + Math.cos(a) * v], put = (p, q, thick, zz, color) => { const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.atan2(q[1] - p[1], q[0] - p[0]); beam(cx + Math.sin(t) * thick / 2, cy - Math.cos(t) * thick / 2, zz, [l, thick, thick], t * 180 / Math.PI, color); };
    for (const sz of [-0.62, 0.62]) { put(along(0, 0), along(reach, 0.55), 0.24, z + sz); put(along(0.6, 1.7), along(reach, 0.75), 0.2, z + sz); }
    const n = 7; for (let i = 0; i < n; i++) { const u0 = reach * i / n, u1 = reach * (i + 1) / n, h = (u) => 1.7 + (0.75 - 1.7) * u / reach, g = (u) => 0.55 * u / reach; put(along(u0 + 0.3, i % 2 ? h(u0) : g(u0)), along(u1, i % 2 ? g(u1) : h(u1)), 0.12, z); }
    beam(x - dir * 0.4, top + 2.3, z, [0.3, 2.9, 0.3]); put([x - dir * 0.4, top + 5.2], along(reach * 0.72, 1.0), 0.06, z, DARK); put([x - dir * 0.4, top + 5.2], [x - dir * 4.6, top + 1.9], 0.06, z, DARK);
    return along(reach, 0.6);
  };
  // a container on its rope, going a little up and down
  H.hang = (x, y, z, drop, color, mover) => { const o = { c: { mover } }; still('build:container', [x, y - drop, z], { name: 'Box on the hook', p: { color }, ...o }); for (const sx of [-2.4, 2.4]) still('shape:box', [x + sx, y - drop + TOP, z], { name: 'Hoist rope', p: { size: [0.05, drop - TOP, 0.05], color: DARK, mat: 'metal' }, ...o }); };
  H.bollard = (x, y, z) => still('shape:cylinder', [x, y, z], { name: 'Bollard', p: { radius: 0.2, height: 0.5, color: [0.16, 0.17, 0.18], mat: 'metal' } });
  return H;
}
