// The code of a page as a handful of files: its modules and everything they call for in a few, its style sheets as one. three.js, the physics and ruv-FANN stay outside, as files of their own.
//   const B = await bundle(html)      html: a page as studio.html is one, or as publish_page.mjs makes it
//   bundle(html, null, { 'water.html': html })      pages that go with it (the studio's rooms, studio/rooms.js) share its files; B.rooms: the same, asking for the new ones
//     B.html: the page, asking for the new files      B.files: Map(name -> bytes)      B.game: which of them a game by itself can come to ask for (without what only the studio opens), and the physics
// Needs esbuild (it comes with the server's development tools: cd cloud && npm install), or ARCADIA_ESBUILD = its folder. The names carry a hash of what is in them: what has not changed keeps its name.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
import { STUDIO_ONLY, codeOf } from '../engine/shipping.js';
const ROOT = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(ROOT, ...p), posix = (p) => p.split(path.sep).join('/');
export const hash = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 8);
export const walk = (rel) => { const l = []; for (const e of fs.existsSync(at(rel)) ? fs.readdirSync(at(rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)) : []) { const r = rel + '/' + e.name; if (e.isDirectory()) l.push(...walk(r)); else l.push(r); } return l; };
export function bundler() { try { return createRequire(path.join(process.env.ARCADIA_ESBUILD || path.join(ROOT, 'cloud'), 'x.js'))('esbuild'); } catch { return null; } }      // null: not here
export const libraryIs = () => { const m = /REVISION = '(\d+)'/.exec(fs.readFileSync(at('vendor/three/three.core.js'), 'utf8')); return m ? `0.${m[1]}.0` : 'unknown'; };      // which three.js this is
// three.js as files of its own, for a page that brings it along: the library, and those of its additions the code calls for
export const threeOf = async () => (await codeOf(async (p) => fs.readFileSync(at(p), 'utf8'), ['studio/studio.js'], (p) => STUDIO_ONLY.test(p))).three;

