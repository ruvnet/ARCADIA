// The studio's side of the cloud, against a stand-in for the server that keeps to the server's rules (versions, conflicts,
// patches that must fit): a world is saved as it changes, two devices do not write over each other, and nothing is forced.
//   node tests/cloud.test.mjs          (the real server is met in the browser test, viewer/cloud_test.mjs)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, createStore, repair } from '../engine/world.js';
import { apply } from '../engine/jsonpatch.js';
import { createCloud, SLUG } from '../studio/cloud.js';
import { serverFor } from '../studio/server.js';
import { TEMPLATES } from '../games/index.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);

test('a link cannot point the studio at a stranger\'s server', () => {
  const at = (href) => { const u = new URL(href); return { hostname: u.hostname, origin: u.origin, href }; };
  const live = at('https://arcadia.example/studio.html'), dev = at('http://127.0.0.1:8123/studio.html'), mine = 'https://api.arcadia.example';
  // on a developer's own machine the link is believed (this is how every test here runs)
  assert.deepEqual(serverFor('http://127.0.0.1:8787/', null, dev), { base: 'http://127.0.0.1:8787', fromLink: true });
  assert.deepEqual(serverFor('http://127.0.0.1:8787', null, at('http://localhost:5173/')), { base: 'http://127.0.0.1:8787', fromLink: true });
  assert.deepEqual(serverFor('https://staging.example', null, at('http://studio.localhost:8080/')), { base: 'https://staging.example', fromLink: true });
  // on a hosted page it is not: the page's own setting stands, or nothing
  assert.deepEqual(serverFor('https://evil.example', mine, live), { base: mine, fromLink: false });
  assert.deepEqual(serverFor('https://evil.example', null, live), { base: '', fromLink: false });
  assert.deepEqual(serverFor('//evil.example', mine, live), { base: mine, fromLink: false });
  assert.deepEqual(serverFor('https://arcadia.example.evil.example', mine, live), { base: mine, fromLink: false });
  assert.deepEqual(serverFor('https://arcadia.example@evil.example', mine, live), { base: mine, fromLink: false });
  assert.deepEqual(serverFor('javascript:alert(1)', mine, live), { base: mine, fromLink: false });
  // unless the link names the page's own origin
  assert.deepEqual(serverFor('https://arcadia.example/', mine, live), { base: 'https://arcadia.example', fromLink: true });
  assert.deepEqual(serverFor('/backend/', null, live), { base: '/backend', fromLink: true });
  // a name that only looks local is not local
  assert.deepEqual(serverFor('https://evil.example', null, at('https://localhost.evil.example/')), { base: '', fromLink: false });
  assert.deepEqual(serverFor('https://evil.example', null, at('https://127.0.0.1.evil.example/')), { base: '', fromLink: false });
  // nothing asked: the page's own setting, tidied; rubbish there is nothing
  assert.deepEqual(serverFor(null, mine + '//', live), { base: mine, fromLink: false });
  assert.deepEqual(serverFor(null, null, live), { base: '', fromLink: false });
  assert.deepEqual(serverFor('', 'data:text/html,x', live), { base: '', fromLink: false });
});
const copy = (v) => JSON.parse(JSON.stringify(v)), BASE = 'http://cloud.test';

