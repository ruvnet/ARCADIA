// Arcadia's MCP server over Streamable HTTP: one endpoint, /mcp, that takes POST.
//
//   node tools/mcp/http.mjs [--port 8765] [--host 127.0.0.1] [--dir <workspace>] [--page <n>] [--origin <origin>]...
//
// The 2026-07-28 way: every message is its own POST, with MCP-Protocol-Version, Mcp-Method and (for a tool, a prompt or a
// resource) Mcp-Name repeating what the body says. The answer is one JSON object, or a stream of events when there is something
// to say before the answer (progress, log lines) or instead of it (subscriptions/listen, which stays open). There are no
// sessions and no GET. Closing a stream cancels its request.
// For a client that still opens with initialize (2025-11-25 and earlier), what that needs is here too: a session named in
// Mcp-Session-Id, GET for a stream of what is sent outside any request, DELETE to end the session, and questions to the client
// sent on a call's stream and answered by a POST.
//
// Who may talk to it. It listens on 127.0.0.1 unless told otherwise, and will not listen anywhere else without a token. A
// request that names an Origin is refused unless the origin is on this machine or was allowed with --origin (or
// ARCADIA_MCP_ORIGINS, a comma-separated list): that is what stops a web page elsewhere from reaching a server here. When
// ARCADIA_MCP_TOKEN is in the environment, every request must carry it as "Authorization: Bearer <token>". The token is read
// from the environment only and is never written anywhere.
import http from 'node:http'; import path from 'node:path'; import crypto from 'node:crypto';
import { createServer, CODE, KEY, MODERN, VERSIONS } from './core.mjs';

const args = process.argv.slice(2), opt = { origin: [] };
for (let i = 0; i < args.length; i++) { const a = args[i]; if (['--port', '--host', '--dir', '--page', '--origin'].includes(a) && args[i + 1] != null) { if (a === '--origin') opt.origin.push(args[++i]); else opt[a.slice(2)] = args[++i]; } else { process.stderr.write(`arcadia mcp: "${a}" is not an option of this server. It takes --port, --host, --dir, --page and --origin.\n`); process.exit(2); } }
const ROOT = path.resolve(import.meta.dirname, '../..'), HOST = opt.host || '127.0.0.1', PORT = opt.port != null ? Number(opt.port) : 8765, TOKEN = process.env.ARCADIA_MCP_TOKEN || '', MAX_BODY = 8 * 1024 * 1024;
const say = (line) => process.stderr.write(`arcadia mcp: ${line}\n`), LOOP = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']), local = LOOP.has(HOST.toLowerCase());
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) { say('--port wants a number from 0 to 65535 (0: any free port).'); process.exit(2); }
if (!local && !TOKEN) { say(`it will not listen on ${HOST} without a token, because anyone who can reach that address could then change the worlds here. Put a long random value in ARCADIA_MCP_TOKEN, or leave --host out.`); process.exit(2); }
const ALLOWED = new Set([...opt.origin, ...String(process.env.ARCADIA_MCP_ORIGINS || '').split(',')].map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean));
const S = createServer({ root: ROOT, workspace: path.resolve(opt.dir || 'worlds'), env: process.env, page: Number(opt.page) || 100, log: say });

const originOk = (o) => { if (ALLOWED.has(o)) return true; try { const u = new URL(o); return (u.protocol === 'http:' || u.protocol === 'https:') && LOOP.has(u.hostname.toLowerCase()); } catch { return false; } };      // (also refuses "null", the origin of a page with none)
const hostOk = (h) => { if (!local) return true; const name = String(h || '').toLowerCase().replace(/:\d+$/, ''); return LOOP.has(name); };      // a name that only resolves to this machine (DNS rebinding) is not this machine's name
const tokenOk = (req) => { const m = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.authorization || ''); if (!m) return false; const h = (s) => crypto.createHash('sha256').update(s).digest(); return crypto.timingSafeEqual(h(m[1]), h(TOKEN)); };
const cors = (req) => (req.headers.origin ? { 'access-control-allow-origin': req.headers.origin, vary: 'origin', 'access-control-expose-headers': 'mcp-session-id' } : {});
const rpcError = (code, message, data) => JSON.stringify({ jsonrpc: '2.0', error: { code, message, ...(data !== undefined ? { data } : {}) } });
const refuse = (req, res, status, message, more = {}) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req), ...more }); res.end(rpcError(CODE.request, message)); };
const takes = (req, type) => { const a = req.headers.accept; return a === undefined || a.includes(type) || a.includes('*/*'); };
const event = (m) => `event: message\ndata: ${JSON.stringify(m)}\n\n`, SSE = { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' };      // (x-accel-buffering: a proxy in between must not hold events back)
const head = (v) => (typeof v === 'string' ? v.trim() : undefined);

// ---- sessions, for clients of the older kind. A session is a connection of the core's, found again by the id in a header.
const sessions = new Map(), IDLE = 30 * 60 * 1000;
function endSession(id) { const s = sessions.get(id); if (!s) return; sessions.delete(id); S.disconnect(s.conn); if (s.stream) s.stream.end(); }
function newSession(conn) {
  for (const [id, s] of sessions) if (!s.stream && Date.now() - s.last > IDLE) endSession(id);      // what has been silent for half an hour is let go
  if (sessions.size >= 64) endSession([...sessions].sort((a, b) => a[1].last - b[1].last)[0][0]);
  const id = crypto.randomUUID(), s = { conn, stream: null, last: Date.now(), queue: [] }; sessions.set(id, s);
  conn.push = (m) => { if (s.stream) s.stream.write(event(m)); else { s.queue.push(m); if (s.queue.length > 64) s.queue.shift(); } };      // (kept, a few, until the client opens its stream)
  return id;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); return; }
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { req.pause(); reject(Object.assign(new Error('too large'), { status: 413 })); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject);
  });
}

