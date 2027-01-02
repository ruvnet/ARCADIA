// A film as a file: pictures that a browser has coded (WebCodecs) put into an MP4, with nothing but this page. What plays films on a phone, a computer or a site asks for three things, and all are
// kept here: the list of what is in the file stands at its beginning (so that it starts at once when it is sent for), every picture has the time it is to be shown, and each picture that
// stands by itself is named, so that one can jump to it. (ISO/IEC 14496-12 and -15: the boxes and what is in them.)
//
//   const F = createMp4({ width, height, codec: 'avc1.640028', rate: 30 });
//   F.add(bytes, { key, time, lasts })        in the order they were coded; time (when it is shown) and lasts in seconds. (Some coders make a picture out of one that comes after it: then the two orders differ, and the file says so)
//   F.describe(bytes, colours?)                what the coder says about itself (H.264: avcC), and of its colours ({ primaries, transfer, matrix, fullRange }, as WebCodecs has them)
//   F.end() -> Uint8Array[]                   the file in pieces, ready for new Blob(pieces)       F.bytes, F.frames, F.seconds
const SCALE = 90000, utf = (s) => [...s].map((c) => c.charCodeAt(0)), u8 = (v) => [v & 255], u16 = (v) => [(v >>> 8) & 255, v & 255], u32 = (v) => { v = Math.round(v); return [Math.floor(v / 16777216) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }, u64 = (v) => [...u32(Math.floor(v / 4294967296)), ...u32(v % 4294967296)];
const join = (parts) => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
const box = (name, ...body) => { const b = join(body.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)))); return join([Uint8Array.from(u32(b.length + 8)), Uint8Array.from(utf(name)), b]); }, full = (name, version, flags, ...body) => box(name, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...body);
const MATRIX = [...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(1073741824)];

// what a coder is called in the file, and the box in which it says how it is to be read
const PRIMES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }, CURVES = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13, linear: 8, pq: 16, hlg: 18 }, MATRICES = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };
function entryOf(o, said, hue = {}) {
  const head = [0, 0, 0, 0, 0, 0, ...u16(1), ...new Array(16).fill(0), ...u16(o.width), ...u16(o.height), ...u32(0x480000), ...u32(0x480000), ...u32(0), ...u16(1), ...new Array(32).fill(0), ...u16(24), 255, 255];
  const full1 = hue?.fullRange ? 1 : 0, colour = box('colr', utf('nclx'), u16(PRIMES[hue?.primaries] || 1), u16(CURVES[hue?.transfer] || 1), u16(MATRICES[hue?.matrix] ?? 1), [full1 << 7]);      // (unless the coder says otherwise: BT.709, and not the whole range)
  if (/^avc1/.test(o.codec)) { if (!said) throw new Error('the coder has not said how its pictures are to be read'); return box('avc1', head, box('avcC', said), colour); }
  if (/^vp09/.test(o.codec)) { const [, profile, level, depth] = o.codec.split('.').map(Number); return box('vp09', head, full('vpcC', 1, 0, [profile || 0, level || 10, ((depth || 8) << 4) | (1 << 1) | full1, 1, 1, 1], u16(0)), colour); }
  throw new Error('no such coder in an MP4 here: ' + o.codec);
}

export function createMp4(o) {
  const list = [], parts = []; let said = null, hue = null, size = 0; const F = { frames: 0, seconds: 0, get bytes() { return size; } };
  F.describe = (b, colours) => { hue ||= colours || null; if (!b) return; said ||= b instanceof Uint8Array ? b.slice() : new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0)); };
  F.add = (bytes, { key = false, time = 0, lasts = 1 / (o.rate || 30) } = {}) => { parts.push(bytes); list.push({ n: bytes.length, key, at: Math.round(time * SCALE), long: Math.max(1, Math.round(lasts * SCALE)) }); size += bytes.length; F.frames++; F.seconds = Math.max(F.seconds, time + lasts); };
  F.end = () => {
    if (!list.length) throw new Error('a film without a picture'); if (!list[0].key) throw new Error('the first picture must stand by itself');
    const shown = list.map((s) => s.at).sort((a, b) => a - b), late = shown.reduce((m, t, i) => Math.max(m, t - list[i].at), 0); list.forEach((s, i) => { if (i < list.length - 1) s.long = Math.max(1, shown[i + 1] - shown[i]); s.wait = s.at - shown[i] + late; });      // (each is shown until the next one comes, also where they came unevenly)
    const long = list.reduce((a, s) => a + s.long, 0), runs = []; for (const s of list) { const r = runs[runs.length - 1]; if (r && r[1] === s.long) r[0]++; else runs.push([1, s.long]); }
    // (a dozen pictures or so lie together in one piece: what reads the file asks for pieces)
    const PER = 12, chunks = []; for (let i = 0; i < list.length; i += PER) { let n = 0; for (let k = i; k < Math.min(list.length, i + PER); k++) n += list[k].n; chunks.push([Math.min(PER, list.length - i), n]); } const wide = size > 4e9;
    const moov = (start) => { let at = start; const where = chunks.map(([, n]) => { const a = at; at += n; return a; }), last = chunks[chunks.length - 1][0], sets = chunks.length > 1 && last !== PER ? [[1, PER], [chunks.length, last]] : [[1, chunks[0][0]]];
      const stbl = box('stbl', full('stsd', 0, 0, u32(1), entryOf(o, said, hue)), full('stts', 0, 0, u32(runs.length), join(runs.map(([n, d]) => [...u32(n), ...u32(d)]))), ...(late ? [full('ctts', 0, 0, u32(list.length), join(list.map((s) => [...u32(1), ...u32(s.wait)])))] : []), full('stss', 0, 0, u32(list.filter((s) => s.key).length), join(list.flatMap((s, i) => (s.key ? [u32(i + 1)] : [])))),
        full('stsc', 0, 0, u32(sets.length), join(sets.map(([a, n]) => [...u32(a), ...u32(n), ...u32(1)]))), full('stsz', 0, 0, u32(0), u32(list.length), join(list.map((s) => u32(s.n)))), wide ? full('co64', 0, 0, u32(where.length), join(where.map(u64))) : full('stco', 0, 0, u32(where.length), join(where.map(u32))));
      const mdia = box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(SCALE), u32(long), u16(0x55c4), u16(0)), full('hdlr', 0, 0, u32(0), utf('vide'), u32(0), u32(0), u32(0), utf('Arcadia\0')), box('minf', full('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl));
      const trak = box('trak', full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(long / SCALE * 1000), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(o.width * 65536), u32(o.height * 65536)), ...(late ? [box('edts', full('elst', 0, 0, u32(1), u32(long / SCALE * 1000), u32(late), u32(65536)))] : []), mdia);
      return box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(long / SCALE * 1000), u32(65536), u16(256), u16(0), u32(0), u32(0), MATRIX, new Array(24).fill(0), u32(2)), trak); };
    const ftyp = box('ftyp', utf('isom'), u32(512), utf('isom'), utf('iso2'), utf(/^avc1/.test(o.codec) ? 'avc1' : 'iso6'), utf('mp41')), big = size + 8 > 4294967295, head = big ? join([u32(1), utf('mdat'), u64(size + 16)]) : join([u32(size + 8), utf('mdat')]), m = moov(0).length;
    return [ftyp, moov(ftyp.length + m + head.length), head, ...parts];
  };
  return F;
}
