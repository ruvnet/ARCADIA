// Which files the studio page can load, found by reading it: the page's scripts and style sheets, every module they import
// (statically or by a plain string given to import()), and every url() in the style sheets. Assets named only in data (model
// manifests, thumbnails) are listed from the folders that hold them.
//   node tools/artifact_files.mjs [page]     -> JSON on stdout: [{ as, path }], index.html first (the generated page)
// The generated page is the one tools/publish_page.mjs wrote: named here, or in ARCADIA_PAGE, or dist/artifact/index.html.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), PAGE = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '') || process.env.ARCADIA_PAGE || path.join(ROOT, 'dist/artifact/index.html');
const seen = new Map(), miss = [];
const add = (rel, from) => { rel = path.posix.normalize(rel); if (rel.startsWith('..')) { miss.push(`${rel} (outside the page, from ${from})`); return false; } if (seen.has(rel)) return false; const abs = path.join(ROOT, rel); if (!fs.existsSync(abs)) { miss.push(`${rel} (missing, from ${from})`); return false; } seen.set(rel, abs); return true; };
const dirOf = (rel) => path.posix.dirname(rel);
function js(rel) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const specs = new Set(); let m;
  const stat = /(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g; while ((m = stat.exec(src))) specs.add(m[1]);
  const bare = /(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g; while ((m = bare.exec(src))) specs.add(m[1]);
  const dyn = /\bimport\(\s*['"`]([^'"`$]+)['"`]\s*\)/g; while ((m = dyn.exec(src))) specs.add(m[1]);
  const meta = /new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g; while ((m = meta.exec(src))) specs.add(m[1]);
  for (const s of specs) { if (!s.startsWith('.')) continue; const to = path.posix.join(dirOf(rel), s); if (add(to, rel) && /\.m?js$/.test(to)) js(to); }
  const loose = /\bimport\(\s*[^'"`)\s]/g; if (loose.test(src)) notes.push(`${rel}: has an import() whose target is worked out at run time`);
}
function css(rel) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8'); let m;
  const url = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g; while ((m = url.exec(src))) { if (/^(data:|https?:|#)/.test(m[1])) continue; const to = path.posix.join(dirOf(rel), m[1]); if (add(to, rel) && to.endsWith('.css')) css(to); }
  const imp = /@import\s+['"]([^'"]+)['"]/g; while ((m = imp.exec(src))) { const to = path.posix.join(dirOf(rel), m[1]); if (add(to, rel)) css(to); }
}
const notes = [];
// (a room of the studio, water.html or land.html, is read itself; for the page that is generated the studio's own is)
const OWN = path.dirname(path.resolve(PAGE)) === ROOT && PAGE.endsWith('.html') ? path.resolve(PAGE) : path.join(ROOT, 'studio.html'), html = fs.readFileSync(OWN, 'utf8'); let m;
const sc = /<script[^>]*\bsrc=["']([^"']+)["'][^>]*>/g; while ((m = sc.exec(html))) { if (/^https?:/.test(m[1])) continue; const to = path.posix.normalize(m[1]); if (add(to, 'studio.html')) js(to); }
const ln = /<link[^>]*\bhref=["']([^"']+)["'][^>]*>/g; while ((m = ln.exec(html))) { if (/^(https?:|data:)/.test(m[1])) continue; const to = path.posix.normalize(m[1]); if (add(to, 'studio.html') && to.endsWith('.css')) css(to); }
const inline = /<script type="module">([\s\S]*?)<\/script>/g; while ((m = inline.exec(html))) { const dyn = /\bimport\(\s*['"]([^'"]+)['"]\s*\)|from\s*['"](\.[^'"]+)['"]/g; let k; while ((k = dyn.exec(m[1]))) { const s = k[1] || k[2]; if (s.startsWith('.')) { const to = path.posix.normalize(s); if (add(to, 'studio.html inline') && /\.m?js$/.test(to)) js(to); } } }
const out = [{ as: 'index.html', path: PAGE }, ...[...seen].map(([rel, abs]) => ({ as: rel, path: abs }))];
if (process.argv.includes('--report')) { console.error(`${seen.size} files reached from studio.html`); for (const x of miss) console.error('MISSING ' + x); for (const x of notes) console.error('NOTE ' + x); }
console.log(JSON.stringify(out));
