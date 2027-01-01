// Copies three.js into vendor/three, byte for byte: the builds, and the add-ons the engine uses with everything they import.
// Pages find it through an import map ('three/webgpu', 'three/tsl', 'three/addons/...'): pointed here when served locally or packaged
// as an app, and at the same version on a CDN when the studio runs as a claude.ai artifact (tools/publish_page.mjs).
//   node tools/vendor_three.mjs node_modules/three        (the folder npm put three.js in: npm install three@0.187)
import fs from 'node:fs'; import path from 'node:path';
const SRC = process.argv[2], OUT = path.resolve(import.meta.dirname, '../vendor/three');
const ADDONS = ['tsl/display/GTAONode.js', 'tsl/display/SSRNode.js', 'tsl/display/SSGINode.js', 'tsl/display/TRAANode.js', 'tsl/display/BloomNode.js', 'tsl/display/DepthOfFieldNode.js',
  'tsl/display/FXAANode.js', 'tsl/display/SMAANode.js', 'tsl/display/Lut3DNode.js', 'tsl/display/SharpenNode.js', 'tsl/display/GodraysNode.js', 'tsl/display/SSSNode.js', 'tsl/display/DenoiseNode.js',
  'tsl/display/FilmNode.js', 'tsl/display/ChromaticAberrationNode.js', 'tsl/display/MotionBlur.js', 'tsl/display/OutlineNode.js', 'tsl/display/GaussianBlurNode.js', 'tsl/display/FSR1Node.js', 'tsl/display/TAAUNode.js',
  'tsl/display/ReprojectedBeautyNode.js', 'tsl/display/TemporalReprojectNode.js', 'tsl/display/RecurrentDenoiseNode.js', 'tsl/display/hashBlur.js', 'tsl/display/boxBlur.js', 'tsl/display/BilateralBlurNode.js', 'tsl/display/depthAwareBlend.js',
  'csm/CSMShadowNode.js', 'objects/SkyMesh.js', 'objects/WaterMesh.js', 'objects/Water2Mesh.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js', 'environments/RoomEnvironment.js',
  'tsl/shadows/TileShadowNode.js', 'tsl/utils/SoftParticles.js', 'tsl/math/curlNoise.js', 'tsl/math/voronoiNoise.js', 'exporters/GLTFExporter.js', 'loaders/GLTFLoader.js',
  'loaders/KTX2Loader.js', 'loaders/HDRLoader.js', 'libs/meshopt_decoder.module.js'];      // (baked sets: render/set.js)
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'addons'), { recursive: true });
let files = 0, bytes = 0;
const put = (rel, text) => { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); files++; bytes += Buffer.byteLength(text); };
// the builds the pages name (three/webgpu, three/tsl) and whichever other builds those import: the set has changed between releases
const builds = ['three.webgpu.js', 'three.tsl.js'], got = new Set();
while (builds.length) { const b = builds.pop(); if (got.has(b)) continue; got.add(b); const text = fs.readFileSync(path.join(SRC, 'build', b), 'utf8'); put(b, text); for (const m of text.matchAll(/from\s*['"]\.\/(three\.[\w.]+\.js)['"]/g)) builds.push(m[1]); }
put('LICENSE', fs.readFileSync(path.join(SRC, 'LICENSE'), 'utf8'));
const seen = new Set(), todo = ADDONS.filter((a) => fs.existsSync(path.join(SRC, 'examples/jsm', a)) || console.log('not in this three:', a));
while (todo.length) {
  const rel = todo.pop(); if (seen.has(rel)) continue; seen.add(rel);
  const text = fs.readFileSync(path.join(SRC, 'examples/jsm', rel), 'utf8');
  text.replace(/(from\s*|import\s*\(\s*|import\s+)(['"])([^'"]+)\2/g, (all, pre, q, spec) => {
    if (spec === 'three' || spec === 'three/webgpu' || spec === 'three/tsl') return all;
    if (spec.startsWith('three/addons/')) { const t = spec.slice(13); if (fs.existsSync(path.join(SRC, 'examples/jsm', t))) todo.push(t); return all; }
    if (spec.startsWith('.')) { const t = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)); if (fs.existsSync(path.join(SRC, 'examples/jsm', t))) todo.push(t); return all; }      // an example in a comment may name a file that is not there
    if (!/^https?:|^data:/.test(spec)) console.log(`left as it is in ${rel}: ${spec}`); return all;                // text in a comment, most likely
  });
  put('addons/' + rel, text);
}
// what turns a KTX2 texture into the form this machine's GPU takes: fetched by KTX2Loader when the first one is loaded (a script and its wasm, not modules)
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) { const from = path.join(SRC, 'examples/jsm/libs/basis', f), to = path.join(OUT, 'addons/libs/basis', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); files++; bytes += fs.statSync(to).size; }
console.log(`vendored three ${JSON.parse(fs.readFileSync(path.join(SRC, 'package.json'))).version}: ${files} files, ${(bytes / 1048576).toFixed(2)} MB, ${seen.size} add-ons`);
