// The worlds this server holds open, and the one folder it may read and write.
//
// An open world is a store (engine/world.js) under an id. The id is how every later call says which world it means: the protocol
// keeps no session, so nothing here is "the current world". A world stays open until it is closed or the server stops; saving it
// writes it as a file in the workspace folder, and that is the only place this server writes.
//
//   const W = createWorlds({ root, workspace });      root: the repository (for assets/manifest.json)
//   W.make({ name, template }) -> rec     W.open({ file } | { text }) -> rec     W.get(id) -> rec (or Trouble)
//   W.save(rec, { file, overwrite }) -> { file, bytes }     W.text(rec) -> the world as text     W.close(rec)
//   W.list() -> [rec]     W.files() -> [{ file, bytes, modified }]     W.on('changed' | 'list', fn) -> off()
//   rec: { id, store, cat, template, file, mended, made, changed, dirty() }
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { catalog, newWorld, createStore, repair, FORMAT } from '../../engine/world.js';
import { TEMPLATES, template } from '../../games/index.js';

// Something the caller can put right. It is said as a sentence in the tool's answer (isError), never as a protocol error.
export class Trouble extends Error {}

export const LIMITS = { text: 4 * 1024 * 1024, open: 32, things: 1500, ops: 300, files: 500, playMs: 120000 };      // a world as text: four megabytes, which is also what the cloud keeps (cloud/README.md)
export const slug = (name, max = 24) => String(name ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'world';

// A name given for a file: one name, never a path. A path is refused outright (it is the one thing here that could reach outside
// the workspace); anything else that a file system might trip on is made plain.
export function safeName(given, what = 'A file name') {
  const raw = String(given ?? '').trim();
  if (!raw) throw new Trouble(`${what} is needed.`);
  if (/[/\\\0]/.test(raw) || raw.startsWith('.') || raw.includes('..')) throw new Trouble(`${what} is one name inside the workspace folder: no folders, no "..", no leading dot. "${raw.slice(0, 60)}" was refused.`);
  let stem = raw.replace(/\.json$/i, '').normalize('NFKD').replace(/[^A-Za-z0-9 ._-]+/g, '-').replace(/\s+/g, ' ').replace(/^[-. ]+|[-. ]+$/g, '').slice(0, 64).replace(/[-. ]+$/, '');
  if (!stem) throw new Trouble(`${what} needs at least one letter or digit. "${raw.slice(0, 60)}" has none.`);
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem)) stem = '_' + stem;      // names Windows keeps for itself
  return stem;
}

