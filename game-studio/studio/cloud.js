// The studio's side of Arcadia's cloud (cloud/: one Worker on Cloudflare, an account and its projects). Where the page is told of
// a server (?cloud=http://127.0.0.1:8787, or <meta name="arcadia:cloud" content="https://...">), a world can be kept there as a
// project: saved as it changes (only what changed is sent), opened on another device, and published as a game with an address.
// Where it is not told of one (the claude.ai artifact, which may not reach other servers) none of this is on the page.
//
//   const C = createCloud({ base, store, cat, repair, toast, box, tracks, link });
//   C.state() -> { base, signedIn, account, project: { id, name, version } | null, status, error, published }
//   await C.signIn(name)   C.signOut()   await C.projects()   await C.saveAs(name)   await C.open(id)   C.leave()   await C.remove(id)
//   await C.publish(slug)  await C.unpublish()   await C.flush()   await C.game(slug) -> { title, doc, problems }   C.track(name) -> ArrayBuffer | null
// status: 'off' (no project) | 'saved' | 'waiting' (changes not sent yet) | 'saving' | 'error' | 'apart' (changed elsewhere; nothing more is sent)
//
// Two people, or one person on two devices: what is sent is the edits made here since the server last had this world, so edits
// made elsewhere to other things are kept, and theirs are then brought in here. Edits that no longer fit (the thing was deleted
// elsewhere) are not forced: saving stops, this copy stays as it is on this device, and the page says so.
import { ArcadiaCloud } from '../cloud/client/arcadia-cloud.js';
import { diff, apply, same } from '../engine/jsonpatch.js';

const KEY = 'arcadia.cloud', clone = (v) => JSON.parse(JSON.stringify(v));
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } for (const kid of kids) if (kid != null) n.append(kid); return n; };
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// A published game, for whoever has its address: no account is needed. -> { title, doc, problems, version, track(name) -> ArrayBuffer | null }
// Throws when there is none at that address (err.status 404) or the server cannot be reached.
export async function openGame(base, slug, { repair, cat, fetch: fetchWith } = {}) {
  const sdk = new ArcadiaCloud({ baseUrl: String(base).replace(/\/+$/, ''), ...(fetchWith ? { fetch: fetchWith } : {}) }), g = await sdk.play(slug), rep = repair(JSON.parse(JSON.stringify(g.world)), cat);
  // (the world names its track, and holds the id the server keeps it under: publish() writes that in)
  const track = async (name) => { try { const snd = rep.doc.settings?.sound || {}, id = snd.track === name ? snd.trackAsset : ''; if (!id || !/^[0-9a-f-]{8,64}$/i.test(id)) return null; const r = await (fetchWith || fetch)(sdk.playAssetUrl(g.slug, id)); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } };
  return { slug: g.slug, title: g.title, doc: rep.doc, problems: rep.problems, version: g.version, track };
}
const WAIT = 900;       // how long after the last change before it is sent

