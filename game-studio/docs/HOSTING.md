# Hosting Arcadia on Cloudflare

Nothing described here has been done. No Cloudflare account was touched while building Arcadia, and nothing is deployed.
This is the plan the code was written for, with what has been tested locally marked as such.

## The pieces

| Piece | What it is | Where it would run |
|---|---|---|
| The studio | A static build of the page: `node tools/build_web.mjs dist/web --cloud https://api.example.com` (about 43 MB, 417 files) | Workers Static Assets or Pages, at something like `studio.example.com` |
| The server | `cloud/`: one Worker, three Durable Object classes, D1, R2, KV | A Worker, at something like `api.example.com` |
| A published game | The same static build, opened as `https://studio.example.com/?game=<address>` | Wherever the studio is; a second hostname such as `play.example.com` can point at the same build |

The page only talks to a server when it is told of one: the `--cloud` option writes `<meta name="arcadia:cloud" content="...">`
into the build. Without it (the claude.ai artifact, a build made with no option) the Cloud section, published games and
chat through the server are simply not there, and worlds are kept in the browser.

## What a person sees

- **World → Cloud**: sign in; *Save this world to the cloud*; from then on changes are sent by themselves, about a second
  after the last one, as small patches (only what changed). The section lists the account's projects: open, delete.
- **Another device**: sign in, open the project. If two devices change different things, both are kept, and each is brought
  the other's changes. If one changes a thing the other has deleted, nothing is forced: saving stops on that device, its
  copy stays open there, and the section says so.
- **Starting another world** (a template, a pasted world) while a project is open does not write over the project: the new
  world is kept in the browser until it is saved as a project of its own.
- **Publish** in the Cloud section (the Publish button in the bar leads there too, under "An address in Arcadia", where a server is connected): choose an address (3 to 63 small letters, digits, single hyphens) or leave it empty to be given one. The game
  is then at `?game=<address>` for anyone, with no account: a title card, Play, the game, a small menu. The world's own
  music track is uploaded with it. Publishing again replaces it; *Take it down* removes it. Either can take up to a minute to
  show, because the address is cached for 60 seconds.
- **Chat** outside claude.ai goes through the server (`studio/cloudchat.js`): the server holds the model key and counts each
  request against the account's allowance for the day. It needs a project (World → Cloud → Save), because that is what the
  request is counted against; before that, chat says so.
- **A mark on the World button** while the world is a project: green when it is saved, amber while a change is on its way,
  red when it is not being saved (the server cannot be reached, or the world was changed elsewhere in a way that no longer fits).
- **Pulse Studio in the Sound section** (`studio/pulse.js`). Pulse does not hand audio to a program. What it offers is a
  directory of songs and a link that opens Pulse with a direction already written. So: the studio writes a direction from the
  world (its title, brief, music style and place; the person can rewrite it), *Make the link* asks Pulse for the link through
  the server, and the person opens it, makes the music in Pulse, exports a file and brings it in with *Bring in a file*.
  Pulse's answer says what going on would cost there (a sketch was free; a minute of finished music was quoted at 19 Pulse
  credits on 27 Dec 2026). Nothing is made or charged by asking. The directory can be searched too; songs from outside
  directories come with a line saying their rights are unverified, and Arcadia only links to them.

## What has been tested, and how

| What | How | Result |
|---|---|---|
| The server by itself | `cd cloud && npm test`, inside the local Workers runtime | 131 tests |
| The studio's cloud module against a stand-in server that keeps the server's rules | `node tests/cloud.test.mjs` | 9 tests |
| The same module against the real Worker running locally | `cd cloud && npm run dev`, then a script of 21 checks | 21 of 21 |
| The page and the local Worker together in a browser: two devices and a visitor | `viewer/cloud_test.mjs` | see the mission log |
| What changed between two worlds, as a patch | `node tests/jsonpatch.test.mjs` | 6 tests |
| Chat through the server, against a scripted model | `node tests/cloudchat.test.mjs` | 6 tests |
| Pulse in the Sound section: the direction, the links, the wording of errors | `node tests/pulse.test.mjs` | 7 tests |
| What pulse.ruv.io really answers | by hand, read only, on 27 Dec 2026 (`cloud/README.md`, *What is mocked*) | shapes written down; the stand-in copies them |
| Anything on Cloudflare itself | not done | nothing is deployed |

The local stand-in for Claude answers with canned text: chat through the server has never asked a real model for anything.
The stand-in for Pulse answers in the shapes the real endpoint gave, with made-up songs; the Worker itself has never called
the real one.

## Before a first deploy: what is yours to decide

1. **Which Cloudflare account**, and the hostnames for the server, the studio and (if you want one) published games.
2. **How people sign in.** The server signs people in by name only when it is told it is a development server and the request
   came from a local hostname. It has no production sign-in, on purpose: that choice (an identity provider, email links,
   Cloudflare Access) is yours, and `cloud/README.md` lists what each would take.
3. **The model key and the allowance.** The Worker needs a key for the model upstream as a secret (`AI_PROVIDER_KEY`, set
   with the CLI, never in a file that is committed and never in chat), a default model, and a daily token allowance per
   account. Read *Limits and costs that matter* in `cloud/README.md` first.
4. **Pulse Studio.** The Worker asks Pulse's public endpoint (`PULSE_MCP_URL`; set `ARCADIA_PULSE_MCP_URL` to an empty string
   to switch it off). It sends the tool's arguments and nothing about who is asking; what a person writes as a direction does
   go to Pulse, and the page says so. Skipping the export step would need a way for Pulse to hand finished audio to a
   program, which it does not offer today.
5. **Origins.** The server answers a studio at another origin only if that origin is listed (`ARCADIA_CORS_ORIGINS`).

`cloud/README.md`, *Before a first deploy*, has the full list for the server. Nothing in this repository runs a deploy.

## Running the two together on one machine

```
cd cloud && npm install && npm run setup     # once: a throwaway local key, the local database
npm run dev                                  # the server on http://127.0.0.1:8787, stand-ins for Claude and Pulse on 8799
# in another terminal, serve the repository root with any static server, then open:
#   http://127.0.0.1:<port>/studio.html?cloud=http://127.0.0.1:8787
```

`?cloud=` does for a page served as it is what `--cloud` does for a build. The default CORS rule of the local server allows
`http://localhost:*` and `http://127.0.0.1:*`.

`?cloud=` is believed only on a developer's own machine (`localhost`, `127.0.0.1`, `[::1]`, a name ending in `.localhost` or
`.test`) or when it names the page's own origin. On a hosted page it is ignored and the page's own setting stands (the
`<meta name="arcadia:cloud">` that `--cloud` writes). The rule is in `studio/server.js`, with its tests in
`tests/cloud.test.mjs`. Without it a link could send someone, on a page they trust, to sign in to a server of the link's author's
choosing. For the same reason, set the server's CORS allow-list to the studio's own hostnames and nothing wider.
