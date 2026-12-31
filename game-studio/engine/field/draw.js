// How a page of maths (text.js) is drawn.
//   live      a ray for every pixel, along which one goes by as much as the maths says is free, until the surface is met (sphere tracing). Its shadows and the dark in its hollows are asked of the same maths. It stands among everything else: it is hidden by what is before it, and hides what is behind
//             Where the page has an end and more than a few shapes, the distances are kept in a cube of numbers as well: far from the surface that is read instead, and the maths itself only close to it
//   mesh      triangles found once (mesh.js), lit and coloured at every pixel by the maths: only the outline is coarser. What a phone gets
//   splats    a soft disc at every point of that mesh, turned as the surface is turned: near by a painting, from further off the thing itself. They need not be sorted, since each covers what it covers altogether, grain by grain
//   E.fields = createFields(E, { mats, U, lit, cheap });      E.fields.make(e, made)      made.field: { F, S, draw, reach, cell }      E.fields.update(eye)      E.fields.sun: how soft shadows are
import { THREE, TSL } from '../render/lib.js';
import { KEY_SHADOW_ONLY } from '../render/sky.js';
import { nodesOf } from './shade.js';
import { netOf, cellFor, fineFor } from './mesh.js';
const { Fn, If, Loop, Break, mat4, abs, attribute, cameraFar, cameraNear, cameraPosition, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, exp, float, fract, instancedBufferAttribute, int, length, max, min, mix, normalize, positionGeometry, positionLocal, positionWorld, select, sign, sin, smoothstep, texture3D, uniform, uv, vec2, vec3, vec4, viewZToPerspectiveDepth, screenCoordinate, interleavedGradientNoise, output } = TSL; void sin; void fract; void select; void vec2; void attribute; void positionLocal; void Break;
const STEPS = { minimal: 48, low: 56, medium: 80, high: 112, ultra: 150 };

