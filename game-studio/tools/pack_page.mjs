// The studio as a page for a place that has room for only so many files: the code in a handful, and the pictures, models and people in
// packs (engine/packs.js). What it says and does is the same; it also opens sooner, since a phone asks for ten files instead of three hundred.
//   node tools/pack_page.mjs <page made by publish_page.mjs> <out folder> [--local-three]      -> out/ holds everything the page needs
// --local-three: three.js from this repository instead of the CDN (to try the packed page where the CDN cannot be reached).
//
// Or one game by itself, as a page of its own for claude.ai (docs/PUBLISHING.md):
//   node tools/pack_page.mjs --game <world.json | the id of a template> <out folder | out.zip> [--title T] [--line L] [--by B] [--picture card.jpg] [--track music.mp3] [--version 1.0.0] [--local-three] [--replace]
//     Its own title, picture and credits; only what that world uses, in a few packs; HOW-TO-PUBLISH.txt says what to do with the folder. Nothing is published by this.
// Needs esbuild (it comes with the server's development tools: cd cloud && npm install), or ARCADIA_ESBUILD = its folder. (A game goes without it, in more files.)
// The names of packs and of the code carry a hash of what is in them: what has not changed keeps its name, and nobody is handed an old one.
import fs from 'node:fs'; import path from 'node:path'; import { bundle, hash, walk, threeOf, libraryIs, ROOMS } from './bundle.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), TAKES = ['game', 'title', 'line', 'by', 'picture', 'track', 'version'], opt = {}, rest = [], argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) { const a = argv[i], k = a.slice(2); if (!a.startsWith('--')) rest.push(a); else if (TAKES.includes(k)) { if (argv[i + 1] == null) throw new Error(a + ' wants a value'); opt[k] = argv[++i]; } else if (a === '--local-three' || a === '--replace') opt[k] = true; else throw new Error('not an option of this tool: ' + a); }
const LOCAL = !!opt['local-three'], at = (...p) => path.join(ROOT, ...p), OWN_THREE = JSON.stringify({ imports: { three: './vendor/three/three.webgpu.js', 'three/webgpu': './vendor/three/three.webgpu.js', 'three/tsl': './vendor/three/three.tsl.js', 'three/addons/': './vendor/three/addons/' } }), MAP = /<script type="importmap">[\s\S]*?<\/script>/;

if (opt.game) {      // ---- one game
  const { gamePageOf } = await import('./ship_game.mjs'), OUT = path.resolve(rest[0] || at('dist/page'));
  try { const r = await gamePageOf({ given: opt.game, ...opt }, OUT, { replace: opt.replace, local: LOCAL ? { map: `<script type="importmap">${OWN_THREE}</script>`, was: MAP } : null }); for (const n of r.notes) console.log('  ' + n);
    console.log(`"${r.title}" as a page of its own, ${OUT}: ${r.files} files, ${(r.bytes / 1048576).toFixed(1)} MB${r.zip ? ` (${(r.zip / 1048576).toFixed(1)} MB as a zip)` : ''}, build ${r.build}: code ${r.code} files, ${r.packs} packs, the largest file ${(r.largest[1] / 1048576).toFixed(1)} MB (${r.largest[0]}); a phone fetches ${(r.sizes.phone / 1048576).toFixed(1)} MB, a computer ${(r.sizes.computer / 1048576).toFixed(1)} MB. ${path.join(OUT, 'HOW-TO-PUBLISH.txt')} says what to do with it.`); process.exit(0); }
  catch (err) { if (err.constructor.name !== 'Refused') throw err; console.error(err.message); process.exit(2); }
}

const [PAGE, OUT] = rest; if (!PAGE || !OUT) { console.error('node tools/pack_page.mjs <page> <out folder> [--local-three]\nnode tools/pack_page.mjs --game <world.json | the id of a template> <out folder>'); process.exit(2); }
const out = (...p) => path.join(OUT, ...p), write = (rel, data) => { fs.mkdirSync(path.dirname(out(rel)), { recursive: true }); fs.writeFileSync(out(rel), data); };
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const given = fs.readFileSync(PAGE, 'utf8'), CDN = MAP.exec(given)?.[0], made = await bundle(given, null, Object.fromEntries(ROOMS.map((f) => [f, fs.readFileSync(at(f), 'utf8').replace(MAP, () => CDN)]))); let html = made.html; for (const [name, data] of made.files) write(name, data);

