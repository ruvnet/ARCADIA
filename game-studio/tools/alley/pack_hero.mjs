// The hero's GLB, made small for the web: the same as pack.mjs does for a set, but leaving alone what a skin is fragile about.
// Positions stay as floats (a skinned vertex is moved by its bones' matrices: nothing may rescale it on the way), and so does the
// tiling UV set; normals, colours, the sheet coordinates of the cloak and the bone weights become small integers. Keys that say
// nothing new are dropped from the clips.
//
//   node pack_hero.mjs <hero_raw.glb> <hero.glb>        (run where node can find @gltf-transform/* and meshoptimizer, or set ARCADIA_MODULES)
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'));
const { NodeIO } = require('@gltf-transform/core'), { EXTMeshoptCompression, KHRMeshQuantization } = require('@gltf-transform/extensions');
const { reorder, quantize, prune, dedup, resample } = require('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');

const [src, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src), root = doc.getRoot();
const count = (d) => { const o = { prims: 0, tris: 0, verts: 0, keys: 0 }; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { o.prims++; o.tris += p.getIndices().getCount() / 3; o.verts += p.getAttribute('POSITION').getCount(); } for (const a of d.getRoot().listAnimations()) for (const s of a.listSamplers()) o.keys += s.getInput().getCount(); return o; };
const before = { bytes: fs.statSync(src).size, ...count(doc) };
await doc.transform(
  dedup(), resample({ tolerance: 1e-5 }), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8, quantizeWeight: 8, pattern: /^(NORMAL|TEXCOORD_1|COLOR_0|WEIGHTS_0)$/ }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
const back = await io.read(out), after = { bytes: fs.statSync(out).size, ...count(back), attributes: {} };
for (const p of back.getRoot().listMeshes()[0].listPrimitives().slice(0, 1)) for (const s of p.listSemantics()) { const a = p.getAttribute(s); after.attributes[s] = `${a.getType()} ${a.getArray().constructor.name}${a.getNormalized() ? ' normalized' : ''}`; }
console.log(JSON.stringify({ before, after, clips: back.getRoot().listAnimations().map((a) => a.getName()), joints: back.getRoot().listSkins().map((s) => s.listJoints().length), ratio: +(before.bytes / after.bytes).toFixed(2) }));
