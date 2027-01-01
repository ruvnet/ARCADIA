// Which bones each vertex of a character follows. A shape says which bone it belongs to (`bone: 'forearmL'`); a vertex follows the
// bones of the shapes that made it, in the shares they made it (so where an arm blends into a chest the weights blend too).
//
// Then each share is spread along its limb. A limb is a chain of bones (upper arm, forearm, hand; upper leg, lower leg, foot; hips,
// spine, chest, neck, head). Where a vertex lies along the chain decides which bone of it it follows: past the elbow it is the
// forearm's, whatever bone its shape named, and across each joint the change is eased over a short span so the joint bends as a
// curve, not a fold. That is what lets one capsule be a whole arm. A shape marked `rigid` is left on its own bone alone (a sword in
// a hand must not bend at the wrist).
//
//   skin(rig, C, built, { rootBone: 'hips' }) -> { skinIndex: Uint16Array (4 a vertex), skinWeight: Float32Array (4 a vertex), problems }
//   rig: figure/rig.js makeRig(), or anything shaped { bones: [{ name, parent (index or -1), pos: [x, y, z] }] }
const CHAIN = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', upperArmL: 'forearmL', forearmL: 'handL', upperArmR: 'forearmR', forearmR: 'handR', upperLegL: 'lowerLegL', lowerLegL: 'footL', upperLegR: 'lowerLegR', lowerLegR: 'footR',
  trail: 'trail2', cape1: 'cape2', cape2: 'cape3' };      // (what hangs loose is a limb too: long hair in two lengths, a cloak in three)
const TRUNK = new Set(['hips', 'spine', 'chest', 'neck', 'head']);
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the chains of a rig: for each bone, the chain it is on and its place there; for each link, the joint, the way the limb runs through it, and the easing span
export function chains(rig, spans = {}) {
  const bones = rig.bones, n = bones.length, ix = new Map(bones.map((b, i) => [b.name, i])), standard = ix.has('hips'), kids = bones.map(() => []);
  bones.forEach((b, i) => { if (b.parent >= 0) kids[b.parent].push(i); });
  // a custom rig has no names to go by: there a bone with a single child runs on into it
  const next = bones.map((b, i) => standard ? (ix.has(CHAIN[b.name]) && bones[ix.get(CHAIN[b.name])].parent === i ? ix.get(CHAIN[b.name]) : -1) : (kids[i].length === 1 && b.parent >= 0 ? kids[i][0] : -1));
  const head = new Uint8Array(n).fill(1); for (const c of next) if (c >= 0) head[c] = 0;
  const chainOf = new Int32Array(n).fill(-1), placeIn = new Int32Array(n), list = [], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < n; i++) {
    if (!head[i] || next[i] < 0) continue;
    const ids = []; for (let b = i; b >= 0; b = next[b]) ids.push(b);
    const links = [];                                                                         // links[k]: between ids[k] and ids[k + 1]
    for (let k = 0; k + 1 < ids.length; k++) {
      const J = bones[ids[k + 1]].pos; let before = null, after = null;
      for (let q = k; q >= 0 && !before; q--) if (dist(bones[ids[q]].pos, J) > 1e-6) before = bones[ids[q]].pos;                // the joint before this one that is somewhere else (hips and spine start at one point)
      for (let q = k + 2; q < ids.length && !after; q++) if (dist(bones[ids[q]].pos, J) > 1e-6) after = bones[ids[q]].pos;
      if (!before && !after) { links.push(null); continue; }
      const u = [0, 0, 0]; if (before) { const l = dist(J, before); for (let a = 0; a < 3; a++) u[a] += (J[a] - before[a]) / l; } if (after) { const l = dist(after, J); for (let a = 0; a < 3; a++) u[a] += (after[a] - J[a]) / l; }
      const ul = Math.hypot(u[0], u[1], u[2]) || 1, len = Math.min(before ? dist(J, before) : Infinity, after ? dist(after, J) : Infinity), trunk = TRUNK.has(bones[ids[k]].name);
      links.push({ J, u: u.map((v) => v / ul), span: Math.max(1e-4, (spans[bones[ids[k + 1]].name] ?? (trunk ? spans.trunk ?? 0.38 : spans.limb ?? 0.2)) * len) });
    }
    ids.forEach((b, k) => { chainOf[b] = list.length; placeIn[b] = k; }); list.push({ ids, links, g: new Float64Array(ids.length + 1) });
  }
  return { ix, chainOf, placeIn, list };
}

