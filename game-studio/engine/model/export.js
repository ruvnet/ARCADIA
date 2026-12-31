// A built model written out for other tools: Wavefront OBJ (text, with vertex colours the common way, r g b after each position),
// and binary glTF 2.0 (.glb) with positions, normals, linear vertex colours, one material for each finish in use, and, when the
// model was built with a rig, its joints, weights and skeleton, ready to be posed.
//
//   toOBJ(built) -> string        toGLB(built, { name }) -> Uint8Array
import { FINISHES, FINISH_NAMES } from './sdf.js';

const toSRGB = (v) => { v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const n6 = (v) => +v.toFixed(6);

export function toOBJ(built, o = {}) {
  const m = built.mesh, P = m.position, N = m.normal, C = m.color, I = m.index, out = [`# ${o.name || built.def?.label || 'model'}, made in Arcadia. Metres, +y up. Colours after each position are sRGB.`, `o ${String(o.name || built.def?.label || 'model').replace(/\s+/g, '_')}`];
  for (let i = 0; i < P.length; i += 3) out.push(`v ${n6(P[i])} ${n6(P[i + 1])} ${n6(P[i + 2])} ${+toSRGB(C[i]).toFixed(4)} ${+toSRGB(C[i + 1]).toFixed(4)} ${+toSRGB(C[i + 2]).toFixed(4)}`);
  for (let i = 0; i < N.length; i += 3) out.push(`vn ${+N[i].toFixed(5)} ${+N[i + 1].toFixed(5)} ${+N[i + 2].toFixed(5)}`);
  for (let i = 0; i < I.length; i += 3) out.push(`f ${I[i] + 1}//${I[i] + 1} ${I[i + 1] + 1}//${I[i + 1] + 1} ${I[i + 2] + 1}//${I[i + 2] + 1}`);
  return out.join('\n') + '\n';
}

export function toGLB(built, o = {}) {
  const m = built.mesh, nV = m.position.length / 3, name = String(o.name || built.def?.label || 'model'), views = [], accessors = [], chunks = []; let offset = 0;
  // one stretch of the binary part, padded to four bytes, and the accessor that describes it
  const add = (arr, type, componentType, count, extra = {}, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - bytes.length % 4) % 4; views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(bytes); if (pad) chunks.push(new Uint8Array(pad)); offset += bytes.length + pad; accessors.push({ bufferView: views.length - 1, componentType, count, type, ...extra }); return accessors.length - 1;
  };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < nV * 3; i++) { const v = m.position[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  if (!nV) { lo.fill(0); hi.fill(0); }
  const attributes = { POSITION: add(m.position, 'VEC3', 5126, nV, { min: lo, max: hi }, 34962), NORMAL: add(m.normal, 'VEC3', 5126, nV, {}, 34962), COLOR_0: add(m.color, 'VEC3', 5126, nV, {}, 34962), _SURFACE: add(m.surface, 'VEC4', 5126, nV, {}, 34962) };
  const rig = m.skinIndex && built.rig ? built.rig : null;
  if (rig) { attributes.JOINTS_0 = add(m.skinIndex, 'VEC4', 5123, nV, {}, 34962); attributes.WEIGHTS_0 = add(m.skinWeight, 'VEC4', 5126, nV, {}, 34962); }
  // triangles sorted by finish, so each finish can be its own material
  const byFinish = new Map(), sum = new Map();
  for (let t = 0; t < m.index.length; t += 3) { const f = Math.round(m.surface[m.index[t] * 4 + 3]); if (!byFinish.has(f)) { byFinish.set(f, []); sum.set(f, [0, 0, 0, 0, 0, 0, 0]); } byFinish.get(f).push(m.index[t], m.index[t + 1], m.index[t + 2]);
    const s = sum.get(f), v = m.index[t]; s[0] += m.surface[v * 4]; s[1] += m.surface[v * 4 + 1]; s[2] += m.surface[v * 4 + 2]; s[3] += m.color[v * 3]; s[4] += m.color[v * 3 + 1]; s[5] += m.color[v * 3 + 2]; s[6]++; }
  const materials = [], primitives = [];
  for (const f of [...byFinish.keys()].sort((a, b) => a - b)) {
    const idx = Uint32Array.from(byFinish.get(f)), s = sum.get(f), k = 1 / s[6], fname = FINISH_NAMES[f] || 'matte', glow = Math.min(1, s[2] * k), mat = { name: fname, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, fname === 'glass' ? 0.35 : 1], metallicFactor: n6(s[1] * k), roughnessFactor: n6(s[0] * k) } };
    if (glow > 0) mat.emissiveFactor = [n6(Math.min(1, s[3] * k * glow)), n6(Math.min(1, s[4] * k * glow)), n6(Math.min(1, s[5] * k * glow))]; if (fname === 'glass') mat.alphaMode = 'BLEND';
    materials.push(mat); primitives.push({ attributes, indices: add(idx, 'SCALAR', 5125, idx.length, {}, 34963), material: materials.length - 1, mode: 4 });
  }
  const nodes = [{ name, mesh: 0 }], json = { asset: { version: '2.0', generator: 'Arcadia model' }, scene: 0, scenes: [{ name, nodes: [0] }], nodes, meshes: [{ name, primitives }], materials, accessors, bufferViews: views, buffers: [{ byteLength: 0 }], extras: { finishes: FINISH_NAMES, surface: '_SURFACE is roughness, metalness, glow, finish number' } };
  if (!primitives.length) { delete json.meshes; delete nodes[0].mesh; delete json.materials; }
  if (rig) {
    const nB = rig.bones.length, ibm = new Float32Array(nB * 16), first = nodes.length, roots = [];
    rig.bones.forEach((b, i) => { const p = b.parent >= 0 ? rig.bones[b.parent].pos : [0, 0, 0]; nodes.push({ name: b.name, translation: [n6(b.pos[0] - p[0]), n6(b.pos[1] - p[1]), n6(b.pos[2] - p[2])] }); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.pos[0], -b.pos[1], -b.pos[2], 1], i * 16); });
    rig.bones.forEach((b, i) => { if (b.parent >= 0) (nodes[first + b.parent].children ||= []).push(first + i); else roots.push(first + i); });
    json.skins = [{ name: name + ' skeleton', joints: rig.bones.map((b, i) => first + i), inverseBindMatrices: add(ibm, 'MAT4', 5126, nB), ...(roots.length === 1 ? { skeleton: roots[0] } : {}) }]; nodes[0].skin = 0; json.scenes[0].nodes.push(...roots);
  }
  json.buffers[0].byteLength = offset;
  if (!offset) delete json.buffers;
  let text = JSON.stringify(json); while (text.length % 4) text += ' ';
  const jb = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); jb[i] = c < 128 ? c : 63; }      // names are kept to plain ASCII in the file
  const total = 12 + 8 + jb.length + (offset ? 8 + offset : 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true); dv.setUint32(12, jb.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(jb, 20);
  if (offset) { let p = 20 + jb.length; dv.setUint32(p, offset, true); dv.setUint32(p + 4, 0x004e4942, true); p += 8; for (const c of chunks) { out.set(c, p); p += c.length; } }
  return out;
}
export { FINISHES };