// ---- a stand-in server: accounts by name, projects with a version, RFC 6902 patches against a base version
function server() {
  const V = { projects: new Map(), tokens: new Map(), published: new Map(), assets: new Map(), calls: [], n: 0, down: false, sent: [] };
  const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }), err = (status, code, message, more = {}) => json(status, { error: { code, message, ...more } });
  V.fetch = async (url, init = {}) => {
    const u = new URL(url), method = init.method || 'GET', path = u.pathname, body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null; V.calls.push(method + ' ' + path);
    if (V.down) throw new TypeError('fetch failed');
    if (path === '/api/health') return json(200, { ok: true, auth: ['dev'] });
    if (path === '/api/dev/login') { const token = 'tok-' + ++V.n; V.tokens.set(token, body.name); return json(200, { token, account: { id: 'acc-' + body.name, name: body.name } }); }
    let m; if ((m = /^\/play\/([^/]+)$/.exec(path))) { const g = V.published.get(m[1]); return g ? json(200, g) : err(404, 'not_published', 'No published game at this address'); }
    if ((m = /^\/play\/([^/]+)\/assets\/([^/]+)$/.exec(path))) { const g = V.published.get(m[1]), a = g && V.assets.get(m[2]); return a && a.project === g.project ? new Response(a.bytes, { status: 200, headers: { 'content-type': a.contentType } }) : err(404, 'asset_not_found', 'Asset not found'); }
    const who = V.tokens.get((init.headers?.authorization || '').replace('Bearer ', '')); if (!who) return err(401, 'unauthorized', 'Sign in');
    const mine = () => [...V.projects.values()].filter((p) => p.owner === who);
    if (path === '/api/me') return json(200, { account: { id: 'acc-' + who, name: who } });
    if (path === '/api/projects' && method === 'GET') return json(200, { projects: mine().map((p) => ({ id: p.id, name: p.name, version: p.version, updatedAt: p.at })) });
    if (path === '/api/projects' && method === 'POST') { const p = { id: 'p' + ++V.n, owner: who, name: body.name, version: 1, world: copy(body.world), at: Date.now(), slug: null }; V.projects.set(p.id, p); return json(201, { project: { id: p.id, name: p.name, version: 1 } }); }
    if ((m = /^\/api\/projects\/([^/]+)\/assets\/([^/]+)$/.exec(path))) { const p = V.projects.get(m[1]), a = V.assets.get(m[2]); return p && p.owner === who && a && a.project === p.id ? new Response(a.bytes, { status: 200, headers: { 'content-type': a.contentType } }) : err(404, 'asset_not_found', 'Asset not found'); }
    if ((m = /^\/api\/projects\/([^/]+)(\/[a-z]+)?$/.exec(path))) { const p = V.projects.get(m[1]); if (!p || p.owner !== who) return err(404, 'not_found', 'No such project'); const what = m[2] || '';
      if (what === '' && method === 'GET') return json(200, { project: { id: p.id, name: p.name, version: p.version } });
      if (what === '' && method === 'PATCH') { p.name = body.name ?? p.name; return json(200, { project: { id: p.id, name: p.name, version: p.version } }); }
      if (what === '' && method === 'DELETE') { V.projects.delete(p.id); if (p.slug) V.published.delete(p.slug); return json(204, null); }
      if (what === '/world') return json(200, { version: p.version, world: copy(p.world) });
      if (what === '/patch') { if (body.base !== p.version) return err(409, 'version_conflict', 'Someone else changed it', { version: p.version }); try { p.world = apply(p.world, body.patch); } catch (e) { return err(422, 'patch_failed', e.message, { index: e.index }); } p.version++; p.at = Date.now(); V.sent.push(body.patch); return json(200, { version: p.version }); }
      if (what === '/publish' && method === 'POST') { const slug = p.slug || body.slug || 'game-' + p.id; if (!p.slug && V.published.has(slug)) return err(409, 'slug_taken', 'That slug is already in use'); p.slug = slug; const g = { slug, title: body.title || p.name, version: p.version, world: copy(p.world), assets: `/play/${slug}/assets/`, project: p.id }; V.published.set(slug, g); return json(200, { slug, version: p.version, title: g.title, url: '/play/' + slug }); }
      if (what === '/publish' && method === 'GET') return json(200, { published: p.slug ? { slug: p.slug, version: V.published.get(p.slug).version, url: '/play/' + p.slug } : null });
      if (what === '/publish' && method === 'DELETE') { V.published.delete(p.slug); p.slug = null; return json(204, null); }
      if (what === '/audio' && method === 'POST') { const type = init.headers['content-type']; if (!['audio/wav', 'audio/mpeg', 'audio/ogg', 'audio/flac', 'audio/mp4'].includes(type)) return err(415, 'unsupported_type', 'That type of file is not accepted'); const a = { id: '00000000-0000-4000-8000-' + String(++V.n).padStart(12, '0'), project: p.id, kind: 'audio', name: u.searchParams.get('name'), contentType: type, bytes: new Uint8Array(await new Response(init.body).arrayBuffer()) }; V.assets.set(a.id, a); return json(201, { asset: { id: a.id, kind: a.kind, name: a.name, contentType: a.contentType, size: a.bytes.length } }); }
      if (what === '/assets') return json(200, { assets: [...V.assets.values()].filter((a) => a.project === p.id && (!u.searchParams.get('kind') || a.kind === u.searchParams.get('kind'))).map((a) => ({ id: a.id, kind: a.kind, name: a.name, contentType: a.contentType, size: a.bytes.length })) }); }
    return err(404, 'not_found', path);
  };
  return V;
}
// a device: its own store (the yard), its own browser storage, the same server
function device(V, template = 'yard', kept = new Map(), tracks = null) {
  const store = createStore(TEMPLATES.find((t) => t.id === template).make(cat), cat), said = [];
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const C = createCloud({ base: BASE, store, cat, repair, toast: (t) => said.push(t), box: null, storage, tracks, fetch: V.fetch, reserved: TEMPLATES.map((t) => t.id), link: (slug) => `https://studio.test/?game=${slug}` });
  return { C, store, said, kept, move: (i, pos) => store.apply([{ op: 'set', id: store.doc.order[i], path: 'pos', value: pos }]) };
}
const world = (V, id) => V.projects.get(id).world;

