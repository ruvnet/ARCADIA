// Chat through the server: the page runs the tools the model asks for and sends back what they said, until the model answers.
// The model here is a script that keeps to the Messages API's rules (turns alternate, every tool_use gets its tool_result).
//   node tests/cloudchat.test.mjs
import assert from 'node:assert/strict';
import { cloudSample } from '../studio/cloudchat.js';

let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
// a scripted model: each step is a function of the request that returns a Messages response; it checks the request as the API would
function model(steps) {
  const M = { calls: [] };
  M.chat = async (body) => { M.calls.push(JSON.parse(JSON.stringify(body)));
    assert.ok(Number.isInteger(body.max_tokens) && body.max_tokens > 0); assert.ok(Array.isArray(body.messages) && body.messages.length > 0); assert.equal(body.messages[0].role, 'user', 'the first turn is the user\u2019s');
    for (let i = 1; i < body.messages.length; i++) assert.notEqual(body.messages[i].role, body.messages[i - 1].role, `turns ${i - 1} and ${i} are both ${body.messages[i].role}`);
    for (let i = 0; i < body.messages.length; i++) { const m = body.messages[i]; if (m.role !== 'assistant' || !Array.isArray(m.content)) continue; const asked = m.content.filter((b) => b.type === 'tool_use').map((b) => b.id); if (!asked.length) continue; const next = body.messages[i + 1]; assert.ok(next && Array.isArray(next.content), 'tool uses are answered in the next turn'); assert.deepEqual(next.content.filter((b) => b.type === 'tool_result').map((b) => b.tool_use_id), asked, 'one result for each use, in order'); }
    for (const t of body.tools || []) assert.ok(t.name && t.description && t.input_schema && t.input_schema.type === 'object');
    const step = steps[M.calls.length - 1]; assert.ok(step, 'the model was asked more often than expected'); return step(body); };
  return M;
}
const say = (text, stop = 'end_turn') => ({ role: 'assistant', content: [{ type: 'text', text }], stop_reason: stop }), use = (...calls) => ({ role: 'assistant', content: [{ type: 'text', text: 'Let me look.' }, ...calls.map(([name, input], i) => ({ type: 'tool_use', id: 'tu_' + name + i, name, input }))], stop_reason: 'tool_use' });
const tools = (log) => [{ name: 'look', description: 'Read the world', inputSchema: { type: 'object', properties: { find: { type: 'string' } } }, execute: (a) => { log.push(['look', a]); return { things: 3, lines: 'e1 crate\ne2 cone\ne3 coin' }; } },
  { name: 'apply', description: 'Change the world', inputSchema: { type: 'object', properties: { ops: { type: 'array' } }, required: ['ops'] }, execute: async (a) => { log.push(['apply', a]); if (!Array.isArray(a.ops)) throw new Error('ops must be a list'); return { added: ['e4'] }; } }];

test('a plain answer comes back as it is, and the page hears it as it arrives', async () => {
  const M = model([() => say('  Dusk it is.  ')]), heard = [], r = await cloudSample(M.chat)([{ role: 'user', content: 'RULES' }, { role: 'user', content: 'Request: make it dusk' }], { onText: (t) => heard.push(t.text) });
  assert.deepEqual(r, { text: 'Dusk it is.', truncated: false }); assert.deepEqual(heard, ['Dusk it is.']); assert.equal(M.calls[0].messages.length, 1, 'two things said by the user in a row go as one turn'); assert.match(M.calls[0].messages[0].content, /RULES\n\nRequest: make it dusk/); assert.equal(M.calls[0].tools, undefined);
});

test('the tools the model asks for are run in the page, in order, and their answers sent back until it is done', async () => {
  const log = [], M = model([() => use(['look', { find: 'crate' }]), (b) => { const res = b.messages.at(-1).content[0]; assert.equal(res.type, 'tool_result'); assert.deepEqual(JSON.parse(res.content).things, 3); return use(['apply', { ops: [{ op: 'add' }] }], ['look', {}]); }, (b) => { assert.equal(b.messages.at(-1).content.length, 2); return say('Added a coin by the crate.'); }]);
  const r = await cloudSample(M.chat)([{ role: 'user', content: 'RULES' }, { role: 'assistant', content: 'Earlier answer.' }, { role: 'user', content: 'Request: a coin by the crate' }], { tools: tools(log) });
  assert.equal(r.text, 'Added a coin by the crate.'); assert.equal(M.calls.length, 3); assert.deepEqual(log.map((l) => l[0]), ['look', 'apply', 'look']); assert.deepEqual(log[0][1], { find: 'crate' });
  assert.deepEqual(M.calls[0].tools.map((t) => t.name), ['look', 'apply']); assert.deepEqual(M.calls[0].tools[1].input_schema.required, ['ops']);
});

