// Files asked for with patience (engine/net.js), against a small server that loses requests, stumbles, trickles and refuses.
//   node tests/net.test.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { patient } from '../engine/net.js';

let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
// what the server does with each path: the number of times it was asked is kept
const asked = new Map(), open = new Set();
const srv = http.createServer((req, res) => {
  const p = req.url.split('?')[0], n = (asked.get(p) || 0) + 1; asked.set(p, n); open.add(res); res.on('close', () => open.delete(res));
  if (p === '/fine') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('all of it'); }
  else if (p === '/lost-once') { if (n === 1) return; res.writeHead(200); res.end('second time lucky'); }      // the first request is never answered
  else if (p === '/lost-always') return;
  else if (p === '/gone') { res.writeHead(404); res.end('no'); }
  else if (p === '/stumbles') { if (n < 3) { res.writeHead(503); res.end('busy'); } else { res.writeHead(200); res.end('third time'); } }
  else if (p === '/broken') { res.writeHead(500); res.end('no'); }
  else if (p === '/later') { if (n < 2) { res.writeHead(429, { 'Retry-After': '1' }); res.end('slow down'); } else { res.writeHead(200); res.end('after a wait'); } }      // "not now", and how long to wait
  else if (p === '/never-now') { res.writeHead(429); res.end('slow down'); }
  else if (p === '/trickle') { res.writeHead(200); let k = 0; const t = setInterval(() => { res.write('x'.repeat(100)); if (++k >= 8) { clearInterval(t); res.end(); } }, 150); }      // 1.2 s in all, never silent for more than 0.15 s
  else if (p === '/stalls') { res.writeHead(200); res.write('a beginning'); }      // starts, then says no more
  else { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const at = (p) => `http://127.0.0.1:${srv.address().port}${p}`;
const fails = async (fn) => { try { await fn(); } catch (err) { return err; } return null; };

test('a file that comes is given as it came', async () => {
  const b = await patient(at('/fine')); assert.equal(await b.text(), 'all of it'); assert.equal(b.size, 9); assert.equal(asked.get('/fine'), 1);
});
test('a request that is never answered is given up after the wait and made again', async () => {
  const t0 = Date.now(), b = await patient(at('/lost-once'), { wait: 0.4 }); assert.equal(await b.text(), 'second time lucky'); assert.equal(asked.get('/lost-once'), 2);
  assert.ok(Date.now() - t0 >= 380 && Date.now() - t0 < 2000, `took ${Date.now() - t0} ms`);
});
test('three tries, and then it says what would not come and for how long it waited', async () => {
  const err = await fails(() => patient(at('/lost-always'), { wait: 0.3, what: 'model', name: 'crate.json' }));
  assert.ok(err); assert.equal(err.message, 'model crate.json: no answer for 0.3 s'); assert.equal(asked.get('/lost-always'), 3);
});
test('a file the server says is not there is not asked for twice', async () => {
  const err = await fails(() => patient(at('/gone'), { wait: 0.3, what: 'texture', name: 'tex/wood.jpg' }));
  assert.ok(err); assert.equal(err.message, 'texture tex/wood.jpg: 404'); assert.equal(asked.get('/gone'), 1);
});
test('a server that stumbles is asked again; one that stays broken is given up after three', async () => {
  assert.equal(await (await patient(at('/stumbles'), { wait: 0.3 })).text(), 'third time'); assert.equal(asked.get('/stumbles'), 3);
  const err = await fails(() => patient(at('/broken'), { wait: 0.3, name: 'set.json' })); assert.equal(err.message, 'set.json: 500'); assert.equal(asked.get('/broken'), 3);
});
test('a server that says "not now" is asked again, after the wait it asked for; one that never has time is given up after three', async () => {
  const t0 = Date.now(), b = await patient(at('/later'), { wait: 0.5 }); assert.equal(await b.text(), 'after a wait'); assert.equal(asked.get('/later'), 2);
  assert.ok(Date.now() - t0 >= 950 && Date.now() - t0 < 3000, `took ${Date.now() - t0} ms`);
  const err = await fails(() => patient(at('/never-now'), { wait: 0.5, pause: 0.05, name: 'tex/wood.jpg' })); assert.equal(err.message, 'tex/wood.jpg: 429'); assert.equal(asked.get('/never-now'), 3);
});
test('there is a breath between tries, longer each time', async () => {
  asked.delete('/broken'); const t0 = Date.now(); await fails(() => patient(at('/broken'), { wait: 0.5, pause: 0.2 })); const took = Date.now() - t0;
  assert.equal(asked.get('/broken'), 3); assert.ok(took >= 580 && took < 2000, `took ${took} ms for pauses of 0.2 s and 0.4 s`);
});
test('the patience is for silence, not for size: a slow file that keeps coming is waited for', async () => {
  const b = await patient(at('/trickle'), { wait: 0.5 }); assert.equal(b.size, 800); assert.equal(asked.get('/trickle'), 1, 'it took longer than the wait, and was never given up');
});
test('a file that starts and then stops is given up like one that never started', async () => {
  const err = await fails(() => patient(at('/stalls'), { wait: 0.25, tries: 2, name: 'half.bin' })); assert.ok(err); assert.match(err.message, /^half\.bin: no answer for/); assert.equal(asked.get('/stalls'), 2);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok ' + name); } catch (err) { console.log('  FAIL ' + name + '\n    ' + String(err.stack || err).split('\n').slice(0, 5).join('\n    ')); } }
for (const res of open) res.destroy(); srv.close();
console.log(`${passed} of ${tests.length} patient-fetch tests passed`); if (passed !== tests.length) process.exit(1);
