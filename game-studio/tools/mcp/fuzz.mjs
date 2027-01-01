// Unkind callers, by the thousand: malformed messages and arguments put to the server's core in one process. Whatever is sent,
// the answer must be a sentence or a protocol error of the caller's own making, never an internal error; a tool's answer must be
// what its outputSchema says; and nothing outside the world aimed at may change, least of all what every object in the process
// shares. The same seed sends the same calls. Tools are called as the core calls them (arguments held against the schema first)
// but past the limit on how often, which would otherwise turn nearly all of this away; the plays, the build and the cloud are
// left out, because they are slow. tests/mcp.test.mjs runs this too.
//   node tools/mcp/fuzz.mjs [seed ...]        about eight thousand calls a seed, under a second each
import fs from 'node:fs'; import path from 'node:path';
import { createServer, KEY } from './core.mjs';
import { problems as misfits } from './schema.mjs';
import { Trouble } from './worlds.mjs';

const J = (s) => JSON.parse(s);      // (an object with a key of its own called "__proto__" can only be made this way)
const NASTY = [null, true, false, 0, -1, 1e308, -1e308, 1e-320, 0.5, 2 ** 53, '', ' ', 'x', 'e1', 'world', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'prototype', '../x', '..', 'a/b', '\u0000', '\u00e9'.repeat(50), 'x'.repeat(5000), '\ud83d\udca5', '{}', '[]', 'null', '-0', '1e999',
  [], [[]], [null], [1, 2, 3], ['a', 'b'], {}, { a: 1 }, J('{"__proto__": {"x": 1}}'), J('{"constructor": {"prototype": {"x": 1}}}'), J('{"toString": 1}'), J('{"valueOf": 1, "toString": 2}'), { length: 5 }, { op: 'add' }, { kind: 'shape:box' }, { pos: [0, 0, 0] },
  [{ op: 'add', entity: { kind: 'shape:box' } }], [{ op: 'set', id: 'world', path: 'settings.game.goal', value: 'quest' }], [{ op: 'remove', id: 'e1' }], 'shape:box', 'asset:cone', 'figure:wayfarer', 'item:coin', 'lock', 'meadow', 'timer', 'quester', 'none'];
const KINDS = ['shape:box', 'asset:cone', 'item:coin', 'item:pad', 'figure:wayfarer', 'figure:villager', 'nope:zip', 'model:m1', 'figure:c1', 'toString', 7, null];
const PATHS = ['pos', 'rot', 'scale', 'name', 'body', 'hidden', 'locked', 'p.size', 'p', 'c', 'c.trigger', 'c.trigger.action', 'c.timer', 'c.player', 'c.talk.says', 'kind', 'id', 'meta.name', 'meta.notes', 'settings', 'settings.game', 'settings.game.goal', 'settings.game.quest', 'settings.camera.mode', 'settings.ground', 'settings.gravity',
  'models.m1', 'characters.c1', 'entities', 'order', '__proto__', 'constructor.prototype', 'c.__proto__.x', 'p.constructor', '', '.', 'a..b'];
const METHODS = ['server/discover', 'tools/list', 'tools/call', 'resources/list', 'resources/templates/list', 'resources/read', 'prompts/list', 'prompts/get', 'completion/complete', 'subscriptions/listen', 'initialize', 'ping', 'logging/setLevel', 'resources/subscribe', 'resources/unsubscribe', 'notifications/cancelled', 'notifications/initialized', 'nope/zip', '', 5, null];
const PARAMS = ['name', 'uri', 'arguments', 'cursor', 'ref', 'argument', 'notifications', 'level', 'protocolVersion', 'capabilities', 'clientInfo', 'requestId', 'inputResponses', 'requestState'];
const sharedNow = () => [Object.prototype, Array.prototype, Function.prototype].map((o) => Object.getOwnPropertyNames(o).sort().join()).join('|');

