// People somebody brought themselves (figure/bring.js), kept in this browser: in IndexedDB, which belongs to one person in one browser and can be refused or come back empty.
// Every call here answers with nothing rather than failing. A world names them by "figure:<own id>" and holds a plain character of that id who stands in where the file is not (world.js, characters).
//   const O = createOwn();   await O.list() -> [{ id, label, height, from, added, bytes, thumb, info, standIn }]      await O.get(id) -> { lods, pics, small, recipe } | null
//   await O.put(about, files) -> true when the browser kept it, false when only this visit has it;   await O.remove(id);   await O.know(E.people) -> how many of them the engine now knows
//   shippedAs(id, about, files) -> { id, entry, files }      the same person as files that go with a published game (engine/shipping.js);   fromShipped(entry, get)  -> own(), for whoever plays it (persons.js)
const DB = 'arcadia-people', SORTS = [Float32Array, Uint32Array, Uint16Array, Uint8Array, Int16Array, Int8Array];
export const isOwn = (id) => /^own-[0-9a-f]{12}$/.test(String(id));

export function createOwn(idb = globalThis.indexedDB) {
  let opening = null; const near = new Map();      // (what was brought this visit is also held here, so that it stands even where the browser will not keep it)
  const open = () => opening || (opening = new Promise((res) => { const late = setTimeout(() => res(null), 4000), done = (v) => { clearTimeout(late); res(v); }; try { const r = idb.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('about', { keyPath: 'id' }); r.result.createObjectStore('files', { keyPath: 'id' }); }; r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null); } catch { done(null); } }));
  const run = async (names, mode, fn) => { const db = await open(); if (!db) return null; return new Promise((res) => { try { const tx = db.transaction(names, mode), rq = fn(...names.map((n) => tx.objectStore(n))); tx.oncomplete = () => res(rq ? rq.result : true); tx.onerror = tx.onabort = () => res(null); } catch { res(null); } }); };
  const O = {};
  O.list = async () => { const rows = (await run(['about'], 'readonly', (s) => s.getAll())) || [], seen = new Set(rows.map((r) => r.id)); for (const r of near.values()) if (!seen.has(r.about.id)) rows.push(r.about); return rows.sort((a, b) => (b.added || 0) - (a.added || 0)); };
  O.get = async (id) => near.get(id)?.files || (await run(['files'], 'readonly', (s) => s.get(id))) || null;
  O.put = async (about, files) => { near.set(about.id, { about, files: { ...files, id: about.id } }); return (await run(['about', 'files'], 'readwrite', (a, f) => { a.put(about); f.put({ ...files, id: about.id }); })) != null; };
  O.remove = async (id) => { near.delete(id); await run(['about', 'files'], 'readwrite', (a, f) => { a.delete(id); f.delete(id); }); };
  // how the engine is told of one: what it must know at once, and where its surface is fetched from when somebody wears it
  O.tell = (people, about) => { people.forget(about.id); people.know({ [about.id]: { ...about.info, label: about.label, own: async (fine, small) => { const f = await O.get(about.id); if (!f) throw new Error(`the file of "${about.label}" is no longer in this browser`); return { lod: f.lods[Math.min(fine, f.lods.length - 1)], pics: small ? f.small : f.pics }; } } }); };
  O.know = async (people) => { const l = await O.list(); for (const a of l) O.tell(people, a); return l.length; };
  return O;
}

// One surface as one file: a line that says what is in it, then the numbers as they are
export function toFile(L) { const enc = new TextEncoder(), parts = Object.entries(L).filter(([, a]) => ArrayBuffer.isView(a)), line = enc.encode(JSON.stringify(parts.map(([k, a]) => [k, SORTS.findIndex((S) => a instanceof S), a.length])) + '\n'); return new Blob([line, ...parts.map(([, a]) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength))]); }
export function fromFile(b) { const end = b.indexOf(10), out = {}; let at = end + 1; for (const [k, sort, n] of JSON.parse(new TextDecoder().decode(b.subarray(0, end)))) { const S = SORTS[sort], len = n * S.BYTES_PER_ELEMENT; out[k] = new S(b.slice(at, at + len).buffer); at += len; } return out; }
const kindOf = (b) => (b[0] === 0x89 ? 'png' : b[0] === 0x52 ? 'webp' : 'jpg'), WHO = ['c', 'p', 's'];
export function shippedAs(id, about, f) {
  const dir = `assets/people/${id}/`, files = [], raw = { lods: [], pics: {}, small: {} }, n = f.lods.length; f.lods.forEach((L, i) => { const on = WHO.filter((_, k) => Math.min(k, n - 1) === i).join(''); if (!on) return; const name = `lod${i}.own`; raw.lods.push(name); files.push([dir + name, toFile(L), on]); });
  for (const [set, on] of [['pics', 'c'], ['small', 'ps']]) for (const [k, b] of Object.entries(f[set] || {})) { if (!b) continue; const bytes = b instanceof Uint8Array ? b : new Uint8Array(b), name = `${k}${set === 'small' ? '_s' : ''}.${kindOf(bytes)}`; raw[set][k] = name; files.push([dir + name, new Blob([bytes]), on]); }
  return { id, entry: { ...about.info, label: about.label, dir, raw }, files };
}
export const fromShipped = (d, get) => async (fine, small) => { const P = small ? d.raw.small : d.raw.pics, [lod, albedo, normal, orm] = await Promise.all([get(d.dir + d.raw.lods[Math.min(fine, d.raw.lods.length - 1)]), ...['albedo', 'normal', 'orm'].map((k) => (P[k] ? get(d.dir + P[k]) : null))]); return { lod: fromFile(lod), pics: { albedo, normal, orm } }; };
