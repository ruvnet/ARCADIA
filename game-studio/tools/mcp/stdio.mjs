// Arcadia's MCP server on standard input and output: one JSON-RPC message a line each way, as the stdio transport has it.
// Nothing but protocol messages is written to standard output; what the server has to say for itself goes to standard error.
//
//   node tools/mcp/stdio.mjs [--dir <workspace>] [--page <n>]
//     --dir   the one folder worlds are read from and written to (default: ./worlds under the current directory; made on first save)
//     --page  how many entries a list answers with at a time (default 100)
import path from 'node:path';

// A module that prints by habit would break the stream, so every print is turned to standard error before anything else is loaded.
console.log = console.info = console.debug = (...a) => console.error(...a);
const { createServer, CODE, VERSIONS } = await import('./core.mjs');

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) { const a = args[i]; if ((a === '--dir' || a === '--page') && args[i + 1] != null) opt[a.slice(2)] = args[++i]; else { process.stderr.write(`arcadia mcp: "${a}" is not an option of this server. It takes --dir <workspace> and --page <n>.\n`); process.exit(2); } }
const ROOT = path.resolve(import.meta.dirname, '../..'), MAX_LINE = 8 * 1024 * 1024, say = (line) => process.stderr.write(`arcadia mcp: ${line}\n`);
const S = createServer({ root: ROOT, workspace: path.resolve(opt.dir || 'worlds'), env: process.env, page: Number(opt.page) || 100, log: say });

let over = false;
const write = (msg) => { if (!over) process.stdout.write(JSON.stringify(msg) + '\n'); };      // (JSON.stringify never writes a bare newline: one message, one line)
const conn = S.connect({ transport: 'stdio', push: write });
process.stdout.on('error', () => process.exit(0));      // the reader has gone: there is nobody to talk to

function take(line) {
  const s = line.trim(); if (!s) return;
  let msg; try { msg = JSON.parse(s); } catch (err) { write({ jsonrpc: '2.0', error: { code: CODE.parse, message: `Parse error: ${String(err.message).slice(0, 120)}` } }); return; }
  S.handle(msg, { conn, send: write }).then((answer) => { if (answer) write(answer); }, (err) => say(`a message could not be handled: ${err && err.stack ? err.stack : err}`));      // (each message is taken as it comes: a long call does not hold up the next, so a cancellation gets through)
}
let buf = '', skipping = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk; let i;
  while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (skipping) skipping = false; else take(line); }
  if (buf.length > MAX_LINE) { buf = ''; if (!skipping) write({ jsonrpc: '2.0', error: { code: CODE.request, message: `Invalid request: a message longer than ${MAX_LINE / 1048576} MB is not read` } }); skipping = true; }      // (the rest of that line is let go by)
});

// Leaving. When the input closes, what is still being worked on is finished and answered, then the process goes; subscriptions
// are ended (each is answered, and then named in a cancellation, which is how this transport says a stream has closed).
function leave(wait) {
  if (over) return; const ids = S.closing(conn); for (const p of [...conn.pending.values()]) p.stop();      // (a question to the client can no longer be answered)
  setImmediate(() => {
    for (const id of ids) write({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'The server is stopping' } });
    const t0 = Date.now(), go = () => { if (!conn.inflight.size || !wait || Date.now() - t0 > 30000) { S.disconnect(conn); process.stdout.write('', () => { over = true; process.exit(0); }); } else setTimeout(go, 20); };
    go();
  });
}
process.stdin.on('end', () => { if (buf.trim() && !skipping) take(buf); buf = ''; leave(true); });
process.on('SIGTERM', () => leave(false)); process.on('SIGINT', () => leave(false));
say(`stdio, workspace ${S.W.workspace}, protocol ${VERSIONS[0]} (and by handshake ${VERSIONS.slice(1).join(', ')})`);
