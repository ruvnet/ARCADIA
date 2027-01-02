// Takes the pictures of trees from afar that stand in a world until its trees have grown (engine/grow/afar.js): every shape the Plants shelf and a belt can ask for,
// and one of every other species and season. Run it when a species, a leaf sheet or the way trees grow has changed.
//   node tools/tree_afar.mjs <folder> [files=3,4]      writes afar0.png to afar5.png there (or only those files, the rest of the list as it is) and engine/grow/afar_list.js; then, for the files the page reads:
//   python3 -c "from PIL import Image; import sys, os; [(Image.open(f'{sys.argv[1]}/afar{i}.png').convert('RGB').save(f'assets/trees/new{i}.webp', quality=62, method=6), os.replace(f'assets/trees/new{i}.webp', f'assets/trees/afar{i}.webp')) for i in (0, 1, 2, 3, 4, 5)]" <folder>
// (under another name first and then moved: a second copy of the project may share these files, and what is written into them is changed there too)
import fs from 'node:fs'; import path from 'node:path';
import { writePNG } from './model_render.mjs';
import { work } from '../engine/grow/work.js';
import { whole, SPECIES } from '../engine/grow/species.js';
import { leafOf } from '../engine/grow/tree.js';
import { AS, shapeOf, seasonOf } from '../engine/grow/instead.js';
import { EZ_PRESETS } from '../engine/grow/ezpresets.js';
import { repairTree } from '../engine/grow/kinds.js';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = process.argv[2] || '/tmp', SIDE = 64, LIST = path.join(ROOT, 'engine/grow/afar_list.js'); if (!fs.existsSync(LIST)) fs.writeFileSync(LIST, `export const SIDE = ${SIDE};\nexport const AFAR = [];\n`);
const { lay, TALL } = await import('../engine/grow/afar.js'), first = ['cherry', 'oak', 'pine', 'shrub', 'fern', 'willow', 'bamboo', 'great'], ONLY = (process.argv[3] || '').replace('files=', '').split(',').filter(Boolean).map(Number), docs = [[], [], [], [], [], []], LATE = ['palm', 'acacia', 'broadleaf'], seen = new Set();
const want = (file, d) => { const S = SPECIES[d.species], q = { species: d.species, seed: d.seed, age: d.age, season: d.season || S.season }, k = JSON.stringify(q); if (seen.has(q.species + '|' + q.season) || !S.leaf) return; seen.add(q.species + '|' + q.season); docs[file].push(q); void k; };
for (const n of first) want(0, { ...shapeOf(n, 0), season: n === 'cherry' ? 'spring' : 'summer' }); for (const n of Object.keys(AS)) { const s = shapeOf(n, 0); for (const look of [{}, { blossom: 0 }, { autumn: 1 }, { snow: 1 }]) want(1, { ...s, season: n === 'great' ? 'summer' : seasonOf(s.species, look) }); }
for (const id of LATE) docs[5].push({ species: id, seed: 1, age: SPECIES[id].age, season: SPECIES[id].season });
for (const [id, S] of Object.entries(SPECIES)) if (!LATE.includes(id)) for (const season of [S.season, ...Object.keys(S.leaf?.seasons || {})]) want(1, { species: id, seed: 1, age: S.age, season });
for (const n of Object.keys(AS)) if (n !== 'great') docs[2].push({ ...shapeOf(n, 1), season: n === 'cherry' ? 'spring' : 'summer' });
for (const [k, P] of Object.entries(EZ_PRESETS)) docs[3].push({ preset: k, season: SPECIES[P.species].season });
// (as the arboretum has them)
for (const [k, season] of [['oak-small', 'autumn'], ['oak-medium', 'autumn'], ['aspen-large', 'autumn'], ['aspen-medium', 'autumn'], ['aspen-small', 'autumn'], ['trellis', 'autumn'], ['bush-1', 'summer'], ['bush-3', 'autumn']]) docs[4].push({ preset: k, season });
const treeIn = (d) => { if (!d.preset) return whole(d); const { doc: { format, name, ...rest } } = repairTree({ ez: d.preset, season: d.season }); void format; void name; return whole({ ...rest, crown: null, blobs: [] }); };
const list = ONLY.length ? (await import('../engine/grow/afar_list.js')).AFAR.filter((q) => !ONLY.includes(q.file)) : []; for (const [file, all] of docs.entries()) {
  if (ONLY.length && !ONLY.includes(file)) continue;
  const W = SIDE * 8, H = TALL * all.length, out = new Uint8Array(W * H * 4).fill(255); for (const [at, d] of all.entries()) {
    const P = work({ do: 'far', doc: treeIn(d), size: SIDE, pic: 512 }), put = (x, y, r, g = r, b = r) => { const i = ((at * TALL + y) * W + x) * 4; out[i] = r; out[i + 1] = g; out[i + 2] = b; }; let sum = [0, 0, 0], n = 0;
    P.levels.forEach((L, l) => { const { w, h, colour, cover, rest } = lay(l), D = L.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y * w + x) * 4; put(colour[0] + x, colour[1] + y, D[p], D[p + 1], D[p + 2]); put(cover[0] + x, cover[1] + y, D[p + 3]); if (!l) { const k = D[p + 3] / 255; n += k; for (let j = 0; j < 3; j++) sum[j] += D[p + j] * k; } }
      for (let y = 0; y < h / 2; y++) for (let x = 0; x < w / 2; x++) for (let k = 0; k < 4; k++) { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += D[(((y * 2 + j) + h) * w + x * 2 + i) * 4 + k]; put(rest[k][0] + x, rest[k][1] + y, Math.round(s / 4)); } });
    const r3 = (v) => +v.toFixed(3); list.push({ file, at, doc: d, wide: r3(P.wide), low: r3(P.low), tall: r3(P.tall), cut: r3(P.cut), ...(P.veil ? { veil: 1 } : {}), mean: (P.mean || [0.2, 0.2, 0.2]).map(r3), seen: [...sum.map((v) => Math.round(v / n)), r3(n / (SIDE * SIDE * 8))] }); console.log(file, at, JSON.stringify(d), 'cover', r3(n / (SIDE * SIDE * 8)));
  }
  writePNG(path.join(OUT, `afar${file}.png`), { w: W, h: H, rgba: out });
}
fs.writeFileSync(LIST, `// Written by tools/tree_afar.mjs, with the pictures in assets/trees/: which tree lies where on them, how large it is, and what it looks like on the whole (seen: colour and cover).\nexport const SIDE = ${SIDE};\nexport const AFAR = [\n${list.map((q) => '  ' + JSON.stringify(q)).join(',\n')},\n];\n`);
