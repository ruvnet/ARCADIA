// The geometry, made small for the web with glTF-Transform: vertices put in the order the GPU likes, numbers stored as small
// integers where that loses nothing that can be seen, and the whole packed with Meshopt (EXT_meshopt_compression).
//
//   node pack.mjs <alley_raw.glb> <alley.glb>        (run where node can find @gltf-transform/* and meshoptimizer, or set ARCADIA_MODULES)
//
// What is kept exactly: the second UV set (16 bits across the lightmap: a thirtieth of a texel). Positions get 16 bits across the
// set (about a millimetre): 14, the usual choice, would flatten the bevels on planks. The tiling UV set stays as floats: it runs
// far outside 0..1 and nothing in a material-less glTF could say how to scale it back.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'));
const { NodeIO } = require('@gltf-transform/core'), { EXTMeshoptCompression, KHRMeshQuantization } = require('@gltf-transform/extensions');
const { reorder, quantize, prune, dedup } = require('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');

const [src, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const before = { bytes: fs.statSync(src).size, prims: 0, tris: 0, verts: 0 };
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { before.prims++; before.tris += p.getIndices().getCount() / 3; before.verts += p.getAttribute('POSITION').getCount(); }

await doc.transform(
  dedup(), prune({ keepAttributes: true, keepLeaves: true }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16, quantizeColor: 8, pattern: /^(POSITION|NORMAL|TEXCOORD_1|COLOR_0)$/ }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);

// read it back the way a page would, and say what came out
const back = await io.read(out), after = { bytes: fs.statSync(out).size, prims: 0, tris: 0, verts: 0, attributes: {} };
for (const mesh of back.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  after.prims++; after.tris += p.getIndices().getCount() / 3; after.verts += p.getAttribute('POSITION').getCount();
  for (const s of p.listSemantics()) { const a = p.getAttribute(s); after.attributes[s] = `${a.getType()} ${a.getArray().constructor.name}${a.getNormalized() ? ' normalized' : ''}`; }
}
console.log(JSON.stringify({ before, after, ratio: +(before.bytes / after.bytes).toFixed(2) }));
