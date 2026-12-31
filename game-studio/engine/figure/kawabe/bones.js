// The puppet's answer laid on a skeleton of bones (Arcadia's own; kawabe/puppet.js is the Kawabe page's, taken as it is).
//
// The puppet gives each of the kit's 26 joints a turn q and a place t, so that a point p of the body as it was made goes to rot(q, p) + t. Arcadia's bodies hang on bones, each with a turn and
// a place of its own as its parent sees them. For a bone that stands for a joint: its turn in the body is q times the turn it was made with, and its place is rot(q, where it was made) + t.
// Every other bone (the root, a cape, a trailing sash) rides its parent as at rest. Then each is told as its parent sees it.
//
//   layOn(pal, grown, S, lq, lx)
//     pal      the puppet's palette: for each joint 8 numbers, q (x y z w) and t (x y z, one unused)
//     grown    how much larger than the kit's own measure this body stands (the palette's places are in the kit's measure)
//     S        the skeleton: { n, parent: Int16Array (a parent comes before its children), of: Int8Array (the joint a bone stands for, or -1), bq: [[x,y,z,w]] and bp: [[x,y,z]] (each bone as it
//              was made, in the body), rest: Float32Array n*3 (each bone at rest, in the body), wq: Float32Array n*4, wx: Float32Array n*3 (room to work in) }
//     lq, lx   what comes out: for each bone its turn (n*4) and its place (n*3) as its parent sees them
export function layOn(pal, grown, S, lq, lx) {
  const { n, parent, of, bq, bp, rest, wq, wx } = S;
  for (let i = 0; i < n; i++) {
    const k = of[i], p = parent[i], a = i * 4, c = i * 3;
    if (k >= 0) {
      const o = k * 8, qx = pal[o], qy = pal[o + 1], qz = pal[o + 2], qw = pal[o + 3], t = bq[i], bx = bp[i][0], by = bp[i][1], bz = bp[i][2], tx = 2 * (qy * bz - qz * by), ty = 2 * (qz * bx - qx * bz), tz = 2 * (qx * by - qy * bx);
      wq[a] = qw * t[0] + qx * t[3] + qy * t[2] - qz * t[1]; wq[a + 1] = qw * t[1] - qx * t[2] + qy * t[3] + qz * t[0]; wq[a + 2] = qw * t[2] + qx * t[1] - qy * t[0] + qz * t[3]; wq[a + 3] = qw * t[3] - qx * t[0] - qy * t[1] - qz * t[2];
      wx[c] = bx + qw * tx + qy * tz - qz * ty + pal[o + 4] * grown; wx[c + 1] = by + qw * ty + qz * tx - qx * tz + pal[o + 5] * grown; wx[c + 2] = bz + qw * tz + qx * ty - qy * tx + pal[o + 6] * grown;
    } else if (p < 0) { wq[a] = wq[a + 1] = wq[a + 2] = 0; wq[a + 3] = 1; wx[c] = rest[c]; wx[c + 1] = rest[c + 1]; wx[c + 2] = rest[c + 2]; }
    else {
      const b = p * 4, qx = wq[b], qy = wq[b + 1], qz = wq[b + 2], qw = wq[b + 3], dx = rest[c] - rest[p * 3], dy = rest[c + 1] - rest[p * 3 + 1], dz = rest[c + 2] - rest[p * 3 + 2], tx = 2 * (qy * dz - qz * dy), ty = 2 * (qz * dx - qx * dz), tz = 2 * (qx * dy - qy * dx);
      wq[a] = qx; wq[a + 1] = qy; wq[a + 2] = qz; wq[a + 3] = qw; wx[c] = wx[p * 3] + dx + qw * tx + qy * tz - qz * ty; wx[c + 1] = wx[p * 3 + 1] + dy + qw * ty + qz * tx - qx * tz; wx[c + 2] = wx[p * 3 + 2] + dz + qw * tz + qx * ty - qy * tx;
    }
    if (p < 0) { lq[a] = wq[a]; lq[a + 1] = wq[a + 1]; lq[a + 2] = wq[a + 2]; lq[a + 3] = wq[a + 3]; lx[c] = wx[c]; lx[c + 1] = wx[c + 1]; lx[c + 2] = wx[c + 2]; continue; }
    const b = p * 4, px = -wq[b], py = -wq[b + 1], pz = -wq[b + 2], pw = wq[b + 3], x = wq[a], y = wq[a + 1], z = wq[a + 2], w = wq[a + 3];
    lq[a] = pw * x + px * w + py * z - pz * y; lq[a + 1] = pw * y - px * z + py * w + pz * x; lq[a + 2] = pw * z + px * y - py * x + pz * w; lq[a + 3] = pw * w - px * x - py * y - pz * z;
    const dx = wx[c] - wx[p * 3], dy = wx[c + 1] - wx[p * 3 + 1], dz = wx[c + 2] - wx[p * 3 + 2], tx = 2 * (py * dz - pz * dy), ty = 2 * (pz * dx - px * dz), tz = 2 * (px * dy - py * dx);
    lx[c] = dx + pw * tx + py * tz - pz * ty; lx[c + 1] = dy + pw * ty + pz * tx - px * tz; lx[c + 2] = dz + pw * tz + px * ty - py * tx;
  }
}
// the skeleton, from what is known of somebody lifelike (figure/lifelike.js personOf: info.kit, info.bind) and the bones as the common skeleton has them (figure/rig.js skeletonOf)
export function skeletonFor(info, bones) {
  const n = bones.length, of = new Int8Array(n).fill(-1), rest = new Float32Array(n * 3); info.kit.bones.forEach((b, k) => { of[b] = k; }); bones.forEach((b, i) => { rest[i * 3] = b.pos[0]; rest[i * 3 + 1] = b.pos[1]; rest[i * 3 + 2] = b.pos[2]; });
  return { n, parent: Int16Array.from(bones, (b) => b.parent), of, bq: info.bind.turn, bp: info.bind.pos, rest, wq: new Float32Array(n * 4), wx: new Float32Array(n * 3) };
}
