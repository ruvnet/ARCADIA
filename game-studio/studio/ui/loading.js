// The screen that stands before a world while it is put up: when Play is pressed, when a game begins again, when another world is opened.
//
//   const L = createLoading({ scene, store, back, picture, show })      back(): what "Back to building" does      picture(doc) -> { src, wide } or null: a picture of that world, and a larger one      show(img, address)
//   scene.loader = L.load                          the scene is put up by S.begin (engine/scene.js), in pieces of a frame or two, and this says how far along it is
//   L.laid = (mode, why) => ...                    everything stands, and nothing has been drawn yet: the place to turn the camera
//   L.open({ name, src, wide }, make)                    another world is asked for, and making it takes a while by itself: the screen first, then make(), which puts it into the store
//   L.wait(progress)   L.waited()                  Play was pressed while the place the world stands in is still on its way
//   share(what, done, of, again) -> 0..1, words(what, done, of) -> what is said of it: for the page's own loading screen too (ui/boot.css)      again: the same world is put up once more, to be played or built on
//
// Everything that moves on it is a transform or an opacity, so it goes on moving while the page is busy. It comes up before any work is begun; going back to the editor, which is mostly over
// at once, shows nothing unless it takes longer than a moment.
// (each begins where the one before it ends. How much of the whole each takes was measured over all the demos: a world that is opened, and one that is played after it has been built on, whose land and shaders are there)
const PARTS = { ground: [0.2, 0.02, 'Laying the land'], things: [0.32, 0.32, 'Placing things'], game: [0.34, 0.36, 'Waking everybody up'], land: [0.46, 0.48, 'Growing grass and trees'], arriving: [0.66, 0.54, 'Fetching people and models'], near: [0.72, 0.6, 'Finishing the land'], shaders: [0.95, 0.9, 'Preparing the picture'], picture: [1, 1, 'Here it comes'] }, ORDER = Object.keys(PARTS);
export const share = (what, done = 0, of = 1, again = false) => { const i = ORDER.indexOf(what), k = again ? 1 : 0, a = i > 0 ? PARTS[ORDER[i - 1]][k] : 0, b = i < 0 ? 0 : PARTS[what][k]; return a + (b - a) * Math.max(0, Math.min(1, of > 0 ? done / of : 0)); };
export const words = (what, done = 0, of = 1) => { const t = PARTS[what]?.[2] || 'Loading'; return of > 2 ? `${t}: ${Math.min(done, of)} of ${of}` : t; };
const SOON = 260, LEAST = 520;      // (milliseconds: how long going back may take before anything is shown; how long the screen stays once it is up, so that it never flashes)

export function createLoading({ scene, store, back = () => {}, picture = () => null, show: put = (img, src) => { img.src = src; }, doc = document }) {
  const $ = (id) => doc.getElementById(id), box = $('loading'), L = { on: false, why: '', at: 0, seen: 0 }; if (!box) return { load: (mode) => scene.begin(mode), wait() {}, waited() {} };
  let since = 0, timer = 0, turn = 0, wrote = 0, top = 0;
  const painted = () => new Promise((go) => { let n = 0; const next = () => (++n > 1 ? go() : requestAnimationFrame(next)); requestAnimationFrame(next); setTimeout(go, 120); });      // (two beats of the screen: it is really there before the work begins. A page out of sight has no beats)
  // (the small picture is mostly there already, from the shelf; the large one takes its place once it has come)
  const pictured = ({ src, wide }) => { const im = $('loadingPic'); if (im.dataset.of === src) return; im.dataset.of = src; put(im, src); if (wide && typeof Image !== 'undefined') { const big = new Image(); big.onload = () => { if (im.dataset.of === src && big.naturalWidth > 200) { delete im.dataset.picture; im.src = big.src; } }; put(big, wide); } };
  const show = (why, mode, about = null) => {
    const d = store.doc, g = d.settings.game || {}, big = why !== 'stop' && why !== 'land', shot = about || (big ? picture(d) : null), src = shot?.src || ''; L.why = why; box.dataset.why = why; box.classList.toggle('big', big); box.classList.toggle('pictured', !!src); box.classList.toggle('own', big && !src && (why === 'play' || why === 'again')); if (src) pictured(shot);
    $('loadingOver').textContent = { play: 'Loading', again: 'From the beginning', world: 'Opening', stop: 'Back to building', land: 'Laying the land', wait: 'Loading' }[why] || 'Loading'; $('loadingTitle').textContent = about ? about.name : big ? (why === 'world' ? d.meta?.name : g.title || d.meta?.name) || 'World' : '';
    $('loadingBrief').textContent = why === 'play' || why === 'again' || why === 'wait' ? g.brief || '' : ''; $('loadingBack').hidden = !(why === 'play' || why === 'wait' || why === 'again') || mode === 'edit';
    if (!L.on) { top = 0; say('', 0, words('ground')); } L.on = true; since = performance.now(); box.hidden = false; box.classList.remove('gone'); void box.offsetWidth; box.classList.add('up'); L.seen++; };
  // (what it says changes no more often than can be read; the gauge never goes back)
  const say = (what, f, text) => { const now = performance.now(); top = Math.max(top, f); L.at = top; $('loadingBar').style.transform = `scaleX(${top.toFixed(4)})`; if (what === L.what && now - wrote < 90 && f < 1) return; L.what = what; wrote = now; $('loadingLine').textContent = text; $('loadingPct').textContent = Math.round(top * 100) + '%'; };
  const away = async (mine) => { const left = LEAST - (performance.now() - since); if (L.on && left > 0) await new Promise((go) => setTimeout(go, left)); if (mine !== turn) return; clearTimeout(timer); if (!L.on) return; L.on = false; box.classList.add('gone'); box.classList.remove('up'); setTimeout(() => { if (!L.on) box.hidden = true; }, 320); };
  L.load = async (mode, why) => {
    const mine = ++turn, quiet = why === 'stop' || why === 'land', there = L.on; clearTimeout(timer); if (quiet && !L.on) timer = setTimeout(() => { if (mine === turn) show(why, mode); }, SOON); else show(why, mode); if (!quiet && !there) await painted(); if (mine !== turn) return false;
    const ok = await scene.begin(mode, { laid: () => L.laid?.(mode, why), tell: (what, n, of) => { if (mine === turn && L.on) say(what, share(what, n, of, why !== 'world'), words(what, n, of)); else if (mine === turn) { top = Math.max(top, share(what, n, of, why !== 'world')); } } });
    if (ok && mine === turn) { await away(mine); } return ok;
  };
  L.open = async (about, make) => { const mine = ++turn; clearTimeout(timer); scene.halt(); show('world', 'edit', about); await painted(); if (mine !== turn) return false; try { make(); return true; } catch (err) { if (mine === turn) { scene.goOn(); away(++turn); } throw err; } };
  // Play was pressed, and the place is still arriving: { got, of, bytes, total }
  L.wait = (p) => { if (!L.on || L.why !== 'wait') { turn++; show('wait', 'play'); } if (p) say('arriving', p.total && p.bytes ? Math.min(1, p.bytes / p.total) * 0.98 : p.of ? p.got / p.of * 0.98 : 0, p.total && p.bytes ? `Fetching the place: ${(Math.min(p.bytes, p.total) / 1048576).toFixed(1)} of ${(p.total / 1048576).toFixed(1)} MB` : 'Fetching the place'); };
  L.waited = () => { if (L.on && L.why === 'wait') away(++turn); };
  $('loadingBack').addEventListener('click', () => back()); box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('loadingBack').hidden) { e.preventDefault(); back(); } });
  return L;
}
