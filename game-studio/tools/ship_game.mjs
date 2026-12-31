// One game out of the source: the same shipment the studio's Publish step makes (engine/shipping.js), read from this repository and written to a folder or a .zip.
// build_web.mjs (--game) and pack_page.mjs (--game) are its two command lines, and the MCP server calls it.
//
//   const S = await loadGame({ given, title, line, by, version, picture, track, forms, code })      given: a world file, a template's id, or a world itself
//   await write(kind, S, out, o) -> { files, bytes, largest, list }      kind: 'web' | 'claude' | 'app'; out: a folder, or a name that ends in .zip
//   await gameOf(o, { bundled }) -> S      the same as loadGame, with the code in a handful of files where esbuild is here (tools/bundle.mjs)
//   await gamePageOf(o, out, how) -> the game as a page of its own for claude.ai, written, and what is in it
import fs from 'node:fs'; import path from 'node:path';
import { catalog, repair } from '../engine/world.js';
import { gather, shipment, codeOfPage, slugOf, LIMITS } from '../engine/shipping.js';
import { createZip } from '../engine/zip.js';
import { TEMPLATES, template } from '../games/index.js';
import { RELEASE } from '../studio/release.js';
import { bundle, bundler, libraryIs, threeOf } from './bundle.mjs';

export const ROOT = path.resolve(import.meta.dirname, '..'), at = (p) => path.join(ROOT, p);
export const read = async (p) => new Blob([fs.readFileSync(at(p))]);
const MUSIC = /^\.(mp3|ogg|oga|wav|m4a|aac|flac|webm)$/, PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
export class Refused extends Error {}

export async function loadGame(o = {}) {
  const man = JSON.parse(fs.readFileSync(at('assets/manifest.json'), 'utf8')), cat = catalog(man), notes = []; let given = o.given, t = null;
  if (typeof given === 'string') { const file = fs.existsSync(given) && fs.statSync(given).isFile() ? JSON.parse(fs.readFileSync(given, 'utf8')) : null; t = file ? null : template(given); if (!file && !t) throw new Refused(`--game wants a world file or the id of a template; "${given}" is neither`); given = file || t.make(cat); }
  const r = repair(JSON.parse(JSON.stringify(given)), cat), doc = r.doc, g = (doc.settings.game ||= {}), clip = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n); for (const [k, v, n] of [['title', o.title, 60], ['brief', o.line, 240], ['by', o.by, 80]]) if (v != null) g[k] = clip(v, n);      // (what is said here is said on the game's own card too)
  if (!doc.order.length) throw new Refused('that world holds nothing this build can make'); for (const q of r.problems.slice(0, 12)) notes.push(`mended: ${q.id} ${q.path}: ${q.message}`);
  t ||= TEMPLATES.find((q) => q.name === doc.meta?.name) || null; const title = clip(o.title || g.title || doc.meta?.name || 'A game', 80), named = doc.settings.sound?.track; let track = null, card = null;
  if (o.track) { if (!fs.existsSync(o.track)) throw new Refused('no such file: ' + o.track); const ext = path.extname(o.track).toLowerCase(); if (!MUSIC.test(ext)) throw new Refused('--track wants a sound file (mp3, ogg, wav, m4a, flac)'); if (!named) notes.push('note: this world names no track of its own, so the file given with --track will not be played'); else track = { ext: ext.slice(1), data: new Blob([fs.readFileSync(o.track)]) }; }
  else if (named) notes.push(`note: this world asks for its own track, "${named}", which a world's text does not carry. Give it with --track, or the game plays its style of music instead.`);
  if (o.picture) { const b = fs.readFileSync(o.picture); if (b[0] !== 0xff && !b.subarray(0, 4).equals(PNG)) throw new Refused('--picture wants a JPEG or a PNG'); card = new Blob([b]); } else { const f = t && [t.wide, t.thumb].find((p) => p && fs.existsSync(at(p))); if (f) card = await read(f); else notes.push('note: there is no picture for its card, because nothing is drawn here. Give one with --picture, or publish from the studio, which takes it from the game'); }      // (a template has its picture; the studio takes one of any world)
  const icon = (n) => read(`platform/web/icons/icon-${n}.png`), G = { doc, title, line: clip(o.line ?? g.brief, 200), by: clip(o.by ?? g.by, 80), id: slugOf(title), version: o.version || '1.0.0', card, icons: { 180: await icon(180), 192: await icon(192), 512: await icon(512), 1024: await icon(1024), mask: await icon('maskable-512') }, track, brought: o.brought || [] };
  let code = o.code; if (!code) { const page = fs.readFileSync(at('studio.html'), 'utf8'); code = { page, rev: libraryIs(), ...(await codeOfPage(page, async (p) => fs.readFileSync(at(p), 'utf8'))) }; }
  const S = await gather(G, { man, read: o.read || read, code, worker: fs.readFileSync(at('platform/web/sw.template.js'), 'utf8'), release: RELEASE, forms: o.forms || 'text' }); S.notes = notes; S.template = t?.id || null; return S;
}

