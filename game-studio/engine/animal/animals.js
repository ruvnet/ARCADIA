// Animals that came from a generator or a sculptor as one surface with pictures of its own, and were given the four-legged skeleton
// (skeleton.js) by tools/animals. What moves them is worked out in stride.js; here is what is drawn.
//
//   E.animals.know(manifest.animals)        { id: { label, kind, height, dir, bones, marks, bind, lods, textures, own } }
//   E.animals.rig(id)                       its skeleton (skeleton.js makeBeast)
//   E.animals.body({ id, coat, saddle, size })      a body to be seen in: empty until its files have come (saddle false: with the back that is under it)
//        B.place(x, y, z, yaw)   B.pose(stance)   B.hidden   B.tint   B.destroy()
import { THREE, TSL } from '../render/lib.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { patient } from '../net.js';
import { unpack } from '../figure/persons.js';
import { toLinear } from '../render/geometry.js';
import { makeBeast, BONE, NECK } from './skeleton.js';
import { COATS } from './coats.js';
const { texture, uv, attribute, uniform, vec2, vec3, float, mix, clamp, dot, select, frontFacing, normalMap } = TSL;

const NONE = new THREE.Vector4(0, 0, 0, 0), LUM = [0.2126, 0.7152, 0.0722];
// the coat: its own picture, each of its three parts taken towards the colour it is dyed, by as much as that part is there (attribute `dye`)
function coatOf(E, tex, d) {
  const cheap = E.SOFT || !(tex.orm || tex.rough), U = E.three.U, part = attribute('dye', 'vec4'), alb = texture(tex.albedo, uv(0)).rgb, lum = dot(alb, vec3(...LUM)), inside = select(frontFacing, 1, 0.25), tint = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.tint || NONE); });
  let c = alb; [part.x, part.y, part.z].forEach((share, i) => { const dye = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.coat?.[i] || NONE); }), own = d.own?.[i] || [0.1, 0.1, 0.1], m = own[0] * LUM[0] + own[1] * LUM[1] + own[2] * LUM[2]; c = mix(c, dye.rgb.mul(lum.div(m).pow(0.8)), share.mul(dye.a)); });
  c = mix(c, tint.rgb, tint.a.mul(0.6)).mul(inside); const glow = tint.rgb.mul(tint.a).mul(0.35), CLAY = vec3(0.45, 0.445, 0.435);
  if (cheap) { const m = new THREE.MeshLambertNodeMaterial(); m.colorNode = mix(c, CLAY, U.clay); m.emissiveNode = glow; m.setupEnvironment = () => null; m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; m.name = 'animal'; return m; }
  const m = new THREE.MeshStandardNodeMaterial(), orm = tex.orm ? texture(tex.orm, uv(0)).rgb : vec3(1, tex.rough, 0), held = float(1).sub(U.clay); m.name = 'animal'; m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide;
  m.colorNode = mix(c, CLAY, U.clay); m.roughnessNode = mix(clamp(orm.g, 0.05, 1), 0.85, U.clay); m.metalnessNode = orm.b.mul(held); m.aoNode = mix(orm.r, 1, U.clay); if (tex.normal) m.normalNode = normalMap(texture(tex.normal, uv(0)), vec2(held)); m.emissiveNode = glow; return m;
}

