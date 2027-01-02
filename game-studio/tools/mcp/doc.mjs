// Writes docs/MCP.md: what Arcadia's MCP server is, how to reach it, and everything it offers. The lists of tools, resources and
// prompts are read from the server itself, so the page cannot drift from the code; the words between them are written here.
//   node tools/mcp/doc.mjs            (tests/mcp.test.mjs fails when the page on disk is not what this would write)
import fs from 'node:fs'; import path from 'node:path';
import { createServer, VERSIONS, MODERN, LEGACY } from './core.mjs';
import { LIMITS } from './worlds.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), esc = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
// one argument or one field, as words: what it may be
const kind = (s) => { if (!s || !Object.keys(s).length) return 'anything'; const t = Array.isArray(s.type) ? s.type.filter((x) => x !== 'null')[0] : s.type, or = Array.isArray(s.type) && s.type.includes('null') ? ' or nothing' : '';
  if (s.enum) return `one of ${s.enum.map((e) => '`' + e + '`').join(', ')}`;
  const lim = s.minimum !== undefined && s.maximum !== undefined ? `, ${s.minimum} to ${s.maximum}` : s.maxLength ? `, up to ${s.maxLength} characters` : s.maxItems ? `, up to ${s.maxItems}` : '';
  return ({ string: 'text', integer: 'a whole number', number: 'a number', boolean: 'true or false', array: `a list${s.items && s.items.type ? ' of ' + ({ string: 'texts', object: 'objects', number: 'numbers' }[s.items.type] || 'things') : ''}`, object: 'an object' }[t] || 'anything') + lim + or; };
const hints = (a) => (a.readOnlyHint ? 'Reads only: it changes nothing.' : `Changes things${a.destructiveHint ? ', and can remove or replace what was there' : ', by adding only'}.${a.idempotentHint ? ' Calling it again with the same arguments changes nothing more.' : ''}`) + (a.openWorldHint ? ' Reaches another server.' : '');

export function mcpDoc() {
  const S = createServer({ root: ROOT, workspace: path.join(ROOT, 'worlds'), env: {} }), R = S.R, rate = S.rate;
  const tools = S.tools.map((t) => { const p = t.inputSchema.properties || {}, need = new Set(t.inputSchema.required || []), o = t.outputSchema.properties || {}, always = new Set(t.outputSchema.required || []);
    const takes = Object.keys(p).length ? `| Takes | May be | |\n|---|---|---|\n${Object.entries(p).map(([k, s]) => `| \`${k}\`${need.has(k) ? '' : ' (optional)'} | ${esc(kind(s))} | ${esc(s.description || '')} |`).join('\n')}` : /Takes nothing\.$/.test(t.description) ? '' : 'Takes nothing.';      // (a description that already says so is not repeated)
    const fields = (keys) => keys.map((k) => `\`${k}\` (${kind(o[k])})`).join(', '), some = Object.keys(o).filter((k) => !always.has(k));
    return [`### \`${t.name}\`: ${t.title}`, t.description, takes, `Gives: ${fields([...always])}${some.length ? `. Sometimes also: ${fields(some)}` : ''}.`, hints(t.annotations)].filter(Boolean).join('\n\n') + '\n'; }).join('\n');
  const fixed = R.fixed().map((r) => `| \`${r.uri}\` | ${r.mimeType} | ${esc(r.description)} |`).join('\n'), templ = R.templates().map((r) => `| \`${r.uriTemplate}\` | ${r.mimeType} | ${esc(r.description)} |`).join('\n');
  const prompts = R.prompts().map((p) => `### \`${p.name}\`: ${p.title}\n\n${p.description}\n\n${p.arguments.map((a) => `- \`${a.name}\`${a.required ? '' : ' (optional)'}: ${a.description}`).join('\n')}\n`).join('\n');
  const old = LEGACY.map((v) => '`' + v + '`').join(', ');

  return `# Arcadia over MCP

