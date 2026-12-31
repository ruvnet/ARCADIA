# Shipping Arcadia: web, Mac, Windows, Linux, iOS, Android

The studio is one web page. Every way of shipping it wraps the same build.

## What has been tested, and what has not

| Piece | State |
|---|---|
| `tools/build_web.mjs` → `dist/web` | Built and tested here (27 Dec, build `4a41dc72466a`, 412 files, 42.7 MB). `pwa_test.mjs` opens it in headless Chrome with every other host refused, finds a manifest a browser can install from, sees the service worker take the page, then shuts the server and plays the alley offline: 10 of 10 checks. Two things it found, both left as they are: the page asks Google Fonts for its two typefaces and falls back to the system's when it cannot have them (offline, or behind a strict policy); and a template that was never opened before the network went has its code but not its models. |
| `platform/electron` | Written. Never run: Electron was not downloaded here. |
| `platform/tauri` | Written. Never compiled: it needs the system WebView libraries and the crates. |
| `platform/capacitor` | Written. Never synced: it needs Xcode or Android Studio. |
| Signing, notarising, store listings | Not started. They need your developer accounts. |

Treat the three shells as a first draft that should work, not as something proven.

## The web build

```
node tools/build_web.mjs            # -> dist/web, about 43 MB, binary forms of baked sets; ruv-FANN's WebAssembly included, with its licence
node tools/build_web.mjs out --text # the text forms instead (what the claude.ai page uses)
```

It copies every file the page can load, with three.js and Rapier from `vendor/` (no CDN), and adds:

- `manifest.webmanifest` and icons (`platform/web/icons`, drawn by `platform/web/icons.py`), so a browser offers to install it.
- `sw.js`, a service worker. It keeps the page and its code at the first visit (about 10 MB) and everything else the first time it is fetched. The page itself is asked of the network first, so a new build is picked up.
- `build.json`: the build's digest, file count and size.

Serve `dist/web` from any static host. On Cloudflare it is the Worker's static assets (`cloud/`); nothing has been deployed.

The only thing the page asks of another host is its fonts (Google Fonts). Without them it falls back to system fonts.

## One game by itself

```
node tools/build_web.mjs --game world.json            # -> dist/game: that world as a game, and only what it uses
node tools/build_web.mjs out --game dash              # a template, by its id
node tools/build_web.mjs out --game world.json --track music.mp3
```

The studio's own Publish step makes the same thing in the page, without this tool: [PUBLISHING.md](PUBLISHING.md) has the whole of it. `world.json` is what the studio's
World menu gives with "Copy world as text", saved to a file. The folder that comes out opens on the game's title card with nothing of the studio on the page, and holds the
world, what that world uses and nothing else ([engine/ship.js](../engine/ship.js) says what that is), and the libraries with their licences.

It installs under the game's own name and plays with the network gone, like the whole build. Put the folder on any static host. `--app` makes a project of it for the shells
below, set to the game's name, identifier, version and icon; `--bundle` puts its code in a handful of files; a name that ends in `.zip` gives an archive.

A world's text does not carry a track of music the world was given in the studio (that is kept in the browser that made it):
give the sound file with `--track`, or the game plays the style of music it names instead. The builder says which.

The page still contains the studio's code; it is put away, not removed. Whoever has to be thanked is named on its title card, under Credits, and in `CREDITS.txt`.

## Graphics in each shell

| Shell | Engine | WebGPU |
|---|---|---|
| Browser, PWA | The browser's | Where the browser has it; WebGL 2 otherwise (the Low tier). |
| Electron | Chromium | On by default on Mac and Windows. On Linux it is still behind a flag in Chromium: `main.js` passes the flag, and the page falls back to WebGL 2 if that is not enough. |
| Tauri, Windows | WebView2 (Chromium) | Yes. |
| Tauri, Mac and iOS | WKWebView | On macOS 26 and iOS 26 or later; WebGL 2 before that. |
| Tauri, Linux | WebKitGTK | WebGL 2. |
| Capacitor, iOS | WKWebView | As Tauri on iOS. |
| Capacitor, Android | Android System WebView | On Android 12 or later with a current WebView and a supported graphics chip; WebGL 2 otherwise. |

None of these was run here; the table is from the browser makers' own notes as of December 2026 (web.dev, the WebGPU implementation status page). The page chooses by asking the browser, so a shell without WebGPU still draws.

## Electron: Mac, Windows, Linux

```
cd platform/electron
npm install
npm start          # builds dist/web, opens the window
npm run dist       # installers for the machine you are on (electron-builder)
```

`main.js` serves the build to the window through a scheme of its own (`arcadia://`), with no Node access in the page. Links out of the studio open in the person's browser.

Building for another system: a Mac build needs a Mac. Windows and Linux builds can be cross-built with electron-builder's usual limits.

To ship: an Apple Developer ID and notarisation for Mac; a code-signing certificate for Windows.

## Tauri 2: Mac, Windows, Linux, iOS, Android

```
cd platform/tauri
npm install
npm run icons      # makes src-tauri/icons from platform/web/icons/icon-1024.png
npm run build      # desktop bundles for the machine you are on
npm run ios        # needs a Mac with Xcode; first run: npx tauri ios init
npm run android    # needs Android Studio; first run: npx tauri android init
```

The Rust side opens one window and nothing else; the studio uses no native commands. Tauri apps are a few megabytes plus the 41 MB build, against about 100 MB more for Electron.

## Capacitor 9: iOS and Android

```
cd platform/capacitor
npm install
npm run add:ios && npm run ios          # opens Xcode
npm run add:android && npm run android  # opens Android Studio
```

Capacitor 9 needs Node 24, Xcode 27 (iOS 16 or later) and Android Studio 2026.1, as its documentation said in December 2026.

Use either Tauri or Capacitor for phones, not both. Capacitor is the more travelled road to the app stores; Tauri keeps one toolchain for desktop and phone.

## Things to decide before a store build

- **The app's identifier.** The files say `io.ruv.arcadia`. Change it in `platform/electron/package.json`, `platform/tauri/src-tauri/tauri.conf.json` and `platform/capacitor/capacitor.config.json` if you want another.
- **Accounts.** Apple Developer Program (Mac, iOS), Google Play Console (Android), a Windows signing certificate.
- **Where worlds are kept.** The packaged studio keeps worlds in the app's own browser storage, as the web page does. Accounts and sync need the Cloudflare back end.
- **Chat.** Chat with Claude works inside claude.ai. A packaged app needs the back end's chat route and a key held on the server, never in the app.
