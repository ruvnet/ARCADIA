// Rooms of the studio: pages of their own that open over it and hand what was made there to the world that is open. The Water Lab (water.html) and Landscapes (land.html) are two.
// A room has a picture, a loop and a scene of its own, so the studio's own holds still while it is open, and goes on where it was when it shuts.
//
//   const R = createRooms({ el, E, scene, store, toast, save, take, rooms })      R.open(id)   R.shut()   R.isOpen      R.list
//     rooms: { id: { src, name, words: what is said while it opens, here() -> what the room is told about the open world, give: { what: (data) => done? } } }
//     take(doc): a whole world that comes from a room is opened (the one that was open can be had back)
//
// They speak by messages, each marked { arcadia: 'room' } and taken only from the window it is expected from:
//   room -> studio   { say: 'here' } (what is open? asked before it begins) | { say: 'ready' } | { say: 'ask', n, messages } (Claude is asked, on the studio's line) | { say: 'shut' } | { say: 'save', n, name, blob } | { say: 'give', what, data } | { say: 'world', doc }
//   studio -> room   { say: 'hello', here } | { say: 'answer', n, ok, text, why } | { say: 'saved', n, ok, why } | { say: 'given', what, ok, why }
// What a room sends is looked at as any file from outside would be: settings go through the store, which mends or refuses them, and a world through repair.
import { mountIcons } from './ui/icons.js';
export function createRooms({ el, E, toast, save, take, ask, rooms, before = () => {} }) {
  const R = { isOpen: false, list: rooms, id: null }; let box = null, frame = null, was = null, late = 0; const to = location.origin === 'null' ? '*' : location.origin, tell = (m) => frame?.contentWindow?.postMessage({ arcadia: 'room', ...m }, to);
  const hear = async (ev) => {
    if (!frame || ev.source !== frame.contentWindow || ev.data?.arcadia !== 'room') return; const m = ev.data, K = rooms[R.id]; if (!K) return;
    if (m.say === 'ready') { clearTimeout(late); box.classList.add('in'); tell({ say: 'hello', here: K.here?.() || {} }); frame.contentWindow.focus(); }
    else if (m.say === 'here') tell({ say: 'hello', here: K.here?.() || {} });
    else if (m.say === 'ask' && ask && Array.isArray(m.messages)) { let text = null, why = ''; const messages = m.messages.slice(0, 24).filter((q) => (q?.role === 'user' || q?.role === 'assistant') && typeof q.content === 'string').map((q) => ({ role: q.role, content: q.content.slice(0, 24000) })); try { text = await ask(messages); } catch (e) { why = String(e?.message || e?.code || e); } tell({ say: 'answer', n: m.n, ok: typeof text === 'string', text, why: why || (text == null ? 'Claude cannot be asked here.' : '') }); }
    else if (m.say === 'shut') R.shut();
    else if (m.say === 'save' && m.blob instanceof Blob) { const s = await save(String(m.name || 'arcadia.bin'), m.blob); tell({ say: 'saved', n: m.n, ok: s.ok, why: s.why }); }
    else if (m.say === 'give' && Object.hasOwn(K.give || {}, m.what)) { let ok = false, why = ''; try { ok = await K.give[m.what](m.data) !== false; } catch (e) { why = String(e?.message || e); } tell({ say: 'given', n: m.n, what: m.what, ok, why }); if (ok) R.shut(); }
    else if (m.say === 'world' && m.doc) { R.shut(); take(JSON.stringify(m.doc), K.name); }
  };
  R.open = (id) => {
    const K = rooms[id]; if (!K || R.isOpen) return false; before(); R.isOpen = true; R.id = id; was = { paused: E.paused, hold: E.hold, at: document.activeElement }; E.paused = true; E.hold = true;
    const q = new URLSearchParams(location.search), on = new URLSearchParams({ room: '1' }); for (const k of ['q', 'gl', 'soft', 'still']) if (q.has(k)) on.set(k, q.get(k)); frame = el('iframe', { src: `${K.src}?${on}`, title: K.name, allow: 'fullscreen; autoplay' });
    box = el('div', { class: 'room', role: 'dialog', 'aria-modal': 'true', 'aria-label': K.name }, el('div', { class: 'room-wait' }, el('b', { text: K.name }), el('p', { text: K.words || 'One moment' }), el('button', { class: 'btn', type: 'button', text: 'Back to the studio', onclick: () => R.shut() })), frame); document.body.append(box); mountIcons(box); document.body.classList.add('in-room'); addEventListener('message', hear);
    late = setTimeout(() => { const p = box?.querySelector('p'); if (p) p.textContent = 'This is taking longer than it should. It may still open.'; }, 30000); return true;
  };
  R.shut = () => { if (!R.isOpen) return; clearTimeout(late); removeEventListener('message', hear); R.isOpen = false; R.id = null; frame?.remove(); box?.remove(); frame = box = null; document.body.classList.remove('in-room'); E.hold = was.hold || false; E.paused = was.paused || false; was.at?.focus?.({ preventScroll: true }); was = null; dispatchEvent(new Event('resize')); };
  addEventListener('keydown', (e) => { if (R.isOpen && e.key === 'Escape') R.shut(); });
  return R;
}
