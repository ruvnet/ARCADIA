// Syntax check for every module in the repo. `node --check file.js` reads a .js file as a script and can miss errors in a module,
// so each file is checked under a .mjs name.   node tools/syntax.mjs
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), SKIP = new Set(['node_modules', 'vendor', 'assets', 'shots', '.wrangler', 'dist']);
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(f.name)) continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|mjs)$/.test(f.name)) files.push(p); } })(ROOT);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'syntax-')); let bad = 0;
for (const f of files) { const t = path.join(tmp, 'm.mjs'); fs.copyFileSync(f, t); const r = spawnSync(process.execPath, ['--check', t], { encoding: 'utf8' }); if (r.status) { bad++; console.log('FAIL', path.relative(ROOT, f), '\n' + r.stderr.split('\n').slice(1, 6).join('\n')); } }
console.log(`${files.length - bad} of ${files.length} modules parse`); fs.rmSync(tmp, { recursive: true });

// Second pass: every name imported from a file of ours (or of vendor/) must be exported there. A browser only says so when the page
// loads, and three.js has seven hundred names to get wrong.
const cache = new Map();
function exportsOf(file) {
  if (cache.has(file)) return cache.get(file);
  const out = new Set(); cache.set(file, out); let s; try { s = fs.readFileSync(file, 'utf8'); } catch { return out.add('*unreadable*'); }
  for (const m of s.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/g)) {
    out.add(m[2]); if (!/const|let|var/.test(m[1])) continue;
    // `export const A = 1, B = 2;`: walk the statement and take the name after each comma that is not inside brackets or a string
    let depth = 0, q = null;
    for (let i = m.index + m[0].length; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') q = c; else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (--depth < 0) break; }
      else if (c === ';' && depth === 0) break;
      else if (c === ',' && depth === 0) { const n = /^\s*([A-Za-z_$][\w$]*)\s*=/.exec(s.slice(i + 1, i + 80)); if (n) out.add(n[1]); }
      else if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); if (e < 0) break; i = e; }
    }
  }
  if (/\bexport\s+default\b/.test(s)) out.add('default');
  for (const m of s.matchAll(/\bexport\s*\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/g)) for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop().trim(); if (n) out.add(n); }
  for (const m of s.matchAll(/^export\s*\*\s*from\s*['"](\.[^'"]+)['"]/gm)) for (const n of exportsOf(path.resolve(path.dirname(file), m[1]))) if (n !== 'default') out.add(n);
  for (const m of s.matchAll(/^export\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from/gm)) out.add(m[1]);
  return out;
}
// names the pages' import map gives to three.js (see studio.html)
const MAPPED = (spec) => spec === 'three' || spec === 'three/webgpu' ? path.join(ROOT, 'vendor/three/three.webgpu.js') : spec === 'three/tsl' ? path.join(ROOT, 'vendor/three/three.tsl.js') : spec.startsWith('three/addons/') ? path.join(ROOT, 'vendor/three/addons', spec.slice(13)) : null;
let wrong = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/^\s*(?:import|export)\s+(?:\*\s+as\s+[\w$]+\s+)?(?:([A-Za-z_$][\w$]*)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*['"]([^'"]+)['"]/gm)) {
    const target = m[3].startsWith('.') ? path.resolve(path.dirname(f), m[3]) : MAPPED(m[3]); if (!target) { if (/^(engine|studio|games)[\\/]/.test(path.relative(ROOT, f))) { wrong++; console.log('UNMAPPED IMPORT', path.relative(ROOT, f), '->', m[3]); } continue; }      // a page cannot load a bare name its import map does not give
    const have = exportsOf(target); if (have.has('*unreadable*')) { wrong++; console.log('MISSING FILE', path.relative(ROOT, f), '->', m[3]); continue; }
    const names = (m[2] || '').split(',').map((x) => x.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean); if (m[1]) names.push('default');
    for (const n of names) if (!have.has(n)) { wrong++; console.log('NO SUCH EXPORT', path.relative(ROOT, f), '->', m[3], ':', n); }
  }
}
// Third pass: the shading language is taken apart by name at run time (`const { Fn, vec3 } = TSL`); a name that is not there is
// undefined until the page calls it. Check those names against the library too.
const tsl = exportsOf(MAPPED('three/tsl')), three = exportsOf(MAPPED('three/webgpu'));
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/const\s*\{([^}]*)\}\s*=\s*(TSL|THREE)\s*;/g)) for (const part of m[1].split(',')) {
    const n = part.trim().split(':')[0].trim(); if (n && !(m[2] === 'TSL' ? tsl : three).has(n)) { wrong++; console.log(`NO SUCH NAME IN ${m[2]}`, path.relative(ROOT, f), ':', n); }
  }
  for (const m of s.matchAll(/\bTSL\.([A-Za-z_$][\w$]*)/g)) if (!tsl.has(m[1])) { wrong++; console.log('NO SUCH NAME IN TSL', path.relative(ROOT, f), ':', m[1]); }
}
console.log(wrong ? `${wrong} imports name something that is not there` : 'every import names something that is exported');

