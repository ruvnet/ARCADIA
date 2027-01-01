// Animals of one kind, drawn all at once: one mesh, bent for each by its own bones. The bones of all of them lie in one small picture of plain numbers, a row
// to an animal (three rows of a matrix to a bone), so a school of twenty koi is two draws, their bodies and their fins, however they swim.
//
//   const H = createHerd(E, { name, mesh, bones, most, water });      mesh: creatures/hide.js      water: render/underwater.js, for what swims
//   H.M      where the bones are written: animal i from i * bones * 12 on (what koi.pose does)      H.next()  before that, each frame
//   H.show(n)      hands over the first n of them      H.own(i, { tint, metal })      H.coats(w, h); H.coat(i, rgba)      a painted skin for each
//
// The frame before is kept beside this one, so that what smooths the picture over time knows how far every point of a beating tail has gone.
import { THREE, TSL } from './lib.js';
import { plainWater } from './underwater.js';
const { Fn, attribute, textureLoad, texture, ivec2, int, instanceIndex, vec2, vec3, vec4, float, mix, dot, cross, normalize, varying, positionPrevious, positionView, positionWorld, normalView, transformNormalToView, faceDirection, dFdx, dFdy, sign, abs, smoothstep, max, pow, clamp, output, cameraPosition, bufferAttribute, uv } = TSL;