// ---- one POST: a request (answered), a notification or an answer to a question of ours (accepted, 202)
async function post(req, res) {
  if (req.headers['content-type'] !== undefined && !/^application\/json\b/i.test(req.headers['content-type'])) return refuse(req, res, 415, 'Unsupported media type: the body must be application/json');
  if (!takes(req, 'application/json') && !takes(req, 'text/event-stream')) return refuse(req, res, 406, 'Not acceptable: the Accept header must list application/json and text/event-stream');
  let raw; try { raw = await readBody(req); } catch (err) { res.on('finish', () => req.destroy()); return refuse(req, res, err.status || 400, err.status === 413 ? `The body is larger than ${MAX_BODY / 1048576} MB` : 'The body could not be read', { connection: 'close' }); }      // (the rest of that body is not waited for: the connection goes with the answer)
  let msg; try { msg = JSON.parse(raw); } catch (err) { res.writeHead(400, { 'content-type': 'application/json', ...cors(req) }); return res.end(rpcError(CODE.parse, `Parse error: ${String(err.message).slice(0, 120)}`)); }
  const one = msg && typeof msg === 'object' && !Array.isArray(msg) ? msg : {}, meta = one.params && typeof one.params === 'object' && one.params._meta && typeof one.params._meta === 'object' ? one.params._meta : null;
  const H = { version: head(req.headers['mcp-protocol-version']), method: head(req.headers['mcp-method']), name: head(req.headers['mcp-name']) }, sid = head(req.headers['mcp-session-id']);
  const claims = !!meta && meta[KEY.version] !== undefined, isRequest = typeof one.method === 'string' && one.id !== undefined, isNote = typeof one.method === 'string' && one.id === undefined;
  const modern = !Array.isArray(msg) && (claims || (MODERN.includes(H.version) && typeof one.method === 'string'));      // the body says which era it is; the header only where the body is silent
  let conn, session = null, starts = false;
  if (modern) { if (isNote) { res.writeHead(202, cors(req)); return res.end(); } conn = S.connect({ transport: 'http' }); }      // (2026 has no notifications from a client over HTTP: closing the stream is the cancellation. One that comes is accepted and let go.)
  else if (sid !== undefined) {
    session = sessions.get(sid); if (!session) return refuse(req, res, 404, 'No such session: it has ended. Start again with initialize.');
    if (H.version !== undefined && !VERSIONS.includes(H.version)) return refuse(req, res, 400, `Unsupported protocol version in the MCP-Protocol-Version header: ${H.version.slice(0, 40)}`);
    session.last = Date.now(); conn = session.conn;
  } else if (isRequest && one.method === 'initialize') { conn = S.connect({ transport: 'http' }); starts = true; }
  else if (isRequest) conn = S.connect({ transport: 'http' });      // neither era's way in: the core says what is missing
  else { res.writeHead(isNote ? 202 : 400, cors(req)); return res.end(isNote ? undefined : rpcError(CODE.request, 'Invalid request: this needs a session (Mcp-Session-Id), which begins with initialize')); }

  let stream = false, over = false, beat = null;
  const canStream = takes(req, 'text/event-stream'), listen = modern && one.method === 'subscriptions/listen';
  if (listen && !canStream) { S.disconnect(conn); return refuse(req, res, 406, 'Not acceptable: subscriptions/listen answers with a stream, so the Accept header must list text/event-stream'); }
  const open = (more = {}) => { stream = true; res.writeHead(200, { ...SSE, ...cors(req), ...more }); if (listen) { beat = setInterval(() => res.write(': still here\n\n'), 25000); beat.unref(); } };      // (a comment line now and then keeps a quiet stream from being closed on the way)
  const ctx = { conn, headers: H, send: (m) => { if (over || !canStream) return false; if (!stream) open(); res.write(event(m)); return true; } };      // (false: a client that asked for one JSON object can be sent nothing before it)
  res.on('close', () => { if (over) return; over = true; clearInterval(beat); if (!session) S.disconnect(conn); });      // 2026: the stream closed, so the request is cancelled. (An older client says so in words instead; its session lives on.)
  const answer = await S.handle(msg, ctx);
  if (over) return; over = true; clearInterval(beat);
  let extra = {};
  if (starts) { if (answer && answer.result) extra = { 'mcp-session-id': newSession(conn) }; else S.disconnect(conn); }
  else if (!session) S.disconnect(conn);
  if (stream) { if (answer) res.write(event(answer)); return res.end(); }
  if (!answer) { if (isRequest && canStream) { res.writeHead(200, { ...SSE, ...cors(req) }); return res.end(); } res.writeHead(202, cors(req)); return res.end(); }      // (a request that was cancelled is not answered: its stream simply ends)
  if (!takes(req, 'application/json')) { open(extra); res.write(event(answer)); return res.end(); }
  res.writeHead(ctx.status || 200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req), ...extra }); res.end(JSON.stringify(answer));
}

