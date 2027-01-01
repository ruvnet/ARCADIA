// The author's own music: whole audio files (a tune made in Pulse Studio and exported, say), kept in this browser and named in the
// world by their file name. They are kept in IndexedDB, which belongs to one person in one browser and can be refused or come
// back empty: every call here answers with nothing rather than failing, and a world whose track is missing plays its style instead.
//   const T = createTracks();  await T.list() -> [{ name, bytes, type, from, added }];  await T.put(file, from) -> name | null;
//   await T.get(name) -> ArrayBuffer | null;  await T.remove(name)
const DB = 'arcadia-audio', STORE = 'tracks', MAX = 40 * 1024 * 1024;            // nothing over 40 MB is kept
export const AUDIO_TYPES = ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/webm', 'audio/x-m4a'];
// a file's name as it is kept: what a file system would not take (and anything unprintable) becomes a space
export const cleanName = (name) => String(name || 'track').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'track';

export function createTracks(idb = globalThis.indexedDB) {
  let opening = null; const memory = new Map();          // (what was put this session is also kept here, so that it plays even where the browser will not store it)
  const open = () => opening || (opening = new Promise((res) => { try { const r = idb.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'name' }); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); } }));
  const run = async (mode, fn) => { const db = await open(); if (!db) return null; return new Promise((res) => { try { const tx = db.transaction(STORE, mode), rq = fn(tx.objectStore(STORE)); tx.oncomplete = () => res(rq ? rq.result : true); tx.onerror = tx.onabort = () => res(null); } catch { res(null); } }); };
  const T = { kept: true };
  T.list = async () => { const rows = (await run('readonly', (s) => s.getAll())) || [], seen = new Set(rows.map((r) => r.name)); for (const r of memory.values()) if (!seen.has(r.name)) rows.push(r); return rows.map((r) => ({ name: r.name, bytes: r.data.byteLength, type: r.type, from: r.from, added: r.added })).sort((a, b) => a.name.localeCompare(b.name)); };
  T.put = async (file, from = 'file') => { if (!file || !(file.size > 0) || file.size > MAX) return null; if (file.type && !/^audio\//.test(file.type)) return null; const name = cleanName(file.name), row = { name, type: file.type || 'audio/*', from, added: Date.now(), data: await file.arrayBuffer() };
    memory.set(name, row); T.kept = (await run('readwrite', (s) => s.put(row))) != null; return name; };
  T.get = async (name) => { const m = memory.get(name); if (m) return m.data; const r = await run('readonly', (s) => s.get(name)); return r && r.data ? r.data : null; };
  T.remove = async (name) => { memory.delete(name); await run('readwrite', (s) => s.delete(name)); };
  return T;
}
