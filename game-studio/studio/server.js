// Which server this page talks to (studio/cloud.js does the talking).
//
// A page that was built for a server says so itself, in <meta name="arcadia:cloud">. An address given in the link (?cloud=) is
// believed only where it can do no harm: on a developer's own machine, or when it is this page's own origin. Anywhere else it is
// ignored. Otherwise a link could send a person, on a page they trust, to sign in to a server of the link's author's choosing.
//
//   serverFor(asked, meta, loc) -> { base, fromLink }
//     asked: the link's ?cloud= (or null)   meta: the page's own setting (or null)   loc: { hostname, origin, href } (a Location)
//     base: '' or an address without a trailing slash   fromLink: whether it is the link's (so that links made here carry it on)
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$|\.(localhost|test)$/;
const tidy = (u) => String(u || '').trim().replace(/\/+$/, '');
const web = (u, loc) => { try { const x = new URL(u, loc.href); return x.protocol === 'http:' || x.protocol === 'https:' ? x : null; } catch { return null; } };

export function serverFor(asked, meta, loc) {
  const own = tidy(meta), a = tidy(asked);
  if (a) { const x = web(a, loc); if (x && !x.username && !x.password && (LOCAL.test(loc.hostname) || x.origin === loc.origin)) return { base: a, fromLink: true }; }
  if (own && web(own, loc)) return { base: own, fromLink: false };
  return { base: '', fromLink: false };
}
