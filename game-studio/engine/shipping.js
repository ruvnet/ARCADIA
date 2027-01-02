// How a game travels. ship.js says what a game is made of; here that is put together as the files of a page of its own, whoever does it: the Publish sheet in the
// browser (studio/publish.js), the builders (tools/build_web.mjs, tools/pack_page.mjs) and the MCP server. No page and no disk here: files come and go as Blobs.
//
//   const S = await gather(G, H, say)                  everything of the game, read once:  S.sizes = { all, phone, computer, files }
//        G: { doc, title, line, by, id, version, card: Blob | null (a jpeg), icons: { 180, 192, 512, 1024, mask: Blob }, track: { ext, data } | null, brought: [{ id, entry, files: [[path, Blob, on]] }] }
//        H: { man, read(path) -> Blob, code: { page, files, three, rev }, worker, release, forms, plain }      code: what codeOfPage() finds, or what tools/pack_page.mjs wrote down about its own;
//             worker: platform/web/sw.template.js; release: which Arcadia this is; plain: there is no ruv-FANN here, and what learns does so on the plain network
//   named(S, G)                                        the same files under another name, line, maker or picture: nothing is read again
//   for await (const [name, data] of shipment(kind, S)) ...      kind: 'web'      a folder for any web host: every file by its own name, works with the network gone
//                                                                      'claude'   a page of its own on claude.ai: a handful of packs, three.js from where the studio's page has it
//                                                                      'app'      a project for iOS, Android, Mac, Windows and Linux round the first
//   await codeOfPage(html, read) -> { files, three }      every style sheet and module the studio's page can load in a game, found by reading them
//   gamePage(html, S, kind) -> the page: the studio's own, with the studio put away and the game's name on it
import { filesOf, usesOf, catalogueOf, licencesOf, thanksOf, packing } from './ship.js';
import { crc } from './zip.js';

export const FORMAT = 'arcadia.game/1', LIMITS = { files: 512, file: 32e6 };      // (what a page on claude.ai may have: files, and bytes in one of them)
export const slugOf = (t, no = 'game') => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || no;
const attr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), enc = new TextEncoder(), blobOf = (d) => (d instanceof Blob ? d : new Blob([typeof d === 'string' ? enc.encode(d) : d])), json = (v, n) => JSON.stringify(v, null, n);
async function sumOf(b) { let c = 0; for (let i = 0; i < b.size; i += 1 << 20) c = crc(c, new Uint8Array(await b.slice(i, i + (1 << 20)).arrayBuffer())); return c; }
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0'), ALL = 'pcs';

