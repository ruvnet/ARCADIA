// The line between people who have the same page open. On claude.ai it goes through the page's own room; elsewhere, for trying it out, through a channel between two tabs of one browser. Where there is
// neither, everything here stays quiet and a game is what it was.
//   const W = createWire({ host: window.claude, tabs: false })      await W.ready -> is there a line      W.state 'wait' | 'on' | 'none'      W.by 'room' | 'tabs' | null
//   W.tell(o)      what everybody who has the page open may know of one: a name, which game, whether it can be joined      W.about() -> what the others tell: [{ id, me, data, at }]
//   await W.join(code)      the others in the same game; null leaves it      W.say(o)      how one stands there, whole, as often as one likes      W.here() -> [{ id, me, data, at }]      W.on.change
// Each keeps one small object current. Nothing is sent as an event, for those need a higher level of sharing and may be lost; an object is always whole. What comes from others is data: pack.js reads it.
const MOST = 3800, size = (o) => new TextEncoder().encode(JSON.stringify(o)).length, GRAMMAR = /^[a-z0-9][a-z0-9-]{0,30}$/;

export function createWire(o = {}) {
  const W = { state: 'wait', by: null, why: '', code: null, on: { change: null } }; let hall = null, room = null, mine = {}, told = {}, asked = 0, stops = [];
  const heard = (r) => (r ? r.peers() : []).filter((p) => p.kind !== 'agent' && !p.sameTab && p.presence && p.presence.v === 1).map((p) => ({ id: String(p.peer).slice(0, 64), me: !!p.isMe, data: p.presence, at: p.updatedAt || 0 })), stir = () => { try { W.on.change?.(); } catch (e) { console.warn(e); } };
  const gone = (e) => { W.state = 'none'; W.why = e?.code || ''; room = hall = null; W.code = null; stir(); };
  W.ready = (async () => {
    let r = null; if (o.host?.use) { try { r = await o.host.use('room'); } catch { r = null; } if (r) W.by = 'room'; } if (!r && o.tabs) { r = tabsRoom(o.tabs === true ? 'arcadia' : String(o.tabs)); if (r) W.by = 'tabs'; }
    if (!r) { W.state = 'none'; stir(); return false; } hall = r; r.onPeers(stir, gone); W.state = 'on'; if (Object.keys(told).length) put(hall, {}, told); stir(); return true;
  })();
  // only what has changed is handed on; what would not fit is left out, the last named first
  function put(r, was, now, spare = []) { const all = { v: 1, ...now }; for (const k of spare) { if (size(all) <= MOST) break; delete all[k]; } if (size(all) > MOST) return was; const patch = {}; for (const k in all) if (JSON.stringify(all[k]) !== JSON.stringify(was[k])) patch[k] = all[k]; for (const k in was) if (!(k in all)) patch[k] = null; if (r && Object.keys(patch).length) Promise.resolve(r.presence(patch)).catch(() => {}); return all; }
  W.tell = (d) => { told = hall ? put(hall, told, d) : { v: 1, ...d }; }; W.about = () => heard(hall);
  W.say = (d, spare) => { if (room) mine = put(room, mine, d, spare); }; W.here = () => heard(room);
  W.join = async (code) => {
    const turn = ++asked; if (code && !GRAMMAR.test(code)) return false; if (room) { const was = room; room = null; W.code = null; mine = {}; for (const s of stops.splice(0)) s(); Promise.resolve(was.leave?.()).catch(() => {}); } if (!code) { stir(); return true; } if (!(await W.ready)) return false;
    try { const r = await hall.join('arcadia.' + code); if (turn !== asked) { Promise.resolve(r.leave?.()).catch(() => {}); return false; } room = r; W.code = code; mine = {}; stops.push(r.onPeers(stir, () => { if (room === r) { room = null; W.code = null; stir(); } })); stir(); return true; } catch (e) { W.why = e?.code || 'upstream_error'; return false; }
  };
  W.close = () => { W.join(null); hall?.close?.(); hall = null; W.state = 'none'; }; return W;
}

// The same calls between tabs of one browser, over a BroadcastChannel: to try it out, and for a page served by itself. Everybody says again every second that they are there.
export function tabsRoom(name, me = null) {
  if (typeof BroadcastChannel === 'undefined') return null; const id = me || Math.random().toString(36).slice(2, 12), ch = new BroadcastChannel('together:' + name), P = new Map(), fns = new Set(), R = {}; let own = {}, shut = false, due = null, list = null; ch.unref?.();
  const tell = (c) => { list = null; for (const f of [...fns]) f({ peers: R.peers(), joined: [], left: [], updated: [], ...c }); }, send = () => { due = null; if (!shut) ch.postMessage({ id, own }); };
  ch.onmessage = (e) => { const m = e.data; if (!m || m.id === id || typeof m.id !== 'string') return; if (m.bye) { if (P.delete(m.id)) tell({ left: [m.id] }); return; } const was = P.get(m.id), now = { peer: m.id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: m.own || {}, updatedAt: Date.now(), seen: Date.now() }; if (was && JSON.stringify(was.presence) === JSON.stringify(now.presence)) { was.seen = now.seen; return; } P.set(m.id, now); tell(was ? { updated: [now] } : { joined: [now] }); if (!was) send(); };
  const beat = setInterval(() => { send(); for (const [k, p] of P) if (Date.now() - p.seen > 4000) { P.delete(k); tell({ left: [k] }); } }, 1000); beat.unref?.(); send();
  R.presence = async (patch) => { for (const k in patch) if (patch[k] === null) delete own[k]; else own[k] = patch[k]; due ??= setTimeout(send, 33); due.unref?.(); }; R.peers = () => (list ||= [{ peer: id, isMe: true, sameTab: true, kind: 'viewer', presence: own }, ...P.values()]); R.onPeers = (f) => { fns.add(f); return () => fns.delete(f); }; R.connected = () => !shut; R.join = async (n) => tabsRoom(name + '/' + n, id);
  R.leave = async () => { if (shut) return; shut = true; clearInterval(beat); ch.postMessage({ id, bye: true }); ch.close(); fns.clear(); }; R.close = R.leave; return R;
}
// a word for a game that is easy to say aloud
const A = 'amber brave calm dusty early fern golden hazel ivory jolly kind lucky maple noble olive pine quiet river silver tidy umber velvet warm young'.split(' '), B = 'badger crane deer eagle fox gull hare ibis jay kite lark mole newt otter plover quail robin seal tern vole wolf wren'.split(' ');
export const newCode = (r = Math.random) => `${A[Math.floor(r() * A.length)]}-${B[Math.floor(r() * B.length)]}-${10 + Math.floor(r() * 90)}`;