// Fourth pass: a function declared inside a function takes the place of a parameter of the same name, and nothing says so:
// `function make({ ask }) { ... async function ask(text) {} ... ask() }` calls the inner one. (It happened: chat.js, 27 Dec.)
// Parameters are read from the header; the body is taken by matching braces; strings and comments are skipped roughly.
let hidden = 0;
const skipTo = (s, i) => { const c = s[i];      // past a string, a template or a comment that starts at i; else i
  if (c === '"' || c === "'" || c === '`') { for (let j = i + 1; j < s.length; j++) { if (s[j] === '\\') j++; else if (s[j] === c) return j; else if (c !== '`' && s[j] === '\n') return j; } return s.length; }
  if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); return e < 0 ? s.length : e; }
  if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 1; }
  return i; };
const close = (s, i, open, shut) => { let d = 0; for (let j = i; j < s.length; j++) { const k = skipTo(s, j); if (k !== j) { j = k; continue; } if (s[j] === open) d++; else if (s[j] === shut && --d === 0) return j; } return -1; };
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/\bfunction\*?\s*([A-Za-z_$][\w$]*)?\s*\(/g)) {
    if (/^\s*(\/\/|\*)/.test(s.slice(s.lastIndexOf('\n', m.index) + 1, m.index + 1))) continue;      // a line that is a comment
    const a = m.index + m[0].length - 1, b = close(s, a, '(', ')'); if (b < 0) continue;
    const brace = s.indexOf('{', b); if (brace < 0 || s.slice(b + 1, brace).trim()) continue;
    const end = close(s, brace, '{', '}'); if (end < 0) continue;
    // parameter names: plain ones, and the names a destructured one binds (`{ a, b: c, d = 1 }` binds a, c, d)
    const head = s.slice(a + 1, b), names = new Set();
    for (const part of head.replace(/=\s*(\{\s*\}|\[\s*\]|'[^']*'|"[^"]*"|[\w.$]+)/g, '').split(/[,{}\[\]]/)) { const n = /([A-Za-z_$][\w$]*)\s*$/.exec(part.replace(/^\s*\.\.\./, '').trim()); if (n) names.add(n[1]); }
    if (!names.size) continue;
    // declarations that belong to this function itself: depth 1 of its body
    let d = 0;
    for (let j = brace; j <= end; j++) { const k = skipTo(s, j); if (k !== j) { j = k; continue; }
      if (s[j] === '{') d++; else if (s[j] === '}') d--;
      else if (d === 1 && s.startsWith('function', j) && !/[\w$.]/.test(s[j - 1] || ' ')) { const n = /^function\*?\s+([A-Za-z_$][\w$]*)\s*\(/.exec(s.slice(j, j + 120)), before = s.slice(Math.max(0, j - 30), j);
        if (n && names.has(n[1]) && !/[=(:,?&|!]\s*(?:async\s+)?$/.test(before) && !/\breturn\s+(?:async\s+)?$/.test(before)) { hidden++; console.log('A PARAMETER IS HIDDEN BY A FUNCTION OF THE SAME NAME', path.relative(ROOT, f), ':', n[1], 'in', m[1] || '(a function)', 'at line', s.slice(0, j).split('\n').length); } } }
  }
}
console.log(hidden ? `${hidden} parameters are hidden by an inner function` : 'no parameter is hidden by an inner function');
process.exit(bad || wrong || hidden ? 1 : 0);