// A folder is emptied before it is filled. So it must be one a builder made (it holds build.json or game.json), an empty one, or one that is not there yet: anything else is
// somebody's files, named perhaps by mistake, and is left alone unless --replace says otherwise. A folder that holds this repository is never emptied, whatever is said.
export function mayEmpty(out, replace) {
  if (out === ROOT || ROOT.startsWith(out + path.sep) || out === path.parse(out).root) throw new Refused(`${out} holds this repository (or is the top of the disk): the build is not put there. Name a folder for it, such as dist/game`);
  if (!fs.existsSync(out)) return; if (!fs.statSync(out).isDirectory()) throw new Refused(`${out} is a file, not a folder: the build was not made`); const there = fs.readdirSync(out);
  if (there.length && !there.some((f) => f === 'build.json' || f === 'game.json') && !replace) throw new Refused(`${out} holds ${there.length} thing${there.length === 1 ? '' : 's'} and is not a build made here (it has no build.json), so it was left alone. Name an empty or a new folder, or add --replace to empty this one`);
}
export async function write(kind, S, out, o = {}) {
  const list = [], made = new Date().toISOString(), zip = /\.zip$/i.test(out) ? createZip(o) : null; if (!zip) { mayEmpty(out, o.replace); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({ building: true })); }      // (written first and again at the end: a build stopped half way is still known as one, and can be built over)
  let ended = false; for await (const [name, data, known] of shipment(kind, S, { ...o, made })) {
    if (zip) await zip.add(name, data, known); else { const to = path.join(out, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data instanceof Blob ? Buffer.from(await data.arrayBuffer()) : data); } list.push([name, data instanceof Blob ? data.size : Buffer.byteLength(data)]); if (name === 'build.json') ended = true; }
  if (zip) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, Buffer.from(await zip.end().arrayBuffer())); } else if (!ended) fs.rmSync(path.join(out, 'build.json'));
  return { files: list.length, bytes: list.reduce((n, [, b]) => n + b, 0), largest: list.reduce((a, b) => (b[1] > a[1] ? b : a)), list, ...(zip ? { zip: fs.statSync(out).size } : {}) };
}

export async function gameOf(o, how = {}) {
  const esbuild = how.bundled === false ? null : bundler(); if (!esbuild) return loadGame(o); const B = await bundle(fs.readFileSync(at('studio.html'), 'utf8'), esbuild);
  return loadGame({ ...o, code: { page: B.html, files: B.game, three: await threeOf(), rev: libraryIs() }, read: async (p) => (B.files.has(p) ? new Blob([B.files.get(p)]) : read(p)) });
}
export async function gamePageOf(o, out, how = {}) {
  const S = await gameOf(o), r = await write('claude', S, out, how); if (how.local && !r.zip) { for (const f of S.three) { const to = path.join(out, f.path); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, Buffer.from(await f.blob.arrayBuffer())); } const page = path.join(out, 'index.html'); fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(how.local.was, () => how.local.map)); }      // (three.js from here and not from the CDN: to try it where the CDN cannot be reached)
  if (r.files > LIMITS.files) S.notes.push(`note: ${r.files} files are more than a page on claude.ai may have (${LIMITS.files}). With esbuild the code comes in a handful: cd cloud && npm install, or set ARCADIA_ESBUILD`); if (r.largest[1] > LIMITS.file) S.notes.push(`note: ${r.largest[0]} is larger than a file on claude.ai may be`);
  return { ...r, title: S.G.title, build: S.build, sizes: S.sizes, notes: S.notes, thanks: S.thanks, code: r.list.filter(([f]) => /\.(m?js|css)$/.test(f)).length, packs: r.list.filter(([f]) => f.startsWith('assets/packs/')).length, S };
}
