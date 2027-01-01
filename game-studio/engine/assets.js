// Models and what is known about them.
// A model arrives in one of two forms, and both end as the same thing: parts, each a mesh (position, normal, uv; indexed) and a material
// (albedo, normal, and occlusion/roughness/metal packed the glTF way).
//   .glb    binary glTF, as tools write it. One file; textures inside it.
//   .json   an Arcadia mesh pack ("arcadia.mesh/1"): the same geometry as whole numbers in plain JSON, textures as JPEG files beside it.
//           Text and pictures travel anywhere a web page does and compress well on the way; a .glb is the better form to keep and exchange.
// The manifest beside the models carries what the source said about the thing itself: its mass, friction and restitution, a Wikidata
// label, and the shapes it collides with (see tools/pipeline).

import { patient } from './net.js';
import { packs } from './packs.js';

const toDisplay = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;     // glTF factors are linear; the renderer works display-referred
const CT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// ---- readers: bytes or JSON in, plain arrays out (no GPU, no DOM: these run in tests too) ---------------------------------------------
// Both return { parts: [{ V: Float32Array (x y z nx ny nz u v per vertex), I: Uint16Array | Uint32Array, material }], images: [...] }
// where material is { base [r,g,b,a] linear, rough, metal, bump, ao, blend, emissive, albedo, orm, normal } and the three textures are
// indices into images. An image is { bytes, mime } (glb) or { url } (pack).
export function readGlb(buf, url = 'model') {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error(`${url} is not a glb`);
  const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8;
  const bytes = (i) => { const v = json.bufferViews[i]; return new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength); };
  const acc = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = CT[a.componentType], nc = NC[a.type], n = a.count * nc, off = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    if (!T || a.sparse) throw new Error(`${url}: accessor layout not supported`);
    const es = T.BYTES_PER_ELEMENT * nc, stride = v.byteStride || es;
    if (stride === es) return off % T.BYTES_PER_ELEMENT === 0 ? new T(buf, off, n) : new T(buf.slice(off, off + n * T.BYTES_PER_ELEMENT));
    const out = new T(n), src = new Uint8Array(buf, off, (a.count - 1) * stride + es), dst = new Uint8Array(out.buffer);      // interleaved with other attributes: lift this one out
    for (let k = 0; k < a.count; k++) dst.set(src.subarray(k * stride, k * stride + es), k * es);
    return out;
  };
  const img = (ti) => ti == null ? null : json.textures[ti].source;
  const materials = (json.materials || [{}]).map((m) => {
    const p = m.pbrMetallicRoughness || {};
    return { base: p.baseColorFactor || [1, 1, 1, 1], rough: p.roughnessFactor ?? 1, metal: p.metallicFactor ?? 1, bump: m.normalTexture?.scale ?? 1, ao: m.occlusionTexture ? 1 : 0, blend: m.alphaMode === 'BLEND',
      emissive: m.emissiveFactor || null, albedo: img(p.baseColorTexture?.index), orm: img(p.metallicRoughnessTexture?.index), normal: img(m.normalTexture?.index), ...(m.emissiveTexture ? { lit: 1 } : {}), ...(m.extras?.up ? { up: 1 } : {}) };
  });
  const parts = [], put = new Map((json.nodes || []).filter((n) => n.mesh != null && n.translation?.some((v) => v)).map((n) => [n.mesh, n]));      // (parts that turn by themselves stand where their node says)
  for (const [mi, mesh] of json.meshes.entries()) for (const pr of mesh.primitives) {
    const P = acc(pr.attributes.POSITION), Nn = acc(pr.attributes.NORMAL), U = pr.attributes.TEXCOORD_0 != null ? acc(pr.attributes.TEXCOORD_0) : null;
    let I = acc(pr.indices); if (I instanceof Uint8Array) I = Uint16Array.from(I);
    const n = P.length / 3, V = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const o = i * 8; V[o] = P[i * 3]; V[o + 1] = P[i * 3 + 1]; V[o + 2] = P[i * 3 + 2]; V[o + 3] = Nn[i * 3]; V[o + 4] = Nn[i * 3 + 1]; V[o + 5] = Nn[i * 3 + 2];
      if (U) { V[o + 6] = U[i * 2]; V[o + 7] = U[i * 2 + 1]; }
    }
    parts.push({ V, I, material: materials[pr.material ?? 0], ...(put.has(mi) ? { name: put.get(mi).name, at: put.get(mi).translation } : {}) });
  }
  return { parts, images: (json.images || []).map((im) => ({ bytes: bytes(im.bufferView), mime: im.mimeType })) };
}

