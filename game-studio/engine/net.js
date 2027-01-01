// Files a world is built from, asked for with patience. A phone's connection loses requests without a word, and a page that
// waits on one lost file waits for ever. So: a request from which nothing has come for a while is given up and made again. The
// patience is for silence, not for size (it starts over with every piece that arrives). A file the server says is not there
// (4xx) is not asked for twice; a server that says "not now" (408, 425, 429) or fails (5xx) is asked again after a pause, and
// when it says how long to wait (Retry-After, in seconds) it is believed, up to eight seconds.
//
//   const blob = await patient(url, { wait: 40, tries: 3, pause: 0.5, what: 'model', name: 'crate.json' })
//   throws Error('model crate.json: 404'), or Error('model crate.json: no answer for 40 s')
import { packs } from './packs.js';
export async function patient(url, o = {}) {
  const f = packs.find(url); if (f) return packs.take(f, (u) => patient(u, { ...o, name: `${o.name || url} (in ${f.pack})` }));      // (it travels with others in one file)
  const WAIT = (o.wait > 0 ? o.wait : 40) * 1000, TRIES = o.tries > 0 ? o.tries : 3, PAUSE = (o.pause >= 0 ? o.pause : 0.5) * 1000, name = (o.what ? o.what + ' ' : '') + (o.name || url); let last = null, after = 0;
  for (let k = 0; k < TRIES; k++) {
    if (k) await new Promise((go) => setTimeout(go, Math.min(8000, after || PAUSE * k)));      // (a breath before asking again: longer each time, or as long as the server asked for)
    after = 0;
    const ctl = new AbortController(); let timer = 0; const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), WAIT); };
    try {
      arm(); const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) { const e = new Error(`${name}: ${r.status}`), later = r.status === 408 || r.status === 425 || r.status === 429; e.final = r.status >= 400 && r.status < 500 && !later; const ra = +r.headers.get('retry-after'); after = ra > 0 ? ra * 1000 : 0; throw e; }
      const reader = r.body && r.body.getReader ? r.body.getReader() : null; let blob;
      if (reader) { const parts = []; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); arm(); } blob = new Blob(parts, { type: r.headers.get('content-type') || '' }); }
      else blob = await r.blob();
      clearTimeout(timer); return blob;
    } catch (err) { clearTimeout(timer); last = err && err.name === 'AbortError' ? new Error(`${name}: no answer for ${+(WAIT / 1000).toFixed(1)} s`) : err; if (last && last.final) break; }
  }
  throw last;
}
