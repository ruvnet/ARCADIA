// Simpler versions of the shelf's models, for when they stand far off: each a shorter list of triangles over the very same corners, so
// that there is little to fetch and nothing more to hold. Written into the packs (assets/<id>.json: "lod" and "shade" beside each part's
// "idx") and named in the manifest ("lod": triangles and error of each).
//
//   node tools/lod/levels.mjs [id,id,...]          make them (all, or those named)
//   node tools/lod/levels.mjs --check [id,...]     measure what is in the packs, and say so
//
// Three of them, for where the model is about 400, 120 and 34 pixels large. The error in the manifest is a length: from where that is no more than a
// pixel, the version cannot be told from the model (how that is found out: engine/render/simpler.js). The engine takes the simplest
// whose error is smaller than a pixel (engine/render/lod.js). The simplifier is meshoptimizer's (Arseny Kapoulkine, MIT, vendor/meshopt).
// "shade" is for shadows alone, which ask only where a thing is: normals and pictures count for nothing there.
import fs from 'node:fs';
import { readPack } from '../../engine/assets.js';
import { simpler, unlike, stray, sizeOf } from '../../engine/render/simpler.js';
import { MeshoptSimplifier } from '../../vendor/meshopt/simplifier.js';
const args = process.argv.slice(2); if (args.some((a) => a.startsWith('-') && a !== '--check')) { console.log('node tools/lod/levels.mjs [id,id,...]   or   --check [id,...]'); process.exit(1); }
await MeshoptSimplifier.ready; const root = new URL('../../', import.meta.url), at = (f) => new URL(f, root), check = args.includes('--check'), only = args.find((a) => !a.startsWith('--'))?.split(',');
const file = at('assets/manifest.json'), form = fs.readFileSync(file, 'utf8'), man = JSON.parse(form); let list = form; let full = 0, was = 0, now = 0; const total = [0, 0, 0, 0];
const steps = (I) => { let k = 0; return '[' + Array.from(I, (v) => { const d = v - k; k = v; return d; }).join(',') + ']'; }, mm = (e) => Math.ceil(e * 1e5) / 1e5;
// the end of the bracket that opens at i
const shut = (s, i) => { let n = 0; for (;; i++) { if (s[i] === '[') n++; else if (s[i] === ']' && !--n) return i + 1; } };
for (const [id, d] of Object.entries(man.assets)) {
  if (only && !only.includes(id)) continue; let text = fs.readFileSync(at(d.mesh), 'utf8'); was += text.length; const pack = readPack(JSON.parse(text), d.mesh), D = sizeOf(pack.parts.map((p) => ({ V: p.V, stride: 8 }))), sum = [0, 0, 0].map(() => ({ triangles: 0, error: 0 })), lists = []; let tris = 0, shade = 0;
  for (const p of pack.parts) {
    tris += p.I.length / 3; const of = { V: p.V, stride: 8, uv: 6, I: Uint32Array.from(p.I) }, made = check ? { levels: p.lod || [], shade: p.shade } : simpler(MeshoptSimplifier, of, { size: D });
    made.levels.forEach((L) => { if (check) { L.unlike = unlike(of, of.I, L.I, L.error); L.stray = stray(of, of.I, L.I); } }); sum.forEach((s, k) => { const L = made.levels[Math.min(k, made.levels.length - 1)]; s.triangles += (L ? L.I.length : p.I.length) / 3; s.error = Math.max(s.error, L ? L.error : 0); if (check && L && k < made.levels.length) console.log('  ', id, 'level', k + 1, 'error', L.error, 'unlike', L.unlike.map((v) => v.toFixed(3)).join(' '), 'strays', L.stray.toFixed(4)); }); shade += (made.shade ? made.shade.I.length : p.I.length) / 3;
    lists.push((made.levels.length ? `,"lod":[${made.levels.map((L) => `{"error":${mm(L.error)},"idx":${steps(L.I)}}`).join(',')}]` : '') + (made.shade ? `,"shade":{"error":${mm(made.shade.error)},"idx":${steps(made.shade.I)}}` : ''));
  }
  if (!check) {
    for (const k of [',"lod":[', ',"shade":{']) for (let i; (i = text.indexOf(k)) >= 0;) { let e = shut(text, text.indexOf('[', i)); if (k.endsWith('{')) e++; text = text.slice(0, i) + text.slice(e); }
    let k = 0, from = 0; for (const l of lists) { const i = text.indexOf('"idx":[', from) + 6, e = shut(text, i); text = text.slice(0, e) + l + text.slice(e); from = e + l.length; k++; } if (k !== pack.parts.length) throw new Error(id);
    fs.writeFileSync(at(d.mesh), text); JSON.parse(text);
    // one line in the manifest, the rest of the file left as it is
    const line = `   "lod": [${sum.map((s) => `{ "triangles": ${s.triangles}, "error": ${mm(s.error)} }`).join(', ')}],\n`, head = list.indexOf(`\n  ${JSON.stringify(id)}: {\n`) + 1, end = list.indexOf('\n  }', head), k0 = list.indexOf('   "triangles":', head); if (head < 1 || k0 < 0 || k0 > end) throw new Error('no place in the manifest for ' + id); let part = list.slice(head, end).replace(/\n   "lod": \[[^\n]*\],/, ''); const j = part.indexOf('   "triangles":'); part = part.slice(0, j) + line + part.slice(j); list = list.slice(0, head) + part + list.slice(end);
  }
  now += text.length; full += tris; sum.forEach((s, k) => { total[k] += s.triangles; }); total[3] += shade; console.log(id.padEnd(15), (D.toFixed(2) + ' m').padStart(8), String(tris).padStart(7), sum.map((s) => `${String(Math.round(s.triangles)).padStart(6)} ${(s.error * 1000).toFixed(1).padStart(6)} mm`).join('  '), '  shade', shade);
}
if (!check) { JSON.parse(list); fs.writeFileSync(file, list); }
console.log(`${full} triangles; ${total.slice(0, 3).join(', ')} in the three; ${total[3]} for shadows; packs ${(was / 1e6).toFixed(2)} -> ${(now / 1e6).toFixed(2)} MB of text`);