export function createFields(E, { mats, U, lit, cheap }) {
  const kept = new Map(), live = new Set(), M4 = new THREE.Matrix4(), V3 = new THREE.Vector3();
  const byObject = (value, set) => uniform(value).onObjectUpdate(({ object }, self) => set(object, self));
  // ---- what every way of drawing it shares: at a place P of the page's own space, how it looks and how the light falls on it
  function dress(m, N, where, toWorld, o = {}) {      // where() -> vec4(place, how far along the ray it was met; below nothing: not at all), asked within one function whose answers come back as sixteen numbers
    const S = Fn(() => {
      const hit = where().toVar(), P = hit.xyz, eps = o.eps ? o.eps(hit) : float(0.004); hit.w.lessThan(0).discard();
      const ids = N.look(P).toVar(), n = N.normal(P, eps).toVar(), t = N.paint(P, n, ids);
      // the dark in hollows: how much nearer the surface is, some way out along its own direction, than it would be from a flat one
      const s = float(0).toVar(), w = float(1).toVar(); for (const h of [0.06, 0.18, 0.42, 0.9]) { s.addAssign(max(float(h).sub(N.map(P.add(n.mul(h)))), 0).mul(w).div(h)); w.mulAssign(0.62); } const dark = clamp(float(1).sub(s.mul(0.52)), 0.12, 1);
      return mat4(vec4(P, hit.w), vec4(n, dark), vec4(t.color, t.bump), vec4(t.more, 1));
    })().toVar(), c = (i) => S.element(int(i)), P = c(0).xyz, n = c(1).xyz, bump = c(2).w, more = c(3), world = toWorld.mul(vec4(P, 1)).xyz, nw = normalize(toWorld.mul(vec4(n, 0)).xyz);
    // (the grain's height, seen across the picture, leans the surface: as in materials.js, but by where the ray met it)
    m.normalNode = Fn(() => { const nv = normalize(cameraViewMatrix.mul(vec4(nw, 0)).xyz).toVar(), v = cameraViewMatrix.mul(vec4(world, 1)).xyz.toVar(), sx = dFdx(v), sy = dFdy(v), r1 = cross(sy, nv), r2 = cross(nv, sx), det = dot(sx, r1).toVar(), hx = dFdx(bump).toVar(), hy = dFdy(bump).toVar(), g = sign(det).mul(r1.mul(hx).add(r2.mul(hy))).mul(exp(v.z.div(16))); return select(abs(hx).add(abs(hy)).lessThan(0.05), normalize(nv.mul(abs(det)).sub(g).add(nv.mul(1e-9))), nv); })();
    m.colorNode = c(2).xyz; m.roughnessNode = clamp(more.x, 0.04, 1); m.metalnessNode = more.y; m.emissiveNode = c(2).xyz.mul(more.z); m.aoNode = c(1).w; return { P, n, world, nw };
  }
  // towards the sun: how closely the way passes by something says how much of its light gets by (the k*h/t way)
  const sunward = (N, P, n, toField) => Fn(() => { const d = normalize(toField.mul(vec4(U.sunDir, 0)).xyz).toVar(), o = P.add(n.mul(0.02)).toVar(), t = float(0.05).toVar(), s = float(1).toVar(); Loop({ start: int(0), end: int(E.tier === 'medium' ? 20 : 34), type: 'int', condition: '<' }, () => { const h = N.map(o.add(d.mul(t))).toVar(); s.assign(min(s, h.mul(14).div(t))); t.addAssign(clamp(h, 0.03, 2.5)); If(s.lessThan(0.004).or(t.greaterThan(40)), () => { Break(); }); }); const q = clamp(s, 0, 1); return q.mul(q).mul(float(3).sub(q.mul(2))); });
  const hazed = (m, world) => { m.fog = false; const air = E.three?.sky?.air; if (!air) return; m.outputNode = Fn(() => { const d = normalize(world.sub(cameraPosition)); return vec4(mix(output.rgb, air.colour(d), air.hides(world)), output.a); })(); };
  const matrixOf = (which) => byObject(new THREE.Matrix4(), (object, self) => { const f = object.userData.field; if (f) self.value.copy(which === 'world' ? f.node.matrixWorld : f.inverse); });

  // ---- live: the ray
  function marching(K) {
    const N = K.N, m = new THREE.MeshStandardNodeMaterial(), toWorld = matrixOf('world'), toField = matrixOf('field'), lo = byObject(new THREE.Vector3(), (o, s) => s.value.copy(o.userData.field.lo)), hi = byObject(new THREE.Vector3(), (o, s) => s.value.copy(o.userData.field.hi)), steps = STEPS[E.tier] || 80, tex = K.cube ? texture3D(K.cube.tex, vec3(0)) : null;
    const rough = tex ? (p) => { const q = p.sub(vec3(...K.cube.at)).div(vec3(...K.cube.size)); return texture3D(K.cube.tex, clamp(q, 0, 1)).level(0).r; } : null;
    const hit = () => {
      const wd = normalize(positionWorld.sub(cameraPosition)).toVar(), ro = toField.mul(vec4(cameraPosition, 1)).xyz.toVar(), rv = toField.mul(vec4(wd, 0)).xyz.toVar(), k = length(rv).toVar(), rd = rv.div(k).toVar(), inv = vec3(1).div(rd.add(vec3(1e-7))).toVar(), a = lo.sub(ro).mul(inv).toVar(), b = hi.sub(ro).mul(inv).toVar(), p0 = min(a, b), p1 = max(a, b), t = max(max(p0.x, max(p0.y, p0.z)), 0.02).toVar(), end = min(p1.x, min(p1.y, p1.z)).toVar(), found = float(-1).toVar(), eps = float(1.1).div(U.tall ?? float(900)).toVar(); void sign;
      Loop({ start: int(0), end: int(steps), type: 'int', condition: '<' }, () => { const p = ro.add(rd.mul(t)).toVar(), d = float(0).toVar(); if (rough) { d.assign(rough(p).sub(K.cube.cell * 0.9)); If(d.lessThan(K.cube.cell * 0.8), () => { d.assign(N.map(p)); }); } else d.assign(N.map(p)); If(d.lessThan(eps.mul(t).add(0.0006)), () => { found.assign(t); Break(); }); t.addAssign(d); If(t.greaterThan(end), () => { Break(); }); });
      // (where the steps ran out along a grazing look, what one stands nearly on is taken for met)
      If(found.lessThan(0).and(t.lessThan(end)), () => { const d = N.map(ro.add(rd.mul(t))); If(d.lessThan(eps.mul(t).mul(3).add(0.002)), () => { found.assign(t); }); }); return vec4(ro.add(rd.mul(max(found, 0))), found);
    }, D = dress(m, N, hit, toWorld, { eps: (h) => clamp(h.w.mul(0.0012), 0.0015, 0.05) }), P = D.P; m.side = THREE.BackSide; m.name = 'maths';
    m.depthNode = Fn(() => { const z = cameraViewMatrix.mul(vec4(D.world, 1)).z; return viewZToPerspectiveDepth(z, cameraNear, cameraFar); })();
    if (K.casts) { m.receivedShadowPositionNode = D.world.add(D.nw.mul(K.cell * 0.7)); m.receivedShadowNode = Fn(([s]) => s.mul(sunward(N, P, D.n, toField)())); } hazed(m, D.world); return m;
  }
  // ---- the mesh: the maths at every pixel, on triangles
  function skinned(K, tiled) { const N = K.N, m = new THREE.MeshStandardNodeMaterial(), toWorld = matrixOf('world'), here = tiled ? positionGeometry.add(attribute('tile', 'vec3')) : positionGeometry, at = here.toVarying('vField'); if (tiled) m.positionNode = here; const D = dress(m, N, () => { const P = at.toVar(), near = N.map(P), n = N.normal(P, float(K.cell * 0.2)); return vec4(P.sub(n.mul(near)), 1); }, toWorld, { eps: () => float(Math.max(0.004, K.cell * 0.12)) }); m.name = 'maths on a mesh'; hazed(m, positionWorld); void D; return m; }
  // ---- splats: discs, each covering by grains what a soft brush would
  function splatted(K) {
    const m = new THREE.MeshStandardNodeMaterial(), at = instancedBufferAttribute(K.points.at, 'vec4'), nn = instancedBufferAttribute(K.points.normal, 'vec3'), cc = instancedBufferAttribute(K.points.color, 'vec4'), up = select(abs(nn.y).lessThan(0.95), vec3(0, 1, 0), vec3(1, 0, 0)), a = normalize(cross(up, nn)), b = cross(nn, a), corner = positionGeometry.xy.mul(at.w);
    m.positionNode = at.xyz.add(a.mul(corner.x)).add(b.mul(corner.y)); m.normalNode = normalize(cameraViewMatrix.mul(vec4(matrixOf('world').mul(vec4(nn, 0)).xyz, 0)).xyz).toVarying(); m.colorNode = cc.rgb.toVarying(); m.roughnessNode = cc.a.toVarying(); m.side = THREE.DoubleSide;
    const r = length(uv().sub(0.5)).mul(2), soft = exp(r.mul(r).mul(-3.2)), grain = interleavedGradientNoise(screenCoordinate.xy.add(U.time.mul(37).floor().mul(5.588))); m.maskNode = r.lessThan(1).and(soft.greaterThan(grain.mul(0.72).add(0.04))); m.name = 'splats'; void smoothstep; return m;
  }

  // ---- what is kept for a page: its maths for the card, its mesh, its cube of distances; one for all that are made from it
  function keep(field) {
    const key = field.key; let K = kept.get(key); if (K) return K; const { F, S } = field, box = S.box || [-field.reach, -Math.min(field.reach, 40), -field.reach, field.reach, Math.min(field.reach, 60), field.reach], b = field.walk || box; K = { F, S, box, N: null, cell: fineFor(b, F, E.LOW ? 74 : 104, 320), mats: {}, uses: 0, casts: !cheap }; if (!S.box) K.cell = Math.max(0.25, cellFor(b, 220)); kept.set(key, K);
    K.net = (iso = 0, colours = false, cell = K.cell) => netOf(S, { box: b, cell, iso, colours: colours ? F : null, most: 260000 });
    K.geometry = () => (K.geo ||= geometryOf(K.net())); K.caster = () => { if (!K.dark) { const c = K.cell * 1.7; K.dark = geometryOf(K.net(-c * 0.55, false, c)); } return K.dark; };
    K.maths = () => (K.N ||= nodesOf(F, Math.max(...box.map(Math.abs)))); return K;
  }
  const geometryOf = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(n.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n.normal, 3)); if (n.color) g.setAttribute('color', new THREE.BufferAttribute(n.color, 3)); g.setIndex(new THREE.BufferAttribute(n.index, 1)); g.userData.tris = n.index.length / 3; return g; };
  function cubeOf(K) {      // distances at every corner of a cube of at most 64 a side, as half floats
    const b = K.box, w = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], cell = Math.max(...w) / 58, n = w.map((s) => Math.ceil(s / cell) + 3), at = b.slice(0, 3).map((v) => v - cell), size = n.map((v) => v * cell), D = new Uint16Array(n[0] * n[1] * n[2]); let i = 0; for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) D[i++] = THREE.DataUtils.toHalfFloat(Math.min(100, K.S.at(at[0] + (x + 0.5) * cell, at[1] + (y + 0.5) * cell, at[2] + (z + 0.5) * cell)));
    const tex = new THREE.Data3DTexture(D, ...n); tex.format = THREE.RedFormat; tex.type = THREE.HalfFloatType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 2; tex.needsUpdate = true; return { tex, at, size, cell };
  }
  function pointsOf(K) { const n = K.net(0, true, K.cell * (E.LOW ? 1.5 : 0.9)), N = n.position.length / 3, at = new Float32Array(N * 4), c = new Float32Array(N * 4); for (let i = 0; i < N; i++) { at.set([n.position[i * 3], n.position[i * 3 + 1], n.position[i * 3 + 2], n.cell * 1.25], i * 4); c.set([n.color[i * 3], n.color[i * 3 + 1], n.color[i * 3 + 2], n.more[i * 3]], i * 4); } return { at: new THREE.InstancedBufferAttribute(at, 4), normal: new THREE.InstancedBufferAttribute(n.normal, 3), color: new THREE.InstancedBufferAttribute(c, 4), n: N }; }
  const plain = () => { const m = new THREE.MeshLambertNodeMaterial(); m.vertexColors = true; return m; };

  // the tiles about whoever looks: near ones fine, the rest coarse, and none behind them
  const FR = new THREE.Frustum(), BX = new THREE.Box3(); function lay(f, eye) {
    const { w, d, sets } = f.tiles, cam = E.three.camera; V3.set(...eye).applyMatrix4(f.inverse); M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(f.node.matrixWorld); FR.setFromProjectionMatrix(M4); const ci = Math.floor(V3.x / w), cj = Math.floor(V3.z / d), far = Math.min(f.reach, 130), ni = Math.ceil(far / w), nj = Math.ceil(far / d), n = [0, 0], key = [];
    for (let j = -nj; j <= nj; j++) for (let i = -ni; i <= ni; i++) { const x = (ci + i) * w, z = (cj + j) * d, near = Math.max(Math.abs(i), Math.abs(j)) <= 1, s = near ? 0 : 1; BX.min.set(x, -20, z); BX.max.set(x + w, 60, z + d); if (!near && !FR.intersectsBox(BX)) continue; if (n[s] >= 400) continue; key.push(s, ci + i, cj + j); sets[s].a.setXYZ(n[s]++, x, 0, z); } const k = key.join(); if (k === f.laid) return; f.laid = k; sets.forEach((q, s) => { q.g.instanceCount = n[s]; q.a.needsUpdate = true; q.mesh.visible = n[s] > 0; });
  }
  const O = {
    get stats() { return { pages: kept.size, drawn: live.size }; },
    // which way a page is drawn on this device when it does not say itself
    wayOf(field) { if (cheap) return 'plain'; if (field.draw !== 'auto') return field.draw; return E.LOW || E.tier === 'low' || E.tier === 'minimal' ? 'mesh' : 'live'; },
    make(e, made) {
      const field = made.field, K = keep(field), way = O.wayOf(field), node = e.node, own = { node, inverse: new THREE.Matrix4(), lo: new THREE.Vector3(...K.box.slice(0, 3)), hi: new THREE.Vector3(...K.box.slice(3)), endless: !field.S.box, reach: field.reach, way }; e.field = own; e.shared = true; K.uses++;
      const put = (mesh) => { mesh.userData.field = own; mesh.userData.plain = true; node.add(mesh); return mesh; };
      if (way === 'plain') { K.flat ||= geometryOf(K.net(0, true, K.cell * 1.6)); e.mesh = put(lit(new THREE.Mesh(K.flat, K.mats.plain ||= plain()), false)); e.tris = K.flat.userData.tris; }
      else if (way === 'mesh' && field.F.period) {      // one tile, near and far, put down again and again round whoever looks
        K.maths(); const [w, d] = field.F.period, [, y0, , , y1] = K.box, half = Math.max(w, d); own.tiles = { w, d, sets: [Math.max(0.24, half / 60), Math.max(0.6, half / 24)].map((cell, i) => { const g0 = (K['tile' + i] ||= geometryOf(netOf(field.S, { box: [0, Math.max(y0, -4), 0, w, Math.min(y1, 40), d], cell, most: 120000 }))), g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); const a = new THREE.InstancedBufferAttribute(new Float32Array(3 * 400), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tile', a); g.instanceCount = 0; const mesh = put(lit(new THREE.Mesh(g, K.mats.tiles ||= skinned(K, true)), i === 0)); mesh.frustumCulled = false; return { a, g, mesh, tris: g0.userData.tris }; }) }; e.mesh = own.tiles.sets[0].mesh; e.tris = own.tiles.sets[0].tris; }
      else if (way === 'mesh') { K.maths(); e.mesh = put(lit(new THREE.Mesh(K.geometry(), K.mats.mesh ||= skinned(K)), !e.noShadow)); e.tris = K.geo.userData.tris; }
      else if (way === 'splats') { K.points ||= pointsOf(K); const g = new THREE.InstancedBufferGeometry(); g.index = QUAD.index; for (const k in QUAD.attributes) g.setAttribute(k, QUAD.attributes[k]); g.instanceCount = K.points.n; e.mesh = put(lit(new THREE.Mesh(g, K.mats.splats ||= splatted(K)), false)); e.mesh.frustumCulled = false; e.tris = K.points.n * 2; }
      else { K.maths(); if (!K.cube && field.S.box && field.F.shapes > 3) K.cube = cubeOf(K); own.proxy = e.mesh = put(lit(new THREE.Mesh(BOX, K.mats.live ||= marching(K)), false)); e.mesh.frustumCulled = !own.endless; if (!own.endless) { const s = own.hi.clone().sub(own.lo); e.mesh.scale.copy(s); e.mesh.position.copy(own.lo).addScaledVector(s, 0.5); } e.tris = 12; }
      if (way !== 'mesh' && way !== 'plain' && !e.noShadow && K.casts) { const twin = put(new THREE.Mesh(K.caster(), O.dark ||= new THREE.MeshBasicNodeMaterial())); twin.castShadow = true; twin.receiveShadow = false; twin.layers.set(KEY_SHADOW_ONLY); }
      live.add(e); const was = e.onRemove; e.onRemove = () => { was?.(); live.delete(e); if (--K.uses <= 0) { kept.delete(field.key); for (const m of Object.values(K.mats)) m.dispose(); K.geo?.dispose(); K.dark?.dispose(); K.tile0?.dispose(); K.tile1?.dispose(); K.flat?.dispose(); K.cube?.tex.dispose(); } }; return e;
    },
    // where a page without end is looked at from: the box one looks into goes along
    update(eye) { for (const e of live) { const f = e.field; e.node.updateMatrixWorld(); f.inverse.copy(e.node.matrixWorld).invert(); if (f.tiles) lay(f, eye); if (!f.endless || !f.proxy) continue; V3.set(...eye).applyMatrix4(f.inverse); f.lo.set(V3.x - f.reach, Math.max(V3.y - f.reach, -400), V3.z - f.reach); f.hi.set(V3.x + f.reach, V3.y + f.reach, V3.z + f.reach); f.proxy.position.copy(V3); f.proxy.scale.setScalar(f.reach * 2); f.proxy.updateMatrix(); f.proxy.updateMatrixWorld(true); } void M4; },
  };
  return O;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), QUAD = new THREE.PlaneGeometry(2, 2);