// The pack's numbers: positions on a 16-bit grid across the part's bounds and uvs on a 14-bit one, each stored as the step from the vertex
// before; normals folded onto an octahedron, two numbers in -127..127; indices as the step from the index before.
export function readPack(json, url = 'model') {
  if (json.format !== 'arcadia.mesh/1') throw new Error(`${url} is not an Arcadia mesh pack`);
  const parts = json.parts.map((p) => {
    const n = p.count, V = new Float32Array(n * 8), P = p.pos, U = p.uv, N = p.nrm; let x = 0, y = 0, z = 0, u = 0, v = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 8; x += P.d[i * 3]; y += P.d[i * 3 + 1]; z += P.d[i * 3 + 2];
      V[o] = P.min[0] + x * P.step[0]; V[o + 1] = P.min[1] + y * P.step[1]; V[o + 2] = P.min[2] + z * P.step[2];
      let nx = N[i * 2] / 127, ny = N[i * 2 + 1] / 127; const nz = 1 - Math.abs(nx) - Math.abs(ny), t = Math.max(-nz, 0);
      nx += nx >= 0 ? -t : t; ny += ny >= 0 ? -t : t; const l = Math.hypot(nx, ny, nz) || 1;
      V[o + 3] = nx / l; V[o + 4] = ny / l; V[o + 5] = nz / l;
      if (U) { u += U.d[i * 2]; v += U.d[i * 2 + 1]; V[o + 6] = U.min[0] + u * U.step[0]; V[o + 7] = U.min[1] + v * U.step[1]; }
    }
    const list = (d) => { const I = new (n > 65535 ? Uint32Array : Uint16Array)(d.length); let k = 0; for (let i = 0; i < I.length; i++) { k += d[i]; I[i] = k; } return I; }, less = (l) => ({ I: list(l.idx), error: l.error });
    return { V, I: list(p.idx), material: p.material, ...(p.at ? { name: p.name, at: p.at } : {}), ...(p.lod ? { lod: p.lod.map(less) } : {}), ...(p.shade ? { shade: less(p.shade) } : {}) };      // (lod, shade: shorter lists over the same corners, tools/lod/levels.mjs)
  });
  return { parts, images: (json.images || []).map((file) => ({ url: file })) };
}