test('signed in by name, a world is saved as a project and kept up to date by sending only what changed', async () => {
  const V = server(), A = device(V); assert.equal((await A.C.ready).signedIn, false);
  assert.equal(await A.C.signIn('ada'), true); assert.equal(A.C.state().account.name, 'ada'); assert.equal(A.C.state().status, 'off');
  const p = await A.C.saveAs('My yard'); assert.ok(p && p.id && p.version === 1); assert.equal(A.C.state().status, 'saved'); assert.deepEqual(world(V, p.id), copy(A.store.doc));
  A.move(4, [7, 0, 7]); assert.equal(A.C.state().status, 'waiting'); assert.equal(await A.C.flush(), 'saved'); assert.equal(A.C.state().project.version, 2);
  assert.deepEqual(V.sent.at(-1), [{ op: 'replace', path: `/entities/${A.store.doc.order[4]}/pos`, value: [7, 0, 7] }], 'one small op, not the world'); assert.deepEqual(world(V, p.id), copy(A.store.doc));
  A.store.apply([{ op: 'add', entity: { kind: 'item:coin', pos: [1, 0, 1] } }]); A.store.apply([{ op: 'set', id: 'world', path: 'settings.hour', value: 20 }]); await A.C.flush(); assert.deepEqual(world(V, p.id), copy(A.store.doc)); assert.equal(A.C.state().project.version, 3, 'two changes close together go as one');
  A.store.undo(); await A.C.flush(); assert.deepEqual(world(V, p.id), copy(A.store.doc)); const n = V.sent.length; await A.C.flush(); assert.equal(V.sent.length, n, 'nothing changed, nothing sent');
  A.store.apply([{ op: 'set', id: 'world', path: 'meta.name', value: 'Yard two' }]).length; await A.C.flush(); assert.equal(V.projects.get(p.id).name, 'Yard two', 'the project is renamed with the world');
});

test('what this browser kept signs it in again and carries on with the same project', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard'); A.move(2, [1, 0, 1]); await A.C.flush();
  const kept = JSON.parse(A.kept.get('arcadia.cloud')); assert.equal(kept.base, BASE); assert.ok(kept.token && kept.project.id === p.id && kept.project.version === 2 && kept.project.dirty === false);
  // the same browser, opened again: the world it kept is the project as last sent
  const B = device(V, 'yard', A.kept); B.store.replace(copy(A.store.doc)); const s = await B.C.ready; assert.equal(s.signedIn, true); assert.equal(s.project.id, p.id); assert.equal(s.status, 'saved');
  // opened again with changes that were never sent (the page was closed too soon): they are sent now
  A.move(3, [5, 0, 5]); A.kept.set('arcadia.cloud', JSON.stringify({ ...kept, project: { ...kept.project, dirty: true } })); const D = device(V, 'yard', A.kept); D.store.replace(copy(A.store.doc)); assert.equal((await D.C.ready).status, 'waiting'); await D.C.flush(); assert.deepEqual(world(V, p.id), copy(A.store.doc));
  // a session the server no longer knows: signed out, and nothing lost here
  V.tokens.clear(); const X = device(V, 'yard', A.kept); const sx = await X.C.ready; assert.equal(sx.signedIn, false); assert.equal(sx.project, null);
});