test('a tool that fails, and a tool that does not exist, are told to the model as errors rather than stopping the talk', async () => {
  const log = [], M = model([() => use(['apply', { ops: 'nope' }], ['fly', {}]), (b) => { const [a, f] = b.messages.at(-1).content; assert.ok(a.is_error && /ops must be a list/.test(a.content)); assert.ok(f.is_error && /no tool called fly/.test(f.content)); return say('I could not do that.'); }]);
  assert.equal((await cloudSample(M.chat)([{ role: 'user', content: 'x' }], { tools: tools(log) })).text, 'I could not do that.');
});

test('an answer cut short says so; a very long tool answer is cut before it is sent; a model that never stops is stopped', async () => {
  assert.equal((await cloudSample(model([() => say('Half an ans', 'max_tokens')]).chat)([{ role: 'user', content: 'x' }])).truncated, true);
  const big = [{ name: 'look', description: 'd', inputSchema: { type: 'object' }, execute: () => 'x'.repeat(200000) }], M = model([() => use(['look', {}]), (b) => { const c = b.messages.at(-1).content[0].content; assert.ok(c.length < 61000 && /\(cut short\)$/.test(c)); return say('ok'); }]); await cloudSample(M.chat)([{ role: 'user', content: 'x' }], { tools: big });
  const loop = model(Array.from({ length: 40 }, () => () => use(['look', {}]))), log = [], r = await cloudSample(loop.chat)([{ role: 'user', content: 'x' }], { tools: tools(log) }); assert.equal(r.truncated, true); assert.equal(loop.calls.length, 25); assert.equal(r.text, 'Let me look.');
});

test('a picture of the view goes with what the person said; the answer as JSON is read out of whatever surrounds it', async () => {
  const M = model([(b) => { const c = b.messages.at(-1).content; assert.equal(c[0].type, 'image'); assert.deepEqual(c[0].source, { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' }); assert.equal(c[1].text, 'What is this?'); return say('A yard.'); }]); await cloudSample(M.chat)([{ role: 'user', content: 'What is this?' }], { images: ['data:image/jpeg;base64,AAAA'] });
  const J = model([(b) => { assert.match(b.messages.at(-1).content, /one JSON object/); assert.equal(b.tools, undefined); return say('Here you are:\n```json\n{"ops":[{"op":"set"}],"say":"Done."}\n```'); }]); assert.deepEqual(await cloudSample(J.chat).json([{ role: 'user', content: 'plan' }], { tools: tools([]) }), { ops: [{ op: 'set' }], say: 'Done.' });
  await assert.rejects(() => cloudSample(model([() => say('I would rather not.')]).chat).json([{ role: 'user', content: 'plan' }]), (e) => e.code === 'not_json' && e.text === 'I would rather not.');
  assert.deepEqual(await cloudSample(() => {}).limits(), { tools: true, images: true });
});

test('what the server refuses is passed on in words a person can act on; stopping stops', async () => {
  const refuse = (code, status, message) => async () => { throw Object.assign(new Error(message), { code, status }); };
  await assert.rejects(() => cloudSample(refuse('token_budget_exceeded', 429, 'budget'))([{ role: 'user', content: 'x' }]), (e) => e.code === 'budget' && /starts again tomorrow/.test(e.message));
  await assert.rejects(() => cloudSample(refuse('unauthorized', 401, 'Sign in'))([{ role: 'user', content: 'x' }]), (e) => e.code === 'signed_out');
  await assert.rejects(() => cloudSample(refuse('no_project', 401, 'Sign in under World, Cloud, to use chat here.'))([{ role: 'user', content: 'x' }]), (e) => e.code === 'no_project' && /Sign in under World/.test(e.message), 'what the studio itself says is needed is passed on as it is');
  await assert.rejects(() => cloudSample(async () => { throw new TypeError('fetch failed'); })([{ role: 'user', content: 'x' }]), (e) => e.code === 'failed' && /fetch failed|could not be reached/.test(e.message));
  const ctl = new AbortController(), log = [], M = model([() => { ctl.abort(); return use(['look', {}]); }, () => say('never')]); await assert.rejects(() => cloudSample(M.chat)([{ role: 'user', content: 'x' }], { tools: tools(log), signal: ctl.signal }), (e) => e.code === 'cancelled'); assert.equal(M.calls.length, 1);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.stack || err.message || JSON.stringify(err)).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} chat-through-the-server tests passed`); process.exit(passed === tests.length ? 0 : 1);
