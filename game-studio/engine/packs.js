// Many small files travel as a few. A page that is put somewhere with room for only so many files carries its pictures and models in
// packs: several files one after another, byte for byte, in one. The manifest then says what lies where (tools/pack_page.mjs writes
// both), and whoever asks for a file by its own name (engine/net.js) gets it cut out of its pack. Without packs nothing here does anything.
//
//   manifest.packs = { dir: 'assets/packs/', of: { 'm-moss.1a2b3c.jpg': [skip, 'assets/materials/moss/', ['color.jpg', 345499, 'normal.jpg', 375249]] } }
//        skip: what comes before the first file (a pack is a picture to whoever serves it, so one that holds none starts with a dot of one pixel)
//   packs.know(manifest.packs, base)      packs.find(url) -> { pack, at, size, path } | null
//   await packs.take(found, ask)          -> Blob          ask(url) fetches a pack (with patience)
//   packs.show(img, path)                 a picture on the page: at once by its own address where there are no packs
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json', txt: 'text/plain' }, KEEP = 25000;      // (ms a pack is kept after the last file was taken from it: the browser has it still, if it is wanted again)
const typeOf = (p) => TYPES[p.slice(p.lastIndexOf('.') + 1)] || '';
let files = null, base = '', dir = '', fetcher = null; const whole = new Map(), pages = new Map();

export const packs = {
  get on() { return !!files; },
  know(index, from = '', ask = null) {
    files = null; whole.clear(); pages.clear(); if (!index || !index.of) return; base = from; dir = index.dir || 'assets/packs/'; fetcher = ask || fetcher; files = new Map();
    for (const [pack, [skip, at, list]] of Object.entries(index.of)) { let o = skip; for (let i = 0; i < list.length; i += 2) { files.set(at + list[i], { pack, at: o, size: list[i + 1], path: at + list[i] }); o += list[i + 1]; } }
  },
  find(url) { if (!files) return null; let p = url; if (base && p.startsWith(base)) p = p.slice(base.length); return files.get(p.replace(/^\.\//, '')) || null; },
  async take(f, ask = fetcher) {
    let w = whole.get(f.pack);
    if (!w) { w = { got: ask(base + dir + f.pack), timer: 0 }; whole.set(f.pack, w); w.got.catch(() => { if (whole.get(f.pack) === w) whole.delete(f.pack); }); }
    const b = await w.got; if (b.size < f.at + f.size) { whole.delete(f.pack); throw new Error(`${f.path}: its pack is cut short`); }
    clearTimeout(w.timer); w.timer = setTimeout(() => { if (whole.get(f.pack) === w) whole.delete(f.pack); }, KEEP); w.timer.unref?.();
    return b.slice(f.at, f.at + f.size, typeOf(f.path));
  },
  // an address a picture on the page can have
  async url(path) { const f = this.find(path); if (!f) return path; if (!pages.has(path)) { const p = this.take(f).then((b) => URL.createObjectURL(b)); pages.set(path, p); p.catch(() => pages.delete(path)); } return pages.get(path); },
  show(img, path) { if (!this.find(path)) { img.src = path; return img; } img.dataset.picture = path; this.url(path).then((u) => { if (img.dataset.picture === path) img.src = u; }, () => {}); return img; },
};