test('two devices on one project: edits to different things are both kept, and each sees the other\u2019s', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard');
  const B = device(V, 'dash'); await B.C.ready; await B.C.signIn('ada'); const opened = await B.C.open(p.id); assert.equal(opened.version, 1); assert.deepEqual(copy(B.store.doc), copy(A.store.doc), 'the other device opens the same world');
  const [a, b] = [A.store.doc.order[3], A.store.doc.order[8]];
  B.store.apply([{ op: 'set', id: b, path: 'pos', value: [-6, 0, -6] }]); await B.C.flush();                    // B saves first
  A.store.apply([{ op: 'set', id: a, path: 'pos', value: [6, 0, 6] }]); assert.equal(await A.C.flush(), 'saved');   // A was a version behind
  const w = world(V, p.id); assert.deepEqual(w.entities[a].pos, [6, 0, 6]); assert.deepEqual(w.entities[b].pos, [-6, 0, -6]); assert.equal(V.projects.get(p.id).version, 3);
  assert.deepEqual(A.store.doc.entities[b].pos, [-6, 0, -6], 'and A has been brought B\u2019s change'); assert.ok(A.said.some((t) => /changes made elsewhere/.test(t))); assert.equal(A.C.state().project.version, 3);
  B.store.apply([{ op: 'set', id: 'world', path: 'settings.hour', value: 6 }]); await B.C.flush(); assert.deepEqual(B.store.doc.entities[a].pos, [6, 0, 6], 'and B, at its next save, A\u2019s'); assert.deepEqual(copy(world(V, p.id)), copy(B.store.doc));
});

test('an edit to something deleted elsewhere is not forced: saving stops, this copy stays, and it says so', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard'); const B = device(V); await B.C.ready; await B.C.signIn('ada'); await B.C.open(p.id);
  const id = A.store.doc.order[5]; B.store.apply([{ op: 'remove', id }]); await B.C.flush();
  A.store.apply([{ op: 'set', id, path: 'pos', value: [2, 0, 2] }]); assert.equal(await A.C.flush(), 'apart'); assert.match(A.C.state().error, /changed somewhere else/); assert.ok(A.store.doc.entities[id], 'A still has its own copy');
  assert.ok(!world(V, p.id).entities[id], 'and B\u2019s is what the server has'); const n = V.sent.length; A.move(1, [0, 0, 9]); await A.C.flush(); assert.equal(V.sent.length, n, 'nothing more is sent from A');
  assert.ok(await A.C.open(p.id)); assert.equal(A.C.state().status, 'saved'); assert.ok(!A.store.doc.entities[id], 'opening the project again takes the server\u2019s');
});

test('a different world started in the editor is not written over the project', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard'), before = copy(world(V, p.id));
  A.store.replace(TEMPLATES.find((t) => t.id === 'dash').make(cat)); assert.equal(A.C.state().project, null); assert.equal(A.C.state().status, 'off'); await A.C.flush(); assert.deepEqual(world(V, p.id), before); assert.ok(A.said.some((t) => /another world/.test(t)));
  const q = await A.C.saveAs('Dash'); assert.notEqual(q.id, p.id); assert.equal((await A.C.projects()).length, 2);
});

test('with the server unreachable nothing is lost: it says so, and sends when it is back', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard');
  V.down = true; A.move(2, [3, 0, 3]); assert.equal(await A.C.flush(), 'error'); assert.match(A.C.state().error, /could not be reached/); assert.notDeepEqual(world(V, p.id), copy(A.store.doc));
  V.down = false; A.move(6, [4, 0, 4]); assert.equal(await A.C.flush(), 'saved'); assert.deepEqual(world(V, p.id), copy(A.store.doc), 'both changes arrive');
});

