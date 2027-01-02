// A file handed to whoever is at the page. Inside Claude a page asks its host to save it (the person is shown what it is, and may say no);
// on a page of its own the browser does it. Where neither can, the caller is told why in words fit to be shown.
//   await save('name.cube', textOrBytesOrBlob)  -> { ok, why }      why: '' | 'declined' | a sentence
//   await canSave()                             -> can this page hand over files at all?
//   zip([[name, textOrBytes], ...])             -> Uint8Array: a plain .zip, nothing in it squeezed (what is worth squeezing here is squeezed already)
//   saveThrough(async (name, blob) => ({ ok, why }))      this page lies in another (studio/rooms.js): that one saves, for only it has the host's ear
let way = null, other = null; export const saveThrough = (f) => { other = f; };
const host = () => (way ||= (async () => { try { return (globalThis.claude?.use && await globalThis.claude.use('downloads')) || null; } catch { return null; } })());
export async function canSave() { return !!other || !!(await host()) || !globalThis.claude?.use; }
// what the host lets through by its name; anything else travels in a .zip
const PLAIN = /\.(gif|png|jpe?g|webp|mp4|webm|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip|ics|mp3|m4a|tiff?|otf|woff2|step|stp|stl|3mf)$/i;
const bytesOf = async (d) => (typeof d === 'string' ? new TextEncoder().encode(d) : d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d instanceof Uint8Array ? d : new Uint8Array(d.buffer || d));

export async function save(filename, data) {
  const d = other ? null : await host(); let name = String(filename).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'arcadia.txt';
  if (other) return other(name, data instanceof Blob ? data : new Blob([data]));
  if (d) {
    if (!PLAIN.test(name)) { data = zip([[name, await bytesOf(data)]]); name = name.replace(/\.([^.]+)$/, ' $1') + '.zip'; }
    try { await d.save({ filename: name, data }); return { ok: true, why: '' }; }
    catch (e) { const c = e?.code || ''; return { ok: false, why: c === 'declined' ? 'declined' : c === 'rate_limited' ? 'Another file is still waiting for an answer. Try again in a moment.' : c === 'host_unavailable' ? 'This app cannot save files. Open the page in a browser or on a computer to save it.' : 'Files cannot be saved from this view.' }; }
  }
  if (globalThis.claude?.use) return { ok: false, why: 'Files cannot be saved from this view.' };      // (inside a host that gives no way to save, a link to a file does nothing at all)
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), (data?.size || 0) > 4e6 ? 180000 : 4000); return { ok: true, why: '' };
}

const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) {
  const enc = new TextEncoder(), head = [], tail = []; let at = 0, side = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), b = typeof data === 'string' ? enc.encode(data) : data, crc = crc32(b), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, n.length, true);      // (the names are UTF-8; the day is the first there is: the same files make the same archive)
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, b.length, true); c.setUint32(24, b.length, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
    head.push(new Uint8Array(h.buffer), n, b); tail.push(new Uint8Array(c.buffer), n); at += 30 + n.length + b.length; side += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, side, true); e.setUint32(16, at, true);
  const out = new Uint8Array(at + side + 22); let o = 0; for (const p of [...head, ...tail, new Uint8Array(e.buffer)]) { out.set(p, o); o += p.length; } return out;
}
