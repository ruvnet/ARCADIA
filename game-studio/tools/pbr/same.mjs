// Do the two forms of picture-to-material agree? tools/pbr/pbr.py makes the library, engine/material/frompicture.js does the same steps in the
// page: this puts pictures through both and says how far apart they come out (in parts of the full range, 0..1; a lean likewise).
//   node tools/pbr/same.mjs <folder of pictures> [id ...]          PYTHON=<python with numpy and opencv>
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as F from '../../engine/material/frompicture.js';
const [dir, ...ids] = process.argv.slice(2), here = path.dirname(new URL(import.meta.url).pathname), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mat_same_')); let bad = 0;
if (!dir) { console.log('node tools/pbr/same.mjs <folder of pictures> [id ...]'); process.exit(2); }
for (const id of ids.length ? ids : ['red-brick', 'mossy-rock', 'linen']) {
  execFileSync(process.env.PYTHON || 'python3', [path.join(here, 'same.py'), path.join(dir, id + '.png'), tmp], { stdio: 'inherit' });
  const told = JSON.parse(fs.readFileSync(path.join(tmp, 'same.json'))), N = told.size, px = fs.readFileSync(path.join(tmp, 'in.rgba')), p = [0, 1, 2].map((c) => ({ w: N, h: N, a: Float32Array.from({ length: N * N }, (_, i) => px[i * 4 + c] / 255) }));
  const theirs = (name) => { const b = fs.readFileSync(path.join(tmp, name + '.f32')); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, run = (g) => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
  const v = F.luma(p), flat = [0.4, 0.7, 0.7, 0.4, 0.1], h = F.settle(F.bands(v, flat)), mine = { even: F.even(p, 0.85, 0.2), heal: run(F.join(p, 'heal')), cut: run(F.join(p, 'cut', 0.7)), lift: F.lift(p, 0.4, 3), bands: [F.bands(v, flat, 0.4)], climb: [F.climb(v)], settle: [h], lean: F.lean(h, 0.006, 1), shut: [F.shut(h, 0.006, 1)] }, said = [];
  for (const [name, m] of Object.entries(mine)) {
    if (name === 'heal') continue;      // (Python's heal is one axis at a time: seen in `cut`, which is both axes)
    const t = theirs(name), k = m.length; if (t.length !== m[0].a.length * k) { said.push(`${name}: another size (${m[0].w} x ${m[0].h}, ${told.shapes[name].join(' x ')})`); bad++; continue; }
    let e = 0, r = 0, avg = 0; for (let i = 0; i < t.length; i++) avg += t[i]; avg /= t.length; for (let i = 0; i < m[0].a.length; i++) for (let c = 0; c < k; c++) { const a = m[c].a[i], b = t[i * k + c]; e += (a - b) ** 2; r += (b - avg) ** 2; }
    const off = Math.sqrt(e / t.length), of = Math.sqrt(r / t.length); if (off > 0.04 * Math.max(of, 0.02)) bad++; said.push(`${name} ${off.toFixed(4)} of ${of.toFixed(3)}`);
  }
  console.log(`${id.padEnd(14)} meets ${F.meets(p).toFixed(3)} / ${told.meets.toFixed(3)}   ${said.join('   ')}`);
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(bad ? `${bad} steps differ by more than four parts in a hundred of what they hold` : 'the two agree'); process.exit(bad ? 1 : 0);
