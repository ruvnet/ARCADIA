// Arcadia's service worker: what makes an installed studio open with no network.
// At install it fetches and keeps the page and its code (the shell). Everything else the page asks for from its own place
// (models, textures, baked sets) is kept the first time it is fetched, and served from what is kept after that. The page itself
// is asked of the network first, so a new build is picked up when there is one, and what is kept answers when there is not.
// Nothing from any other place is touched: fonts and the like pass straight through.
const BUILD = '__BUILD__', CACHE = 'arcadia-' + BUILD, SHELL = __SHELL__, ALL = __ALL__;

self.addEventListener('install', (event) => { event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('arcadia-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (event) => {
  const req = event.request, url = new URL(req.url); if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
  if (page) { event.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('index.html', copy)); } return res; }).catch(() => caches.open(CACHE).then((c) => c.match('index.html')).then((hit) => hit || Response.error()))); return; }
  event.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => { if (res.ok && res.status === 200) c.put(req, res.clone()); return res; }))));
});
// a game by itself asks, once it stands, that everything else it can come to want be kept as well (studio/player.js): a few files at a time, so that whoever plays is not made to wait
async function keep(files, to) {
  const c = await caches.open(CACHE), todo = files.filter((f) => typeof f === 'string' && !/^(\/|[a-z]+:)|\.\./i.test(f)); let had = 0, lost = 0;
  const hand = async () => { for (let f; (f = todo.shift()) != null;) { try { if (!(await c.match(f, { ignoreSearch: true }))) { const res = await fetch(f); if (!res.ok || res.status !== 200) throw new Error(String(res.status)); await c.put(f, res); } had++; } catch { lost++; } } };
  await Promise.all([hand(), hand(), hand()]); to && to.postMessage({ arcadia: 'whole', build: BUILD, had, lost });
}
self.addEventListener('message', (event) => { if (event.data && event.data.arcadia === 'keep' && Array.isArray(event.data.files)) event.waitUntil(keep(event.data.files, event.source)); });
// the page can ask what is kept: { build, kept, all }
self.addEventListener('message', (event) => { if (event.data === 'arcadia:kept') caches.open(CACHE).then((c) => c.keys()).then((keys) => event.source && event.source.postMessage({ arcadia: 'kept', build: BUILD, kept: keys.length, all: ALL })); });