export function createWorlds({ root, workspace }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/manifest.json'), 'utf8')), open = new Map(), listeners = { changed: [], list: [] };
  let library = null;
  const W = { manifest, blockLibrary: () => (library ||= JSON.parse(fs.readFileSync(path.join(root, 'assets/blocks/nodes.json'), 'utf8'))), workspace: path.resolve(workspace), base: catalog(manifest), templates: TEMPLATES };      // base: the catalogue as it is before any world adds its own models and people to it
  const tell = (what, rec) => { for (const fn of listeners[what].slice()) { try { fn(rec); } catch { /* a listener's trouble is its own */ } } };
  W.tell = (what) => tell(what);      // (something else than a world came or went that is listed among what can be read: a run of water)
  W.on = (what, fn) => { listeners[what].push(fn); return () => { const i = listeners[what].indexOf(fn); if (i >= 0) listeners[what].splice(i, 1); }; };

  // ---- the workspace: every path is made here, and checked to lie inside it even through links
  const within = (p) => { const rel = path.relative(W.workspace, p); return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel); };
  const real = (p) => { try { return fs.realpathSync(p); } catch { return null; } };
  function place(...parts) {
    const p = path.join(W.workspace, ...parts); if (!within(p)) throw new Trouble('That is outside the workspace folder.');
    const home = real(W.workspace), there = real(p) || real(path.dirname(p));      // a link that leads out of the folder is not followed
    if (home && there && there !== home && !there.startsWith(home + path.sep)) throw new Trouble('That name leads outside the workspace folder (through a link), so it was refused.');
    return p;
  }
  W.place = place;
  // what the disk refused, as a sentence: a full disk or a folder that may not be written is the person's to put right, not a fault of the protocol
  W.disk = (err, doing) => new Trouble(`${doing} did not work: the file system said ${(err && err.code) || String((err && err.message) || err).slice(0, 80)}. Check that the workspace folder can be read and written: ${W.workspace}`);
  W.fileOf = (given) => safeName(given) + '.json';
  W.files = () => {
    let names = []; try { names = fs.readdirSync(W.workspace, { withFileTypes: true }); } catch { return []; }      // (no folder yet: nothing has been saved)
    return names.filter((e) => e.isFile() && /\.json$/i.test(e.name) && !e.name.startsWith('.')).flatMap((e) => { try { const s = fs.statSync(path.join(W.workspace, e.name)); return [{ file: e.name, bytes: s.size, modified: new Date(s.mtimeMs).toISOString() }]; } catch { return []; } })      // (a file that went away while the list was read is left out)
      .sort((a, b) => a.file.localeCompare(b.file)).slice(0, LIMITS.files);
  };

  // ---- open worlds
  function hold(doc, cat, more = {}) {
    if (open.size >= LIMITS.open) throw new Trouble(`${LIMITS.open} worlds are open, which is as many as this server holds. Close one first (arcadia_close_world).`);
    const store = createStore(doc, cat); let id; do { id = `${slug(doc.meta.name)}-${crypto.randomBytes(2).toString('hex')}`; } while (open.has(id));
    const rec = { id, store, cat, template: null, file: null, mended: [], made: Date.now(), changed: Date.now(), clean: store.rev, ...more };
    rec.dirty = () => store.rev !== rec.clean;      // changed since it was made, opened or last saved
    store.on(() => { rec.changed = Date.now(); tell('changed', rec); });
    open.set(id, rec); tell('list', rec); return rec;
  }
  W.list = () => [...open.values()];
  W.has = (id) => open.has(String(id));
  W.get = (id) => {
    const rec = open.get(String(id ?? '')); if (rec) return rec;
    const ids = [...open.keys()];
    throw new Trouble(`No world is open under the id "${String(id ?? '').slice(0, 60)}". ${ids.length ? `Open worlds: ${ids.join(', ')}.` : 'No world is open: start one with arcadia_new_world or open one with arcadia_open_world.'}`);
  };
  W.make = ({ name, template: from } = {}) => {
    const cat = catalog(manifest), t = from ? template(String(from)) : null;      // (each world has a catalogue of its own: its models and people become kinds in it)
    if (from && !t) throw new Trouble(`There is no template called "${String(from).slice(0, 40)}". The templates are: ${TEMPLATES.map((x) => x.id).join(', ')}.`);
    const title = name == null ? '' : String(name).trim().slice(0, 80), doc = t ? t.make(cat) : newWorld(title || 'Untitled world');
    if (t && title) doc.meta.name = title;
    return hold(doc, cat, { template: t ? t.id : null });
  };
  // A world from text: mended as the studio mends one it opens, and what was mended is kept to be said.
  function read(text, where) {
    if (Buffer.byteLength(text) > LIMITS.text) throw new Trouble(`${where} is larger than ${LIMITS.text / 1048576} MB, which is the most this server reads as a world.`);
    let given; try { given = JSON.parse(text); } catch (err) { throw new Trouble(`${where} is not JSON: ${String(err.message).slice(0, 120)}`); }
    if (!given || typeof given !== 'object' || Array.isArray(given) || (given.format !== FORMAT && (!given.entities || typeof given.entities !== 'object'))) throw new Trouble(`${where} is not a world: a world is a JSON object with "format": "${FORMAT}" and its things under "entities".`);
    const cat = catalog(manifest); let r; try { r = repair(given, cat); } catch (err) { throw new Trouble(`${where} could not be mended into a world: ${String((err && err.message) || err).slice(0, 120)}.`); }
    const mended = r.problems.slice();      // (the engine keeps a name that is not text as it finds it; everything here that says a world's name takes it to be text)
    if (typeof r.doc.meta.name !== 'string' || !r.doc.meta.name.trim()) { r.doc.meta.name = 'Untitled world'; mended.push({ id: 'world', path: 'meta.name', message: 'the name was not text, so the world is called "Untitled world"' }); }
    return { doc: r.doc, cat, mended };
  }
  W.open = ({ file, text, name } = {}) => {
    if ((file == null) === (text == null)) throw new Trouble('Give either file (the name of a file in the workspace) or text (a world as JSON), not both and not neither.');
    if (text != null) { const r = read(String(text), 'That text'); if (name != null && String(name).trim()) r.doc.meta.name = String(name).trim().slice(0, 80); return hold(r.doc, r.cat, { mended: r.mended }); }
    const fname = W.fileOf(file), p = place(fname); let st; try { st = fs.statSync(p); } catch { st = null; }
    if (!st || !st.isFile()) { const have = W.files().map((f) => f.file); throw new Trouble(`There is no file called "${fname}" in the workspace. ${have.length ? `It holds: ${have.slice(0, 20).join(', ')}${have.length > 20 ? ', ...' : ''}.` : 'It holds no worlds yet.'}`); }
    if (st.size > LIMITS.text) throw new Trouble(`"${fname}" is ${(st.size / 1048576).toFixed(1)} MB; the most this server reads as a world is ${LIMITS.text / 1048576} MB.`);
    let body; try { body = fs.readFileSync(p, 'utf8'); } catch (err) { throw W.disk(err, `Reading "${fname}"`); }
    const r = read(body, `"${fname}"`); return hold(r.doc, r.cat, { mended: r.mended, file: fname });
  };
  W.text = (rec, pretty = false) => JSON.stringify(rec.store.doc, null, pretty ? 1 : undefined);
  W.save = (rec, { file, overwrite } = {}) => {
    const fname = file != null ? W.fileOf(file) : rec.file || slug(rec.store.doc.meta.name, 48) + '.json', text = W.text(rec) + '\n', bytes = Buffer.byteLength(text);
    if (bytes > LIMITS.text) throw new Trouble(`This world is ${(bytes / 1048576).toFixed(1)} MB as text; the most this server writes is ${LIMITS.text / 1048576} MB. Remove some things first.`);
    try { fs.mkdirSync(W.workspace, { recursive: true }); } catch (err) { throw W.disk(err, 'Making the workspace folder'); }      // the folder is made the first time something is saved
    const p = place(fname);
    if (fs.existsSync(p) && fname !== rec.file && !overwrite) throw new Trouble(`The workspace already holds a file called "${fname}", and it is not the file this world came from. Pass overwrite: true to replace it, or give another name in file.`);
    const tmp = path.join(W.workspace, `.${fname}.${crypto.randomBytes(4).toString('hex')}.tmp`);      // written whole beside it, then moved into place: a file is never left half written
    try { fs.writeFileSync(tmp, text, { flag: 'wx' }); fs.renameSync(tmp, p); } catch (err) { try { fs.rmSync(tmp, { force: true }); } catch { /* nothing to tidy */ } throw W.disk(err, `Saving "${fname}"`); }
    rec.file = fname; rec.clean = rec.store.rev; return { file: fname, bytes };
  };
  W.close = (rec) => { open.delete(rec.id); rec.closed = true; tell('changed', rec); tell('list', rec); };
  return W;
}
