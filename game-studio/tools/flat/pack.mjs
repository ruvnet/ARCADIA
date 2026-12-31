// The flat's geometry, made small for the web (as tools/alley/pack.mjs does for the alley; the flat has a second colour on every
// vertex, its tint, which is packed like the first).
//
//   node pack.mjs <flat_raw.glb> <flat.glb>        (run where node can find @gltf-transform/* and meshoptimizer, or set ARCADIA_MODULES)
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'));
const { NodeIO } = require('@gltf-transform/core'), { EXTMeshoptCompression, KHRMeshQuantization } = require('@gltf-transform/extensions');
const { reorder, quantize, prune, dedup } = require('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');

const [src, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const count = (d) => { const c = { prims: 0, tris: 0, verts: 0, attributes: {} }; for (const mesh of d.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { c.prims++; c.tris += p.getIndices().getCount() / 3; c.verts += p.getAttribute('POSITION').getCount(); for (const s of p.listSemantics()) { const a = p.getAttribute(s); c.attributes[s] = `${a.getType()} ${a.getArray().constructor.name}${a.getNormalized() ? ' normalized' : ''}`; } } return c; };
const before = { bytes: fs.statSync(src).size, ...count(doc) };
await doc.transform(
  prune({ keepAttributes: true, keepLeaves: true }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  // (the second UV set keeps 16 bits across the lightmap: a small piece's corners all look up the very middle of a block of texels, and must land there)
  quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16, quantizeColor: 8, pattern: /^(POSITION|NORMAL|TEXCOORD_1|COLOR_0|COLOR_1)$/ }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
const back = await io.read(out);
console.log(JSON.stringify({ before, after: { bytes: fs.statSync(out).size, ...count(back) }, ratio: +(before.bytes / fs.statSync(out).size).toFixed(2) }));
