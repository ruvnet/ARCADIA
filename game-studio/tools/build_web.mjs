// A build of the studio that stands on its own: every file the page can load, with three.js and Rapier from vendor/ (no CDN),
// the binary forms of baked sets and heroes (GLB with Meshopt, KTX2, HDR), a web app manifest and a service worker, so that it
// can be installed and runs with no network. It is what the native shells wrap (platform/electron, platform/tauri,
// platform/capacitor) and what a static host or a Cloudflare Worker's assets serve.
//   node tools/build_web.mjs [out dir, default dist/web] [--text] [--cloud https://api.example.com]
//     --text: keep the text forms of sets instead (as the claude.ai page uses)
//     --cloud: the address of the studio's server (cloud/): the page then offers an account, projects kept there and published games
//
// One game by itself, to put on any static host or wrap as an app (docs/PUBLISHING.md; the studio's Publish step makes the same):
//   node tools/build_web.mjs [out dir, default dist/game, or out.zip] --game <world.json | the id of a template> [--track music.mp3]
//     The page opens that world as a game (a title, Play, the game), and the folder holds only what that world uses: its models
//     and their textures, the baked place and the hero it stands in, if any. --game takes what "Copy world as text" gives, in a file.
//     --track: the world's own music, if it names one (a world's text does not carry the sound itself).
//     --title, --line, --by, --picture card.jpg, --version 1.0.0: what its first card says; the world's own name and words otherwise
//     --bundle: its code in a handful of files (needs esbuild: tools/bundle.mjs)
//     --app [--identifier com.example.game]: a project for iOS, Android, Mac, Windows and Linux round that folder
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
import { ROOMS } from './bundle.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2), opt = {}, rest = [], TAKES = ['cloud', 'game', 'track', 'title', 'line', 'by', 'picture', 'version', 'identifier'];
for (let i = 0; i < args.length; i++) { const a = args[i], k = a.slice(2); if (['--text', '--replace', '--app', '--bundle'].includes(a)) opt[k] = true; else if (a.startsWith('--') && TAKES.includes(k)) { if (args[i + 1] == null) throw new Error(a + ' wants a value'); opt[k] = args[++i]; } else if (a.startsWith('--')) throw new Error('not an option of this tool: ' + a); else rest.push(a); }
const TEXT = !!opt.text, CLOUD = opt.cloud != null ? String(opt.cloud).replace(/\/+$/, '') : '', GAME = opt.game || '';
if (opt.cloud != null && !/^https?:\/\/[^\s"<>]+$/.test(CLOUD)) throw new Error('--cloud wants the address of the server, such as https://api.example.com');
if (!GAME) for (const k of ['track', 'title', 'line', 'by', 'picture', 'version', 'identifier', 'app', 'bundle']) if (opt[k]) throw new Error(`--${k} goes with --game`);
const OUT = path.resolve(rest[0] || path.join(ROOT, GAME ? 'dist/game' : 'dist/web'));

if (GAME) {      // ---- one game by itself: the world, mended as the page would mend it, and what it uses (engine/ship.js, engine/shipping.js)
  const { gameOf, write } = await import('./ship_game.mjs'), S = await gameOf({ ...opt, given: GAME, forms: TEXT ? 'text' : 'binary' }, { bundled: !!opt.bundle }), r = await write(opt.app ? 'app' : 'web', S, OUT, { replace: opt.replace, identifier: opt.identifier }); for (const n of S.notes) console.log('  ' + n);
  console.log(`"${S.G.title}" by itself, ${OUT}: ${r.files} files, ${(r.bytes / 1048576).toFixed(1)} MB${r.zip ? ` (${(r.zip / 1048576).toFixed(1)} MB as a zip)` : ''}, build ${S.build}, ${TEXT ? 'text' : 'binary'} forms; a phone fetches ${(S.sizes.phone / 1048576).toFixed(1)} MB of it, a computer ${(S.sizes.computer / 1048576).toFixed(1)} MB${opt.app ? `; an app: ${opt.identifier || `com.example.${S.G.id.replace(/-/g, '')}`} ${S.G.version}, see README.md in it` : ''}`); process.exit(0);
}

const files = new Map(JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/artifact_files.mjs'), path.join(ROOT, 'studio.html')], { maxBuffer: 1 << 26 })).map((f) => [f.as, f.path]));
const walk = (rel, keep = () => true) => { const dir = path.join(ROOT, rel); if (!fs.existsSync(dir)) return; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel + '/' + e.name; if (e.isDirectory()) walk(r, keep); else if (keep(r)) files.set(r, path.join(ROOT, r)); } };
// what is named only in data: each model's own file, textures, thumbnails; sets and heroes in one form or the other; the libraries whole
for (const e of fs.readdirSync(path.join(ROOT, 'assets'), { withFileTypes: true })) if (e.isFile() && /\.json$/.test(e.name)) files.set('assets/' + e.name, path.join(ROOT, 'assets', e.name)); walk('assets/tex'); walk('assets/thumb');
const BINARY = /\.(glb|ktx2|hdr)$/i, TEXTFORM = /(\.glb\.txt|\/tex\/[^/]+\.jpg|\/lm_[a-z]+\.jpg|\/sky\.jpg)$/i;
const form = (r) => (/\.json$/i.test(r) ? true : TEXT ? !BINARY.test(r) : !TEXTFORM.test(r));
// what things are made of, what stands in a world until its trees have grown, the wide pictures; the places, the heroes, people and animals
walk('assets/materials'); walk('assets/blocks'); walk('assets/trees'); walk('assets/wide'); for (const dir of ['assets/sets', 'assets/heroes']) walk(dir, form); walk('assets/people'); walk('assets/animals'); walk('assets/critters'); walk('assets/light');
for (const lib of ['three', 'rapier', 'meshopt', 'jolt', 'ruv-fann', 'ez-tree']) walk('vendor/' + lib); walk('platform/web/icons');      // (whole: each library travels with its licence)
files.set('platform/web/sw.template.js', path.join(ROOT, 'platform/web/sw.template.js')); for (const shell of ['electron', 'tauri', 'capacitor']) walk('platform/' + shell, (r) => !/node_modules|\/target\/|\/\.gitignore$/.test(r));      // (what the Publish step makes a game with: studio/publish.js)
for (const room of ROOMS) { for (const f of JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/artifact_files.mjs'), path.join(ROOT, room)], { maxBuffer: 1 << 26 }))) if (f.as !== 'index.html') files.set(f.as, f.path); files.set(room, path.join(ROOT, room)); } for (const n of ['water', 'land']) files.set(`blender/${n}.py.txt`, path.join(ROOT, `tools/blender/${n}.py`));      // (the rooms that open over the studio: studio/rooms.js)
files.delete('index.html'); files.delete('studio.html');

// ---- the page: the studio's own, told which form of a set to fetch, and made installable
let html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
const head = `<meta name="arcadia:forms" content="${TEXT ? 'text' : 'binary'}">\n${CLOUD ? `<meta name="arcadia:cloud" content="${CLOUD}">\n` : ''}<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0d1411">\n<link rel="icon" href="platform/web/icons/icon-192.png" sizes="192x192" type="image/png">\n<link rel="apple-touch-icon" href="platform/web/icons/icon-180.png">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n`;
if (!/<meta name="viewport"/.test(html)) throw new Error('studio.html has no viewport line to add the app tags after');
html = html.replace(/(<meta name="viewport"[^>]*>\n)/, `$1${head}`);
// the service worker is asked for once the page is up; a page opened from a file, or in a frame that forbids it, simply goes without
html = html.replace('</body>', `<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });</script>\n</body>`);

// The folder is emptied before it is filled. So it must be one this builder made (it holds build.json), an empty one, or one
// that is not there yet: anything else is somebody's files, named perhaps by mistake, and is left alone unless --replace says
// otherwise. A folder that holds this repository is never emptied, whatever is said.
if (OUT === ROOT || ROOT.startsWith(OUT + path.sep) || OUT === path.parse(OUT).root) throw new Error(`${OUT} holds this repository (or is the top of the disk): the build is not put there. Name a folder for it, such as dist/web`);
if (fs.existsSync(OUT)) { if (!fs.statSync(OUT).isDirectory()) throw new Error(`${OUT} is a file, not a folder: the build was not made`); const there = fs.readdirSync(OUT); if (there.length && !there.includes('build.json') && !opt.replace) throw new Error(`${OUT} holds ${there.length} thing${there.length === 1 ? '' : 's'} and is not a build made here (it has no build.json), so it was left alone. Name an empty or a new folder, or add --replace to empty this one`); }
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ building: true }));      // (written first and again at the end: a build stopped half way is still known as one, and can be built over)
let bytes = 0; const list = [];
for (const [as, p] of [...files].sort((a, b) => a[0].localeCompare(b[0]))) { const to = path.join(OUT, as); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(p, to); bytes += fs.statSync(to).size; list.push(as); }
fs.writeFileSync(path.join(OUT, 'index.html'), html); bytes += Buffer.byteLength(html);

// ---- the manifest and the worker. The worker's name carries a digest of everything in the build: a new build is a new cache.
const hash = crypto.createHash('sha256'); for (const as of list) { hash.update(as); hash.update(fs.readFileSync(path.join(OUT, as))); } hash.update(html); const build = hash.digest('hex').slice(0, 12);
const manifest = { name: 'Arcadia game studio', short_name: 'Arcadia', description: 'Build a 3D game from real models, shapes, people and rules, and play it.', start_url: './index.html', scope: './', display: 'standalone', orientation: 'any', background_color: '#070b09', theme_color: '#0d1411', categories: ['games', 'productivity'],
  icons: [{ src: 'platform/web/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'platform/web/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'platform/web/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
// first: the page and its code are fetched and kept at once (the shell); the heavy things (models, textures, sets) are kept the first time they are asked for
const shell = ['index.html', 'manifest.webmanifest', ...list.filter((as) => /\.(js|mjs|css)$/.test(as) && !as.startsWith('vendor/three/addons/') && !as.startsWith('vendor/jolt/') && !as.startsWith('platform/')), ...list.filter((as) => as.startsWith('vendor/three/addons/') && /(GLTFLoader|KTX2Loader|HDRLoader|meshopt_decoder\.module|SkeletonUtils|CSMShadowNode|SkyMesh|BufferGeometryUtils|WorkerPool)\.js$|tsl\/display\//.test(as)), 'assets/manifest.json'];
const sw = fs.readFileSync(path.join(ROOT, 'platform/web/sw.template.js'), 'utf8').replace('__BUILD__', build).replace('__SHELL__', JSON.stringify([...new Set(shell)])).replace('__ALL__', JSON.stringify(list.length + 1));
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ build, files: list.length + 4, bytes, forms: TEXT ? 'text' : 'binary', three: (() => { const m = /REVISION = '(\d+)'/.exec(fs.readFileSync(path.join(ROOT, 'vendor/three/three.core.js'), 'utf8')); return m ? `0.${m[1]}.0` : 'unknown'; })(), made: new Date().toISOString() }, null, 1));
console.log(`${OUT}: ${list.length + 4} files, ${(bytes / 1048576).toFixed(1)} MB, build ${build}, ${TEXT ? 'text' : 'binary'} forms, ${shell.length} files kept at first load`);
