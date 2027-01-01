// Arcadia's MCP server, met by a client that is not ours: the official TypeScript SDK's (@modelcontextprotocol/client, version 2).
// The server needs no package and the tests need none (tests/mcp.test.mjs speaks the protocol by hand), so this check is apart
// from them: it runs only where that SDK is already on the machine, and installs nothing.
//
//   node tools/mcp/sdk_check.mjs <a node_modules folder that holds @modelcontextprotocol/client>      (or ARCADIA_MCP_SDK)
//
// It connects four ways: stdio and HTTP, each the 2026-07-28 way (the client probes with server/discover) and the older way (the
// client's own default: initialize). The SDK checks every tool's answer against its outputSchema as it goes.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process'; import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '../..'), where = process.argv[2] || process.env.ARCADIA_MCP_SDK || '', lib = (f) => path.join(path.resolve(where), '@modelcontextprotocol/client/dist', f);
if (!where || !fs.existsSync(lib('index.mjs'))) { console.log('The official MCP client was not found. Give the node_modules folder that holds @modelcontextprotocol/client: node tools/mcp/sdk_check.mjs <folder>. Nothing was checked.'); process.exit(2); }
const { Client, StreamableHTTPClientTransport } = await import(pathToFileURL(lib('index.mjs')).href), { StdioClientTransport } = await import(pathToFileURL(lib('stdio.mjs')).href);
const sdk = JSON.parse(fs.readFileSync(path.join(path.resolve(where), '@modelcontextprotocol/client/package.json'), 'utf8')).version;

const TMP = path.join(ROOT, 'dist', `mcp-sdk-${process.pid}`), TOKEN = crypto.randomBytes(18).toString('hex'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));      // (the token is made up for this run and kept in memory only)
const until = async (fn, ms = 5000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) return false; await sleep(10); } return true; };
fs.mkdirSync(path.join(TMP, 'stdio'), { recursive: true }); fs.mkdirSync(path.join(TMP, 'http'), { recursive: true });
const hchild = spawn(process.execPath, [path.join(ROOT, 'tools/mcp/http.mjs'), '--port', '0', '--dir', path.join(TMP, 'http'), '--page', '9'], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, ARCADIA_MCP_TOKEN: TOKEN, ARCADIA_CLOUD: '', ARCADIA_CLOUD_TOKEN: '' } });
let herr = ''; hchild.stderr.setEncoding('utf8'); hchild.stderr.on('data', (d) => { herr += d; });
if (!(await until(() => /listening on http:\/\/127\.0\.0\.1:\d+\/mcp/.test(herr), 10000))) { console.log('The HTTP server did not start: ' + herr); process.exit(1); }
const BASE = /listening on (http:\/\/127\.0\.0\.1:\d+\/mcp)/.exec(herr)[1];

const overStdio = () => new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'tools/mcp/stdio.mjs'), '--dir', path.join(TMP, 'stdio')], env: { ...process.env, ARCADIA_CLOUD: '', ARCADIA_CLOUD_TOKEN: '' }, stderr: 'ignore' });
const overHttp = (token = TOKEN) => new StreamableHTTPClientTransport(new URL(BASE), { requestInit: { headers: { authorization: 'Bearer ' + token } } });
const every = async (fn, key) => { const out = []; let cursor; do { const r = await fn(cursor ? { cursor } : undefined); out.push(...r[key]); cursor = r.nextCursor; } while (cursor); return out; };      // (the SDK may walk the pages itself, or hand back a cursor: either way, all of them)

