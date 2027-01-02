// Films of what the engine draws, made in the browser and nowhere else. Two ways:
//   film    drawn picture by picture: the world waits for each one, so that it runs smoothly at any size and on any device, however long a picture takes
//   live    what is on the screen, as it happens, for as long as it runs
//
//   const F = createFilmer(E);
//   await F.can({ width, height, rate })                    -> { video: 'avc1...' | 'vp09...' | null }       null: this browser codes no films; pictures in a .zip it can always make
//   const r = await F.film({ width, height, rate, seconds, speed, fine, still, camera, over, tell })          -> { blob, name: 'mp4' | 'zip', seconds, frames, width, height, went (seconds of the world) }, or null if it was stopped
//       speed: how fast the world's time runs in it (0.25: slow motion)       fine: 0..1, how much room the file may take       still: true: pictures in a .zip
//       camera(u, t) -> { eye, target, fov } before each picture       over(ctx, w, h, t): draws on top of it       tell({ done, of, left }): left: seconds it will still take, about
//   F.live({ over }) ... const r = await F.cut()            F.stop()            F.on: false | 'film' | 'live'         F.since: seconds of a live one
import { createMp4 } from './mp4.js';
import { createZip } from '../zip.js';

const even = (v) => Math.max(2, Math.round(v / 2) * 2), wait = (ms = 0) => new Promise((go) => setTimeout(go, ms));
// how many bits a second: water is hard to put into few, for nothing in it stays where it was
const room = (w, h, rate, fine = 0.6) => Math.round(Math.min(90e6, w * h * Math.min(rate, 60) ** 0.85 * (0.10 + 0.34 * fine)));

