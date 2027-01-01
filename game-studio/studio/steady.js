// Keeping a game on its feet: which way the page draws (WebGPU or WebGL 2), and what is done when a game stops dead.
//
// A phone can end a page in ways the page is never told of: the graphics process is killed, the queue stalls without an error,
// the whole page is thrown away for memory. So while a game is played a line is kept in this browser that says so (keepRun).
// It is taken away when the game is stopped or the page is put away in the ordinary way. If it is still there the next time the
// page opens, the last game died, and chooseDrawing picks a safer way to draw. Everything that decides is a plain function, so
// it can be tested without a phone: tests/steady.test.mjs.
export const DRAW_KEY = 'arcadia.drawwith', RUN_KEY = 'arcadia.run', FELL_KEY = 'arcadia.fell';
export const WAYS = ['auto', 'webgpu', 'webgl2'];

// An iPhone or an iPad (which calls itself a Macintosh, but has fingers). Every browser there is Safari underneath.
export const isAppleTouch = (nav = {}) => /iPhone|iPad|iPod/.test(nav.userAgent || '') || (/Macintosh/.test(nav.userAgent || '') && (nav.maxTouchPoints || 0) > 1);

// A line left behind counts for one; a stop that was seen counts at once. A phone moves on the first sign (WebGL 2 looks the
// same there); a desktop, where WebGL 2 is a plainer picture, waits for a second.
export function fallen(fell, run, phone) {
  const f = { gpu: 0, gl: 0, ...(fell || {}) }; if (!run || !run.api) return f;
  const k = run.api === 'webgpu' ? 'gpu' : 'gl', enough = k === 'gpu' && phone ? 1 : 2;
  f[k] = run.stalled ? Math.max(enough, f[k] + 1) : f[k] + 1; return f;
}
// -> { gl: draw with WebGL 2?, light: draw at the lightest tier?, why, say: a sentence for the person, or '' }
export function chooseDrawing({ asked = null, kept = 'auto', fell = null, run = null, phone = false, apple = false } = {}) {
  const f = { gpu: 0, gl: 0, ...(fell || {}) }, died = !!(run && run.api), was = died && run.api === 'webgpu' ? 'WebGPU' : 'WebGL 2';
  const light = f.gl >= 2;
  if (asked) return { gl: asked === 'webgl2', light: false, why: 'asked', say: '' };
  if (kept === 'webgpu' || kept === 'webgl2') return { gl: kept === 'webgl2', light: kept === 'webgl2' && light, why: 'chosen', say: died ? `The last game stopped while it was drawn with ${was}. You chose that yourself: World menu, This page, Draw with.` : '' };
  const down = f.gpu >= (phone ? 1 : 2), gl = down || apple;
  const say = !died ? '' : light && run.api !== 'webgpu' ? 'Games have stopped twice on this device, so the picture is now drawn at its lightest.' : down && run.api === 'webgpu' ? 'The last game stopped while it was drawn with WebGPU, so this time it is drawn with WebGL 2.' : 'The last game stopped before it was finished. Your world is kept.';
  return { gl, light, why: down ? 'fell' : apple ? 'apple' : 'first', say };
}

const box = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const read = (k, store = box()) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
const write = (k, v, store = box()) => { try { if (v == null) store.removeItem(k); else store.setItem(k, JSON.stringify(v)); } catch { /* nothing is kept: the page still plays */ } };
export const drawKept = () => { try { const v = localStorage.getItem(DRAW_KEY); return WAYS.includes(v) ? v : 'auto'; } catch { return 'auto'; } };
export const keepDraw = (v) => { try { localStorage.setItem(DRAW_KEY, v); } catch { /* not kept */ } write(FELL_KEY, null); write(RUN_KEY, null); };

// what is decided as the page opens (the line left behind is read once, counted, and taken away)
export function openDrawing({ asked = null, phone = false, nav = globalThis.navigator || {} } = {}) {
  const run = read(RUN_KEY), fell = fallen(read(FELL_KEY), run, phone); if (run) { write(RUN_KEY, null); write(FELL_KEY, fell); }
  return { ...chooseDrawing({ asked, kept: drawKept(), fell, run, phone, apple: isAppleTouch(nav) }), run };
}

// Watches a game while it is played. api: 'webgpu' | 'webgl2'; frames(): pictures finished so far; playing(): is a game on;
// onStall(seconds, first), every second it lasts / onBack(): the picture has stood still for `limit` seconds with the page itself awake / it moves again.
export function createWatch({ api, frames, playing, world = () => '', limit = 8, onStall, onBack, every = 1000, now = () => Date.now(), hidden = () => document.hidden, keep = (v) => write(RUN_KEY, v) }) {
  let last = -1, since = now(), tick = now(), stalled = false, noted = false;
  const W = {
    get stalled() { return stalled; },
    look() {
      const t = now(), late = t - tick > every * 2.5, n = frames(); tick = t;
      if (!playing() || hidden()) { if (noted) { keep(null); noted = false; } if (stalled) { stalled = false; onBack?.(); } last = n; since = t; return; }
      if (n !== last || late) { last = n; since = t; if (stalled) { stalled = false; onBack?.(); } }      // (late: the page itself was held up, which is work being done, not a picture that has died)
      else if (t - since >= limit * 1000) { const first = !stalled; stalled = true; onStall?.(Math.round((t - since) / 1000), first); }
      keep({ api, world: world(), at: t, stalled }); noted = true;
    },
    // the page is being put away in the ordinary way: nothing died. (A picture that is standing still when the page goes did.)
    away() { if (noted && !stalled) { keep(null); noted = false; } },
    lost() { stalled = true; keep({ api, world: world(), at: now(), stalled: true }); noted = true; },
  };
  return W;
}