export function createHerd(E, o) {
  const { U, scene } = E.three, { mesh, bones } = o, most = o.most, W = o.water || null, low = plainWater(E), wide = bones * 3, per = bones * 12, all = new Float32Array(wide * 4 * most * 2), H = { M: all.subarray(0, per * most), n: 0, group: new THREE.Group() };
  const tex = new THREE.DataTexture(all, wide, most * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const own = new Float32Array(most * 8), ownBuf = new THREE.InstancedInterleavedBuffer(own, 8); ownBuf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < most; i++) own.set([1, 1, 1, 0, 0, 0, 1, 1], i * 8);
  const tone = bufferAttribute(ownBuf, 'vec4', 8, 0).setInstanced(true), cell = bufferAttribute(ownBuf, 'vec4', 8, 4).setInstanced(true);      // its tint and how much of it is metal; where its coat lies in the sheet
  let coats = null, sheet = null;

  const bone = attribute('bone', 'vec4'), P = attribute('position', 'vec3'), N0 = attribute('normal', 'vec3');
  const four = mesh.joints ? attribute('joints', 'vec4') : null, share4 = four ? attribute('shares', 'vec4') : null;      // (a body with a real skeleton: each corner follows up to four bones: creatures/wild.js)
  const row = (r, before) => { const y = int(instanceIndex).add(before ? most : 0), at = (b) => textureLoad(tex, ivec2(int(b.add(0.5)).mul(3).add(r), y)); if (four) return at(four.x).mul(share4.x).add(at(four.y).mul(share4.y)).add(at(four.z).mul(share4.z)).add(at(four.w).mul(share4.w)); return mix(at(bone.x), at(bone.y), bone.z); };
  const posed = (p, w, before) => { const q = vec4(p, w); return vec3(dot(row(0, before), q), dot(row(1, before), q), dot(row(2, before), q)); };
  const place = Fn((_, builder) => { if (builder.renderer.getMRT()?.has('velocity')) positionPrevious.assign(posed(P, 1, true)); return posed(P, 1, false); });
  const at = varying(uv(0).mul(cell.zw).add(cell.xy)), hue = varying(tone.rgb), metal = varying(tone.w), kind = varying(bone.w), own3 = varying(attribute('color', 'vec3')), nrm = varying(posed(N0, 0, false));

  function material(fins) {
    const m = new (E.SOFT ? THREE.MeshLambertNodeMaterial : THREE.MeshStandardNodeMaterial)(), skin = coats ? sheet : null, picture = o.picture ? texture(o.picture, uv(0)) : skin ? texture(coats, at) : vec4(1); m.name = (o.name || 'herd') + (fins ? ': fins' : ''); m.positionNode = place();
    const base = fins && o.clear ? picture.rgb.mul(own3) : picture.rgb.mul(own3).mul(hue), lines = W ? W.light(positionWorld) : float(1), n = normalize(nrm); let view = transformNormalToView(n);
    if (fins) {
      m.side = THREE.DoubleSide; if (o.wings !== 'solid') { m.forceSinglePass = true; m.transparent = true; m.depthWrite = false; m.opacityNode = clamp(picture.a.mul(o.sheer ?? 1), 0, 1); } view = view.mul(faceDirection);
      const to = normalize(positionWorld.sub(cameraPosition)); m.emissiveNode = base.mul(U.sunColor).mul(pow(max(dot(to, U.sunDir), 0), 3).mul(0.1).add(0.018)).mul(float(1).sub(U.clay));      // (light comes through them)
    } else if (skin && !low) {      // scales: the coat's fourth number is how high the skin stands, a millimetre at most
      const h = picture.a.mul(o.relief ?? 0.0011).mul(smoothstep(7, 1.5, positionView.z.negate())), px = dFdx(positionView), py = dFdy(positionView), r1 = cross(py, view), r2 = cross(view, px), det = dot(px, r1); view = normalize(abs(det).mul(view).sub(sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2)))));
    }
    m.colorNode = mix(base.mul(lines), vec3(0.45, 0.445, 0.435), U.clay); if (!E.SOFT) { m.normalNode = view; m.roughnessNode = fins ? float(0.5) : mix(float(o.rough ?? 0.42), float(0.24), metal); m.metalnessNode = fins ? float(0) : metal.mul(0.72).mul(float(1).sub(U.clay)); }
    if (W && low) m.outputNode = vec4(W.seen(output.rgb, positionWorld), output.a);      // (a phone's water does not look at how deep things lie: they are drawn in its colour from the start)
    void normalView; void kind; void vec2; return m;
  }

  // the body and the fins, from the one mesh
  const parts = o.lods ? o.lods.map((index, l) => ({ fins: false, index, mesh: null, l })) : [false, true].map((fins) => { const I = []; for (let t = 0; t < mesh.index.length; t += 3) if ((mesh.bone[mesh.index[t] * 4 + 3] > 0.5) === fins) I.push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]); if (!I.length) return null; return { fins, index: new Uint16Array(I), mesh: null }; }).filter(Boolean);
  const shape = { position: 3, normal: 3, color: 3, uv: 2, bone: 4, ...(mesh.joints ? { joints: 4, shares: 4 } : {}) };      // (o.lods: the same corners, joined more simply for further off: H.lod says which)
  let level = 0; H.lod = (l) => { level = Math.max(0, Math.min(parts.length - 1, l)); };
  const shared = Object.fromEntries(Object.entries(shape).map(([k, n]) => [k, new THREE.BufferAttribute(mesh[k], n)]));
  const make = () => { for (const p of parts) { if (p.mesh) { p.mesh.material.dispose(); p.mesh.material = material(p.fins); continue; } const g = new THREE.InstancedBufferGeometry(); for (const k in shared) g.setAttribute(k, shared[k]); g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.instanceCount = 0; const m = p.mesh = new THREE.Mesh(g, material(p.fins)); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = !p.fins || !!o.wings; m.receiveShadow = true; m.renderOrder = p.fins ? 3 : 0; m.name = (o.name || 'herd') + (p.fins ? ' fins' : ''); m.visible = false; H.group.add(m); } };
  H.group.name = o.name || 'herd'; H.tris = mesh.tris;
  // a sheet with a cell for each: painted skins, drawn from one texture
  H.coats = (w, h) => { const cols = Math.max(1, Math.ceil(Math.sqrt(most * h / w))), rows = Math.ceil(most / cols); sheet = { w, h, cols, rows, data: new Uint8Array(w * cols * h * rows * 4) }; coats = new THREE.DataTexture(sheet.data, w * cols, h * rows, THREE.RGBAFormat, THREE.UnsignedByteType); coats.generateMipmaps = true; coats.minFilter = THREE.LinearMipmapLinearFilter; coats.magFilter = THREE.LinearFilter; coats.anisotropy = low ? 2 : 4; coats.needsUpdate = true; for (let i = 0; i < most; i++) { own[i * 8 + 4] = (i % cols) / cols; own[i * 8 + 5] = Math.floor(i / cols) / rows; own[i * 8 + 6] = 1 / cols; own[i * 8 + 7] = 1 / rows; } ownBuf.needsUpdate = true; if (parts[0].mesh) make(); };
  H.coat = (i, rgba) => { const { w, h, cols, data } = sheet, W4 = w * cols * 4, x = (i % cols) * w * 4, y = Math.floor(i / cols) * h; for (let j = 0; j < h; j++) data.set(rgba.subarray(j * w * 4, (j + 1) * w * 4), (y + j) * W4 + x); coats.needsUpdate = true; };
  H.own = (i, c) => { if (c.tint) { own[i * 8] = c.tint[0]; own[i * 8 + 1] = c.tint[1]; own[i * 8 + 2] = c.tint[2]; } if (c.metal != null) own[i * 8 + 3] = c.metal; ownBuf.needsUpdate = true; };
  E.herds = (E.herds || 0) + 1; let began = false; H.next = () => { if (began) all.copyWithin(per * most, 0, per * most); };
  H.show = (n) => { H.n = n; if (!parts[0].mesh) { make(); scene.add(H.group); } if (!began) { began = true; all.copyWithin(per * most, 0, per * most); } for (const p of parts) { p.mesh.visible = n > 0 && (!o.lods || p.l === level); p.mesh.geometry.instanceCount = n; } if (o.lods) H.tris = parts[level].index.length / 3 * n; tex.needsUpdate = true; };
  H.hide = () => { for (const p of parts) if (p.mesh) p.mesh.visible = false; };
  H.dispose = () => { E.herds--; H.group.removeFromParent(); for (const p of parts) if (p.mesh) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); } tex.dispose(); coats?.dispose(); };
  return H;
}
