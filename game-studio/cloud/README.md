# Arcadia cloud

The multi-tenant back end of the Arcadia game studio: one Cloudflare Worker, three
Durable Object classes, D1, R2 and KV.

**Status: local project. Nothing here has been deployed, and no Cloudflare account was
touched while building it.** Everything runs in the local Workers runtime (workerd) with
simulated D1, R2, KV and Durable Objects. The two outside services it talks to (Claude
through an AI Gateway-style upstream, and Pulse Studio) are replaced by a local mock.
Read [Before a first deploy](#before-a-first-deploy) before changing that.

Tenancy model: **account -> projects**. A project is one versioned JSON document (the
"world file", opaque to the server) plus assets, checkpoints, a chat log and optional
realtime rooms.

- [Run and test locally](#run-and-test-locally)
- [Architecture](#architecture)
- [Routes](#routes)
- [Realtime protocols](#realtime-protocols)
- [Data model](#data-model)
- [Auth](#auth)
- [Limits and costs that matter](#limits-and-costs-that-matter)
- [Publishing and custom hostnames](#publishing-and-custom-hostnames)
- [Pulse Studio](#pulse-studio)
- [What is mocked, what was verified](#what-is-mocked-what-was-verified)
- [Before a first deploy](#before-a-first-deploy)
- [Where this deviates from the research note](#where-this-deviates-from-the-research-note)
- [Layout](#layout)

Numbers quoted from "the research note" come from
`research_notes/Arcadia game studio SOTA/cloudflare_multitenant_platform.md` (list prices
and limits as read on 2026-12-26). Re-check them against Cloudflare's pages before
budgeting.

## Run and test locally

Needs Node 22.19 or later. No Cloudflare account, no login.

```sh
npm install
npm test            # 131 tests, inside the Workers runtime, 10 to 15 s on two cores
npm run setup       # once: creates .dev.vars with a random local key, applies D1 migrations locally
npm run dev         # mock upstreams on 127.0.0.1:8799 + the API on http://127.0.0.1:8787
npm run smoke       # in another terminal: drives the running API through the SDK (HTTP + WebSocket)
npm run typecheck   # generates binding types, then tsc
npm run build       # production build into .cloudflare/output (uploads nothing, needs no credentials)
```

Try it by hand:

```sh
TOKEN=$(curl -s -X POST http://127.0.0.1:8787/api/dev/login \
  -H 'content-type: application/json' -d '{"name":"ada"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s -X POST http://127.0.0.1:8787/api/projects -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"name":"Yard","world":{"entities":[]}}'
```

Other entry points: `npm run dev:api` (API only, no mock), `npm run mock` (mock only),
`npm run migrate:local`, `npm run test:watch`. `node scripts/dev.mjs --host 0.0.0.0` makes
the API reachable from a phone on the same network. Only do that on a network you trust:
the dev login has no password, and the Vite dev server also serves its own debug and
local-data endpoints (`/__debug`, `/cdn-cgi/local/explorer/api`) on that port.

To let a studio served from another origin call the local API, list its origin:
`ARCADIA_CORS_ORIGINS="https://my-studio.example" npm run dev` (the default allows
`http://localhost:*` and `http://127.0.0.1:*`).

### Toolchain

- **CLI: `cf` 1.4.0** (Cloudflare's CLI, GA since December 2026), installed from npm as a
  dev dependency, with a typed `cloudflare.config.ts`. `cf dev` and `cf build` delegate to
  Vite 8 with `@cloudflare/vite-plugin` 2. Wrangler is not used and there is no Wrangler
  configuration file.
- **Tests: Vitest 5 with `@cloudflare/vitest-plugin`** (the renamed
  `@cloudflare/vitest-pool-workers`). Tests run inside workerd against the real Worker and
  Durable Objects.
- `scripts/cf.mjs` runs `cf` with telemetry off (`DO_NOT_TRACK=1`,
  `CF_SEND_TELEMETRY=false`) and without Miniflare's download of request metadata
  (`CLOUDFLARE_CF_FETCH_ENABLED=false`), so local work stays offline. In an interactive
  terminal `cf` may still check the npm registry for a newer version of itself once a day.
- There is deliberately **no deploy script** in `package.json`.

## Architecture

```
        Studio (browser)                               Players, anyone
   HTTPS + WebSocket, session token                    HTTPS, GET only, no session
               |                                               |
               v                                               v
+------------------------------------------------------------------------------------+
|  Worker "arcadia-cloud"                                              src/index.ts  |
|                                                                                    |
|  /api/*      CORS allow-list -> route -> session -> rate limit -> handler          |
|  /play/*     published games            } public, read-only,                       |
|  /catalog/*  stock assets               } Access-Control-Allow-Origin: *           |
+---+---------------+----------------+-----------+-------------+---------------+-----+
    |               |                |           |             |               |
    v               v                v           v             v               v
+-----------+ +--------------+ +-----------+ +--------+ +-------------+ +-----------------+
| AccountDO | | ProjectDO    | | RoomDO    | | D1     | | R2 BUCKET   | | KV              |
| account:  | | account:<a>: | | room:     | | "DB"   | | accounts/   | | ROUTES          |
|  <a>      | |  project:<p> | |  <name>   | |        | |  <a>/...    | |  route:<slug>   |
|           | |              | |           | | accts  | | catalog/... | | CACHE           |
| rate      | | world + ver. | | players   | | ident. | |             | |  pulse:v1:...   |
|  bucket   | | op log       | | relay     | | proj.  | | assets,     | |                 |
| daily     | | checkpoints  | | optional  | | assets | | published   | | slug routes,    |
|  token    | | chat log     | |  tick     | | public.| | snapshots,  | | Pulse search    |
|  budget   | | live sockets | | sockets   | |        | | stock       | | cache           |
+-----------+ +--------------+ +-----------+ +--------+ +-------------+ +-----------------+
   SQLite        SQLite, hibernatable WebSockets          (all three DO classes are SQLite-backed)

Outbound, server-side only (URLs and keys come from bindings):
   Worker --> AI Gateway-style upstream (Anthropic Messages API)     chat proxy
   Worker --> Pulse Studio MCP endpoint (JSON-RPC tools/call)        pulse proxy
```

How the pieces divide the work:

- **The Worker** is stateless. It authenticates, applies the CORS allow-list and the
  rate limit, checks project ownership in D1, and talks to the Durable Objects over RPC.
- **AccountDO** (one per account) is the control plane of a tenant: the hard rate limit
  and the hard daily token budget.
- **ProjectDO** (one per project) is the single writer of a world document. Optimistic
  concurrency needs no locks because the object handles one call at a time.
- **RoomDO** (one per room) relays multiplayer messages.
- **D1** holds only what must be listed or unique across the platform.
- **R2** holds bytes; **KV** holds the read-mostly slug routes and a cache.

### How tenant isolation is enforced

1. The tenant is the account id inside the verified session token. It is never read from
   a URL, a header or a body.
2. Every D1 statement that touches tenant data has `account_id = ?` in its `WHERE` clause.
   A project of another account and a project that does not exist produce the same 404
   with the same body.
3. Durable Object names and R2 keys are built in one file (`src/ids.ts`) and start with
   the account id: `account:<a>:project:<p>`, `accounts/<a>/projects/<p>/assets/<id>`.
   A handler cannot name another tenant's object.
4. ProjectDO checks the identity passed with every call against its own name and against
   what it stored on first use, and refuses a mismatch.
5. Two things are shared on purpose: the stock catalog (read-only) and rooms (players
   from different accounts meet there; they only ever see a per-connection id and a
   display name, never an account id).

`test/tenancy.test.ts` exercises all of this with two accounts.

## Routes

All bodies are JSON unless noted. Errors look like
`{"error":{"code":"version_conflict","message":"...","version":7}}`; `code` is stable.
"Cost" is the weight of one request against the account's rate limit.

### Public (no session)

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | `{ok, service, api, runtime, auth}`; `auth` lists the sign-in methods on offer |
| POST | `/api/dev/login` | `{name}` -> `{token, expiresAt, account}`. Exists only when `DEV_AUTH` is `"true"` **and** the request came in on a local hostname; otherwise 404 |
| GET | `/play/:slug` | Published game: `{slug, title, version, publishedAt, runtime:{version, current}, assets, catalog, world}`. `ETag`, `Cache-Control: public, max-age=60` |
| GET | `/play/:slug/assets/:asset` | An asset of a published project, while it is published. Immutable cache headers |
| GET | `/catalog/<key>` | A stock asset. `Cache-Control: public, max-age=86400` |

### Session required (`Authorization: Bearer <token>`)

| Method | Path | Cost | What it does |
| --- | --- | --- | --- |
| GET | `/api/me` | 1 | Account, today's token usage, storage used, limits |
| GET | `/api/projects` | 1 | The caller's projects (version here may lag by up to 30 s) |
| POST | `/api/projects` | 2 | `{name, description?, world?}` -> 201 `{project}`; world starts at version 1 |
| GET | `/api/projects/:id` | 1 | Project with exact version, checkpoint count, live connections |
| PATCH | `/api/projects/:id` | 1 | `{name?, description?}` |
| DELETE | `/api/projects/:id` | 5 | Deletes the project, its objects, its published game; disconnects editors |
| GET | `/api/projects/:id/world` | 1 | `{version, world}`; `ETag: "v<version>"`, honours `If-None-Match` |
| POST | `/api/projects/:id/patch` | 1 | `{base, patch}` with an RFC 6902 patch. 200 `{version}`; **409** `version_conflict` with the current `version`; 422 `patch_failed` with `index`; 413 `world_too_large` |
| GET | `/api/projects/:id/ops?since=&limit=` | 1 | Operation log after version `since`: `{version, complete, ops[]}` |
| GET | `/api/projects/:id/checkpoints` | 1 | `{checkpoints[]}` |
| POST | `/api/projects/:id/checkpoints` | 2 | `{label}` -> 201 `{checkpoint}` (a full copy of the world) |
| POST | `/api/projects/:id/checkpoints/:cid/restore` | 2 | `{base?}` -> `{version, checkpoint}`; the restore is a new version |
| DELETE | `/api/projects/:id/checkpoints/:cid` | 1 | 204 |
| GET | `/api/projects/:id/live` | 2 | WebSocket: accepted patches and presence, see below |
| GET | `/api/projects/:id/assets?kind=` | 1 | `{assets[]}` |
| POST | `/api/projects/:id/assets?name=` | 5 | Raw file body, `Content-Type` and `Content-Length` required -> 201 `{asset}` |
| POST | `/api/projects/:id/audio?name=&title=&credits=&license=&sourceUrl=` | 5 | Audio exported from Pulse Studio; same limits, audio types only, provenance stored |
| GET | `/api/projects/:id/assets/:asset` | 0.25 | The bytes. `ETag`, `Range`, `Cache-Control: private, max-age=31536000, immutable` |
| DELETE | `/api/projects/:id/assets/:asset` | 1 | 204 |
| GET | `/api/catalog?prefix=&cursor=&limit=` | 1 | Lists stock assets (there is no route that writes the catalog) |
| POST | `/api/projects/:id/chat` | 10 | Anthropic Messages request, proxied; streams when `stream: true`. 429 `token_budget_exceeded` when the day's budget cannot cover it |
| GET | `/api/projects/:id/chat?limit=&before=` | 1 | The project's chat log, newest first |
| POST | `/api/projects/:id/publish` | 5 | `{slug?, runtime?, title?}` -> `{slug, version, url}`; 409 `slug_taken` |
| GET | `/api/projects/:id/publish` | 1 | `{published}` or `{published: null}` |
| DELETE | `/api/projects/:id/publish` | 2 | Unpublish, 204 |
| GET | `/api/pulse/search?q=&provider=&limit=` | 5 | `pulse_search_songs` on the Pulse MCP endpoint -> `{tool, arguments, data: {songs[], warnings[]}, result}`; `x-arcadia-cache: HIT\|MISS` |
| POST | `/api/pulse/plan` | 5 | `{mode, ...}` -> `pulse_lyria_plan` -> `{tool, arguments, data: {url, status, credits}, result}` (prepares a review link, spends nothing) |
| GET | `/api/rooms/:room` | 1 | `{room, exists, players, maxPlayers, tickHz, ticking}` |
| GET | `/api/rooms/:room/ws?max=&tick=` | 2 | WebSocket: multiplayer room, see below |

Responses carry `x-request-id`. API responses are `Cache-Control: no-store`.
A rate-limited request gets 429 `rate_limited` with `Retry-After`.

Upload types: `model/gltf-binary`, `model/gltf+json`, `application/json`, `image/png`,
`image/jpeg`, `image/webp`, `image/ktx2`, `audio/wav`, `audio/mpeg`, `audio/ogg`,
`audio/flac`, `audio/mp4`, and `application/octet-stream` for `.bin .glb .ktx2 .basis
.drc`. The first bytes are checked against the declared type. HTML, SVG and scripts are
refused, and every stored object is served with `nosniff` and a sandboxing CSP.

### Chat request rules

The chat route forwards `model`, `max_tokens`, `stream`, `system`, `messages`,
`temperature`, `top_p`, `top_k`, `stop_sequences`, `tools`, `tool_choice` and `thinking`,
and drops everything else. `max_tokens` is clamped to the configured ceiling. So that the
budget can be enforced before the call, it only accepts content whose cost it can bound:
text, inline base64 images, tool use and tool results. Images by URL, documents and
provider-run tools (web search and the like) are refused with 400.

## Realtime protocols

Browsers cannot set headers on a WebSocket, so the token travels as a subprotocol:
`new WebSocket(url, ["arcadia.v1", "arcadia.auth." + token])`. Other clients may use the
`Authorization` header. The token is never accepted from the URL. Sending the text
`ping` gets `pong` back without waking the Durable Object.

**Live editing** (`/api/projects/:id/live?client=<id>`), server to client:

```jsonc
{"type":"hello","version":7,"you":{"clientId":"desk","name":"Ada"},"peers":[{"clientId":"phone","name":"Ada"}]}
{"type":"patch","version":8,"base":7,"actor":{"name":"Ada","clientId":"phone"},"patch":[ /* RFC 6902 */ ]}
{"type":"restore","version":9,"base":8,"checkpoint":{"id":3,"label":"before boss"},"actor":{...}}
{"type":"presence","event":"join"|"leave"|"update","peer":{"clientId":"phone","name":"Ada"},"data":{...}}
```

Client to server: `{"type":"presence","data":<up to 2 KB>}` only. Document changes go
through `POST .../patch` (so they are rate limited and size checked like everything
else); the socket carries the result to every editor, including the sender. Send the
`x-arcadia-client` header with patches to recognise your own. A project is edited by the
sessions of its one account today (several tabs or devices); sharing a project between
accounts is not built.

**Rooms** (`/api/rooms/:room/ws`), any signed-in account can join a room by name. The
first player sets `max` (players) and `tick` (Hz, 0 = off), within the platform ceilings.

```jsonc
// server -> client
{"type":"welcome","you":{"id":"a1b2c3d4","name":"Ann"},"config":{"maxPlayers":8,"tickHz":0},"players":[...],"states":{"<id>":...}}
{"type":"join"|"leave","player":{"id":"...","name":"..."}}
{"type":"state","from":"<id>","data":...}          // relay mode
{"type":"tick","seq":12,"t":1798271318925,"states":{"<id>":...}}   // tick mode: only players that changed
{"type":"event","from":"<id>","data":...}
{"type":"error","code":"room_full"|"message_too_large"|"rate_limited"|"invalid_json"|"unknown_type"|"text_only"}
// client -> server
{"type":"state","data":...}       // your latest state; small (2 KB by default)
{"type":"event","data":...,"to":"<id>"}   // "to" optional
```

A full room accepts the socket, sends `room_full` and closes with code 4001 (a browser
cannot read the status of a refused handshake). Close code 4004 on the live socket means
the project was deleted.

## Data model

### D1 (`migrations/0001_init.sql`)

| Table | Key | Holds |
| --- | --- | --- |
| `accounts` | `id` (UUID) | name, plan |
| `identities` | `(provider, subject)` | which external identity signs in to which account |
| `projects` | `id` (UUID) | `account_id`, name, description, cached version, timestamps |
| `assets` | `id` (UUID) | `account_id`, `project_id`, kind, name, type, size, status, provenance |
| `publications` | `slug` | `project_id` (unique), `account_id`, version, R2 key, runtime, title |

D1 is the authority for anything that must be unique or counted: slugs (primary key),
the project quota and the storage quota. Those two quotas are enforced with a single
`INSERT ... SELECT ... WHERE <count or sum is under the limit>`, so they cannot be raced.

### ProjectDO storage (SQLite inside each project's object)

| Table | Holds |
| --- | --- |
| `meta` | account id, project id, version of the stored snapshot |
| `snapshot` | the world as JSON, in 1 MiB BLOB chunks |
| `ops` | one row per accepted change: version, base, kind (`init`, `patch`, `restore`), actor, patch. The newest row's version is the current version |
| `checkpoints`, `checkpoint_chunks` | labelled full copies of the world |
| `chat` | role, content, model, tokens in and out |

A patch writes one `ops` row. The snapshot is rewritten every 32 patches (or 512 KB of
patches); a cold start loads the snapshot and replays the operations after it. JSON Patch
is applied copy-on-write (`src/lib/jsonpatch.ts`), so a failing patch leaves nothing
half-applied and the cost follows the size of the patch, not of the world. The last 500
operations are kept; the last 1,000 chat entries are kept.

### AccountDO storage

`settings` (the rate bucket and optional per-account limits) and `usage` (tokens and chat
requests per UTC day, 35 days).

### RoomDO storage

Only the room's settings while someone is in it. Player state lives in memory and in the
sockets' attachments, and everything is deleted when the last player leaves.

### R2 (`BUCKET`)

```
accounts/<accountId>/projects/<projectId>/assets/<assetId>        uploaded files (never overwritten)
accounts/<accountId>/projects/<projectId>/published/v<n>.json     published snapshots (last 3 kept)
catalog/<key>                                                     shared stock assets, read-only through the API
```

### KV

- `ROUTES`: `route:<slug>` -> `{a, p, v, key, runtime, title, at}` (account, project, version, snapshot key)
- `CACHE`: `pulse:v1:search:<sha256 of the search>` -> cached response, with a TTL

## Auth

`src/auth/` has two independent halves:

- **Identity providers** (`AuthProvider` in `types.ts`) prove who someone is and map the
  identity to an account row with `findOrCreateAccount(env, provider, subject, name)`.
  Only the dev provider exists.
- **Sessions** (`session.ts`): a compact HS256 JWT signed with `SESSION_SECRET`, verified
  on every request with one HMAC and no storage read. Unsigned and `alg: none` tokens are
  refused, and a missing or short secret fails closed (500), never falling back to a
  default. A token cannot be revoked before it expires (7 days by default), and a
  WebSocket opened with a valid token stays open after the token has expired.

Route handlers only see a `Session {accountId, name, provider, expiresAt}`. To add
passkeys or OAuth: implement `AuthProvider` with its own routes under
`/api/auth/<id>/...`, call `findOrCreateAccount` and `issueSession` once the identity is
verified, and add it to the list in `src/auth/index.ts`. To get revocation, replace
`verifySession` with a lookup; nothing else changes.

**The dev provider has no password.** It is guarded twice: the `DEV_AUTH` binding is
`"true"` only in the `development` and `test` modes of `cloudflare.config.ts`, and the
provider also refuses any request that did not arrive on a loopback, private-network,
`.localhost`, `.local` or `.test` hostname. A production build has `DEV_AUTH = "false"`,
which means that **until a real provider is added nobody can sign in to a deployment**.

## Limits and costs that matter

### Why the two hard limits live in a Durable Object

- **Rate limit.** Per the research note and Cloudflare's rate-limit binding page, the
  Workers Rate Limiting binding counts per Cloudflare location with eventually consistent
  local counters, so requests can exceed the configured limit, and each location has its
  own allowance. That makes it a good cheap outer layer and a poor only layer. Here every
  authenticated request asks the account's Durable Object (`AccountDO.hit`), which is
  single-threaded and strongly consistent: a token bucket, 600 requests per minute with a
  burst of 240 by default, weighted by route. The bucket is stored on every allowed
  request, because memory alone would be lost on eviction and hand out a fresh burst each
  time. If the object cannot be reached the request fails; it is never let through
  unmetered.
- **Daily token budget.** Per the research note, AI Gateway Policies (beta since
  2026-12-04) take up to 15 minutes to propagate, fail open when spend cannot be read,
  work from estimated cost, can be overshot by concurrent requests, and trust a metadata
  header that only the back end can vouch for. So before each model call `AccountDO.charge`
  books an upper bound for the request (bytes of the request body + a fixed allowance per
  inline image + `max_tokens`) against the day's budget and refuses with 429 if it does
  not fit; the upstream is then never called. Afterwards `settle` replaces the booking
  with the usage the upstream reported. If a stream is cut before usage arrives, the full
  booking stays (the budget errs on the safe side); if the upstream fails, it is returned.
  The bound rests on one assumption: text never tokenizes to more tokens than it has
  bytes. Content that would break it (URLs, documents, provider-run tools) is refused.
  The gateway policy remains useful as a second, independent guard.

Both limits can be set per account (`AccountDO.setLimits`); there is no HTTP route for
that on purpose (it is for operators or a billing webhook).

### Defaults (`src/config.ts`, override keys through the `LIMITS` binding)

| Limit | Default |
| --- | --- |
| API rate | 600 per minute, burst 240, per account |
| Daily token budget | 1,000,000 tokens per account per UTC day |
| `max_tokens` ceiling, chat body | 4,096 tokens, 1 MiB |
| Upload size | 50 MiB per file |
| Storage per account, assets per project | 1 GiB, 500 |
| Projects per account | 50 |
| World size, patch body, operations per patch, nesting | 4 MiB, 1 MiB, 2,000, 128 levels |
| Checkpoints per project | 50 |
| Live sockets per project | 16 |
| Other JSON bodies, URL | 64 KiB, 4,096 characters |
| Room players (default, ceiling), tick ceiling | 8, 32, 20 Hz |
| Room message size and rate | 2,048 bytes, 60 per second per player |
| Pulse search cache | 15 minutes |

### Platform limits that shaped the design (research note)

| Fact | Consequence here |
| --- | --- |
| Request bodies through a Worker: 100 MB on Free/Pro zones, 200 MB Business | Uploads through the Worker are capped (50 MiB default) and can never exceed the zone limit. Larger files need presigned direct-to-R2 uploads, which the Workers R2 binding cannot mint |
| Durable Object SQLite rows: 8 MB, with other pages citing 2 MB; D1 rows 2 MB | Worlds and checkpoints are stored in 1 MiB chunks |
| One Durable Object is single-threaded, soft limit about 1,000 requests/s | One object per project, account and room; never a global one |
| A Durable Object holds up to 32,768 hibernatable sockets; attachments up to 16,384 bytes | Sockets per project and players per room are capped far below; room messages are capped at 2 KB so a player's state fits its socket attachment |
| KV is eventually consistent; a stale value can be served for the cache TTL (minimum 30 s) | Slug ownership is decided in D1. KV is only the read path (read with a 60 s cache TTL). Unpublishing also deletes the snapshot from R2, so the game itself is gone at once; the assets of that project can stay readable through `/play/<slug>/assets/<id>` until the cached route expires, and anything a browser or CDN already cached was public and stays cached |
| D1 is single-threaded per database, 10 GB per database | Only small index rows go to D1; the hot path (patches) never writes to it, except a throttled "last edited" update at most every 30 s per project |
| Deploys can disconnect WebSockets (an active object may keep old code up to 300 s) | The SDK reconnects with backoff and jitter and reports a possible gap so the client can catch up from the op log |

### What an operation costs (research note, list prices; first units each month are included)

| Operation | Billable units |
| --- | --- |
| Any authenticated API call | 1 Worker request; 1 AccountDO request ($0.15 per million) and 1 SQLite row written ($1.00 per million) for the rate bucket; for project routes a D1 read of one or two rows ($0.001 per million rows) |
| Accepted patch | On top of that: 1 ProjectDO request and 1 row written. Every 32 patches the snapshot is rewritten (one row per MiB of world plus a few rows of bookkeeping). Broadcasts are outgoing WebSocket messages, which are free |
| Presence or room message | Incoming WebSocket messages are billed 20:1, so about $0.0075 per million |
| Upload / asset read | R2 Class A $4.50 per million / Class B $0.36 per million; storage $0.015 per GB-month, rising to $0.0185 in 2027; egress free |
| Publish / play | 1 KV write ($5.00 per million) / 1 KV read ($0.50 per million) + 1 R2 read |
| Stored world data | Durable Object SQLite $0.20 per GB-month, D1 $0.75 per GB-month, so bulk belongs in R2 |

Logs are billed by volume since December 2026 (research note), so the Worker logs only
unexpected errors.

### Rooms: what a server tick costs

A Durable Object is billed for the time it is in memory. A room in relay mode is event
driven on hibernatable sockets and can leave memory between messages; a room with a
running tick timer cannot. From the research note: an in-memory object accrues 0.128
GB-s per second, about **$0.0058 per room-hour or $4.13 per always-on room-month**; 1,000
rooms ticking around the clock would be about $4,100 a month in duration alone, while
Cloudflare's own example of 100 objects with 100 hibernatable sockets each comes to
$20.65 a month. So here the tick is opt-in per room, capped at 20 Hz, runs only while
state is arriving, and **stops by itself after 10 s without input** (`roomTickIdleMs`),
restarting on the next message. Use relay mode for lobbies, chat and turn-based play.

## Publishing and custom hostnames

`POST /api/projects/:id/publish` reads the world from the project's object, stores it as
`.../published/v<version>.json`, claims the slug in D1 and writes the KV route.
`GET /play/:slug` resolves the route and returns the snapshot plus `runtime.version` (the
runtime the game was published for) and `runtime.current` (what this deployment
recommends). Publishing makes every asset of that project readable through
`/play/:slug/assets/:id` by anyone who knows its id; other projects stay private.

**Design note: custom hostnames (not implemented).** Following the research note:

- Put published games on their **own registrable domain** (a separate zone from the
  studio and the API), so player pages never share an origin with an editing session.
- Give every game `https://<slug>.<games-domain>/` with one proxied wildcard DNS record
  and one `*.<games-domain>/*` route to a small "player" Worker. It maps hostname to slug
  and reads the same KV route this Worker writes; no per-game deployment is needed
  because games are data.
- For a customer's own domain use **Cloudflare for SaaS custom hostnames**: the customer
  adds a CNAME, the platform creates the custom hostname through the API, waits for
  validation, and stores `host:<hostname> -> slug` in KV. Route with `*/*` on the games
  zone, as Cloudflare recommends for hostnames whose own zone may also be on Cloudflare;
  the fallback origin can be a dummy record because the Worker is the origin.
- Cost and limits: 100 custom hostnames included, $0.10 per month each after that, 50,000
  maximum without Enterprise. Wildcard custom hostnames and custom metadata are
  Enterprise features, which is why the mapping lives in KV. That pricing suggests making
  custom domains a paid-plan feature.
- What this back end would gain: a `hostnames` table in D1 (hostname unique, project,
  validation status), two routes to add and remove a hostname, and the KV mapping.
  `/play/:slug` stays as the API the player Worker calls or imitates.

## Pulse Studio

Per the research (`ruvnet_ecosystem.md`): pulse.ruv.io is a browser music studio, not a
generation API. Its only open programmatic surface is a public MCP endpoint,
`POST https://pulse.ruv.io/api/mcp`, with two read-only tools (`pulse_search_songs`,
`pulse_lyria_plan`) and three resources, and it sends no CORS headers. So:

- Limits are Pulse's own (its tools' input schema): a search of 1 to 120 characters, 1 to
  50 results (12 unless asked), a prompt of at most 700 characters.
- `GET /api/pulse/search` and `POST /api/pulse/plan` call that endpoint from the Worker
  (JSON-RPC `tools/call`), which also gives the studio CORS. The request is built from
  scratch and contains only the tool arguments: no `Authorization`, no cookies, no
  account id. (Cloudflare itself adds a `CF-Worker` header naming the zone that made the
  request; that cannot be turned off.) Search results are cached in KV; the cache is
  shared between accounts because the key is the search and the value is catalogue data.
- Music still gets into a game the manual way: the user composes in Pulse Studio, exports
  a WAV or MP3, and `POST /api/projects/:id/audio` stores it as a project asset with
  provenance (`source`, `title`, `credits`, `license`, `sourceUrl`).
- `PULSE_MCP_URL` is a binding. Local development and tests point it at the mock;
  a production build points it at the real endpoint. Set `ARCADIA_PULSE_MCP_URL` to
  something else, or to an empty string to switch the proxy off (503).

Not done: reading the three `pulse://` resources, and the signed-in "private studio" MCP
tools, which need the user's own Pulse account.

## What is mocked, what was verified

**Mocked** (`scripts/mock-upstreams.mjs`, used by the tests and by `npm run dev`):

- *Claude / AI Gateway.* A local endpoint that speaks the Anthropic Messages wire format
  (JSON and SSE). Its answers and token counts are synthetic. No real model, gateway or
  key was ever used.
- *Pulse MCP.* A local JSON-RPC endpoint with the two tools. Its result shapes are the
  ones the real endpoint answered with on 2026-12-27 (`tools/list`, two searches and six
  plans, called by hand with curl; the plans generate nothing and spend nothing):
  `pulse_search_songs` -> `{songs: [{id, title, provider, url, rights, artist?, genre?,
  bpm?, bars?}], warnings: []}`, in `structuredContent` and again as JSON text;
  `pulse_lyria_plan` -> `{url, status, credits}`, where `url` is
  `https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=<the arguments, URL-encoded JSON>`,
  `status` was "Review in Pulse. Nothing generated or charged." and `credits` was 0 for
  `local` and `lab` and 19 for `cloud` with `seconds: 60`. A `style` with `mode: "local"`
  is refused as a tool error ("Choose Song Lab for local arrangement options."). The
  song titles and prices in the mock are made up. The proxy still passes the MCP result
  through untouched (`result`) next to the parsed copy (`data`), so a change of shape on
  Pulse's side reaches the studio rather than being hidden here.
- *Cloudflare.* D1, R2, KV, Durable Objects, hibernation and WebSockets are the local
  simulations in workerd/Miniflare. They do not reproduce KV's eventual consistency,
  the request-body limit of a zone, CPU and memory limits, billing, or real eviction
  timing (tests trigger eviction explicitly).

**Verified by running it** (see the final report for the exact results): the test suite;
a production-mode `cf build`; and a manual session against `cf dev` with curl and with
the SDK over real HTTP and WebSockets, including a 30 MiB upload and 500 concurrent
requests against the default rate limit.

**Not verified:** anything on Cloudflare's network (nothing was deployed, `cf deploy` was
never run, not even with `--dry-run`); the real Anthropic endpoint; the Worker itself
talking to the real Pulse endpoint (its shapes were read by hand, see above; the Worker
has only ever called the mock); load, latency and cost. (A real browser has since run the
SDK against `cf dev`: the studio's own cloud tests, `viewer/cloud_test.mjs`.)

The test run prints one line from the runtime, `disconnected: read end of pipe was
aborted`. It comes from the test that sends a body of unknown length and is refused with
411 before the body is read; it is not a failure.

## Before a first deploy

Nothing below has been done. The owner decides and runs it; `cf auth login` and
`cf deploy` are deliberately not wrapped in npm scripts.

**Decide**

1. **Cloudflare account and plan.** Which account. Durable Objects with SQLite work on
   the Free plan, with small quotas; Workers Paid is the realistic choice.
2. **Hostnames.** API hostname (for example `api.<domain>`), the studio's origin or
   origins (for the CORS allow-list), and where published games live (see the design
   note above). Add them to `cloudflare.config.ts` (`domains`).
3. **Data location.** `--primary-location-hint` or `--jurisdiction` for D1,
   `--location-hint` or a jurisdiction for R2. A jurisdiction cannot be changed later.
4. **Sign-in.** A production build has no way to sign in until a provider is added.
   Options the research lists: passkeys and social login with a D1-backed library, an
   OAuth flow, or a hosted identity provider; Cloudflare Access can gate a private alpha;
   Turnstile belongs on sign-up. Also decide session length and whether revocation is
   needed.
5. **Claude access.** Through AI Gateway: provider key sent with each request, or a key
   stored in the gateway (BYOK), or Unified Billing (the note warns of a limit of 200
   requests per minute per account there). Which model ids. Whether to add a gateway
   policy as a second budget guard (publishing the first policy turns on default-deny).
6. **Limits and prices.** Daily token budget, storage quota, upload size, rate limit,
   plans. The defaults above are placeholders, not a pricing decision.
7. **Pulse.** Whether proxying the public MCP endpoint from Arcadia is wanted and whether
   it needs its own rate limit; whether music found there may be reused in games (the
   research found no terms).
8. **Rooms.** Whether any signed-in account may open any room name (as now) or rooms
   should be tied to a published game.

**Do**

```sh
cf auth login                                   # a person, in a browser

cf d1 create --name arcadia --primary-location-hint <hint>
cf r2 buckets create --name arcadia-assets --location-hint <hint>
cf kv namespaces create --title arcadia-routes
cf kv namespaces create --title arcadia-cache

# AI Gateway: create a gateway in the dashboard or with the `cf ai-gateway gateways` commands,
# turn on authentication for it, and either store the Anthropic key in the gateway (BYOK) or keep
# it as the AI_PROVIDER_KEY secret. Its id goes into the upstream URL below.

export CLOUDFLARE_ACCOUNT_ID=...                # ids are read from the shell, not committed
export ARCADIA_D1_ID=...  ARCADIA_KV_ROUTES_ID=...  ARCADIA_KV_CACHE_ID=...
export ARCADIA_CORS_ORIGINS="https://studio.<domain>"
export ARCADIA_AI_UPSTREAM_URL="https://gateway.ai.cloudflare.com/v1/<ACCOUNT_ID>/<GATEWAY_ID>/anthropic/v1/messages"
export ARCADIA_AI_MODEL="<model id your upstream expects>"
export ARCADIA_AI_AUTH=provider-key             # or gateway-token, or both

cf d1 migrations apply "$ARCADIA_D1_ID"         # remote unless --local is given

# secrets.env (never commit): SESSION_SECRET=<32+ random characters>
#                             AI_PROVIDER_KEY=... and/or AI_GATEWAY_TOKEN=...
cf build
cf deploy --no-provision --secrets-file secrets.env
```

- `--no-provision` makes the deploy fail instead of creating storage that was not
  configured. Without ids, `cf deploy` would create D1, KV and R2 resources itself.
- With no `domains` (and no fetch triggers) in the configuration, the config type's
  documented default is `workersDev: true`, so a first deploy is reachable on
  `<worker>.<subdomain>.workers.dev`. Set `domains`, or `workersDev: false`, before
  deploying if that is not wanted.
- Every `bindings.secret()` in the configuration must have a value or `cf deploy`
  refuses; `ARCADIA_AI_AUTH` controls which of the two AI secrets is declared. Change a
  secret later with `cf workers secrets update <NAME> --worker arcadia-cloud`.
- Other variables: `ARCADIA_WORKER_NAME`, `ARCADIA_D1_NAME`, `ARCADIA_R2_BUCKET`,
  `ARCADIA_AI_ALLOWED_MODELS`, `ARCADIA_PULSE_MCP_URL`, `ARCADIA_RUNTIME_VERSION`. Limits
  are the `LIMITS` object in `cloudflare.config.ts`.
- Stock assets: upload them under `catalog/` in the bucket and keep the attribution the
  project promised for NVIDIA SimReady assets (CC BY 4.0) next to them.
- Add protection the Worker does not provide: WAF rate-limiting rules for the public
  routes and for floods of unauthenticated requests, and spending alerts for Workers and
  Durable Objects.
- After deploying: `GET /api/health` should report `"auth":[]` until a provider exists.

## Where this deviates from the research note

| Research recommendation | What was built | Why |
| --- | --- | --- |
| Presigned direct-to-R2 uploads, processed from R2 events | Uploads stream through the Worker, capped | The task asked for uploads through the Worker with limits. Fine up to the cap; larger files need the presigned path |
| Checkpoints in a per-project Cloudflare Artifacts repo (history, diff, fork) | Full copies in the project's own SQLite | Keeps to the requested products (Workers, DO, D1, R2, KV) and to what runs locally. No diff or fork |
| An Agents SDK chat agent per project | A stateless proxy route; the chat log is in ProjectDO | The task asked for a proxy with a budget. Tools are executed by the client |
| Call Claude through the Workers AI binding and gateway | `fetch` to a configurable Anthropic-format URL | Keeps the upstream replaceable and testable; matches the note's advice to use the platform's own provider key in production |
| Two-tier rate limiting: binding at the edge plus exact counters | Only the exact tier | The binding is an optimisation; it can be added in front without changing the rest |
| Published assets on an R2 custom domain with cache rules | Served by the Worker with immutable cache headers | Runs locally and needs no zone. Every public read is a Worker request until that is changed |
| App-level auth with passkeys or a hosted provider, Turnstile on sign-up | Dev login only, behind a pluggable interface | Provider choice is the owner's |
| Memberships and roles per tenant | One owner per account, no sharing | Out of scope for the first cut |
| Location hints, binary snapshots, resume tokens for rooms | JSON messages, no hint, client reconnects | "Multiplayer demos"; noted in the room cost section |
| Usage metering in Analytics Engine, billing loop | Exact counters in AccountDO only | No billing yet |

Followed as recommended: one Worker with tenant routing rather than per-tenant Workers;
D1 for the index, one SQLite Durable Object per project, per account and per room; KV
only for routing and cache; hard quotas in a per-tenant object; a chunked world document;
an append-only op log; hibernatable WebSockets; `cf` as the CLI.

## Layout

```
cloudflare.config.ts      bindings, Durable Object classes, per-mode settings
migrations/0001_init.sql  D1 schema
src/index.ts              entry: routing table, CORS, auth, rate limit
src/ids.ts                every Durable Object name, R2 key and KV key
src/config.ts             limits and their defaults
src/http.ts               errors, size-capped body readers, CORS helpers
src/router.ts             router and request context
src/auth/                 provider interface, sessions, dev provider, accounts
src/do/account.ts         AccountDO: rate limit, daily token budget
src/do/project.ts         ProjectDO: world, op log, checkpoints, chat log, live socket
src/do/room.ts            RoomDO: join/leave, relay, optional tick
src/routes/               projects, assets, chat, publish, pulse, rooms
src/lib/                  jsonpatch (RFC 6902), sse (stream usage), sniff (upload types)
client/arcadia-cloud.js   browser SDK: plain ES module, no build step
scripts/                  cf.mjs (offline cf), dev.mjs, dev-setup.mjs, mock-upstreams.mjs, smoke.mjs
test/                     131 tests in 11 files
```

### Client SDK

```js
import { ArcadiaCloud } from "./arcadia-cloud.js";

const cloud = new ArcadiaCloud({ baseUrl: "http://127.0.0.1:8787" });
await cloud.devLogin("Ada");                                   // local development only
const project = await cloud.createProject({ name: "Yard", world: { entities: [] } });

// Optimistic concurrency with retry: the callback runs again on the fresh world after a 409.
await cloud.patchWithRetry(project.id, (world) => [
  { op: "add", path: "/entities/-", value: { id: `tree-${world.entities.length}` } },
]);

// Live editing: patches from every tab, in order. onGap = fetch listOps() or the world again.
const live = cloud.live(project.id, {
  onPatch: ({ version, patch, actor }) => applyLocally(patch),
  onPresence: ({ event, peer, data }) => showCursor(peer, data),
  onGap: ({ have, current }) => resync(have, current),
});
await live.ready;
live.sendPresence({ cursor: [3, 4] });

const room = cloud.room("lobby-1", { maxPlayers: 4, onState: (from, data) => move(from, data) });
await room.ready;
room.sendState({ x: 1, y: 2 });
```

It also wraps checkpoints, assets and audio import, the catalog, chat (whole and
streamed), publishing, `play(slug)`, the Pulse proxy and room info. Errors are
`ArcadiaError` with `status`, `code`, `details` and `retryAfter`.
