// Makes the page that is published as the claude.ai artifact from studio.html: the same page, with three.js taken from a CDN the
// artifact frame allows (cdn.jsdelivr.net/npm) at exactly the vendored version, so the library itself is not republished, and with
// minds told to learn on the plain network (the WebAssembly one is a binary, and stays home).
//   node tools/publish_page.mjs [out.html]        (default: ARCADIA_PAGE, or dist/artifact/index.html)
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = process.argv[2] || process.env.ARCADIA_PAGE || path.join(ROOT, 'dist/artifact/index.html');
const version = (() => { const m = /REVISION = '(\d+)'/.exec(fs.readFileSync(path.join(ROOT, 'vendor/three/three.core.js'), 'utf8')); return m ? `0.${m[1]}.0` : 'unknown'; })(), cdn = `https://cdn.jsdelivr.net/npm/three@${version}/`;
let html = fs.readFileSync(path.join(ROOT, 'studio.html'), 'utf8');
const was = /<!-- Where three\.js lives\.[\s\S]*?<script type="importmap">[\s\S]*?<\/script>\n/;
if (!was.test(html)) throw new Error('studio.html has no import map to replace');
const map = { imports: { three: cdn + 'build/three.webgpu.js', 'three/webgpu': cdn + 'build/three.webgpu.js', 'three/tsl': cdn + 'build/three.tsl.js', 'three/addons/': cdn + 'examples/jsm/' } };
// (ruv-FANN's WebAssembly is a binary and is not published here either: in the artifact a Mind learns on the plain twin in JavaScript, engine/mind/net.js)
html = html.replace(was, `<!-- three.js ${version} (MIT, (c) three.js authors) comes from a CDN here; a packaged build carries its own copy under vendor/three. -->\n<script type="importmap">${JSON.stringify(map)}</script>\n<meta name="arcadia:minds" content="plain">\n`);
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, html); console.log(`wrote ${OUT} with three ${version} from ${cdn}`);