export function createAnimals(E, o = {}) {
  const base = o.base || '', wait = o.patience, known = new Map(), rigs = new Map(), invs = new Map(), worn = new Map(), bare = new Map(); let coming = 0;
  const picture = async (url, srgb) => o.texture(await createImageBitmap(await patient(base + url, { wait, name: url }), { colorSpaceConversion: 'none' }), srgb);
  async function fetchWear(id) {
    const d = known.get(id); if (!d) throw new Error(`no animal called "${id}"`); await MeshoptDecoder.ready;
    const L = d.lods[Math.min(d.lods.length - 1, E.SOFT ? 2 : E.LOW ? 1 : 0)], T = (E.SOFT || E.LOW) && d.small ? d.small : d.textures, [text, albedo, normal, orm] = await Promise.all([patient(base + d.dir + L.file, { wait, name: L.file }).then((r) => r.text()), picture(d.dir + T.albedo, true), E.SOFT ? null : picture(d.dir + T.normal, false), E.SOFT ? null : picture(d.dir + T.orm, false)]);
    return { geometry: surface(d, L, text), tex: { albedo, normal, orm }, triangles: L.triangles, body: L.body, keep: L.bare };
  }
  // without its saddle: the same surface less what is worn, and the back that lies under it, with a picture of its own (tools/animals/bare.py)
  async function fetchBare(id) {
    const d = known.get(id), [w, text, albedo] = await Promise.all([A.wear(id), patient(base + d.dir + d.bare.file, { wait, name: d.bare.file }).then((r) => r.text()), picture(d.dir + d.bare.picture, true)]), g = new THREE.BufferGeometry(); for (const n in w.geometry.attributes) g.setAttribute(n, w.geometry.attributes[n]);
    g.setIndex(new THREE.BufferAttribute(w.geometry.index.array.slice(0, w.keep * 3), 1)); g.boundingSphere = w.geometry.boundingSphere; g.boundingBox = w.geometry.boundingBox; return { geometry: g, tex: w.tex, triangles: w.keep + d.bare.triangles, back: { geometry: surface(d, d.bare, text), tex: { albedo, rough: d.bare.rough || 0.8 } } };
  }
  function surface(d, L, text) {
    const s = unpack(L, text), g = new THREE.BufferGeometry(), bin = atob(text.trim()), [at, len] = L.streams.dye, raw = new Uint8Array(len), dye = new Uint8Array(L.vertices * 4); for (let i = 0; i < len; i++) raw[i] = bin.charCodeAt(at + i); MeshoptDecoder.decodeVertexBuffer(dye, L.vertices, 4, raw);
    for (const [name, a, n] of [['position', s.P, 3], ['normal', s.N, 3], ['uv', s.U, 2], ['skinIndex', s.J, 4], ['skinWeight', s.W, 4]]) g.setAttribute(name, new THREE.BufferAttribute(a, n)); g.setAttribute('dye', new THREE.BufferAttribute(dye, 4, true)); g.setIndex(new THREE.BufferAttribute(s.I, 1));
    const h = d.height; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h * 0.6, 0), h * 1.35); g.boundingBox = new THREE.Box3(new THREE.Vector3(-h, -0.4, -h * 1.3), new THREE.Vector3(h, h * 1.9, h * 1.4)); return g;
  }
  const A = {
    know(list) { for (const [id, d] of Object.entries(list || {})) known.set(id, d); }, has: (id) => known.has(id), about: (id) => known.get(id) || null, ids: () => [...known.keys()], coming: () => coming,
    rig(id) { if (!rigs.has(id)) rigs.set(id, makeBeast(known.get(id))); return rigs.get(id); },
    inverses(id) { if (!invs.has(id)) { const b = known.get(id).bind, one = new THREE.Vector3(1, 1, 1); invs.set(id, b.pos.map((p, i) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion(...b.turn[i]), one).invert())); } return invs.get(id).map((m) => m.clone()); },
    wear(id) { if (!worn.has(id)) { coming++; worn.set(id, fetchWear(id).catch((err) => { worn.delete(id); throw err; }).finally(() => { coming--; })); } return worn.get(id); },
    bare(id) { if (!bare.has(id)) { coming++; bare.set(id, fetchBare(id).catch((err) => { bare.delete(id); throw err; }).finally(() => { coming--; })); } return bare.get(id); },
    body: (look) => createBeastBody(E, A, look),
  };
  return A;
}

function createBeastBody(E, A, look = {}) {
  const id = look.id, R = A.rig(id), about = A.about(id), root = new THREE.Group(), parent = look.parent || E.three.world, bones = R.bones.map((b) => { const n = new THREE.Bone(); n.name = b.name; return n; });
  R.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : R.bones[b.parent].pos; bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]); if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  root.name = 'animal:' + id; root.add(bones[0]); root.scale.setScalar(look.size || 1); parent.add(root); const skeleton = new THREE.Skeleton(bones, A.inverses(id)), hips = bones[BONE.hips], rest = hips.position.clone(), neck = NECK.map((i) => [bones[i], bones[i].position.clone()]), own = []; let meshes = [], tint = null, gone = false; const naked = look.saddle === false && !!about.bare;
  const lin = (c) => new THREE.Vector4(toLinear(c[0]), toLinear(c[1]), toLinear(c[2]), 1), dyes = (coat) => { const c = COATS[coat]; return c ? [lin(c.coat), lin(c.legs), lin(c.hair)] : null; };
  const B = { root, bones, rig: R, id, ready: false, hidden: false, height: R.height * (look.size || 1), triangles: 0 };
  A[naked ? 'bare' : 'wear'](id).then((w) => {
    if (gone) return; for (const part of w.back ? [w, w.back] : [w]) { const m = coatOf(E, part.tex, about), mesh = new THREE.SkinnedMesh(part.geometry, m); own.push(m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.bind(skeleton, new THREE.Matrix4()); mesh.boundingSphere = part.geometry.boundingSphere.clone(); mesh.boundingBox = part.geometry.boundingBox.clone(); mesh.userData.coat = dyes(look.coat); meshes.push(mesh); root.add(mesh); }
    if (tint) B.tint = tint; B.ready = true; B.triangles = w.triangles; E.wake?.(); look.onReady?.(B);
  }).catch((err) => console.error('could not bring', id, err));
  Object.defineProperty(B, 'tint', { get: () => tint, set: (c) => { tint = c; for (const mesh of meshes) mesh.userData.tint = c ? new THREE.Vector4(toLinear(c[0]), toLinear(c[1]), toLinear(c[2]), c[3] ?? 1) : null; } });
  B.place = (x, y, z, yaw) => { root.position.set(x, y, z); root.rotation.y = yaw; };
  B.pose = (st) => { root.visible = !B.hidden; if (B.hidden) return; const q = st.quat; for (let i = 0; i < bones.length; i++) bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); hips.position.set(rest.x + st.move[0], rest.y + st.move[1], rest.z + st.move[2]); for (const [b, p] of neck) b.position.copy(p).multiplyScalar(1 + (st.stretch || 0)); };
  B.destroy = () => { gone = true; for (const m of own) m.dispose(); parent.remove(root); skeleton.dispose(); };
  return B;
}
