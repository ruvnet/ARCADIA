// The alley's pictures as KTX2 (Basis Universal), the form a GPU can keep compressed: a quarter of the memory of the same picture
// decoded, and mip levels made once, here.
//
//   node ktx.mjs <build_dir> <repo_dir> [name=alley]        (run where node can find ktx2-encoder, or set ARCADIA_MODULES)
//
//   colour (..._albedo)         ETC1S, sRGB          small files; colour forgives the blockier codec
//   normals (..._normal)        UASTC, tuned for normal maps, with rate-distortion optimisation and Zstandard
//   occlusion/roughness/metal   ETC1S, linear        (UASTC here cost 10 MB for eleven sets, a sixth of the whole download budget, for a
//                                                     difference in roughness nobody could point to; normals keep the better codec)
//   baked light (lm_*)          UASTC, no mip levels  (charts lie packed side by side: a mip level would mix neighbours)
// Reads the PNGs textures.py and package.py left in the build folder; writes .ktx2 beside the .jpg forms under assets/sets/<name>/.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
const { encodeToKTX2 } = await import(pathToFileURL(path.join(process.env.ARCADIA_MODULES || process.cwd(), 'node_modules/ktx2-encoder/dist/node/index.js')).href);      // (the package has no entry a require could find)

// a PNG as its pixels: 8 bits a channel, grey, RGB or RGBA, not interlaced (what OpenCV writes), returned as RGBA
function png(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8, w = 0, h = 0, type = 0; const parts = [];
  while (at < buf.length) { const len = buf.readUInt32BE(at), tag = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + len); if (tag === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); type = body[9]; if (body[8] !== 8 || body[12] !== 0 || ![0, 2, 6].includes(type)) throw new Error('PNG form not handled'); } else if (tag === 'IDAT') parts.push(body); at += 12 + len; }
  const n = type === 0 ? 1 : type === 2 ? 3 : 4, raw = zlib.inflateSync(Buffer.concat(parts)), stride = w * n, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), dst = px.subarray(y * stride, (y + 1) * stride), up = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= n ? dst[i - n] : 0, b = up ? up[i] : 0, c = up && i >= n ? up[i - n] : 0; let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      dst[i] = v & 255;
    }
  }
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { out[i * 4] = px[i * n]; out[i * 4 + 1] = px[i * n + (n > 1 ? 1 : 0)]; out[i * 4 + 2] = px[i * n + (n > 1 ? 2 : 0)]; out[i * 4 + 3] = n === 4 ? px[i * n + 3] : 255; }
  return { data: out, width: w, height: h };
}
const imageDecoder = async (buffer) => png(Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength));

const [build, repo, name = 'alley'] = process.argv.slice(2), out = path.join(repo, 'assets', 'sets', name);
const KINDS = {
  albedo: { isUASTC: false, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 190, compressionLevel: 2, generateMipmap: true },
  normal: { isUASTC: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, enableRDO: true, rdoQualityLevel: 1.5, needSupercompression: true, generateMipmap: true },
  orm: { isUASTC: false, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, qualityLevel: 210, compressionLevel: 2, generateMipmap: true },
  light: { isUASTC: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, enableRDO: false, needSupercompression: true, generateMipmap: false },
};
const jobs = [];
const texdir = path.join(build, 'tex');
if (fs.existsSync(texdir)) for (const f of fs.readdirSync(texdir).sort()) { const m = /^(.+)_(albedo|normal|orm)\.png$/.exec(f); if (m) jobs.push({ src: path.join(texdir, f), dst: path.join(out, 'tex', `${m[1]}_${m[2]}.ktx2`), kind: m[2] }); }
for (const f of ['lm_sky', 'lm_aux']) if (fs.existsSync(path.join(build, f + '.png'))) jobs.push({ src: path.join(build, f + '.png'), dst: path.join(out, f + '.ktx2'), kind: 'light' });
fs.mkdirSync(path.join(out, 'tex'), { recursive: true });
let total = 0; const t0 = Date.now(), by = {};
for (const j of jobs) {
  if (fs.existsSync(j.dst) && fs.statSync(j.dst).mtimeMs > fs.statSync(j.src).mtimeMs && !process.env.ARCADIA_KTX_ALL) { total += fs.statSync(j.dst).size; by[j.kind] = (by[j.kind] || 0) + fs.statSync(j.dst).size; continue; }      // already made from this very picture
  const t = Date.now(), data = await encodeToKTX2(new Uint8Array(fs.readFileSync(j.src)), { ...KINDS[j.kind], isKTX2File: true, imageDecoder });
  fs.writeFileSync(j.dst, data); total += data.length; by[j.kind] = (by[j.kind] || 0) + data.length;
  console.log(`  ${path.basename(j.dst).padEnd(22)} ${(data.length / 1024).toFixed(0).padStart(6)} KB  ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
console.log(`${jobs.length} pictures as KTX2: ${(total / 1048576).toFixed(2)} MB in all (${Object.entries(by).map(([k, v]) => `${k} ${(v / 1048576).toFixed(2)}`).join(', ')}), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