export function skin(rig, C, built, o = {}) {
  const bones = rig.bones, K = chains(rig, o.spans), problems = [], root = K.ix.get(o.rootBone || 'hips') ?? 0, nB = bones.length;
  // each named bone of the model, as a bone of this rig
  const told = new Set(), boneOf = C.bones.map((name) => { if (K.ix.has(name)) return K.ix.get(name); return -1; });
  const instBone = new Int32Array(C.n), instRigid = new Uint8Array(C.n);
  for (let i = 0; i < C.n; i++) {
    const s = C.shapes[C.iShape[i]], b = C.iBone[i] >= 0 ? boneOf[C.iBone[i]] : -2; instBone[i] = b >= 0 ? b : root; instRigid[i] = s.rigid || b < 0 ? 1 : 0;      // a shape that names no bone rides the root bone whole
    if (b === -1 && !told.has(C.bones[C.iBone[i]])) { told.add(C.bones[C.iBone[i]]); problems.push({ id: s.id, path: 'bone', message: `"${s.name}" follows a bone called "${C.bones[C.iBone[i]]}", which this skeleton does not have; it follows ${bones[root].name} instead. The bones are ${bones.map((q) => q.name).join(', ')}` }); }
  }
  const P = built.basePos, nP = P.length / 3, own = built.own, ownW = built.ownW, bi = new Uint16Array(nP * 4), bw = new Float32Array(nP * 4), acc = new Float64Array(nB), used = [];
  for (let v = 0; v < nP; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; used.length = 0; let any = false;
    for (let q = 0; q < 4; q++) {
      const inst = own[v * 4 + q], w = ownW[v * 4 + q]; if (inst < 0 || !(w > 0)) continue; any = true;
      const b = instBone[inst], ch = K.chainOf[b];
      if (ch < 0 || instRigid[inst]) { if (acc[b] === 0) used.push(b); acc[b] += w; continue; }
      // how far past each joint of the chain the vertex is: g[k] is the share that belongs at or beyond bone k
      const L = K.list[ch], g = L.g, m = L.ids.length; g[0] = 1;
      for (let k = 1; k < m; k++) { const ln = L.links[k - 1]; g[k] = ln ? Math.min(g[k - 1], ease(-ln.span, ln.span, (x - ln.J[0]) * ln.u[0] + (y - ln.J[1]) * ln.u[1] + (z - ln.J[2]) * ln.u[2])) : 0; }
      g[m] = 0;
      for (let k = 0; k < m; k++) { const share = (g[k] - g[k + 1]) * w; if (share > 0) { const bb = L.ids[k]; if (acc[bb] === 0) used.push(bb); acc[bb] += share; } }
    }
    if (!any) { bi[v * 4] = root; bw[v * 4] = 1; continue; }
    // the four heaviest, made to sum to one
    used.sort((p, q) => acc[q] - acc[p] || p - q); let sum = 0; const m = Math.min(4, used.length); for (let k = 0; k < m; k++) sum += acc[used[k]];
    for (let k = 0; k < m; k++) { bi[v * 4 + k] = used[k]; bw[v * 4 + k] = acc[used[k]] / sum; }
    for (const b of used) acc[b] = 0;
  }
  // out to the mesh's vertices (several may share one point)
  const base = built.base, nV = base.length, skinIndex = new Uint16Array(nV * 4), skinWeight = new Float32Array(nV * 4);
  for (let v = 0; v < nV; v++) { const b = base[v] * 4; for (let k = 0; k < 4; k++) { skinIndex[v * 4 + k] = bi[b + k]; skinWeight[v * 4 + k] = bw[b + k]; } }
  return { skinIndex, skinWeight, problems };
}
