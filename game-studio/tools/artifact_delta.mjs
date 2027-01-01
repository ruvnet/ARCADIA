// What to send to the studio artifact: every file the page can load (tools/artifact_files.mjs finds the code; the data folders are
// listed here), less whatever is byte for byte what the artifact already holds (a local copy of it, refreshed after each update).
//   node tools/artifact_delta.mjs <copy of the live artifact> [--report]      -> JSON on stdout: { send: [{ as, path }], bytes, same, gone: [as] }
// Only forms the artifact serves are listed: .glb, .ktx2, .hdr and .png stay home (render/set.js: the text forms stand in for them).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '..'), LIVE = process.argv[2], PAGE = process.env.ARCADIA_PAGE || path.join(ROOT, 'dist/artifact/index.html');
const OK = /\.(html|css|js|mjs|json|jpg|jpeg|txt|wasm|svg|woff2)$/i;
const files = new Map(JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/artifact_files.mjs'), PAGE], { maxBuffer: 1 << 26 })).map((f) => [f.as, f.path]));
const walk = (rel, keep) => { const dir = path.join(ROOT, rel); if (!fs.existsSync(dir)) return; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel + '/' + e.name; if (e.isDirectory()) walk(r, keep); else if (OK.test(e.name) && keep(r)) files.set(r, path.join(ROOT, r)); } };
const top = (rel) => { for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) if (e.isFile() && /\.json$/.test(e.name)) files.set(rel + '/' + e.name, path.join(ROOT, rel, e.name)); };
top('assets');                                                    // the manifest and each model's own file
walk('assets/tex', () => true); walk('assets/thumb', () => true);
walk('assets/sets', () => true); walk('assets/heroes', () => true);      // baked sets and rigged heroes, in their text forms
walk('assets/materials', () => true);      // what things can be made of: three pictures a surface, at two sizes
walk('assets/people', () => true);      // people on Arcadia's own skeleton: text and pictures already
walk('assets/critters', () => true); walk('assets/light', () => true); walk('assets/animals', () => true);      // animals on theirs, the same
walk('vendor/rapier', () => true); walk('vendor/jolt', () => true);      // (Jolt is fetched by the page only when a world asks for it: engine/physics-jolt.js)
// ruv-FANN's WebAssembly stays home: it is a binary nobody here can read, and the artifact's page is told to learn on the plain twin
// (publish_page.mjs writes arcadia:minds = plain, so engine/mind/net.js never asks for these files there)
for (const as of [...files.keys()]) if (as.startsWith('vendor/ruv-fann/')) files.delete(as);
const send = [], gone = []; let same = 0, bytes = 0;
for (const [as, p] of files) { const live = path.join(LIVE, as), a = fs.readFileSync(p); if (fs.existsSync(live) && Buffer.compare(a, fs.readFileSync(live)) === 0) { same++; continue; } send.push({ as, path: p }); bytes += a.length; }
const liveWalk = (dir, rel) => { if (!fs.existsSync(dir)) return; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) liveWalk(path.join(dir, e.name), r); else if (!files.has(r)) gone.push(r); } };
liveWalk(LIVE, '');
if (process.argv.includes('--report')) { console.error(`${files.size} files in all; ${same} unchanged; ${send.length} to send (${(bytes / 1048576).toFixed(2)} MB); ${gone.length} in the artifact that the page no longer uses`); const by = {}; for (const f of send) { const k = f.as.split('/').slice(0, f.as.startsWith('assets/') ? 2 : 1).join('/'); by[k] = (by[k] || 0) + 1; } console.error(JSON.stringify(by)); if (gone.length) console.error('no longer used: ' + gone.slice(0, 20).join(' ')); }
console.log(JSON.stringify({ send, bytes, same, gone }));
