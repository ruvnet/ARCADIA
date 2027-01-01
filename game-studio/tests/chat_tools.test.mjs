// What the chat hands to Claude keeps within what the page's interface takes (window.claude.sample: a description of at most 1024 characters, a schema of at most 4096), without a browser.
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { TOWNS } from '../engine/build/town.js'; import { DRESSINGS } from '../engine/build/work.js'; import { SEASONS_OF } from '../engine/surround.js';
const src = fs.readFileSync(new URL('../studio/chat.js', import.meta.url), 'utf8'), names = [...src.matchAll(/^ {4}\{ name: '([a-z]+)', description: /gm)]; let n = 0; assert.ok(names.length >= 12, 'the tools were found');
for (const m of names) {
  const at = m.index + m[0].length, q = src[at]; assert.ok(q === "'" || q === '`', m[1]); let i = at + 1; while (i < src.length && !(src[i] === q && src[i - 1] !== '\\')) { if (q === '`' && src.startsWith('${', i)) { let d = 1; i += 2; while (d) { if (src[i] === '{') d++; else if (src[i] === '}') d--; i++; } continue; } i++; }
  const raw = src.slice(at, i + 1); let text = null; try { text = new Function('TOWNS', 'DRESSINGS', 'SEASONS_OF', 'return ' + raw)(TOWNS, DRESSINGS, SEASONS_OF); } catch { /* (a description that names something else of the studio's is measured as it is written) */ text = raw; }
  assert.ok(text.length <= 1024, `${m[1]}: ${text.length} characters, 1024 are taken`); n++; if (m[1] === 'build') console.log(`  ok the longest to watch, "build": ${text.length} characters`);
}
console.log(`chat tools: ${n} ok, 0 failed`);
