// A .zip written as it goes: file after file, none of them held twice. What comes out is a Blob made of pieces, so a game of a hundred megabytes is never one array in
// the page's memory (a phone would not have it): each file is read a megabyte at a time for its sum, and lies in the archive as the very bytes it was fetched as.
// Text (code, models written as numbers) is squeezed where the browser can do it by itself, which takes a third off a game; pictures are squeezed already.
//
//   const Z = createZip({ squeeze: true });      await Z.add('folder/name.js', textOrBytesOrBlob);      const blob = Z.end();      Z.size so far, Z.count
//   crc(sum, bytes) -> the running sum of a file (start with 0)      readZip(blob) -> Map(name -> Blob): the same way back, for tests and tools
const T = (() => { const t = new Uint32Array(1024); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } for (let i = 0; i < 256; i++) for (let k = 1; k < 4; k++) { const c = t[(k - 1) * 256 + i]; t[k * 256 + i] = (t[c & 255] ^ (c >>> 8)) >>> 0; } return t; })();
export function crc(sum, b) {      // (four bytes at a time)
  let c = ~sum, i = 0; const n = b.length - 3; for (; i < n; i += 4) { c ^= b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24); c = T[768 + (c & 255)] ^ T[512 + ((c >>> 8) & 255)] ^ T[256 + ((c >>> 16) & 255)] ^ T[c >>> 24]; } for (; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0;
}
const PIECE = 1 << 20, TEXT = /\.(js|mjs|json|txt|css|html|svg|wasm|webmanifest|md|toml|rs|glb|hdr)$/i, enc = new TextEncoder();
const blobOf = (d) => (d instanceof Blob ? d : new Blob([typeof d === 'string' ? enc.encode(d) : d]));

export function createZip(o = {}) {
  const parts = [], tail = [], names = new Set(); let at = 0, side = 0; const can = o.squeeze !== false && typeof CompressionStream === 'function', Z = { count: 0, get size() { return at; } };
  Z.add = async (name, data, known = null) => {      // (known: the sum of its bytes, where that has been worked out already)
    if (names.has(name)) throw new Error(`${name} is in the archive already`); names.add(name); const b = blobOf(data), n = enc.encode(name); let sum = known ?? 0;
    if (known == null) for (let i = 0; i < b.size; i += PIECE) sum = crc(sum, new Uint8Array(await b.slice(i, i + PIECE).arrayBuffer()));
    let body = b, how = 0; if (can && b.size > 400 && TEXT.test(name)) { try { const s = await new Response(b.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob(); if (s.size < b.size * 0.95) { body = s; how = 8; } } catch { /* it goes as it is */ } }
    const h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));      // (the names are UTF-8; the day is the first there is: the same files make the same archive)
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, how, true); h.setUint16(12, 0x21, true); h.setUint32(14, sum, true); h.setUint32(18, body.size, true); h.setUint32(22, b.size, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, how, true); c.setUint16(14, 0x21, true); c.setUint32(16, sum, true); c.setUint32(20, body.size, true); c.setUint32(24, b.size, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
    parts.push(h.buffer, n, body); tail.push(c.buffer, n); at += 30 + n.length + body.size; side += 46 + n.length; Z.count++; return body.size;
  };
  Z.end = () => { const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, Z.count, true); e.setUint16(10, Z.count, true); e.setUint32(12, side, true); e.setUint32(16, at, true); return new Blob([...parts, ...tail, e.buffer], { type: 'application/zip' }); };
  return Z;
}

export async function readZip(blob) {
  const end = new DataView(await blob.slice(Math.max(0, blob.size - 22)).arrayBuffer()); if (end.getUint32(0, true) !== 0x06054b50) throw new Error('this is no archive this reader knows');
  const n = end.getUint16(10, true), from = end.getUint32(16, true), side = end.getUint32(12, true), v = new DataView(await blob.slice(from, from + side).arrayBuffer()), dec = new TextDecoder(), out = new Map(); let p = 0;
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('the list of this archive is broken'); const how = v.getUint16(p + 10, true), sum = v.getUint32(p + 16, true), small = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), len = v.getUint16(p + 28, true), more = v.getUint16(p + 30, true) + v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = dec.decode(new Uint8Array(v.buffer, p + 46, len));
    const h = new DataView(await blob.slice(at, at + 30).arrayBuffer()), body = blob.slice(at + 30 + h.getUint16(26, true) + h.getUint16(28, true), at + 30 + h.getUint16(26, true) + h.getUint16(28, true) + small), file = how === 8 ? await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : body;
    let c = 0; for (let k = 0; k < file.size; k += PIECE) c = crc(c, new Uint8Array(await file.slice(k, k + PIECE).arrayBuffer())); if (file.size !== size || c !== sum) throw new Error(`${name}: its bytes are not what the archive says`); out.set(name, file); p += 46 + len + more;
  }
  return out;
}