test('publishing gives a game an address anyone can open; the address must be well formed and free', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); assert.equal(await A.C.publish('x'), null, 'nothing to publish before it is a project'); const p = await A.C.saveAs('Yard');
  for (const bad of ['ab', 'has space', 'a--b', '-a', 'a_b', 'x'.repeat(64)]) { assert.equal(await A.C.publish(bad), null, bad); assert.match(A.C.state().error, /3 to 63/); } assert.equal(V.published.size, 0);
  assert.equal(await A.C.publish('dash'), null); assert.match(A.C.state().error, /taken/, 'a template\u2019s name is not to be had');
  A.move(1, [8, 0, 8]); const r = await A.C.publish('my-yard'); assert.equal(r.slug, 'my-yard'); assert.equal(r.version, 2, 'what was not yet saved is saved first'); assert.equal(A.C.linkTo('my-yard'), 'https://studio.test/?game=my-yard'); assert.equal(A.C.state().published.slug, 'my-yard');
  // someone with no account opens it
  const visitor = device(V, 'dash'); await visitor.C.ready; const g = await visitor.C.game('my-yard'); assert.equal(g.title, 'The yard'); assert.deepEqual(g.problems, []); assert.deepEqual(copy(g.doc), copy(A.store.doc)); await assert.rejects(() => visitor.C.game('nothing-here'), /No published game/);
  // changed since, the published game stays as it was until published again
  A.move(1, [0, 0, 0]); await A.C.flush(); assert.deepEqual((await visitor.C.game('my-yard')).doc.entities[A.store.doc.order[1]].pos, [8, 0, 8]); const again = await A.C.publish(''); assert.equal(again.slug, 'my-yard'); assert.equal(again.version, 3);
  const B = device(V, 'dash'); await B.C.ready; await B.C.signIn('bea'); await B.C.saveAs('Dash'); assert.equal(await B.C.publish('my-yard'), null); assert.match(B.C.state().error, /taken/);
  await A.C.unpublish(); assert.equal(A.C.state().published, null); await assert.rejects(() => visitor.C.game('my-yard'));
  assert.ok(SLUG.test('a-b-3') && !SLUG.test('a--b') && !SLUG.test('A'));
});

test('a world\u2019s own track goes up with the game when it is published, and anyone who opens the game is served it', async () => {
  const tune = new Uint8Array(3000).map((_, i) => (i * 7) % 251), local = { get: async (n) => (n === 'My tune.wav' ? tune.buffer : null), list: async () => [{ name: 'My tune.wav', type: 'audio/x-wav' }] };
  const V = server(), A = device(V, 'yard', new Map(), local); await A.C.ready; await A.C.signIn('ada'); await A.C.saveAs('Yard');
  A.store.apply([{ op: 'set', id: 'world', path: 'settings.sound.track', value: 'My tune.wav' }]); assert.equal(A.store.doc.settings.sound.trackAsset, '');
  const r = await A.C.publish('tune-yard'); assert.ok(r); const id = A.store.doc.settings.sound.trackAsset; assert.match(id, /^[0-9a-f-]{36}$/); assert.equal(V.assets.get(id).contentType, 'audio/wav', 'sent as a kind the server keeps'); assert.equal(V.assets.size, 1);
  assert.deepEqual(new Uint8Array(await A.C.track('My tune.wav')), tune, 'the builder, on any device, gets it from the project');
  const visitor = device(V, 'dash'); await visitor.C.ready; const g = await visitor.C.game('tune-yard'); assert.deepEqual(new Uint8Array(await g.track('My tune.wav')), tune); assert.equal(await g.track('Another.wav'), null);
  await A.C.publish(''); assert.equal(V.assets.size, 1, 'published again, it is not sent again');
  A.store.apply([{ op: 'set', id: 'world', path: 'settings.sound.track', value: '' }]); await A.C.publish(''); assert.equal(A.store.doc.settings.sound.trackAsset, '', 'no track, nothing noted'); assert.equal(await (await visitor.C.game('tune-yard')).track('My tune.wav'), null);
  assert.equal(await A.C.putTrack(new Blob([tune], { type: 'audio/webm' }), 'x.webm'), null); assert.match(A.C.state().error, /wav, mp3, ogg, flac and m4a/);
});

test('one account does not see another\u2019s projects; a deleted project is gone and this copy stays', async () => {
  const V = server(), A = device(V); await A.C.ready; await A.C.signIn('ada'); const p = await A.C.saveAs('Yard'); const B = device(V); await B.C.ready; await B.C.signIn('bea');
  assert.deepEqual(await B.C.projects(), []); assert.equal(await B.C.open(p.id), null); assert.match(B.C.state().error, /No such project/);
  const things = A.store.doc.order.length; await A.C.remove(p.id); assert.equal(A.C.state().project, null); assert.equal(A.C.state().status, 'off'); assert.equal(A.store.doc.order.length, things); assert.deepEqual(await A.C.projects(), []);
  A.C.signOut(); assert.equal(A.C.state().signedIn, false); assert.equal(A.kept.has('arcadia.cloud'), false, 'signing out forgets the session');
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.stack || err).split('\n').slice(0, 7).join('\n    ')); } }
console.log(`${passed} of ${tests.length} cloud tests passed`); process.exit(passed === tests.length ? 0 : 1);