export function createAssets(R, opts = {}) {
  const base = opts.base || '', wait = opts.patience;      // (every file is asked for with patience: net.js)
  const models = new Map(), pictures = new Map();           // url -> Promise
  const made = new Map(), drawn = new Map(); let arriving = 0;      // what has arrived: url -> the model, file -> the texture; and how many are still on their way
  let manifest = { assets: {} };

  async function loadManifest(url) {
    const m = JSON.parse(await (await patient(base + url, { wait, what: 'manifest', name: url })).text()); manifest = { ...m, assets: { ...manifest.assets, ...m.assets } }; if (m.packs) packs.know(m.packs, base, (u) => patient(u, { wait }));
    for (const [id, d] of Object.entries(m.assets)) d.id = id;
    return manifest;
  }
  // srgb: the picture holds colours (an albedo); otherwise it holds numbers (roughness, normals) and is left as it is
  // A phone, and a processor that draws by itself, have no use for a picture wider than opts.most: it is made smaller as soon as it has been opened, and the large one is given back at once.
  // (A picture of 2048 is 21 MB on the card with its smaller copies; of 1024, 5.)
  const fitted = async (b) => { const most = opts.most, w = b.width, h = b.height; if (!most || Math.max(w, h) <= most) return b; const k = most / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k);
    try { const s = await createImageBitmap(b, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high', colorSpaceConversion: 'none' }); if (s.width === W && s.height === H) { b.close?.(); return s; } s.close?.(); } catch { /* a browser that cannot do that: the whole picture, then */ } return b; };
  const toTexture = (blob, srgb) => createImageBitmap(blob, { colorSpaceConversion: 'none' }).then(fitted).then((b) => R.texture(b, srgb));
  // a texture kept in a file of its own is fetched once, however many models wear it
  const picture = (file, srgb) => { if (!pictures.has(file)) pictures.set(file, patient(base + file, { wait, what: 'texture', name: file }).then((b) => toTexture(b, srgb)).then((t) => { drawn.set(file, t); return t; })); return pictures.get(file); };

  const given = new Map();      // (models nobody fetches: a world carries them itself, haven/thing.js)
  async function parse(url) {
    const told = given.get(url), r = told ? null : await patient(base + url, { wait, what: 'model', name: url });
    let data, bytes;
    if (told) { data = told(); bytes = 0; }
    else if (/\.json$/i.test(url)) { const text = await r.text(); bytes = text.length; data = readPack(JSON.parse(text), url); }
    else { const buf = await r.arrayBuffer(); bytes = buf.byteLength; data = readGlb(buf, url); }
    const own = [];      // pictures that came inside the model's own file: nobody else wears them
    const texs = data.images.map(() => null), tex = (i, srgb) => i == null ? null : (texs[i] ||= data.images[i].url ? picture(data.images[i].url, srgb) : toTexture(new Blob([data.images[i].bytes], { type: data.images[i].mime }), srgb).then((t) => { own.push(t); return t; }));
    const mats = new Map(), parts = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; let tris = 0;
    for (const p of data.parts) {
      const m = p.material;
      // (where a processor draws, opts.cheap, a model wears its colour picture only: the other two are not fetched at all)
      if (!mats.has(m)) mats.set(m, Promise.all([tex(m.albedo, true), opts.cheap ? null : tex(m.orm, false), opts.cheap ? null : tex(m.normal, false)]).then(([albedo, orm, normal]) => R.material(m, { albedo, orm, normal })));
      const V = p.V; for (let i = 0; i < V.length; i += 8) for (let c = 0; c < 3; c++) { const q = V[i + c] + (p.at ? p.at[c] : 0); if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; }
      const mesh = R.mesh(V, p.I); if (mesh?.userData && (p.lod || p.shade)) Object.assign(mesh.userData, { lod: p.lod || [], shade: p.shade || null });      // (simpler versions of it, for render/lod.js)
      parts.push({ mesh, mat: await mats.get(m), name: p.name, at: p.at }); tris += p.I.length / 3;
    }
    return { url, parts, tris, lo, hi, bytes, files: data.images.map((im) => im.url).filter(Boolean), own };
  }

  const A = {
    loadManifest,
    get manifest() { return manifest; },
    def: (id) => manifest.assets[id],
    ids: () => Object.keys(manifest.assets),
    // where a manifest entry's model is: the mesh pack if it has one, else the glb
    file: (d) => (opts.prefer === 'glb' ? d.glb || d.mesh : d.mesh || d.glb),
    give(url, make) { given.set(url, make); return url; },
    model(url) { if (!models.has(url)) { arriving++; const p = parse(url); models.set(url, p); p.then((m) => { arriving--; if (models.get(url) === p) made.set(url, m); }, () => { arriving--; if (models.get(url) === p) models.delete(url); }); } return models.get(url); },
    // Let go of the models that nothing wears any more. keep: the files (as file() names them) still in use. Their meshes and materials
    // are freed, and so is each picture that no model which stays is wearing; one let go is fetched and made again if it is asked for
    // later. Nothing is let go while any model is still on its way (it might be about to wear one of those pictures): -1 then.
    // -> { models, pictures } let go
    trim(keep) {
      if (arriving > 0) return -1;
      const worn = new Set(); let n = 0, k = 0;
      for (const [url, m] of made) if (keep.has(url)) for (const f of m.files) worn.add(f);
      for (const [url, m] of [...made]) { if (keep.has(url)) continue; made.delete(url); models.delete(url); const mats = new Set();
        for (const p of m.parts) { p.mesh.dispose(); mats.add(p.mat); } for (const mat of mats) mat.dispose(); for (const t of m.own) { t.dispose(); t.image?.close?.(); } n++; }
      for (const [file, t] of [...drawn]) { if (worn.has(file)) continue; drawn.delete(file); pictures.delete(file); t.dispose(); t.image?.close?.(); k++; }
      return { models: n, pictures: k };
    },
    get held() { return { models: made.size, pictures: drawn.size, arriving }; },
    coming: () => arriving,      // how many models are still on their way (as people.coming(): who takes a picture of a world waits for both)
    // fetch and upload a set of models up front; onProgress(done, total, id)
    async preload(ids, onProgress) {
      let done = 0; const list = ids || A.ids();
      await Promise.all(list.map(async (id) => { const d = A.def(id); if (!d) throw new Error('no such asset: ' + id); await A.model(A.file(d)); onProgress?.(++done, list.length, id); }));
    },
  };
  return A;
}
