// Builds the depth picture's WebAssembly (tools/hide/src/lib.rs, Rust) and writes it into vendor/hide/hide.js as text, so that it
// travels wherever the page's other files do (some hosts serve no .wasm). Needs Rust with the wasm32-unknown-unknown target.
//   node tools/hide/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const HERE = import.meta.dirname, OUT = path.resolve(HERE, '../../vendor/hide/hide.js'), TARGET = process.env.CARGO_TARGET_DIR || path.join(HERE, 'target');
const r = spawnSync('cargo', ['build', '--release', '--offline', '--target', 'wasm32-unknown-unknown'], { cwd: HERE, stdio: 'inherit', env: { ...process.env, CARGO_TARGET_DIR: TARGET, RUSTFLAGS: '-C target-feature=+simd128 -C link-arg=-zstack-size=65536' } }); if (r.status) process.exit(r.status || 1);
const wasm = fs.readFileSync(path.join(TARGET, 'wasm32-unknown-unknown/release/arcadia_hide.wasm')), text = wasm.toString('base64');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `// The depth picture of engine/render/hide.js in WebAssembly, as text. Written by \`node tools/hide/build.mjs\` from tools/hide/src/lib.rs:\n// do not edit it here. Arcadia's own code; ${wasm.length} bytes.\nexport const WASM = '${text}';\n`);
console.log(`${path.relative(process.cwd(), OUT)}: ${wasm.length} bytes of WebAssembly`);