// ---- the files, put together by what is wanted together
const manifest = JSON.parse(fs.readFileSync(at('assets/manifest.json'), 'utf8')), size = (f) => fs.statSync(at(f)).size, OK = /\.(jpg|jpeg|webp|json|txt|css|svg)$/i, groups = new Map(), taken = new Set();
const put = (g, f) => { if (taken.has(f)) return; taken.add(f); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(f); };
const pieces = (g, list, most) => { let n = 0, s = 0; for (const f of list) { const k = size(f); if (s && s + k > most) { n++; s = 0; } s += k; put(`${g}-${n}`, f); } };
for (const f of walk('assets/materials')) { const m = f.split('/')[2]; put(`m-${m}${/_s\.\w+$/.test(f) ? '-s' : ''}`, f); }
for (const f of walk('assets/people')) { const m = f.split('/')[2]; put(`p-${m}${/_s\.\w+$|lod[1-9]\.txt$/.test(f) ? '-s' : ''}`, f); }      // (a phone takes the small pictures and the simpler bodies)
for (const f of walk('assets/animals')) { const m = f.split('/')[2]; put(`n-${m}${/_s\.\w+$|lod[1-9]\.txt$/.test(f) ? '-s' : /\/bare\./.test(f) ? '-bare' : ''}`, f); }
for (const f of walk('assets/light')) put('l-' + f.split('/')[2].split('.')[0], f);      // (the light a demo has learnt)
for (const f of walk('assets/critters')) if (!/\.txt$/.test(f)) put('w-' + f.split('/')[2].split('.')[0], f);      // (the animals of field and wood, each by itself)
walk('assets/trees').forEach((f, i) => put(`t-trees-${i}`, f));      // (each by itself: the first is wanted in every world with trees, the others now and then)
put('x-jolt', 'vendor/jolt/jolt-physics.wasm.wasm');      // (the other physics, for the worlds that ask for it)
for (const f of walk('assets/blocks')) put('x-blocks', f);      // (what materials are put together from, with its licence: asked for by the desk, and by a material that came without pictures)
for (const f of walk('assets/lifelike')) put('k-lifelike', f);      // (the open character kit, with its licences and its page: asked for when a world first has somebody lifelike)
for (const d of fs.readdirSync(at('assets/sets'))) if (fs.statSync(at('assets/sets', d)).isDirectory()) pieces('s-' + d, walk('assets/sets/' + d).filter((f) => OK.test(f)), 3.5e6);
for (const d of fs.existsSync(at('assets/heroes')) ? fs.readdirSync(at('assets/heroes')) : []) if (fs.statSync(at('assets/heroes', d)).isDirectory()) pieces('h-' + d, walk('assets/heroes/' + d).filter((f) => OK.test(f)), 3.5e6);
{ // a model with its pictures; a picture that several models wear lies in a pack of its own
  const used = new Map(), of = {}; for (const id of Object.keys(manifest.assets)) { const f = `assets/${id}.json`; if (!fs.existsSync(at(f))) continue; const j = JSON.parse(fs.readFileSync(at(f), 'utf8')); of[id] = { f, pics: (j.images || []).filter((p) => fs.existsSync(at(p))) }; for (const p of of[id].pics) used.set(p, (used.get(p) || 0) + 1); }
  for (const [id, o] of Object.entries(of)) { for (const p of o.pics) put(used.get(p) > 1 ? 'a-shared' : 'a-' + id, p); put('a-' + id, o.f); } }
{ const by = {}; for (const f of walk('assets/thumb')) { const n = path.basename(f), g = /^(world|material|figure|gen|hamlet|plant|nature|item|build|road|set)_/.exec(n)?.[1] || (/_/.test(n) && !manifest.assets[n.replace(/\.\w+$/, '')] ? 'kit' : 'models'); (by[g] ||= []).push(f); } for (const [g, l] of Object.entries(by)) pieces('t-' + g, l, 420e3); }