// One visit, the same whichever way the client came in: look round, run an errand, be told of a change, be asked a question.
async function visit(modern, transport) {
  const told = [], logs = [], listed = [];
  const client = new Client({ name: 'arcadia-sdk-check', version: '1.0.0' }, { capabilities: { elicitation: { form: {} } }, ...(modern ? { versionNegotiation: { mode: 'auto' } } : {}) });
  client.setRequestHandler('elicitation/create', async (req) => { assert.match(req.params.message, /start from/); return { action: 'accept', content: { from: 'slab' } }; });
  client.setNotificationHandler('notifications/resources/updated', (n) => { told.push(n.params.uri); });
  client.setNotificationHandler('notifications/resources/list_changed', () => { listed.push(1); });
  client.setNotificationHandler('notifications/message', (n) => { logs.push(n.params); });
  await client.connect(transport);
  try {
    assert.equal(client.getNegotiatedProtocolVersion(), modern ? '2026-07-28' : '2025-11-25'); assert.equal(client.getServerVersion().name, 'arcadia'); assert.ok(client.getServerCapabilities().resources.subscribe); assert.match(client.getInstructions(), /arcadia_guide/);
    const tools = await every((p) => client.listTools(p), 'tools'); assert.equal(tools.length, 40); assert.ok(tools.every((t) => t.inputSchema.type === 'object' && t.outputSchema && t.annotations));
    assert.equal((await every((p) => client.listPrompts(p), 'prompts')).length, 4); assert.equal((await every((p) => client.listResourceTemplates(p), 'resourceTemplates')).length, 5); assert.ok((await every((p) => client.listResources(p), 'resources')).some((r) => r.uri === 'arcadia://docs/world'));
    const call = async (name, args = {}, o) => { const r = await client.callTool({ name, arguments: args }, o); assert.ok(!r.isError, `${name}: ${r.content && r.content[0] && r.content[0].text}`); return r.structuredContent; };
    // the errand
    const made = await call('arcadia_new_world', { template: 'lock' }), w = made.world; assert.equal((await call('arcadia_look', { world: w })).things, 26); assert.equal((await call('arcadia_apply', { world: w, ops: [{ op: 'add', entity: { kind: 'item:coin', pos: [3, 0, 4] } }] })).added.length, 1);
    assert.equal((await call('arcadia_check', { world: w })).ok, true); const marks = []; const run = await call('arcadia_play', { world: w }, { onprogress: (p) => marks.push(p) }); assert.equal(run.status, 'won');
    const long = await call('arcadia_play', { world: w, bot: 'none', seconds: 240 }, { onprogress: (p) => marks.push(p) }); assert.equal(long.time, 240); assert.ok(marks.length >= 2 && marks.every((m) => m.total > 0), `progress came ${marks.length} times`);
    assert.equal((await call('arcadia_save_world', { world: w, file: 'sdk', overwrite: true })).file, 'sdk.json'); assert.ok((await call('arcadia_build', { world: w, name: 'sdk' })).files > 50);      // (the second visit to a workspace finds the first one's file there)
    const back = await client.readResource({ uri: made.resources.world }); assert.equal(JSON.parse(back.contents[0].text).order.length, 27);
    for (const name of ['arcadia_guide', 'arcadia_templates', 'arcadia_worlds', 'arcadia_how_to_play', 'arcadia_settle', 'arcadia_catalog', 'arcadia_behaviours', 'arcadia_goals', 'arcadia_export_world', 'arcadia_model_get', 'arcadia_character_get']) await call(name, /world|play|settle|model|character/.test(name) && name !== 'arcadia_worlds' ? { world: w } : {});
    assert.equal((await call('arcadia_kind', { kind: 'asset:cone' })).label, 'Traffic cone');
    // what a tool refuses is an answer, what the protocol refuses is an error
    const no = await client.callTool({ name: 'arcadia_look', arguments: { world: 'nobody' } }); assert.equal(no.isError, true); assert.match(no.content[0].text, /No world is open/);
    await assert.rejects(client.callTool({ name: 'arcadia_no_such', arguments: {} }), /Unknown tool/); await assert.rejects(client.readResource({ uri: 'arcadia://world/nobody' }), /not found/i);
    // prompts and completion
    const prompt = await client.getPrompt({ name: 'review_a_world', arguments: { world: w } }); assert.equal(prompt.messages.length, 3); assert.equal(prompt.messages[1].content.type, 'resource');
    assert.deepEqual((await client.complete({ ref: { type: 'ref/prompt', name: 'make_a_game' }, argument: { name: 'template', value: 'lo' } })).completion.values, ['lock']);
    // told of a change
    const uri = made.resources.world; let sub = null;
    if (modern) { sub = await client.listen({ resourcesListChanged: true, toolsListChanged: true, resourceSubscriptions: [uri] }); assert.deepEqual(sub.honoredFilter, { resourcesListChanged: true, resourceSubscriptions: [uri] }); } else await client.subscribeResource({ uri });
    await call('arcadia_apply', { world: w, ops: [{ op: 'set', id: 'world', path: 'meta.notes', value: 'Seen by the official client' }] }); assert.ok(await until(() => told.includes(uri)), 'a change to a world it asked about is told');
    // asked a question: the client's own elicitation handler answers "slab"
    const asked = await call('arcadia_new_world', {}); assert.equal(asked.template, 'slab'); assert.match(asked.note, /as answered when asked/); assert.ok(await until(() => listed.length > 0), 'and a world opening is told to whoever listens to the list');
    if (sub) await sub.close(); else await client.unsubscribeResource({ uri });
    // a call given up on
    const ac = new AbortController(), slow = client.callTool({ name: 'arcadia_play', arguments: { world: w, bot: 'none', seconds: 600 } }, { signal: ac.signal, onprogress: () => ac.abort() }); await assert.rejects(slow); assert.equal((await call('arcadia_worlds')).open.length, 2);
    if (!modern) { await client.ping(); await client.setLoggingLevel('info'); await call('arcadia_worlds'); assert.ok(await until(() => logs.some((l) => l.level === 'info' && l.data.tool === 'arcadia_worlds')), 'log lines come once a level is set'); }
    for (const id of [w, asked.world]) await call('arcadia_close_world', { world: id, discard: true });
  } finally { await client.close(); }
}

let passed = 0; const checks = [
  ['stdio, 2026-07-28 (the client probes with server/discover)', () => visit(true, overStdio())],
  ['stdio, 2025-11-25 (the client\u2019s default: initialize)', () => visit(false, overStdio())],
  ['HTTP, 2026-07-28', () => visit(true, overHttp())],
  ['HTTP, 2025-11-25 (a session)', () => visit(false, overHttp())],
  ['HTTP with a wrong token is turned away', async () => { const c = new Client({ name: 'arcadia-sdk-check', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } }); await assert.rejects(c.connect(overHttp('not-the-token')), /401|authoriz/i); await c.close().catch(() => {}); }],
];
try { for (const [name, fn] of checks) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.stack || err).split('\n').slice(0, 8).join('\n    ')); } } }
finally { hchild.kill('SIGTERM'); await sleep(300); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(`${passed} of ${checks.length} checks with the official MCP client (${sdk}) passed`); process.exit(passed === checks.length ? 0 : 1);