export function createCloud({ base, store, cat, repair, toast, box, tracks, link, reserved = [], storage = globalThis.localStorage, fetch: fetchWith }) {
  const sdk = new ArcadiaCloud({ baseUrl: base, ...(fetchWith ? { fetch: fetchWith } : {}) });
  const C = { base, on: true }, S = { signedIn: false, account: null, auth: null, project: null, status: 'off', error: '', published: null, list: null, busy: '' };
  let synced = null, timer = 0, sending = null, stop = null, ours = false;
  const put = (doc) => { ours = true; try { store.replace(doc); } finally { ours = false; } };      // (a world put here by the cloud itself, as against one the builder started or pasted)
  const read = () => { try { const k = JSON.parse(storage.getItem(KEY) || 'null'); return k && k.base === base ? k : null; } catch { return null; } };
  const write = () => { try { if (!S.signedIn) storage.removeItem(KEY); else storage.setItem(KEY, JSON.stringify({ base, token: sdk.token, name: S.account?.name || '', project: S.project ? { id: S.project.id, version: S.project.version, dirty: S.status !== 'saved' } : null })); } catch { /* not kept: sign in again next time */ } };
  const set = (status, error = '') => { S.status = status; S.error = error; write(); render(); C.onStatus?.(C.state()); };
  const why = (e) => (e && e.code === 'not_signed_in' ? 'You are signed out.' : e && e.status === 401 ? 'The session has ended. Sign in again.' : e && e.code && e.status > 0 && e.message ? e.message : 'The server could not be reached.');      // (an answer from the server says why in its own words; no answer at all is the network)
  C.state = () => ({ base, signedIn: S.signedIn, account: S.account, project: S.project ? { ...S.project } : null, status: S.status, error: S.error, published: S.published ? { ...S.published } : null });

  // ---- keeping a project up to date: what changed here since the server last had it, sent a little after the last change
  const watch = () => { stop?.(); stop = store.on((ch) => { if (!S.project || S.status === 'apart') return;
    if (ch && ch.all && !ours) { const was = S.project.name; unbind(); set('off'); toast?.(`This is another world: \u201c${was}\u201d stays on the server as it was, and this one is kept in this browser until you save it.`, { icon: 'cloud', id: 'cloud', ms: 5200 }); return; }      // a template or a pasted world is not written over the project
    if (S.status !== 'saving') set('waiting'); clearTimeout(timer); timer = setTimeout(() => C.flush(), WAIT); }); };
  const unbind = () => { stop?.(); stop = null; clearTimeout(timer); S.project = null; S.published = null; synced = null; };
  const send = async () => {
    try {
      while (S.project && S.status !== 'apart') {
        const target = clone(store.doc), ops = diff(synced, target), id = S.project.id; clearTimeout(timer);
        if (!ops.length) { if (S.project.name !== (target.meta?.name || S.project.name)) { await sdk.updateProject(id, { name: target.meta.name }); S.project.name = target.meta.name; } set('saved'); break; }
        set('saving');
        let r; try { r = await sdk.patchWithRetry(id, () => ops, { world: synced, version: S.project.version }); }
        catch (e) {
          if (e && e.code === 'patch_failed') { set('apart', 'This world was changed somewhere else in a way that what you did here no longer fits. Your copy is still open here and is not being saved. The other is in Projects.'); toast?.('Changed elsewhere: saving has stopped. See World, Cloud.', { kind: 'warn', icon: 'cloud', id: 'cloud', ms: 8000 }); break; }
          set('error', why(e)); if (e && e.status === 401) { S.signedIn = false; write(); render(); } else { clearTimeout(timer); timer = setTimeout(() => C.flush(), 6000); } break;      // (it is tried again in a while, and at the next change)
        }
        if (!S.project || S.project.id !== id) break;
        S.project.version = r.version;
        if (r.attempts > 1) {                                            // someone else had changed it: bring in what they did, under whatever was done here meanwhile
          const theirs = await sdk.getWorld(id), since = diff(target, store.doc); let merged = theirs.world; try { merged = apply(theirs.world, since); } catch { /* what was done here in the last moment does not fit: theirs stands */ }
          synced = clone(theirs.world); S.project.version = theirs.version; const rep = repair(merged, cat); put(rep.doc); toast?.('Brought in changes made elsewhere.', { icon: 'cloud', id: 'cloud', ms: 3200 });
        } else synced = target;
        if (same(synced, store.doc)) set('saved');
      }
    } catch (e) { set('error', why(e)); }
    return S.status;
  };
  // (one sending at a time: whoever asks while it is under way is given the same answer)
  C.flush = () => { if (!sending) { const p = send(); sending = p; p.finally(() => { if (sending === p) sending = null; if (S.project && S.status === 'saved' && !same(synced, store.doc)) { set('waiting'); clearTimeout(timer); timer = setTimeout(() => C.flush(), WAIT); } }); } return sending; };

  // ---- the account
  C.signIn = async (name) => { S.busy = 'in'; render(); try { const r = await sdk.devLogin(String(name || '').trim().slice(0, 40) || 'builder'); S.signedIn = true; S.account = r.account; S.error = ''; S.busy = ''; write(); render(); await C.projects(); return true; } catch (e) { S.error = e && e.status === 404 ? 'This server does not sign people in by name. It has no other way yet.' : why(e); return false; } finally { S.busy = ''; render(); } };
  C.signOut = () => { unbind(); sdk.setToken(null); S.signedIn = false; S.account = null; S.list = null; set('off'); };
  C.projects = async () => { try { S.list = await sdk.listProjects(); S.error = ''; } catch (e) { S.error = why(e); S.list = S.list || []; } render(); return S.list; };

  // ---- projects
  C.saveAs = async (name) => { const world = clone(store.doc), title = String(name || world.meta?.name || 'A world').trim().slice(0, 80); S.busy = 'save'; render();
    try { const p = await sdk.createProject({ name: title, world }); unbind(); S.project = { id: p.id, name: p.name, version: p.version ?? 1 }; synced = world; watch(); set('saved'); toast?.('Saved to the cloud. It is kept there as you work.', { kind: 'good', icon: 'cloud', id: 'cloud' }); C.projects(); return S.project; }
    catch (e) { S.error = e && e.code === 'world_too_large' ? 'This world is too large to keep there.' : why(e); return null; } finally { S.busy = ''; render(); } };
  C.open = async (id) => { S.busy = 'open:' + id; render();
    try { if (S.project && S.status !== 'apart') await C.flush(); const [p, w] = await Promise.all([sdk.getProject(id), sdk.getWorld(id)]), rep = repair(clone(w.world), cat); if (!rep.doc.order.length && !(w.world && w.world.entities)) throw new Error('That project holds nothing this studio can build.');
      unbind(); put(rep.doc); S.project = { id: p.id, name: p.name, version: w.version }; synced = clone(w.world); watch(); S.published = await sdk.publishStatus(id).catch(() => null); set(same(synced, store.doc) ? 'saved' : 'waiting'); if (S.status === 'waiting') C.flush(); C.onOpen?.(S.project, rep.problems); return S.project; }
    catch (e) { S.error = why(e); return null; } finally { S.busy = ''; render(); } };
  C.leave = () => { unbind(); set('off'); };
  C.remove = async (id) => { try { await sdk.deleteProject(id); if (S.project && S.project.id === id) { unbind(); set('off'); } S.error = ''; } catch (e) { S.error = why(e); } return C.projects(); };

  // ---- a game with an address
  C.publish = async (slug) => { if (!S.project) return null; const s = String(slug || '').trim().toLowerCase(); if (s && (!SLUG.test(s) || s.length < 3 || s.length > 63)) { S.error = 'An address is 3 to 63 of: small letters, digits, and single hyphens between them.'; render(); return null; } if (reserved.includes(s)) { S.error = 'That address is taken.'; render(); return null; }
    S.busy = 'publish'; render();
    try { await placeTrack(); await C.flush(); if (S.status !== 'saved') throw Object.assign(new Error(S.error || 'It could not be saved first.'), { code: 'not_saved', status: 409 }); const g = store.doc.settings?.game || {}, r = await sdk.publish(S.project.id, { ...(s && !S.published ? { slug: s } : {}), title: (g.title || store.doc.meta?.name || S.project.name).slice(0, 120) }); S.published = r; S.error = ''; toast?.('Published.', { kind: 'good', icon: 'share', id: 'cloud', ...(globalThis.navigator?.clipboard ? { action: { label: 'Copy its address', run: () => navigator.clipboard.writeText(C.linkTo(r.slug)).then(() => toast('The address is copied.', { kind: 'good', icon: 'copy', id: 'cloud' }), () => {}) } } : {}) }); return r; }
    catch (e) { S.error = e && e.code === 'slug_taken' ? 'That address is taken.' : why(e); return null; } finally { S.busy = ''; render(); } };
  C.unpublish = async () => { if (!S.project) return; try { await sdk.unpublish(S.project.id); S.published = null; S.error = ''; } catch (e) { S.error = why(e); } render(); };
  C.linkTo = (slug) => (link ? link(slug) : `${base}/play/${slug}`);
  // ---- Pulse Studio, asked through the server (studio/pulse.js draws it; cloud/src/routes/pulse.ts does the asking)
  C.pulse = { plan: async (args) => (await sdk.pulsePlan(args)).data, search: async (q, opts) => (await sdk.pulseSearch(q, opts)).data };
  // ---- asking the model through the server (studio/cloudchat.js runs the talk; the server holds the key and counts the tokens against the account's day)
  C.chat = async (body, signal) => { if (!S.signedIn) throw Object.assign(new Error('Sign in under World, Cloud, to use chat here.'), { code: 'no_project', status: 401 }); if (!S.project) throw Object.assign(new Error('Save this world to the cloud first (World, Cloud): chat here is counted against the project.'), { code: 'no_project', status: 409 });
    return (await sdk.request(`/api/projects/${S.project.id}/chat`, { json: { ...body, stream: false }, signal })).json(); };
  // a published game, for whoever has its address: no account is needed. -> { title, doc, problems } (throws when there is none)
  C.game = (slug) => openGame(base, slug, { repair, cat, fetch: fetchWith });

  // ---- the author's own music: kept with the project, so that it plays on another device and in the published game
  const audioOf = async () => (S.project ? await sdk.listAssets(S.project.id, { kind: 'audio' }).catch(() => []) : []);
  C.track = async (name) => { try { const a = (await audioOf()).find((x) => x.name === name); if (!a) return null; const r = await sdk.fetchAsset(S.project.id, a.id); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } };
  const KINDS = { 'audio/wav': 'audio/wav', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mpeg', 'audio/ogg': 'audio/ogg', 'audio/flac': 'audio/flac', 'audio/x-flac': 'audio/flac', 'audio/mp4': 'audio/mp4', 'audio/x-m4a': 'audio/mp4', 'audio/aac': 'audio/mp4' };
  C.putTrack = async (file, name) => { if (!S.project) return null; const type = KINDS[String(file.type || '').toLowerCase().split(';')[0]]; if (!type) { S.error = 'That kind of audio file cannot be kept on the server: wav, mp3, ogg, flac and m4a can.'; render(); return null; }
    try { const have = (await audioOf()).find((x) => x.name === name); if (have) return have; return await sdk.importAudio(S.project.id, file, { name, contentType: type }); } catch (e) { S.error = e && e.code === 'storage_quota_exceeded' ? 'There is no room left on the server for that track.' : why(e); render(); return null; } };
  // before a game is published, its own track is put with the project (from this browser, if it is only here) and the world is told where it is
  const placeTrack = async () => { const snd = store.doc.settings?.sound; if (!snd) return; let id = '';
    if (snd.track) { let a = (await audioOf()).find((x) => x.name === snd.track); if (!a && tracks) { const data = await tracks.get(snd.track), row = data ? (await tracks.list()).find((t) => t.name === snd.track) : null; if (data) a = await C.putTrack(new Blob([data], { type: row?.type || 'audio/mpeg' }), snd.track); } id = a ? a.id : ''; }
    if ((snd.trackAsset || '') !== id) store.apply([{ op: 'set', id: 'world', path: 'settings.sound.trackAsset', value: id }], { label: 'Note where the track is kept' }); };

  // ---- what the World menu shows
  const when = (t) => { const d = new Date(typeof t === 'number' ? t : Date.parse(t)); return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''; };
  const SAY = { off: 'This world is kept in this browser only.', saved: 'Saved.', waiting: 'Changes not saved yet.', saving: 'Saving.', error: 'Not saved', apart: 'Not being saved' };
  // The section is built again only when what it is made of changes (who is signed in, which project, the list). When only its
  // words change (saved, saving, an error) they are changed where they stand: a button that was replaced while a finger was
  // on it would never hear the press.
  let shape = '';
  const nowText = () => (S.project ? `\u201c${S.project.name}\u201d is kept on the server. ${SAY[S.status] || ''}${S.status === 'error' || S.status === 'apart' ? ': ' + S.error : ''}` : ''), errText = () => (S.error && !(S.signedIn && S.project && (S.status === 'error' || S.status === 'apart')) ? S.error : '');
  const words = () => { const now = box.querySelector('#cNow'); if (now) now.textContent = nowText(); const want = errText(); let err = box.querySelector('#cError'); if (want && !err) box.append(el('p', { class: 'hint cloud-error', id: 'cError', role: 'alert', text: want })); else if (err && want) err.textContent = want; else if (err) err.remove(); };
  function render() {
    if (!box) return;
    const sig = JSON.stringify([S.signedIn, S.account?.name, S.auth, S.project?.id, S.project?.name, S.status === 'apart', S.published?.slug, S.published?.version, S.busy, S.list ? S.list.map((p) => [p.id, p.name, p.updatedAt ?? p.updated_at]) : null]);
    if (sig === shape && box.childElementCount) { words(); return; } shape = sig; const kids = [];
    if (!S.signedIn) {
      const name = el('input', { class: 'input', id: 'cName', maxlength: '40', placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'nickname', value: read()?.name || '' });
      const go = () => C.signIn(name.value); name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
      kids.push(el('p', { class: 'hint', text: S.auth && !S.auth.includes('dev') ? 'This server has no way to sign in yet.' : 'Sign in to keep worlds on the server, open them on another device, and give a game an address. This server asks for a name and nothing else: it is a development server.' }),
        el('div', { class: 'cluster' }, name, el('button', { class: 'tb', id: 'cIn', type: 'button', text: S.busy === 'in' ? 'Signing in' : 'Sign in', disabled: S.busy === 'in' || (S.auth && !S.auth.includes('dev')), onclick: go })));
    } else {
      kids.push(el('div', { class: 'cluster' }, el('span', { class: 'hint', id: 'cWho', text: `Signed in as ${S.account?.name || 'you'}.` }), el('button', { class: 'tb btn--quiet', id: 'cOut', type: 'button', text: 'Sign out', onclick: () => C.signOut() })));
      if (S.project) {
        kids.push(el('p', { id: 'cNow', class: 'hint', text: nowText() }));
        const pub = S.published, slug = el('input', { class: 'input', id: 'cSlug', maxlength: '63', placeholder: 'an-address-for-it', 'aria-label': 'Address of the published game', spellcheck: 'false', autocapitalize: 'none', value: pub ? pub.slug : '', disabled: !!pub });
        kids.push(el('div', { class: 'cluster' }, slug, el('button', { class: 'tb', id: 'cPublish', type: 'button', text: S.busy === 'publish' ? 'Publishing' : pub ? 'Publish again' : 'Publish', disabled: S.busy === 'publish' || S.status === 'apart', onclick: () => C.publish(slug.value) }),
          pub ? el('button', { class: 'tb btn--quiet', id: 'cUnpublish', type: 'button', text: 'Take it down', onclick: () => C.unpublish() }) : null, el('button', { class: 'tb btn--quiet', id: 'cLeave', type: 'button', text: 'Stop saving here', title: 'The project stays on the server; this copy goes back to being kept in this browser only', onclick: () => C.leave() })));
        if (pub) { const url = C.linkTo(pub.slug); kids.push(el('p', { class: 'hint', id: 'cLink' }, 'Anyone can play it at ', el('a', { href: url, target: '_blank', rel: 'noopener', text: url }), `. That is the game as it was when you last published (version ${pub.version}); publishing again, or taking it down, can take a minute to show there.`)); }
        else kids.push(el('p', { class: 'hint', text: 'Publishing gives the game an address that anyone can open. Leave the box empty to be given one.' }));
      } else kids.push(el('div', { class: 'cluster' }, el('button', { class: 'tb', id: 'cSave', type: 'button', text: S.busy === 'save' ? 'Saving' : 'Save this world to the cloud', disabled: S.busy === 'save', onclick: () => C.saveAs(store.doc.meta?.name) })));
      if (S.list && S.list.length) kids.push(el('ul', { class: 'cloud-list', id: 'cList', 'aria-label': 'Your projects' }, ...S.list.map((p) => el('li', { 'data-id': p.id, class: S.project && S.project.id === p.id ? 'is-open' : null }, el('span', { class: 'cloud-name', text: p.name }), el('small', { text: when(p.updatedAt ?? p.updated_at) }),
        el('button', { class: 'tb btn--quiet', type: 'button', 'data-do': 'open', text: S.busy === 'open:' + p.id ? 'Opening' : S.project && S.project.id === p.id ? 'Open here' : 'Open', disabled: (S.project && S.project.id === p.id) || S.busy.startsWith('open:'), onclick: () => C.open(p.id) }),
        el('button', { class: 'tb btn--quiet', type: 'button', 'data-do': 'delete', text: 'Delete', onclick: (ev) => { const b = ev.currentTarget; if (b.dataset.sure) C.remove(p.id); else { b.dataset.sure = '1'; b.textContent = 'Delete for good?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 4000); } } })))));
      else if (S.list) kids.push(el('p', { class: 'hint', text: 'No projects on the server yet.' }));
    }
    if (errText()) kids.push(el('p', { class: 'hint cloud-error', id: 'cError', role: 'alert', text: errText() }));
    const had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : null, typed = Object.fromEntries([...box.querySelectorAll('input[id]')].filter((i) => !i.disabled).map((i) => [i.id, i.value]));
    box.replaceChildren(...kids); for (const [id, v] of Object.entries(typed)) { const i = document.getElementById(id); if (i && !i.disabled && box.contains(i)) i.value = v; } if (had) document.getElementById(had)?.focus();      // (what was typed, and where the cursor was, survive the section being drawn again)
  }
  C.render = render;

  // ---- at the start: the session this browser kept, and the project it was working on
  C.ready = (async () => {
    try { S.auth = (await sdk.health()).auth || []; } catch { S.auth = null; S.error = 'The server could not be reached.'; }
    const kept = read();
    if (kept && kept.token) { sdk.setToken(kept.token); try { S.account = (await sdk.me()).account; S.signedIn = true; S.error = ''; } catch (e) { sdk.setToken(null); if (!(e && e.status === 401)) S.error = why(e); } }
    if (S.signedIn && kept.project) {        // was it changed elsewhere since this browser last sent it? If not, what differs here is ours to send.
      try { const id = kept.project.id, [p, w] = await Promise.all([sdk.getProject(id), sdk.getWorld(id)]);
        if (w.version === kept.project.version || !kept.project.dirty) { S.project = { id, name: p.name, version: w.version }; synced = clone(w.world); S.published = await sdk.publishStatus(id).catch(() => null);
          if (w.version !== kept.project.version) { const rep = repair(clone(w.world), cat); put(rep.doc); toast?.('Brought in changes made elsewhere.', { icon: 'cloud', id: 'cloud', ms: 3200 }); }
          watch(); S.status = same(synced, store.doc) ? 'saved' : 'waiting'; if (S.status === 'waiting') timer = setTimeout(() => C.flush(), 50); }
        else { S.error = `\u201c${p.name}\u201d was changed somewhere else since it was last saved from this browser, and this browser has changes of its own. Yours are open here and are not being saved; the other is below.`; }
      } catch (e) { if (!(e && e.status === 404)) S.error = why(e); }
    }
    if (S.signedIn) await C.projects(); write(); render(); C.onStatus?.(C.state()); return C.state();
  })();
  render();
  return C;
}