const DOT = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');      // one grey dot, a whole JPEG
const index = {}, common = (l) => { let c = path.posix.dirname(l[0]) + '/'; while (!l.every((f) => f.startsWith(c))) c = path.posix.dirname(c.slice(0, -1)) + '/'; return c; };
let packed = 0; for (const [g, l] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  l.sort((a, b) => /\.jpe?g$/i.test(b) - /\.jpe?g$/i.test(a) || (a < b ? -1 : 1));      // (a picture first: the whole then opens as one)
  const bytes = l.map((f) => fs.readFileSync(at(f))), dot = /\.jpe?g$/i.test(l[0]) ? null : DOT, all = Buffer.concat(dot ? [dot, ...bytes] : bytes), name = `${g}.${hash(all)}.jpg`, from = common(l);
  write('assets/packs/' + name, all); index[name] = [dot ? dot.length : 0, from, l.flatMap((f, i) => [f.slice(from.length), bytes[i].length])]; packed += l.length;
}
{ // what the studio needs to make a whole game out of this page (engine/shipping.js, studio/publish.js): the page itself, three.js for games that go elsewhere, the shells of the apps, the licences. Asked for when somebody publishes, and not before
  const three = await threeOf(), shells = ['electron', 'tauri', 'capacitor'].flatMap((d) => walk('platform/' + d)).filter((f) => !/node_modules|\/target\/|\/\.gitignore$/.test(f)), kit = [['ship/page.html', Buffer.from(html)], ...[...three, 'vendor/three/LICENSE', 'vendor/meshopt/LICENSE.md', 'platform/web/sw.template.js', ...shells].map((f) => [f, fs.readFileSync(at(f))])], all = Buffer.concat([DOT, ...kit.map(([, b]) => b)]), name = `x-ship.${hash(all)}.jpg`;
  write('assets/packs/' + name, all); index[name] = [DOT.length, '', kit.flatMap(([f, b]) => [f, b.length])]; packed += kit.length; manifest.ship = { page: 'ship/page.html', code: made.game, three, rev: libraryIs() }; }
manifest.packs = { dir: 'assets/packs/', of: index }; const m = JSON.stringify(manifest); write('assets/manifest.json', m);

// ---- what stays as it is (the wide pictures too: one at a time is asked for)
for (const f of walk('assets/wide')) write(f, fs.readFileSync(at(f)));
for (const f of [...walk('vendor/rapier'), 'vendor/jolt/jolt-physics.wasm.js', 'vendor/jolt/LICENSE.txt', 'vendor/ez-tree/LICENSE.txt', 'vendor/mesh2hair/LICENSE.txt', 'vendor/charbaby/LICENSE.txt', 'vendor/waveworks/LICENSE.txt']) write(f, fs.readFileSync(at(f)));
if (LOCAL) { for (const f of walk('vendor/three')) write(f, fs.readFileSync(at(f))); html = html.replace(MAP, () => `<script type="importmap">${OWN_THREE}</script>`); }
write('index.html', html); for (const [f, h] of Object.entries(made.rooms)) write(f, LOCAL ? h.replace(MAP, () => `<script type="importmap">${OWN_THREE}</script>`) : h); for (const n of ['water', 'land']) write(`blender/${n}.py.txt`, fs.readFileSync(at(`tools/blender/${n}.py`)));      // (the rooms that open over the studio, and the scripts they hand to Blender)
const files = []; (function list(d) { for (const e of fs.readdirSync(out(d), { withFileTypes: true })) { const r = d ? d + '/' + e.name : e.name; if (e.isDirectory()) list(r); else files.push([r, fs.statSync(out(r)).size]); } })('');
const mb = (l) => (l.reduce((s, [, n]) => s + n, 0) / 1048576).toFixed(1), code = files.filter(([f]) => f.startsWith('code/'));
console.log(`${files.length} files, ${mb(files)} MB: code ${code.length} files, ${mb(code)} MB; ${Object.keys(index).length} packs holding ${packed} files; the largest pack ${(Math.max(...files.filter(([f]) => f.startsWith('assets/packs/')).map(([, n]) => n)) / 1048576).toFixed(1)} MB`);
const left = walk('assets').filter((f) => OK.test(f) && !taken.has(f) && f !== 'assets/manifest.json'); if (left.length) console.log('not in any pack:', left.slice(0, 12).join(' '), left.length);