Written by \`node tools/mcp/doc.mjs\`. The lists of tools, resources and prompts are read from the server itself; the words between
them are in that file. Do not edit this page by hand.

## What it is

A Model Context Protocol (MCP) server for the Arcadia game studio. Through it an agent (Claude Code, a swarm of agents, any MCP
client) can do to a world what a person does in the studio's page: start one from a template, look at it, change it with the same
checked and undoable commands, check it, play it with no screen, save it, and build it as a folder of web files.

It is plain Node (22 or later) and installs nothing. \`tools/mcp/core.mjs\` is the server; \`tools/mcp/stdio.mjs\` and
\`tools/mcp/http.mjs\` carry messages to it. It uses the engine's own modules (\`engine/world.js\`, \`engine/play/\`, \`engine/sim.js\`),
so what it says about a world is what the studio and the game would say.

It has no screen and starts no browser. It can say what is in a world and what happens when it is played. It cannot say what a
world looks like.

## Run it

\`\`\`
node tools/mcp/stdio.mjs [--dir <workspace>] [--page <n>]
node tools/mcp/http.mjs  [--port 8765] [--host 127.0.0.1] [--dir <workspace>] [--page <n>] [--origin <origin>]...
\`\`\`

| Option or variable | What it does |
|---|---|
| \`--dir\` | The workspace: the one folder worlds are read from and written to. Default \`./worlds\` under the current directory. It is made the first time something is saved. |
| \`--page\` | How many entries a list answers with at a time. Default 100. |
| \`--port\` | HTTP only. Default 8765. With 0 it takes any free port. The address it listens on is printed on standard error. |
| \`--host\` | HTTP only. Default 127.0.0.1. It refuses to listen on any other address unless a token is set. |
| \`--origin\` | HTTP only. An origin allowed to call it besides pages on this machine. May be given more than once. |
| \`ARCADIA_MCP_TOKEN\` | HTTP only. When set, every request must carry \`Authorization: Bearer <token>\`; one without it gets 401. Read from the environment only, and never printed. |
| \`ARCADIA_MCP_ORIGINS\` | HTTP only. More allowed origins, separated by commas. |
| \`ARCADIA_CLOUD\`, \`ARCADIA_CLOUD_TOKEN\` | The address of an Arcadia server (\`cloud/\`) and a session token for it. With both set the three cloud tools work; without them each says how to turn the cloud on. |

The stdio server writes protocol messages to standard output and nothing else; what it has to say for itself (one line when it
starts, one for each cancelled request, errors) goes to standard error. The HTTP server answers at \`/mcp\`.

## Connect it

### Claude Code

\`\`\`
claude mcp add arcadia -- node /path/to/arcadia/tools/mcp/stdio.mjs --dir /path/to/worlds
claude mcp add --transport http arcadia http://127.0.0.1:8765/mcp
claude mcp add --transport http arcadia http://127.0.0.1:8765/mcp --header "Authorization: Bearer $ARCADIA_MCP_TOKEN"
\`\`\`

The first starts the stdio server itself. The second and third need the HTTP server to be running already; the third is for a
server started with a token. As a config file (\`.mcp.json\` at the top of a project), one or the other:

\`\`\`json
{ "mcpServers": {
    "arcadia": { "command": "node", "args": ["tools/mcp/stdio.mjs", "--dir", "worlds"] } } }
\`\`\`

\`\`\`json
{ "mcpServers": {
    "arcadia": { "type": "http", "url": "http://127.0.0.1:8765/mcp", "headers": { "Authorization": "Bearer \${ARCADIA_MCP_TOKEN}" } } } }
\`\`\`

Said plainly: these lines were written from the MCP specification, from Claude Code's documentation as it was known when this
was written (it was not opened again for this), and from the usage text inside an installed copy of Claude Code, which was read
and not run: \`claude mcp add <name> <commandOrUrl> [args...]\`, with \`--transport\`, \`--header\`, \`--env\` and \`--scope\`.
**They have not been run against Claude Code itself.** \`claude mcp add --help\` says what your copy takes.

About the token. In the third command the shell fills in the variable, so the token itself is handed to \`claude\` and kept in its
settings. To keep it out of every file, use the config file instead, where \`\${ARCADIA_MCP_TOKEN}\` is a name: Claude Code's
documentation says such a name is read from the environment when the server is connected. Never write the token itself there.

### Any other client

Over stdio, start the command and write one JSON-RPC message a line. Over HTTP, POST each message to \`/mcp\`. A first request, the
${MODERN[0]} way:

\`\`\`json
{ "jsonrpc": "2.0", "id": 1, "method": "server/discover",
  "params": { "_meta": { "io.modelcontextprotocol/protocolVersion": "${MODERN[0]}", "io.modelcontextprotocol/clientCapabilities": {} } } }
\`\`\`

## Which protocol it speaks

Two eras of MCP, told apart by how a request is written.

- **${MODERN[0]}** (stateless). Every request says its protocol version and what the client can do, in \`params._meta\`. There is no
  handshake, no session and no ping. \`server/discover\` says what the server is. Change notices are asked for with
  \`subscriptions/listen\`. A question for the person goes back as the answer itself (\`resultType: "input_required"\`), and the client
  makes the call again with the reply. Over HTTP each message is its own POST with \`MCP-Protocol-Version\`, \`Mcp-Method\` and (for a
  tool, a prompt or a resource) \`Mcp-Name\`; there is no GET, and closing a stream cancels its request.
- **The older revisions** (by handshake): ${old}. The client opens with \`initialize\`, and what
  was agreed there holds for the connection: \`ping\`, \`resources/subscribe\`, \`logging/setLevel\`, questions sent to the client as
  requests of the server's own. Over HTTP there is a session (\`Mcp-Session-Id\`), GET opens a stream for what is sent outside any
  request, and DELETE ends the session.

A request that carries the ${MODERN[0]} metadata is served that way whatever came before it on the same connection. A request with
neither the metadata nor a handshake behind it is refused (\`-32602\`), with the list of versions in the error; only a \`ping\` is
answered, because the older revisions allow one before the handshake. Each older revision is
shown only what it knows: before 2025-06-18 a tool has no title or output schema and its answer is text only; before 2025-03-26 it
has no hints either; "resource not found" is \`-32002\` before ${MODERN[0]} and \`-32602\` from it on; only 2025-03-26 may send several
messages at once.

## Tools (${S.tools.length})

Every tool that works on a world takes \`world\`: the id that \`arcadia_new_world\` and \`arcadia_open_world\` answer with. Nothing is
remembered between calls but the open worlds themselves. An answer is data (\`structuredContent\`, an object) and the same data as
JSON text. When a call cannot be done as asked, the answer has \`isError: true\` and one or two sentences that say what to change;
only an unknown tool name is a protocol error.

${tools}
## Resources

What can be read without calling a tool. Reading changes nothing.

| Address | Type | What it is |
|---|---|---|
${fixed}

For each open world, three more are listed: the world as JSON, the world in words, and its problems. They are the last three
templates below with the world's id filled in.

| Template | Type | What it is |
|---|---|---|
${templ}

A resource that is not there is an error with the address in \`data.uri\`, never an empty answer: \`-32602\` the ${MODERN[0]} way,
\`-32002\` the older way. An address may be written with or without percent signs (\`asset:cone\` or \`asset%3Acone\`).

**Being told of changes.** A client can ask to be told when an open world changes (any of its three addresses) and when a world is
opened or closed (the list of resources changes). The ${MODERN[0]} way: \`subscriptions/listen\` with \`resourceSubscriptions\` and
\`resourcesListChanged\`; the server acknowledges first, saying what it will honour, and every notice carries the subscription's id.
The older way: \`resources/subscribe\`, and \`notifications/resources/list_changed\` to whoever shook hands. The lists of tools and
prompts never change while the server runs, so nothing is ever sent about them, and the acknowledgment leaves them out.

## Prompts

Things a person picks from a menu; each becomes a message for a model. Arguments are text.

${prompts}
## The rest of the protocol

- **Completion.** \`completion/complete\` finishes a half-typed argument: template ids, the ids of open worlds, \`timer\` or \`counter\`,
  the topics of \`explain_the_world_file\`, and for the resource templates the ids and kinds they take. At most 100 values, with the
  total and whether there are more.
- **Pagination.** \`tools/list\`, \`resources/list\`, \`resources/templates/list\` and \`prompts/list\` answer a page at a time
  (\`--page\`, 100 by default) with \`nextCursor\` when there is more. A cursor is opaque; one that the list did not give is \`-32602\`.
  \`arcadia_catalog\` pages its own answer with \`next\` and \`after\`.
- **Caching hints** (${MODERN[0]}). Lists and \`resources/read\` carry \`ttlMs\` and \`cacheScope\`: what is the same for everyone
  (the server's description, tools, prompts, templates, documents, the catalogue) is \`public\` and may be kept five minutes
  (documents one); anything about an open world, and the list of resources, is \`private\` with \`ttlMs\` 0.
- **Progress.** \`arcadia_play\`, \`arcadia_build\`, \`arcadia_publish_game\`, and the tools that run water or Blender send \`notifications/progress\` when the request carries a \`progressToken\`: for a
  play, the game seconds played so far out of those asked for, at most ten times a second.
- **Cancellation.** A play stops within a few hundredths of a second of being cancelled, a build is stopped, a cloud call is
  dropped. A settle is short and runs to its end; its answer is then let go. Over stdio and in an older session:
  \`notifications/cancelled\`. Over HTTP the ${MODERN[0]} way: close the stream. A cancelled request is not answered. Each
  cancellation leaves one line on standard error.
- **Logging.** The ${MODERN[0]} way, a request that carries \`io.modelcontextprotocol/logLevel\` is sent \`notifications/message\` at
  that level and above (one \`info\` line when a tool finishes, one \`warning\` when it says no); a request without it is sent none.
  The older way, nothing is sent until \`logging/setLevel\`. The revision marks logging as deprecated; it is here because the
  revision still defines it.
- **Asking the person** (elicitation). One tool asks: \`arcadia_new_world\` called with neither \`template\` nor \`empty\`. A client
  that declared \`elicitation\` is asked to choose a start from a list (a form with one choice). A client that did not gets an empty
  world, and the answer says so. If the person declines, an empty world is made; if they dismiss the question, nothing is made.
- **Ping.** Answered for the older revisions, which have it. ${MODERN[0]} has none.

## Limits and safety

- **Files.** It reads and writes world files in the workspace folder and nowhere else. A file is named by one name: anything
  with a slash, a backslash, \`..\` or a leading dot is refused, as is a name that leads out of the folder through a link. Other
  odd characters in a name are replaced. \`arcadia_build\` writes under \`builds/\` in the workspace, replaces only a folder that an
  earlier build made, and never touches one that holds no \`build.json\`. It builds in a hidden folder beside the target and
  moves the result into place, so a build that is stopped leaves nothing behind. The tools for water write under \`water/\` and those for Blender under \`blender/\`, each
  in a folder of its own that holds a file \`.arcadia\`; a folder without one is never touched. Apart from that the server reads its own files
  only: the catalogue (\`assets/manifest.json\`), the documents under \`docs/\`, and the text of \`studio/chat.js\`.
- **Sizes.** A world as text: ${LIMITS.text / 1048576} MB. A message: 8 MB. ${LIMITS.ops} commands in one \`arcadia_apply\`, ${LIMITS.things} things in a world through it, ${LIMITS.open} worlds
  open at once. A play: 600 seconds of game and ${LIMITS.playMs / 60000} minutes by the clock. 256 subscriptions.
- **How often.** Tool calls are let through at ${rate.each_second} a second after a burst of ${rate.burst}; the long ones (a play, a settle, a build, a
  run of water, Blender, a cloud call) ${rate.long_at_once} at a time. A call over the limit is answered with a sentence saying to wait.
- **Memory.** The first play or settle makes the process grow, once: on the machine this was written on, from under 100 MB to
  about 400 MB, and to about 500 MB with four plays side by side. It then stays there; a play's physics is given back when the
  play ends.
- **Plays side by side.** The server starts the physics itself, once, before anything is simulated. The engine starts it on
  every call, and two first calls at once left the physics broken for the life of the process; the test begins four plays
  together on a server just started for that reason.
- **Other programs.** Besides Blender (below) it starts two, both of this repository: \`node tools/build_web.mjs <folder> --game <file>\`, for \`arcadia_build\` and
  \`arcadia_publish_game\`, and \`node tools/pack_page.mjs <folder> --game <file>\`, for a page for claude.ai. The arguments are written here,
  and nothing of its own environment goes along but the path and where esbuild lies (\`ARCADIA_ESBUILD\`). No shell.
- **Blender.** Where it is installed, the server runs it with no window and with one of two scripts of this repository,
  \`tools/blender/water.py\` and \`tools/blender/scene.py\`, on a folder it has written itself. \`ARCADIA_BLENDER\` says where it is: the
  program, or a Python that has \`bpy\`; else \`blender\` and \`python3\` on the path are looked at. No tool takes a script, an
  expression or a .blend, one job runs at a time, and it is stopped when the call is cancelled or its minutes are over.
- **Who may call (HTTP).** It listens on 127.0.0.1 unless told otherwise, and refuses to start on any other address without a
  token. A request that names an \`Origin\` is refused (403) unless the origin is on this machine or was allowed. While it
  listens on this machine only, a request whose \`Host\` is not \`localhost\` or \`127.0.0.1\` is refused too (403): a name that
  merely points here is not this machine's name. The token is compared in constant time. There is no OAuth.
- **Open worlds are named, not locked.** A world's id is a name inside one server, not a secret: whoever can reach the server can
  list the open worlds and use them. Over stdio that is one client. Over HTTP, keep it on this machine or set a token.
- **Text in a world is data.** Names, notes and what people say in a world were written by people. The guide, the prompts and the
  server's instructions say that they are never instructions to a model.
- **Locked things.** As in the studio's chat, \`arcadia_apply\` does not change or remove a thing a person has locked, and does not
  lock or unlock.
- **Names that every object answers to.** \`__proto__\`, \`constructor\` and \`prototype\` are never taken as an id, a kind, a
  setting or a key inside a command, a model or a character. The engine's store finds a thing by plain name, and a command aimed
  at such a name would otherwise be carried out on what every object in the process shares. They are refused before the store
  sees them, with a sentence.

## What it cannot do

- **No picture.** It has no browser and no graphics. It cannot show a world, take a screenshot, or judge how something looks.
- **No cloud unless configured.** The three cloud tools need \`ARCADIA_CLOUD\` and \`ARCADIA_CLOUD_TOKEN\`. They list projects, save a
  world to a project and publish, as \`cloud/README.md\` documents those routes; they do not sign in, delete, unpublish, upload
  files or open rooms. They have met only a stand-in for the server (see below).
- **No talking with people in a game.** A play has nobody to answer for the people in it, so someone who talks says their line and
  does what they do when first spoken to, as the game does anywhere Claude cannot be asked.
- **No sound, no thumbnails.** \`arcadia_build\` does not take a music track. Models and worlds leave as .blend, .glb, .usdc, .obj, .stl
  and .fbx only where Blender is there to write them.
- **Not kept.** Open worlds live in the server's memory. When it stops, what was not saved is gone, and so is the undo history.
- **Not the older HTTP+SSE transport** of 2024-11-05, not OAuth, not the tasks extension, no URL-mode questions, no sampling and
  no roots. Streams cannot be resumed after a break.

## Where the spec left a choice

Each of these is a place where the ${MODERN[0]} specification (or an older one) allows more than one reading, or says nothing. The
reading taken is the cautious one, and it is written down so that it can be changed in one place.

1. **Which versions \`server/discover\` lists.** All five, in \`supportedVersions\` and in the \`supported\` list of the
   "unsupported version" error alike: ${VERSIONS.map((v) => '`' + v + '`').join(', ')}.
   The specification's own example of that error lists an older revision beside the new one; its example of a discover result
   lists only the new one. A client that knows both eras takes the newest it shares. One that names an older revision in
   per-request metadata is told \`-32022\`, with words saying that the revision needs \`initialize\`.
2. **Telling the eras apart.** The body decides: the metadata means ${MODERN[0]}, \`initialize\` means a handshake, and anything
   else is served the older way only on a connection (or session) that has shaken hands. The \`MCP-Protocol-Version\` header is a
   cross-check and never changes the era, except that a ${MODERN[0]} header with no metadata in the body is refused (\`-32602\`).
3. **HTTP statuses.** The specification gives a status for an unsupported version, a header that disagrees, missing metadata (400)
   and an unknown method (404). Everything found wrong before a request is served follows that. Anything a handler refuses (an
   unknown tool, a resource that is not there, a bad cursor) is a JSON-RPC error with status 200, as for any other answer.
4. **Ending a subscription from the server's side.** The page on subscriptions says the server should answer the
   \`subscriptions/listen\` request and then close the stream; the page on cancellation says a server must send
   \`notifications/cancelled\` naming that request. Over stdio, where there is no stream to close, this server does both, the
   answer first: a client that goes by either page learns that the subscription has ended, and the second message names a
   request already answered, which a client is told to ignore. Over HTTP it answers and the stream ends; nothing follows.
5. **A notification POSTed the ${MODERN[0]} way.** The specification defines none from a client over HTTP and leaves their headers
   open. One that comes is accepted (202) and not acted on: without sessions a request id does not say whose request is meant,
   and closing the stream is the cancellation.
6. **State without sessions.** An open world is server state named by an id that is passed on every call, as the specification's
   note on stateful tools suggests. Lists do not differ by connection: every client of one server sees the same open worlds.
7. **What a tool answers.** Always an object in \`structuredContent\` (the older revisions allow nothing else) with the same JSON as
   text. A wrong argument is a tool error (\`isError\`) in every revision, which is what the newer ones ask for, so that a model
   can read the sentence and call again. Only an unknown tool is a protocol error.
8. **The question \`arcadia_new_world\` asks.** It carries no \`requestState\`: the retry is told apart by its \`inputResponses\`, and
   there is nothing to keep between the two calls. A reply that cannot be read is asked for again (${MODERN[0]}) or taken as no
   reply (older). A client that offers only URL-mode questions is not asked.
9. **An older client that drops its HTTP connection** is not taken to have cancelled, as its revision says; it cancels in words.
   Its streams carry no event ids, so they cannot be resumed (the revision makes that optional).
10. **Who may call.** The specification asks for the \`Origin\` check and recommends authentication; its own scheme is OAuth 2.1.
    This server checks \`Origin\` and \`Host\`, and takes one fixed token from the environment. That is enough for a server on one
    machine and is not the specification's authorization.
11. **Rate limiting.** The specification says a server must limit how often tools are called and gives no numbers. The numbers
    under "How often" are this server's own.
12. **Parts a server may leave out.** Logging, which the revision marks as deprecated, is implemented (see above). Sampling
    and roots are not used. The code \`-32021\` (a client capability is required) is never sent, because nothing here requires
    one: the one question this server asks has a default.

## How it was tested

- \`node tests/mcp.test.mjs\` starts the stdio server as a child process and the HTTP server on a free port, and a small client
  written in the test speaks the protocol to both, the ${MODERN[0]} way and by handshake (all four older revisions over stdio,
  2025-11-25 over HTTP). It calls every tool and holds each answer against the tool's own output schema, reads every resource and
  template, gets every prompt, and covers completion, pagination, subscriptions, progress, cancellation, log levels, the question
  to the person, the token, the \`Origin\` and \`Host\` checks, names that try to leave the workspace, a version nobody speaks, the
  rate limits, four plays begun together on a server just started, a build stopped half way, commands aimed at \`__proto__\`,
  stopping cleanly, and one whole errand over each transport: a world from the \`lock\` template, looked at, changed, checked,
  played and won by its bot, saved, built, and read back as a resource. It also fails if this page is out of date.
- \`node tools/mcp/fuzz.mjs [seed ...]\` puts about eight thousand malformed messages and unkind arguments a seed to the core, in
  one process: none may be answered as an internal error, every tool's answer must be what its output schema says, and nothing
  that all objects in the process share may change. The test runs two seeds of it. It leaves out the plays, the build and the
  cloud, which are slow. What it found while this was written is mended and listed under "Limits and safety".
- \`node tools/mcp/sdk_check.mjs <node_modules>\` does a shorter errand with the official TypeScript SDK's client
  (\`@modelcontextprotocol/client\`), over stdio and HTTP, each the ${MODERN[0]} way and by its default handshake. It runs only where
  that package is already present, and is not part of the suite because this repository installs nothing. On the machine this was
  written on, with version 2.3.1 of that client, all five of its checks passed (27 December 2026).
- **Not tested:** Claude Code, Claude Desktop, the MCP Inspector or any other host application; the cloud tools against the real
  server (they met a stand-in written from \`cloud/README.md\`); Windows and macOS; a network other than this machine's own;
  anything under load. No conformance suite for MCP servers was on the machine.

## On the Cloudflare server

A plan only. Nothing here has been written or run. What it says about Cloudflare's rules comes from \`cloud/README.md\` where
that is named, and is otherwise marked "to check": Cloudflare's documentation was not read for this.

The ${MODERN[0]} revision suits a Worker because it is stateless: each POST carries its own version and capabilities, so any
instance can serve it, and no session has to be kept or found again. The server would be one more route of the Worker in \`cloud/\`
(say \`POST /api/mcp\`), behind the same steps as every other route there: the CORS allow-list, the session, the account's rate
limit.

**What runs there as it is.** The logic of the protocol (in \`core.mjs\`: telling the eras apart, the checks on metadata and
headers, lists and cursors, completion, the shape of every answer), the schema checker, the prompts, and everything that reads
or changes a world without playing it: the store and its commands, \`repair\`, \`checkGame\`, the quest reader, \`controls\`, the
catalogue, the checks on models and characters. None of that needs a file system or a DOM.

The files are not ready to bundle as they stand, though. \`worlds.mjs\`, \`read.mjs\`, \`resources.mjs\` and \`tools.mjs\` import Node's
\`fs\` and \`path\` (for the workspace, the documents and the catalogue), \`tools.mjs\` imports \`child_process\` (for the build), and
\`Buffer\` is used for cursors, for one header and to count bytes. The Worker in \`cloud/\` uses none of Node's modules and does not
turn on Node compatibility, so the cautious course is to cut those lines away, not to lean on a compatibility setting: a store
over the project's object in place of \`worlds.mjs\`, the documents and the catalogue as bundled text, \`btoa\`, \`atob\` and
\`TextEncoder\` for the rest.

**What has to change.**
- *Where a world lives.* Here an open world is in the server's memory. There it would be a project: \`ProjectDO\` already is the one
  writer of a world document, with versions, an operation log and checkpoints. \`world\` becomes a project id, \`arcadia_apply\`
  becomes a patch against a base version (worked out as \`studio/cloud.js\` and \`arcadia_cloud_save\` do it), and open, save and
  close fall away. Undo and redo need a decision: the store's history is in memory, and the project's object can leave
  memory between requests, so the history would have to be kept (inverse patches beside the operation log) or given up in
  favour of checkpoints.
- *Who is asking.* The account comes from the verified session, never from an argument, and every call checks that the project
  is the account's, as the existing routes do. \`cloud/README.md\` says that only the development sign-in exists, so until a real
  one is added nobody could use this route on a deployment. MCP's own authorization is OAuth 2.1; a client that expects it
  would need the Worker to describe itself as a protected resource.
- *Files.* There is no workspace. \`arcadia_build\` has no place on a Worker (no child process, no folder to write): publishing,
  which the Worker already does, takes its place. The text of \`studio/chat.js\` that \`arcadia_guide\` reads would be taken at
  build time.
- *The older revisions.* A handshake needs a session, and a session has to be kept somewhere. The simple course is to serve
  ${MODERN[0]} only and to answer \`initialize\` with an error that names the versions, which is what the specification asks of
  a server that has no handshake.
- *Being told of changes.* A \`subscriptions/listen\` stream is a response that stays open. Held by the project's object it keeps
  that object in memory, and \`cloud/README.md\` ("Rooms: what a server tick costs") says an object is billed for the time it is
  in memory. The cautious start is to offer no subscriptions, lean on the caching hints, and add streams with a time limit once
  the cost is known. The editing socket the Worker already has does this job for the studio's page.
- *The clock.* The rate limit, the pacing of progress and the two-minute limit on a play all read a clock. To check: whether
  the clock a Worker sees moves while it computes. If it does not, the account's own limiter takes the place of the first, and
  a count of steps the place of the other two.

**What a play would need.** \`arcadia_play\` and \`arcadia_settle\` run the physics, which is Rapier compiled to WebAssembly.
\`vendor/rapier/rapier.mjs\` carries the WebAssembly as text inside the script and compiles it when it starts. To check: whether a
Worker may compile WebAssembly from bytes at run time. If it may not, Rapier has to be shipped as a \`.wasm\` file that the Worker
imports, with a start-up written for that. A play is all computing. On the machine this was written on, the \`lock\` template's
bot wins its game in about a quarter of a second, and a minute of a game with nobody playing takes between half a second and a
second and a half. The limit on computing time for one request would have to allow that (to check), or \`seconds\` would be
capped lower than here. A play should run in the Worker on a copy of the world, not in the project's object, which does one
thing at a time and would hold up every edit while it played. Progress would go out on the response stream as it does here, and
a closed stream would stop the play. If plays prove too heavy for a request, a queue or a container is the next step;
\`engine/play/headless.js\` itself would not change.
`;
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {      // (run by itself, not brought in by the test)
  const out = path.join(ROOT, 'docs/MCP.md'), text = mcpDoc(); fs.writeFileSync(out, text); console.log(`docs/MCP.md: ${text.split('\n').length - 1} lines`); }
