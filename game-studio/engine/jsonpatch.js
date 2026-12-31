// The difference between two JSON values as an RFC 6902 patch (add, remove, replace), and applying one. This is how a world is
// sent to a server that keeps it: not the whole world each time, only what changed since it last had it.
//   diff(a, b) -> [{ op, path, value? }]      apply(doc, ops) -> a new document (the one given is not touched); throws on an op that does not fit
//   same(a, b) -> are two JSON values equal
// Objects are compared key by key. An array that changed is patched where it changed (what both have in common at its start and
// at its end is left alone), which covers an item added, taken out or moved; anything else in a list replaces its middle.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1'), unesc = (k) => k.replace(/~1/g, '/').replace(/~0/g, '~');

export function same(a, b) {
  if (a === b) return true; if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; }
  const ka = Object.keys(a); if (ka.length !== Object.keys(b).length) return false; for (const k of ka) if (!(k in b) || !same(a[k], b[k])) return false; return true;
}

export function diff(a, b, path = '', out = []) {
  if (same(a, b)) return out;
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) if (!(k in b) || b[k] === undefined) out.push({ op: 'remove', path: path + '/' + esc(k) });
    for (const k of Object.keys(b)) { if (b[k] === undefined) continue; if (!(k in a) || a[k] === undefined) out.push({ op: 'add', path: path + '/' + esc(k), value: b[k] }); else diff(a[k], b[k], path + '/' + esc(k), out); }
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    let p = 0; const n = Math.min(a.length, b.length); while (p < n && same(a[p], b[p])) p++;
    let s = 0; while (s < n - p && same(a[a.length - 1 - s], b[b.length - 1 - s])) s++;
    const gone = a.length - p - s, come = b.length - p - s;
    // a short list of plain numbers or words that changed in place (a position, a colour, a size) is simply replaced
    if (gone === come && gone > 0 && a.length <= 4 && a.every((v) => typeof v !== 'object')) { out.push({ op: 'replace', path, value: b }); return out; }
    if (gone === come) { for (let i = 0; i < gone; i++) diff(a[p + i], b[p + i], path + '/' + (p + i), out); return out; }
    for (let i = gone - 1; i >= 0; i--) out.push({ op: 'remove', path: path + '/' + (p + i) });
    for (let i = 0; i < come; i++) out.push({ op: 'add', path: path + '/' + (p + i === a.length - gone && s === 0 ? '-' : p + i), value: b[p + i] });
    return out;
  }
  out.push(path === '' && (a === undefined) ? { op: 'add', path, value: b } : { op: 'replace', path, value: b });
  return out;
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export function apply(doc, ops) {
  let root = clone(doc);
  for (let n = 0; n < ops.length; n++) {
    const o = ops[n], fail = (why) => { const e = new Error(`patch op ${n} (${o.op} ${o.path}): ${why}`); e.index = n; throw e; };
    if (typeof o.path !== 'string' || (o.path !== '' && o.path[0] !== '/')) fail('not a path');
    if (o.path === '') { if (o.op === 'remove') fail('the whole document cannot be removed'); if (o.op !== 'add' && o.op !== 'replace') fail('unknown op'); root = clone(o.value); continue; }
    const keys = o.path.slice(1).split('/').map(unesc), last = keys.pop(); let at = root;
    for (const k of keys) { if (Array.isArray(at)) { if (!/^(0|[1-9]\d*)$/.test(k) || +k >= at.length) fail('no such place'); at = at[+k]; } else if (isObj(at) && k in at) at = at[k]; else fail('no such place'); }
    if (Array.isArray(at)) {
      if (o.op === 'add') { const i = last === '-' ? at.length : /^(0|[1-9]\d*)$/.test(last) ? +last : -1; if (i < 0 || i > at.length) fail('no such index'); at.splice(i, 0, clone(o.value)); }
      else { if (!/^(0|[1-9]\d*)$/.test(last) || +last >= at.length) fail('no such index'); if (o.op === 'remove') at.splice(+last, 1); else if (o.op === 'replace') at[+last] = clone(o.value); else fail('unknown op'); }
    } else if (isObj(at)) {
      if (o.op === 'add') at[last] = clone(o.value);
      else if (!(last in at)) fail('nothing there');
      else if (o.op === 'remove') delete at[last]; else if (o.op === 'replace') at[last] = clone(o.value); else fail('unknown op');
    } else fail('no such place');
  }
  return root;
}