// -> { calls, wrong: [what went wrong, with the call that did it], shared: true when what all objects share is as it was, tally }
export async function fuzz({ root, workspace, seed = 1 }) {
  const logs = [], S = createServer({ root, workspace, env: {}, log: (l) => logs.push(l) }), conn = S.connect({ transport: 'stdio' }), ctx = () => ({ conn, send: () => true });
  const META = { [KEY.version]: '2026-07-28', [KEY.caps]: {} }, byName = new Map(S.tools.map((t) => [t.name, t])), X = { signal: new AbortController().signal, log() {}, progress() {}, ask: async () => null };
  const before = sharedNow(), wrong = new Map(), tally = {}; let s = seed >>> 0 || 1, calls = 0;
  const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
  const note = (group, how) => { tally[group] = tally[group] || {}; tally[group][how] = (tally[group][how] || 0) + 1; }, bad = (what, sent) => { if (!wrong.has(what)) wrong.set(what, JSON.stringify(sent).slice(0, 300)); };
  async function put(msg, group) {      // a message, through the core as a transport would put it
    calls++; let a; try { a = await S.handle(msg, ctx()); } catch (err) { bad(`${group}: the core threw ${String(err && err.stack).split('\n').slice(0, 3).join(' | ')}`, msg); note(group, 'THREW'); return null; }
    if (a && a.error && a.error.code === -32603) bad(`${group}: ${a.error.message.slice(0, 120)}`, msg);
    const modern = !!msg && typeof msg === 'object' && !!msg.params && typeof msg.params === 'object' && !!msg.params._meta && typeof msg.params._meta === 'object' && msg.params._meta[KEY.version] === '2026-07-28';
    if (modern && a && a.error && a.error.code <= -32000 && a.error.code >= -32019) bad(`${group}: a 2026-07-28 request was answered with ${a.error.code}, which that revision does not use`, msg);
    if (modern && a && a.result && a.result.resultType !== 'complete' && a.result.resultType !== 'input_required') bad(`${group}: a 2026-07-28 result with no resultType`, msg);
    note(group, !a ? 'no answer' : a.error ? `error ${a.error.code}` : a.result && a.result.isError ? 'said no' : 'ok'); return a;
  }
  async function call(name, args) {      // a tool, as the core calls it
    calls++; const t = byName.get(name), group = /^arcadia_(model|character)/.test(name) ? 'models and characters' : name === 'arcadia_apply' ? 'apply' : 'other tools';
    if (misfits(t.inputSchema, args).length) { note(group, 'not as its schema says'); return null; }
    try { const out = await t.run(args, X), off = [...misfits(t.outputSchema, out), ...Object.keys(out).filter((k) => !Object.hasOwn(t.outputSchema.properties, k)).map((k) => `"${k}" is not named`)]; JSON.stringify(out);
      if (off.length) bad(`${name}: its answer is not what its outputSchema says: ${off.join('; ').slice(0, 160)}`, args); note(group, 'ok'); return out; }
    catch (err) { if (err instanceof Trouble) { note(group, 'said no'); return null; } bad(`${name}: threw ${String(err && err.stack).split('\n').slice(0, 3).join(' | ').slice(0, 300)}`, args); note(group, 'THREW'); return null; }
  }
  const worlds = [(await call('arcadia_new_world', { template: 'lock' })).world, (await call('arcadia_new_world', { empty: true })).world, (await call('arcadia_new_world', { template: 'hamlet' })).world];

  // 1. every quick tool, each argument set to something unkind
  for (const t of S.tools.filter((t) => !t.long)) { const props = Object.keys(t.inputSchema.properties || {});
    for (let i = 0; i < 160; i++) { const args = {}; for (const k of props) { const r = rnd(); if (r < 0.2) continue; args[k] = k === 'world' && r < 0.75 ? pick(worlds) : pick(NASTY); }
      if (t.name === 'arcadia_close_world' && worlds.includes(args.world)) continue; if (rnd() < 0.05) args[pick(['extra', 'constructor', 'toString'])] = pick(NASTY); await call(t.name, args); } }
  // 2. commands built from parts, with undo and redo between them
  for (let i = 0; i < 700; i++) { const ops = [];
    for (let n = 0; n < 1 + Math.floor(rnd() * 3); n++) { const r = rnd();
      if (r < 0.4) ops.push({ op: 'add', entity: { kind: pick(KINDS), ...(rnd() < 0.6 ? { pos: pick([[0, 0, 0], [1e9, 0, 0], ['a'], 5, null, [0, 0]]) } : {}), ...(rnd() < 0.4 ? { p: pick(NASTY) } : {}), ...(rnd() < 0.4 ? { c: pick([{ trigger: {} }, { timer: { after: 'x' } }, { player: {} }, { talk: { says: 5, persona: [] } }, { nope: {} }, 5, null, { trigger: pick(NASTY) }]) } : {}), ...(rnd() < 0.3 ? { name: pick(NASTY) } : {}), ...(rnd() < 0.2 ? { id: pick(NASTY) } : {}) } });
      else if (r < 0.85) ops.push({ op: 'set', id: pick(['world', 'e1', 'e2', 'e3', 'e99', 5, null, '__proto__', 'constructor']), path: pick(PATHS), value: pick(NASTY) });
      else if (r < 0.95) ops.push({ op: 'remove', id: pick(['e1', 'e2', 'e3', 'world', 'zz', '__proto__', 'constructor']) }); else ops.push({ op: 'order', id: pick(['e1', 'e2', 'zz', 'toString']), index: pick(NASTY) }); }
    await call('arcadia_apply', { world: pick(worlds), ops }); if (rnd() < 0.15) await call(pick(['arcadia_undo', 'arcadia_redo']), { world: pick(worlds), steps: 1 + Math.floor(rnd() * 3) });
    if (rnd() < 0.1) for (const n of ['arcadia_look', 'arcadia_check', 'arcadia_how_to_play', 'arcadia_export_world']) await call(n, { world: pick(worlds) }); }
  // 3. models and characters that are not what they should be
  for (let i = 0; i < 250; i++) {
    await call('arcadia_model_put', { world: pick(worlds), id: pick(['m1', 'm2', 'crate', 'constructor']), model: pick([{}, { shapes: [] }, { shapes: [{ kind: 'box' }] }, { shapes: [{ kind: pick(['box', 'ball', 'cyl', 'nope', 'toString', 5]), p: pick(NASTY), mods: pick(NASTY) }] }, { schema: 'arcadia.model/1', name: pick(NASTY), settings: pick(NASTY), shapes: pick(NASTY) }, { shapes: [{ kind: 'group', children: pick(NASTY) }] }]) });
    await call('arcadia_character_put', { world: pick(worlds), id: pick(['c1', 'c2', 'wayfarer', 'constructor']), character: pick([{}, { name: pick(NASTY) }, { build: pick(NASTY), face: pick(NASTY), hair: pick(NASTY) }, { outfit: pick(NASTY), colors: pick(NASTY), extras: pick(NASTY), abilities: pick(NASTY) }]) });
    if (rnd() < 0.3) { for (const [n, id] of [['arcadia_model_get', pick(['m1', 'm2'])], ['arcadia_model_summary', pick(['m1', 'm2'])], ['arcadia_character_get', pick(['c1', 'c2'])], ['arcadia_character_summary', 'c1']]) await call(n, { world: pick(worlds), id }); await call('arcadia_kind', { world: pick(worlds), kind: pick(['model:m1', 'figure:c1']) }); await call('arcadia_apply', { world: pick(worlds), ops: [{ op: 'add', entity: { kind: pick(['model:m1', 'figure:c1']) } }] }); }
    if (rnd() < 0.1) { await call('arcadia_model_remove', { world: pick(worlds), id: pick(['m1', 'm2']) }); await call('arcadia_character_remove', { world: pick(worlds), id: pick(['c1', 'c2']) }); } }
  // 4. the protocol itself: envelopes, methods and parameters that are not what they should be (one of them may shake hands; what follows is then served the older way too)
  const URIS = ['arcadia://guide', `arcadia://world/${worlds[0]}`, `arcadia://world/${worlds[0]}/look`, 'arcadia://kind/asset%3Acone', 'arcadia://kind/%', 'arcadia://template/lock', 'arcadia://docs/../x', 'file:///etc/passwd', 'arcadia://world/__proto__', 'arcadia://kind/constructor'], NAMES = ['arcadia_look', 'arcadia_worlds', 'make_a_game', 'review_a_world', 'add_a_rule', 'explain_the_world_file', 'arcadia_new_world', 'arcadia_goals'];
  const param = (k) => (k === 'uri' && rnd() < 0.5 ? pick(URIS) : k === 'name' && rnd() < 0.5 ? pick(NAMES) : k === 'notifications' && rnd() < 0.6 ? { resourcesListChanged: true, resourceSubscriptions: [pick([`arcadia://world/${worlds[0]}`, 'x', 5])] }
    : k === 'ref' && rnd() < 0.6 ? pick([{ type: 'ref/prompt', name: 'make_a_game' }, { type: 'ref/resource', uri: 'arcadia://kind/{kind}' }, { type: 'ref/prompt', name: '__proto__' }]) : k === 'argument' && rnd() < 0.6 ? { name: pick(['template', 'kind', 'id', '__proto__', 'constructor']), value: pick(['', 'a', 'co']) } : pick(NASTY));
  for (let i = 0; i < 2100; i++) { const older = i >= 1500, m = { jsonrpc: pick(['2.0', '2.0', '2.0', '1.0', 2, undefined]), method: pick(older ? METHODS.filter((x) => x !== 'subscriptions/listen') : METHODS) };
    if (i === 1500) await put({ jsonrpc: '2.0', id: 'hello', method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'fuzz', version: '0' } } }, 'by handshake');
    if (rnd() < 0.9) { m.id = pick([1, 'a', 0, -1, 1.5, '', null, {}, [], true, 'x'.repeat(100)]); if (m.id === 'a' || m.id === 1) m.id = `f${i}`; }
    const p = {}; if (!older && rnd() < 0.8) p._meta = pick([META, META, META, {}, { [KEY.version]: pick(['2026-07-28', '2025-11-25', '1999-01-01', 5, null]) }, { [KEY.version]: '2026-07-28', [KEY.caps]: pick(NASTY) }, { ...META, [KEY.level]: pick(['debug', 'nope', 5]) }, { ...META, [KEY.client]: pick(NASTY) }, { ...META, progressToken: pick(NASTY) }, pick(NASTY)]);
    for (const k of PARAMS) if (rnd() < 0.25) p[k] = param(k);
    const msg = rnd() < 0.93 ? { ...m, ...(rnd() < 0.9 ? { params: rnd() < 0.95 ? p : pick(NASTY) } : {}) } : pick([null, 5, 'x', [], [m], [m, m], { result: 1, id: 'arcadia-1' }, { error: J('{"message": {"toString": 1}}'), id: 5 }]);
    const answer = put(msg, older ? 'by handshake' : 'protocol'); await new Promise((r) => setImmediate(r)); for (const f of [...conn.inflight.values()]) f.abort(); await answer; }      // (a subscription that was opened is closed again, as its caller would)
  for (const w of worlds) for (const n of ['arcadia_look', 'arcadia_check', 'arcadia_export_world', 'arcadia_how_to_play']) if (!(await call(n, { world: w }))) bad(`${n}: a world that was open at the start can no longer be read`, { world: w });
  for (const l of logs.filter((l) => / failed: /.test(l))) bad(`the server logged: ${l.split('\n').slice(0, 3).join(' | ').slice(0, 300)}`, null);
  if (conn.inflight.size || conn.listens.size) bad(`left behind: ${conn.inflight.size} requests in flight and ${conn.listens.size} subscriptions`, null);
  S.disconnect(conn);
  return { calls, wrong: [...wrong].map(([what, sent]) => `${what}\n      sent: ${sent}`), shared: sharedNow() === before, tally };
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {      // (run by itself, not brought in by the test)
 
  const root = path.resolve(import.meta.dirname, '../..'), workspace = path.join(root, 'dist', `mcp-fuzz-${process.pid}`), seeds = process.argv.slice(2).map(Number).filter(Number.isFinite); let failed = 0, total = 0;
  try { for (const seed of seeds.length ? seeds : [1, 2, 3]) { const r = await fuzz({ root, workspace, seed }); total += r.calls; if (r.wrong.length || !r.shared) failed++;
    console.log(`seed ${seed}: ${r.calls} calls, ${r.wrong.length} answered wrongly${r.shared ? '' : ', AND WHAT ALL OBJECTS SHARE WAS CHANGED'}`); for (const w of r.wrong.slice(0, 12)) console.log('  -', w); } }
  finally { fs.rmSync(workspace, { recursive: true, force: true }); }
  console.log(failed ? `${failed} seeds found something wrong` : `${total} unkind calls, each answered as it should be`); process.exit(failed ? 1 : 0);
}