export function createFilmer(E) {
  const F = { on: false, since: 0 }; let halted = false, L = null;
  const level = (w, h, r) => { const mb = Math.ceil(w / 16) * Math.ceil(h / 16), s = mb * r; return [[0x1f, 3600, 108000], [0x28, 8192, 245760], [0x2a, 8704, 522240], [0x32, 22080, 589824], [0x33, 36864, 983040], [0x34, 36864, 2073600]].find((q) => mb <= q[1] && s <= q[2])?.[0] || 0x34; }, hex = (n) => n.toString(16).padStart(2, '0').toUpperCase();
  const settings = async ({ width, height, rate, fine, live }) => {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null; const l = level(width, height, rate), base = { width, height, framerate: rate, bitrate: room(width, height, rate, fine), latencyMode: live ? 'realtime' : 'quality' };
    for (const codec of [`avc1.6400${hex(l)}`, `avc1.4D00${hex(l)}`, `avc1.42E0${hex(l)}`, 'vp09.00.51.08', 'vp09.00.41.08']) { const c = { ...base, codec, ...(codec[0] === 'a' ? { avc: { format: 'avc' } } : {}) }; try { const r = await VideoEncoder.isConfigSupported(c); if (r.supported) return c; } catch { /* not this one */ } }
    return null; };
  F.can = async (o) => ({ video: (await settings({ rate: 30, ...o, width: even(o.width), height: even(o.height) }))?.codec || null });

  // a coder that fills a film file, and says when it has enough to do
  const coder = (c) => {
    const M = createMp4({ width: c.width, height: c.height, codec: c.codec, rate: c.framerate }); let bad = null; const V = new VideoEncoder({ error: (e) => { bad = e; }, output: (k, meta) => { const b = new Uint8Array(k.byteLength); k.copyTo(b); if (meta?.decoderConfig) M.describe(meta.decoderConfig.description, meta.decoderConfig.colorSpace); M.add(b, { key: k.type === 'key', time: k.timestamp / 1e6, lasts: (k.duration || 1e6 / c.framerate) / 1e6 }); } }); V.configure(c);
    return { M, put: (f, key) => { if (bad) throw bad; V.encode(f, { keyFrame: key }); f.close(); }, get waits() { return V.encodeQueueSize; }, ease: async () => { while (V.encodeQueueSize > 3 && !bad) await wait(4); if (bad) throw bad; }, end: async () => { await V.flush(); V.close(); if (bad) throw bad; return new Blob(M.end(), { type: 'video/mp4' }); }, drop: () => { try { V.close(); } catch { /* it is closed */ } } }; };
  // the picture as it is taken: straight from the canvas, or laid on a sheet of its own where something is drawn over it, or its size is not a film's
  const sheet = (w, h) => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return { c, x: c.getContext('2d', { alpha: false }) }; };

  F.film = async (o) => {
    if (F.on) return null; F.on = 'film'; halted = false; const w = even(o.width), h = even(o.height), rate = o.rate || 30, n = Math.max(1, Math.round(o.seconds * rate)), step = (o.speed ?? 1) / rate, c = o.still ? null : await settings({ width: w, height: h, rate, fine: o.fine }), K = c ? coder(c) : null, S = o.over || !K ? sheet(w, h) : null, shots = [], was = { hold: E.hold, paused: E.paused, cam: E.fixedCam, tier: E.tier };
    const start = performance.now(); let drawn = 0, lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* a screen that goes dark halts the film until it is back */ }
    try {
      E.hold = true; E.paused = false; E.reel = { w, h }; if (o.camera) E.fixedCam = o.camera(0, 0); for (let i = 0; i < 3; i++) await E.shoot(0); const from = E.time;      // (what builds up from picture to picture has somewhere to begin)
      for (let i = 0; i < n && !halted; i++) {
        const t = i / rate; if (o.camera) E.fixedCam = o.camera(n > 1 ? i / (n - 1) : 0, t * (o.speed ?? 1)); let still = null;
        const done = E.shoot(i ? step : 0, (canvas) => { const f = { timestamp: Math.round(i * 1e6 / rate), duration: Math.round(1e6 / rate) }; if (S) { S.x.drawImage(canvas, 0, 0, w, h); o.over?.(S.x, w, h, t); } if (K) K.put(new VideoFrame(S ? S.c : canvas, f), i % (rate * 2) === 0); else still = true; });
        await done; if (still) shots.push([`${String(i + 1).padStart(4, '0')}.jpg`, new Uint8Array(await (await (S.c.convertToBlob ? S.c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }) : new Promise((go) => S.c.toBlob(go, 'image/jpeg', 0.92)))).arrayBuffer())]);
        if (K) await K.ease(); drawn = i + 1; const each = (performance.now() - start) / drawn; o.tell?.({ done: drawn, of: n, left: each * (n - drawn) / 1000 }); await wait(); }
      if (halted) { K?.drop(); return null; }
      return { blob: K ? await K.end() : await (async () => { const Z = createZip(); for (const [name, b] of shots) await Z.add(name, b); return Z.end(); })(), name: K ? 'mp4' : 'zip', codec: c?.codec || 'jpeg', seconds: n / rate, frames: n, width: w, height: h, went: E.time - from, took: (performance.now() - start) / 1000 };
    } catch (e) { K?.drop(); throw e; } finally { E.reel = null; E.hold = was.hold; E.paused = was.paused; E.fixedCam = was.cam; F.on = false; try { lock?.release(); } catch { /* it has gone */ } }
  };
  F.stop = () => { halted = true; if (L) { E.onShown = L.was; L.K.drop(); L = null; F.on = false; } };

  // as it happens: every picture that is shown is coded with the time it was shown at, thirty a second at most
  F.live = async ({ over = null, fine = 0.5, most = 1920 } = {}) => {
    if (F.on) return false; const canvas = E.canvas, k = Math.min(1, most / Math.max(canvas.width, canvas.height)), w = even(canvas.width * k), h = even(canvas.height * k), c = await settings({ width: w, height: h, rate: 30, fine, live: true }); if (!c || F.on) return false; F.on = 'live'; F.since = 0;
    const K = coder(c), S = sheet(w, h), from = performance.now(); let last = -1, n = 0, key = 0; L = { K, was: E.onShown, w, h };
    E.onShown = (dt) => { L?.was?.(dt); if (!L || L.K !== K) return; const t = (performance.now() - from) / 1000; if (t - last < 0.03 || K.waits > 6) return; last = t; const q = Math.max(w / canvas.width, h / canvas.height), dw = canvas.width * q, dh = canvas.height * q; S.x.drawImage(canvas, (w - dw) / 2, (h - dh) / 2, dw, dh); over?.(S.x, w, h, t); const first = !n++ || t - key > 2; if (first) key = t; try { K.put(new VideoFrame(S.c, { timestamp: Math.round(t * 1e6), duration: 33333 }), first); } catch (e) { console.error('the film broke off', e); F.stop(); } F.since = t; };
    return true;
  };
  F.cut = async () => { if (!L) return null; const { K, was, w, h } = L; E.onShown = was; L = null; const s = F.since; try { if (!K.M.frames && !K.waits && !s) { K.drop(); return null; } const blob = await K.end(); return { blob, name: 'mp4', seconds: s, frames: K.M.frames, width: w, height: h }; } finally { F.on = false; } };
  return F;
}