export const ROOMS = ['water.html', 'land.html'];      // the pages that open over the studio
export async function bundle(html, esbuild, rooms = {}) {
  esbuild ||= bundler(); rooms = { ...rooms }; const pages = () => [html, ...Object.values(rooms)];
  if (!esbuild) throw new Error('esbuild is not here: cd cloud && npm install, or set ARCADIA_ESBUILD to the folder that has it'); const files = new Map(), write = (name, data) => files.set(name, Buffer.from(data));
  // ---- what works beside the page (new Worker(new URL('./x.js', import.meta.url), ...)): each is one file of its own with all it needs in it, and whoever starts it is told its name
  const hands = new Map(), CALL = /new Worker\(new URL\('(\.\/[\w-]+\.js)', import\.meta\.url\)/g, beside = (from, rel) => posix(path.join(path.dirname(from), rel));
  for (const f of [...walk('engine'), ...walk('studio')]) if (f.endsWith('.js')) for (const m of fs.readFileSync(at(f), 'utf8').matchAll(CALL)) {
    const w = beside(f, m[1]); if (hands.has(w)) continue; const r = await esbuild.build({ entryPoints: [at(w)], absWorkingDir: ROOT, bundle: true, format: 'esm', target: 'es2022', charset: 'utf8', minifyWhitespace: true, legalComments: 'inline', write: false, metafile: true, logLevel: 'warning' });
    if (Object.values(r.metafile.outputs).some((o) => o.imports.length)) throw new Error(w + ' calls for something outside itself'); const c = r.outputFiles[0].contents, name = `code/work-${path.basename(w, '.js')}-${hash(c)}.js`; write(name, c); hands.set(w, path.basename(name));
  }
  const workers = { name: 'workers', setup(b) { b.onLoad({ filter: /\.js$/ }, (a) => { const t = fs.readFileSync(a.path, 'utf8'); if (!t.includes('new Worker(new URL(')) return null; return { loader: 'js', contents: t.replace(CALL, (_, p) => `new Worker(new URL('./${hands.get(beside(posix(path.relative(ROOT, a.path)), p))}', import.meta.url)`) }; }); } };

  // ---- the code: the page's modules and everything they call for, in a few files; three.js and the physics stay outside
  const entriesOf = (h) => [...h.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)].map((m) => m[1]), entries = entriesOf(html), every = [...new Set(pages().flatMap(entriesOf))];
  const outside = { name: 'outside', setup(b) {
    b.onResolve({ filter: /rapier\.mjs$/ }, () => ({ path: '../vendor/rapier/rapier.mjs', external: true }));
    b.onResolve({ filter: /jolt-physics\.wasm\.js$/ }, () => ({ path: '../vendor/jolt/jolt-physics.wasm.js', external: true }));
    b.onResolve({ filter: /ruv-fann\/src\/index\.js$/ }, () => ({ path: '../vendor/ruv-fann/src/index.js', external: true }));      // (a page like this learns on the plain network: engine/mind/net.js never asks for it)
    b.onResolve({ filter: /^three($|\/)/ }, (a) => ({ path: a.path, external: true }));
  } };
  const built = await esbuild.build({ entryPoints: every.map((e) => at(e)), absWorkingDir: ROOT, bundle: true, splitting: true, format: 'esm', outdir: at('code'), outbase: at('studio'), entryNames: '[name]-[hash]', chunkNames: 'part-[hash]', target: 'es2022', charset: 'utf8', minifyWhitespace: true, legalComments: 'inline', write: false, metafile: true, plugins: [outside, workers], logLevel: 'warning' });
  for (const f of built.outputFiles) write('code/' + path.basename(f.path), f.contents); const outs = built.metafile.outputs, name = (f) => 'code/' + path.basename(f);
  const made = Object.fromEntries(Object.entries(outs).filter(([, o]) => o.entryPoint).map(([f, o]) => [posix(o.entryPoint), name(f)]));
  const told = (h) => { for (const e of entriesOf(h)) { if (!made[e]) throw new Error('no code was made for ' + e); h = h.replace(`src="${e}"`, `src="${made[e]}"`); } return h; };

  // ---- the style sheets, one after another in the page's own order, as one
  const css = [], dressed = async (html, mine) => { const sheets = [...html.matchAll(/<link rel="stylesheet" href="(studio\/[^"]+)">\n?/g)]; if (sheets.length) {
    const all = sheets.map((m) => `/* ${m[1]} */\n${fs.readFileSync(at(m[1]), 'utf8')}`).join('\n'); if (/@import|url\((?!["']?(data:|#))/.test(all)) throw new Error('a style sheet calls for another file');
    const small = (await esbuild.transform(all, { loader: 'css', minifyWhitespace: true, charset: 'utf8', legalComments: 'none' })).code, as = `code/style-${hash(small)}.css`; write(as, small); if (mine) css.push(as);
    sheets.forEach((m, i) => { html = html.replace(m[0], i ? '' : `<link rel="stylesheet" href="${as}">\n`); });
  }
  return html.replace(/<link rel="modulepreload"[^>]*>\n?/g, ''); };
  html = await dressed(told(html), true); for (const k of Object.keys(rooms)) rooms[k] = await dressed(told(rooms[k]), false);

  // ---- what a game by itself can come to ask for: from the page's own modules on, but not through a door that only the studio opens (engine/shipping.js: STUDIO_ONLY)
  const seen = new Set(), follow = (f) => { if (seen.has(f)) return; seen.add(f); for (const i of outs[f].imports) if (!i.external && !(i.kind === 'dynamic-import' && STUDIO_ONLY.test(posix(outs[i.path].entryPoint || '')))) follow(i.path); };
  for (const [f, o] of Object.entries(outs)) if (o.entryPoint && entries.includes(posix(o.entryPoint))) follow(f);
  return { html, rooms, files, game: [...css, ...[...seen].map(name), ...[...hands.values()].map((n) => 'code/' + n), 'vendor/rapier/rapier.mjs'].sort() };
}