const server = http.createServer((req, res) => {
  const fail = (err) => { say(`a request could not be handled: ${err && err.stack ? err.stack : err}`); if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }); res.end(res.headersSent && res.getHeader('content-type') !== 'application/json' ? undefined : rpcError(CODE.internal, 'Internal error')); };
  try {
    const origin = req.headers.origin, at = new URL(req.url, 'http://local').pathname;
    if (origin !== undefined && !originOk(origin)) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end(rpcError(CODE.request, 'Forbidden: this Origin may not use this server')); }
    if (!hostOk(req.headers.host)) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end(rpcError(CODE.request, 'Forbidden: this server answers to its own name only (localhost or 127.0.0.1)')); }
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors(req), 'access-control-allow-methods': 'POST, GET, DELETE', 'access-control-allow-headers': 'content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id', 'access-control-max-age': '600' }); return res.end(); }
    if (at !== '/mcp') return refuse(req, res, 404, 'Not found: the MCP endpoint is /mcp');
    if (TOKEN && !tokenOk(req)) return refuse(req, res, 401, 'Unauthorized: this server wants "Authorization: Bearer <token>"', { 'www-authenticate': 'Bearer realm="arcadia"' });
    const sid = head(req.headers['mcp-session-id']), session = sid !== undefined ? sessions.get(sid) : null;
    if (req.method === 'POST') return void post(req, res).catch(fail);
    if (req.method === 'GET' && sid !== undefined) {      // an older client's stream for what is sent outside any request
      if (!session) return refuse(req, res, 404, 'No such session: it has ended. Start again with initialize.');
      if (!takes(req, 'text/event-stream')) return refuse(req, res, 406, 'Not acceptable: this answers with text/event-stream');
      if (session.stream) session.stream.end();      // a newer stream takes the older one's place: each message goes to one stream only
      session.last = Date.now(); session.stream = res; res.writeHead(200, { ...SSE, ...cors(req) }); for (const m of session.queue.splice(0)) res.write(event(m));
      const beat = setInterval(() => res.write(': still here\n\n'), 25000); beat.unref(); res.on('close', () => { clearInterval(beat); if (session.stream === res) session.stream = null; }); return undefined;
    }
    if (req.method === 'DELETE' && sid !== undefined) { if (!session) return refuse(req, res, 404, 'No such session'); endSession(sid); res.writeHead(200, cors(req)); return res.end(); }
    return refuse(req, res, 405, 'Method not allowed: send POST. (GET and DELETE belong to sessions, which only the older protocol revisions have.)', { allow: 'POST' });
  } catch (err) { return fail(err); }
});

// Leaving: every subscription is answered, which ends its stream; then the door is shut.
function leave() { for (const c of S.connections()) S.closing(c); for (const s of sessions.values()) if (s.stream) s.stream.end(); server.close(); setTimeout(() => { server.closeAllConnections?.(); process.exit(0); }, 250); }
process.on('SIGTERM', leave); process.on('SIGINT', leave);
server.on('error', (err) => { say(err.code === 'EADDRINUSE' ? `port ${PORT} on ${HOST} is in use. Give another with --port (0 takes any free one).` : `it could not listen: ${err.message}`); process.exit(1); });
server.listen(PORT, HOST, () => { const a = server.address(), host = a.family === 'IPv6' ? `[${a.address}]` : a.address;
  say(`listening on http://${host}:${a.port}/mcp, workspace ${S.W.workspace}, ${TOKEN ? 'a token is required' : 'no token'}, protocol ${VERSIONS[0]} (and by handshake ${VERSIONS.slice(1).join(', ')})`); });