// ------------------------------------------------------------------------------------------------ the code
const THREE = { three: 'vendor/three/three.webgpu.js', 'three/webgpu': 'vendor/three/three.webgpu.js', 'three/tsl': 'vendor/three/three.tsl.js' }, FROM = [/(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/g, /(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g, /new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g], LATER = /\bimport\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;
const beside = (from, spec) => { const at = from.split('/').slice(0, -1); for (const p of spec.split('/')) { if (p === '..') at.pop(); else if (p !== '.') at.push(p); } return at.join('/'); };
// read(path) -> text; leave(path): not to be followed (what only the studio opens). three: the library, which a page may have from elsewhere
export async function codeOf(read, starts, leave = () => false) {
  const seen = new Set(), three = new Set(); let next = [...starts];
  while (next.length) { const now = next; next = []; await Promise.all(now.map(async (path) => {
    if (seen.has(path) || three.has(path)) return; (path.startsWith('vendor/three/') ? three : seen).add(path); if (!/\.m?js$/.test(path) || /^vendor\/(rapier|jolt)\//.test(path)) return; const src = await read(path);
    const specs = [...FROM.flatMap((re) => [...src.matchAll(re)].map((m) => m[1])), ...[...src.matchAll(LATER)].map((m) => m[1])];
    for (const s of specs) { const to = THREE[s] || (s.startsWith('three/addons/') ? 'vendor/three/addons/' + s.slice(13) : s.startsWith('.') ? beside(path, s) : null); if (to && !leave(to)) next.push(to); } })); }
  return { files: [...seen].sort(), three: [...three].sort() };
}
// what a game by itself never opens, though the studio's code could: the server's side of the page, this very step, the hands that try a game
export const STUDIO_ONLY = /^(studio\/(cloud|publish|ready|shipper|blocks|maths|haven|hair-worker|bring-worker|rooms)\.js|engine\/(blocks|field)\/guide\.js|engine\/figure\/mane_make\.js|engine\/lands\/(world|words|chart|charts|chart-worker)\.js|vendor\/mesh2hair\/|tools\/|vendor\/three\/addons\/exporters\/)/;
// the list of worlds to start from is empty in a game: nobody starts another world there, so what makes the studio's own forty does not travel with it
const LIST = 'games/index.js', NO_LIST = '// A game by itself has no list of worlds to start from.\nexport const TEMPLATES = [], SORTS = [], template = () => undefined;\n';
// and a game that does not lie on a landscape leaves the making of landscapes behind (its code names one file of it, which says so)
const LAND = 'engine/lands/source.js', NO_LAND = '// This game does not lie on a landscape.\nexport const landscape = () => { throw new Error(\'This game was published without landscapes\'); }, landOf = landscape, openSpot = landscape, between = () => false;\n', LANDS = /^engine\/lands\/(?!source\.js|afloat\.js)/;
export async function codeOfPage(html, read) {
  const css = [...html.matchAll(/<link rel="stylesheet" href="((?:studio|code)\/[^"]+)">/g)].map((m) => m[1]), js = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)].map((m) => m[1]); if (!css.length || !js.length) throw new Error('the studio\u2019s page names no code');
  const c = await codeOf((p) => (p === LIST ? NO_LIST : read(p)), js, (p) => STUDIO_ONLY.test(p)); return { files: [...css, ...c.files], three: c.three };
}

// ------------------------------------------------------------------------------------------------ everything, once
export async function gather(G, H, say = () => {}) {
  const { doc } = G, { man } = H, text = async (p) => (await H.read(p)).text(), U = usesOf(doc, man), forms = H.forms || 'text', list = await filesOf(doc, man, text, { forms }), code = H.code, S = { G, U, man, forms, release: H.release, rev: code.rev, page: code.page, worker: H.worker, shells: H.read, plain: !!H.plain, files: [], code: [], three: [], licences: [] };
  const lies = doc.settings?.world?.source === 'landscape', said = (p) => (p === LIST ? NO_LIST : !lies && p === LAND ? NO_LAND : null);
  const drop = (p) => (!U.jolt && p.startsWith('vendor/jolt/')) || ((!U.mind || H.plain) && p.startsWith('vendor/ruv-fann/')) || (!lies && LANDS.test(p)), codes = code.files.filter((p) => !drop(p)), have = new Set(codes), all = [...list.filter((f) => !have.has(f.path) && !drop(f.path)).map((f) => [f, 'files']), ...codes.map((path) => [{ path, on: 'pcs', pack: null }, 'code']), ...code.three.map((path) => [{ path, on: 'pcs', pack: null }, 'three']), ...licencesOf(U).filter((p) => !drop(p) && !list.some((f) => f.path === p)).map((path) => [{ path, on: '', pack: null }, 'licences'])]; let n = 0, bytes = 0;
  // (a few at a time: a connection takes no more at once, and the page has its own to do meanwhile)
  const todo = all.slice(), hand = async () => { for (let q; (q = todo.shift());) { const [f, where] = q; try { f.blob = said(f.path) != null ? blobOf(said(f.path)) : await H.read(f.path); } catch (err) { if (where === 'licences') continue; throw err; } f.bytes = f.blob.size; f.sum = await sumOf(f.blob); bytes += f.bytes; S[where].push(f); say(++n, all.length, bytes); if (H.pause) await H.pause(); } };
  await Promise.all(Array.from({ length: H.hands || 6 }, hand));
  // (what the maker brought of their own: a tune, people. Files of this game like any other)
  for (const [path, blob, on, pack] of [...(G.track ? [[`track.${G.track.ext}`, blobOf(G.track.data), ALL, 'y-track']] : []), ...(G.brought || []).flatMap((b) => b.files.map(([f, d, on = ALL]) => [f, blobOf(d), on, 'p-own']))]) S.files.push({ path, on, pack, blob, bytes: blob.size, sum: await sumOf(blob) });
  const by = (a, b) => (a.path < b.path ? -1 : 1); for (const k of ['files', 'code', 'three', 'licences']) S[k].sort(by);
  const sum = (l) => l.reduce((t, f) => t + f.bytes, 0), who = (on) => sum(S.files.filter((f) => (on ? f.on.includes(on) : true))) + sum(S.code) + sum(S.three); S.sizes = { all: who(''), phone: who('p'), computer: who('c'), code: sum(S.code) + sum(S.three), files: S.files.length + S.code.length + S.three.length + S.licences.length };
  let h = 0; for (const f of [...S.files, ...S.code, ...S.three]) h = crc(h, enc.encode(`${f.path} ${f.bytes} ${f.sum};`)); S.of = h; return named(S, G);
}
export function named(S, G) { S.G = G; S.thanks = thanksOf(G.doc, S.man); S.world = json(G.doc); S.build = hex(crc(S.of, enc.encode(S.world + json([G.title, G.line, G.by, G.version])))); return S; }

// ------------------------------------------------------------------------------------------------ the page
export function gamePage(html, S, kind) {
  const { G, U } = S, swap = (re, to, what) => { if (!re.test(html)) throw new Error(`the studio\u2019s page has no ${what} to change`); html = html.replace(re, () => to); }, rev = S.rev, cdn = `https://cdn.jsdelivr.net/npm/three@${rev}/`, line = G.line || `A game made in Arcadia.`;
  const map = kind === 'claude' ? { three: cdn + 'build/three.webgpu.js', 'three/webgpu': cdn + 'build/three.webgpu.js', 'three/tsl': cdn + 'build/three.tsl.js', 'three/addons/': cdn + 'examples/jsm/' } : { three: './vendor/three/three.webgpu.js', 'three/webgpu': './vendor/three/three.webgpu.js', 'three/tsl': './vendor/three/three.tsl.js', 'three/addons/': './vendor/three/addons/' };
  swap(/<html lang="en"[^>]*>/, '<html lang="en" data-game>', 'first line'); swap(/<title>[^<]*<\/title>/, `<title>${attr(G.title)}</title>`, 'title'); swap(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${json({ imports: map })}</script>`, 'import map');
  html = html.replace(/<!-- (Where three\.js lives\.|three\.js [\d.]+ \(MIT)[\s\S]*?-->\n?/, kind === 'claude' ? `<!-- three.js ${rev} (MIT, (c) three.js authors) comes from a CDN here -->\n` : '').replace(/<meta name="arcadia:(forms|world|track|minds|card|cloud)"[^>]*>\n?/g, '').replace(/<meta name="claude:search"[^>]*>\n?/, '');
  const head = [`<meta name="description" content="${attr(line)}">`, ...(kind === 'claude' ? [`<meta name="claude:search" content="${attr(`${G.title} is a 3D game${G.by ? ` by ${G.by}` : ''}, made in Arcadia studio, that is played in the browser on a phone or a computer. ${line}`)}">`] : []), `<meta property="og:title" content="${attr(G.title)}">`, `<meta property="og:description" content="${attr(line)}">`, ...(G.card ? ['<meta property="og:image" content="card.jpg">', '<meta name="arcadia:card" content="card.jpg">'] : []),
    `<meta name="arcadia:forms" content="${S.forms}">`, '<meta name="arcadia:world" content="world.json">', ...(U.mind && kind !== 'claude' && !S.plain ? [] : ['<meta name="arcadia:minds" content="plain">']), ...(G.track ? [`<meta name="arcadia:track" content="track.${G.track.ext}">`] : []), '<meta name="theme-color" content="#0d1411">',
    ...(kind === 'claude' ? [] : ['<link rel="manifest" href="manifest.webmanifest">', '<link rel="icon" href="icons/192.png" sizes="192x192" type="image/png">', '<link rel="apple-touch-icon" href="icons/180.png">', '<meta name="mobile-web-app-capable" content="yes">', '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'])].join('\n');
  swap(/(<meta name="viewport"[^>]*>\n)/, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">\n${head}\n`, 'viewport line');
  // the screen before the game: its name in place of the studio's, and none of the studio's hints
  swap(/<p class="boot-over"[^>]*>[^<]*<\/p>/, `<p class="boot-over">${G.by ? attr(G.by) : ''}</p>`, 'line over its name'); swap(/<h2 class="boot-mark"[\s\S]*?<\/h2>/, `<h1 class="boot-mark">${attr(G.title)}</h1>\n    <p class="boot-line">${attr(G.line || '')}</p>`, 'name on its first screen'); html = html.replace(/<p class="boot-tips"[\s\S]*?<\/p>\n?/, '').replace('>Fetching the studio<', '>Fetching the game<');
  if (G.card) html = html.replace(/<div id="boot" class="boot"/, '<div id="boot" class="boot" style="background-image: linear-gradient(rgb(6 10 8 / .34), rgb(6 10 8 / .74)), url(card.jpg)"');
  if (kind !== 'claude') { html = html.replace(/<script>if \('serviceWorker'[\s\S]*?<\/script>\n?/, '').replace('</body>', `<script>if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });</script>\n</body>`); }
  return html;
}

// ------------------------------------------------------------------------------------------------ what goes with it
const credits = (S) => [`${S.G.title}${S.G.by ? `, by ${S.G.by}` : ''}`, '', ...S.thanks.map((t) => t.line), '', 'The licences of the libraries lie beside them, under vendor/.', ''].join('\n');
const about = (S, kind, more = {}) => ({ format: FORMAT, id: S.G.id, title: S.G.title, line: S.G.line || '', by: S.G.by || '', version: S.G.version || '1.0.0', build: S.build, made_with: `Arcadia, ${S.release}`, for: kind, sizes: S.sizes, thanks: S.thanks.map(({ who, what, licence, line }) => ({ who, what, licence, line })), ...more });
const DOT = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', dot = () => Uint8Array.from(atob(DOT), (c) => c.charCodeAt(0));      // one grey dot, a whole JPEG: what a pack that holds no picture begins with
export async function packs(S, most) {
  const of = new Map(S.files.map((f) => [f.path, f])), index = {}, out = []; for (const [name, list] of packing(S.files, (p) => of.get(p).bytes, { most })) {
    list.sort((a, b) => /\.jpe?g$/i.test(b) - /\.jpe?g$/i.test(a) || (a < b ? -1 : 1)); const skip = /\.jpe?g$/i.test(list[0]) ? null : dot(), blob = new Blob([...(skip ? [skip] : []), ...list.map((p) => of.get(p).blob)]), file = `${name}.${hex(await sumOf(blob))}.jpg`; let from = list[0].replace(/[^/]*$/, ''); while (!list.every((p) => p.startsWith(from))) from = from.replace(/[^/]+\/$/, '');
    index[file] = [skip ? skip.length : 0, from, list.flatMap((p) => [p.slice(from.length), of.get(p).bytes])]; out.push(['assets/packs/' + file, blob, [...new Set(list.map((p) => of.get(p).on).join(''))].join('')]); }
  return { index: { dir: 'assets/packs/', of: index }, files: out };
}

export async function* shipment(kind, S, o = {}) {
  if (kind === 'app') { yield* project(S, o); return; }
  const { G, U } = S, man = catalogueOf(S.man, U), claude = kind === 'claude', fann = (p) => p.startsWith('vendor/ruv-fann/'); for (const b of G.brought || []) { man.people[b.id] = b.entry; }
  const page = [['index.html', gamePage(S.page, S, kind)], ['world.json', S.world], ['CREDITS.txt', credits(S)], ...(G.card ? [['card.jpg', G.card]] : [])], list = [];      // (list: what the page can ask to have at hand when the network is gone: [name, who asks for it, bytes])
  if (claude) { const P = await packs(S, o.most); man.packs = P.index; for (const [name, blob] of P.files) yield [name, blob]; for (const f of S.files) if (!f.pack && !fann(f.path)) yield [f.path, f.blob]; }
  else for (const f of S.files) { list.push([f.path, f.on, f.bytes]); yield [f.path, f.blob, f.sum]; }
  // (on claude.ai a page has a number of files it may not pass: there the style sheets, a file each in the source, are one, in the order the page asks for them. None of them asks for a file of its own)
  const sheets = claude ? [...page[0][1].matchAll(/<link rel="stylesheet" href="([^":]+)">\n?/g)].map((m) => ({ m: m[0], f: S.code.find((f) => f.path === m[1]) })).filter((q) => q.f) : [], one = new Set(sheets.length > 3 ? sheets.map((q) => q.f.path) : []);
  if (one.size) { const css = []; for (const q of sheets) css.push(await q.f.blob.text()); sheets.forEach((q, i) => { page[0][1] = page[0][1].replace(q.m, () => (i ? '' : '<link rel="stylesheet" href="studio/ui/all.css">\n')); }); yield ['studio/ui/all.css', css.join('\n')]; }
  for (const f of [...S.code, ...(claude ? [] : S.three)]) { if ((claude && fann(f.path)) || one.has(f.path)) continue; list.push([f.path, f.on, f.bytes]); yield [f.path, f.blob, f.sum]; }
  for (const f of S.licences) yield [f.path, f.blob, f.sum]; yield ['assets/manifest.json', json(man)]; for (const p of page) yield p;
  if (claude) { yield ['game.json', json(about(S, kind))]; yield ['HOW-TO-PUBLISH.txt', forClaude(S)]; return; }
  // -- made to be installed, and to go on without a network: the page and its code are kept at the first visit, the rest as soon as the game stands
  for (const k of [180, 192, 512]) if (G.icons?.[k]) yield [`icons/${k}.png`, G.icons[k]]; if (G.icons?.mask) yield ['icons/mask.png', G.icons.mask];
  yield ['manifest.webmanifest', json({ name: G.title, short_name: G.title.slice(0, 12).trim(), description: G.line || 'A game made in Arcadia.', id: './', start_url: './index.html', scope: './', display: 'standalone', orientation: 'any', background_color: '#070b09', theme_color: '#0d1411', categories: ['games'], icons: [{ src: 'icons/192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/512.png', sizes: '512x512', type: 'image/png' }, ...(G.icons?.mask ? [{ src: 'icons/mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] : [])] }, 1)];
  const shell = ['index.html', 'manifest.webmanifest', 'world.json', 'assets/manifest.json', 'game.json', ...(G.card ? ['card.jpg'] : []), ...[...S.code, ...S.three].map((f) => f.path).filter((p) => /\.(js|mjs|css)$/.test(p))]; yield ['game.json', json(about(S, kind, { files: list }))];
  yield ['sw.js', S.worker.replace('__BUILD__', S.build).replace('__SHELL__', json(shell)).replace('__ALL__', json(list.length + 6))];
  yield ['build.json', json({ build: S.build, files: list.length + S.licences.length + 12, bytes: S.sizes.all, forms: S.forms, game: { title: G.title, things: G.doc.order.length, models: U.models.slice().sort(), sets: U.sets, heroes: U.heroes, people: U.people, track: G.track ? `track.${G.track.ext}` : null }, made: o.made || '' }, 1)];
}

// What goes to Claude with the folder. It describes what is there and where to look, and nothing more: whoever is asked to put something up looks at it first, and rightly so
export const forClaude = (S) => { const { G } = S, own = [...(G.track ? [`its music (track.${G.track.ext})`] : []), ...((G.brought || []).length ? [`people the maker brought (assets/people/own-...)`] : [])], code = S.code.some((f) => f.path.startsWith('code/')) ? 'code/' : 'studio/, engine/ and games/', all = Object.values(G.doc.entities), talk = all.filter((e) => String(e.c?.talk?.persona || '').trim()).length, live = all.filter((e) => e.c?.lives).length;
  const asks = [...(talk ? [`${talk === 1 ? 'one person here answers' : `${talk} people here answer`} in words of their own`] : []), ...(live ? ['whoever plays may let Claude plan the days of the people who live here, and is asked before it does'] : [])]; return `${G.title}${G.by ? `, by ${G.by}` : ''}: a game made in Arcadia studio, as the files of one web page.

This folder is the whole page. index.html is the page itself, and every other file is one it asks for by the path it has here. As an artifact it is these files under
these same paths, with index.html as its page and "${G.title}" as its title. Nothing has to be built or changed.

Where to look

- index.html, world.json, game.json and CREDITS.txt are this game's own${G.card ? ', and so is card.jpg, its picture' : ''}. world.json is the game itself: its things, their settings, what people say and
  what is to be done. game.json says what it is called, who made it and how large it is, and names the release of Arcadia (${S.release}) and the build (${S.build}).
- The rest, under assets/, ${code} and vendor/, is Arcadia's and its libraries'. The files are the same for every game of this release; which of them are here depends on
  the game.${own.length ? ` The exception is what the maker added: ${own.join(' and ')}.` : ''}
- The .jpg files under assets/packs/ are packs: several files one after another in one, so that the page asks for few. assets/manifest.json lists what lies in each of
  them, under "packs", with the length of every file.

What it asks of the network

- About ${(S.sizes.phone / 1048576).toFixed(0)} MB on a phone, ${(S.sizes.computer / 1048576).toFixed(0)} MB on a computer.
- three.js ${S.rev} from cdn.jsdelivr.net, and typefaces from Google Fonts, which the page does without where it cannot have them. Nothing else from another host.
${asks.length ? `- Claude, only where the artifact has the capability "sample": then ${asks.join(', and ')}. That is the player's own Claude
  usage. Without the capability the game goes by its own rules, and is whole.
` : ''}- Others who play at the same time, only where the artifact has the capability "room": then whoever has the page open can open their game to the
  others who have it open too, and they see each other in it, by the name each of them gives. Without the capability nothing of it is shown.
- Where a player is in the game is kept in that player's own browser.

The credits in CREDITS.txt are on the page as well, on its first card.
`; };

// ------------------------------------------------------------------------------------------------ an app
// The shells of platform/, each set to the game's name, identifier, version and icon, round the folder for a web host.
async function* project(S, o) {
  const { G } = S, H = S.shells, id = o.identifier || `com.example.${G.id.replace(/-/g, '')}`, version = G.version || '1.0.0', name = G.title, says = [[/\/\/ Arcadia in a (desktop|native) window/, (_, w) => `// ${name.replace(/\s+/g, ' ')} in a ${w} window`], ['The web build (tools/build_web.mjs -> dist/web) is handed', 'The game, the folder web beside this one, is handed'], ['a link out of the studio (Pulse Studio, say)', 'a link out of the game'], ['arcadia://studio/', 'arcadia://game/'],
    ['The whole studio is the web build', 'The whole game is the folder web'], ['Arcadia could not start', 'The game could not start'], ['What the studio\'s window', 'What the game\'s window'], ['The studio is a web page', 'The game is a web page']], text = async (p) => says.reduce((t, [a, b]) => t.replace(a, b), await (await H(p)).text()), edit = async (p, f) => { const d = JSON.parse(await text(p)); f(d); return json(d, 1) + '\n'; };
  for await (const [f, b, sum] of shipment('web', S, o)) yield ['web/' + f, b, sum]; if (G.icons?.[1024]) yield ['icon.png', G.icons[1024]];
  yield ['electron/package.json', await edit('platform/electron/package.json', (d) => { Object.assign(d, { name: G.id, productName: name, version, description: G.line || `${name}, a game made in Arcadia.` }); d.scripts = { start: 'electron .', dist: 'electron-builder', 'dist:mac': 'electron-builder --mac', 'dist:win': 'electron-builder --win', 'dist:linux': 'electron-builder --linux' }; Object.assign(d.build, { appId: id, productName: name, extraResources: [{ from: '../web', to: 'web' }] }); if (G.icons?.[1024]) d.build.icon = '../icon.png'; d.build.mac.category = 'public.app-category.games'; d.build.linux.category = 'Game'; })];
  yield ['electron/main.js', (await text('platform/electron/main.js')).replace("path.resolve(__dirname, '../../dist/web')", "path.resolve(__dirname, '../web')").replace("title: 'Arcadia'", `title: ${JSON.stringify(name)}`)];
  yield ['tauri/package.json', await edit('platform/tauri/package.json', (d) => { Object.assign(d, { name: G.id, version }); d.scripts = { icons: 'tauri icon ../icon.png', dev: 'tauri dev', build: 'tauri build', ios: 'tauri ios build', android: 'tauri android build' }; })];
  yield ['tauri/src-tauri/tauri.conf.json', await edit('platform/tauri/src-tauri/tauri.conf.json', (d) => { Object.assign(d, { productName: name, version, identifier: id }); d.build.frontendDist = '../../web'; d.app.windows[0].title = name; })];
  yield ['tauri/src-tauri/Cargo.toml', (await text('platform/tauri/src-tauri/Cargo.toml')).replace(/^version = .*$/m, `version = "${version}"`).replace(/^description = .*$/m, `description = ${JSON.stringify(name)}`)]; for (const f of ['build.rs', 'capabilities/default.json', 'src/lib.rs', 'src/main.rs']) yield ['tauri/src-tauri/' + f, await text('platform/tauri/src-tauri/' + f)];
  yield ['capacitor/package.json', await edit('platform/capacitor/package.json', (d) => { Object.assign(d, { name: G.id, version }); d.scripts = { web: "node -e \"require('fs').cpSync('../web','www',{recursive:true})\"", sync: 'npm run web && cap sync', 'add:ios': 'npm run web && cap add ios', 'add:android': 'npm run web && cap add android', ios: 'npm run sync && cap open ios', android: 'npm run sync && cap open android' }; })];
  yield ['capacitor/capacitor.config.json', await edit('platform/capacitor/capacitor.config.json', (d) => { Object.assign(d, { appId: id, appName: name }); })]; yield ['README.md', howToBuild(S, id, version)];
}
const howToBuild = (S, id, version) => `# ${S.G.title}: the game as an app

\`web/\` is the whole game: any web server can serve it as it is. The other folders wrap it as an app. Each needs its own tools; the shells were written for Arcadia
and have not been built by it, so take them as a good start and not as something proven. Name: ${S.G.title}. Identifier: ${id}. Version: ${version}. All three can be changed in the files named below.

| For | Folder | With | Then |
|---|---|---|---|
| Mac, Windows, Linux | \`electron/\` | Node.js | \`npm install\`, \`npm start\` to try it, \`npm run dist\` for an installer (name and identifier: package.json) |
| Mac, Windows, Linux, iOS, Android, smaller | \`tauri/\` | Node.js and Rust | \`npm install\`, \`npm run icons\`, \`npm run build\`; phones: \`npm run ios\` or \`npm run android\` (src-tauri/tauri.conf.json) |
| iOS, Android | \`capacitor/\` | Node.js, and Xcode or Android Studio | \`npm install\`, \`npm run add:ios\`, \`npm run ios\` (capacitor.config.json) |

A store wants an account of yours, a signature and its own pictures and texts. The credits in \`web/CREDITS.txt\` are on the game's first card and have to stay with it.
`;
