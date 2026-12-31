// Do the mesh packs say what the .glb files say? Decodes both with the game's own readers and compares them.
//   node tools/pack_check.mjs
import fs from 'node:fs';
import { readGlb, readPack } from '../engine/assets.js';
const root = new URL('../', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('assets/manifest.json', root), 'utf8')).assets;
let bad = 0, worstP = 0, worstN = 0, worstU = 0, tris = 0;
for (const [id, d] of Object.entries(man)) {
  const g = fs.readFileSync(new URL(d.glb, root)), glb = readGlb(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength), d.glb), pack = readPack(JSON.parse(fs.readFileSync(new URL(d.mesh, root), 'utf8')), d.mesh);
  const fail = (why) => { bad++; console.log('  MISMATCH', id, why); };
  if (glb.parts.length !== pack.parts.length) { fail('part count'); continue; }
  if (glb.images.length !== pack.images.length) fail('image count');
  pack.images.forEach((im, i) => { const f = fs.readFileSync(new URL(im.url, root)); if (Buffer.compare(f, Buffer.from(glb.images[i].bytes)) !== 0) fail('texture ' + i + ' differs'); });
  glb.parts.forEach((a, k) => {
    const b = pack.parts[k];
    if (a.V.length !== b.V.length || a.I.length !== b.I.length) return fail(`part ${k} size`);
    for (let i = 0; i < a.I.length; i++) if (a.I[i] !== b.I[i]) return fail(`part ${k} index ${i}`);
    for (let i = 0; i < a.V.length; i += 8) {
      worstP = Math.max(worstP, Math.abs(a.V[i] - b.V[i]), Math.abs(a.V[i + 1] - b.V[i + 1]), Math.abs(a.V[i + 2] - b.V[i + 2]));
      const la = Math.hypot(a.V[i + 3], a.V[i + 4], a.V[i + 5]) || 1, dot = (a.V[i + 3] * b.V[i + 3] + a.V[i + 4] * b.V[i + 4] + a.V[i + 5] * b.V[i + 5]) / la;
      worstN = Math.max(worstN, Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI); worstU = Math.max(worstU, Math.abs(a.V[i + 6] - b.V[i + 6]), Math.abs(a.V[i + 7] - b.V[i + 7]));
    }
    for (const key of ['rough', 'metal', 'bump', 'ao', 'blend', 'albedo', 'orm', 'normal']) if ((a.material[key] ?? null) !== (b.material[key] ?? null) && Math.abs(a.material[key] - b.material[key]) > 1e-6) fail(`part ${k} material.${key}: ${a.material[key]} vs ${b.material[key]}`);
    a.material.base.forEach((v, c) => { if (Math.abs(v - b.material.base[c]) > 1e-6) fail(`part ${k} base colour`); });
    tris += a.I.length / 3;
  });
}
console.log(`${Object.keys(man).length} models, ${tris} triangles compared; mismatches: ${bad}`);
console.log(`largest differences: position ${(worstP * 1000).toFixed(4)} mm, normal ${worstN.toFixed(2)} degrees, uv ${worstU.toFixed(6)}`);
process.exit(bad ? 1 : 0);
