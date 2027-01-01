// The sounds, measured: every effect, every style of music and every bed of air is played into a buffer (an OfflineAudioContext,
// faster than time) and the buffer is looked at: is it there, is it too loud, how long does it last, is it the same each time.
// Then a real context is opened with a real click, and the mixer is tried. Nobody listens: this says the signal is sane, not that
// it is pleasant.    node audio_test.mjs [outDir]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9300 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-audio';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const u = req.url.split('?')[0]; if (u === '/favicon.ico') { res.writeHead(204); res.end(); return; } if (u === '/__audio.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><meta charset="utf-8"><title>audio</title><body><button id="go" style="width:200px;height:80px">go</button></body>'); return; }
  const p = path.normalize(path.join(ROOT, decodeURIComponent(u))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox'] });
const page = await browser.newPage(); const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.goto(`http://127.0.0.1:${PORT}/__audio.html`);
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const dB = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');

// what a buffer holds: peak, loudness, where it starts and ends, the loudest twentieth of a second, how bright it is, a checksum
await page.evaluate(() => { window.look = (buf) => { const n = buf.length, rate = buf.sampleRate, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a; let peak = 0, q = 0, first = -1, last = -1, sum = 0, bad = 0, hash = 2166136261, zc = 0, prev = 0;
    const w = Math.floor(rate * 0.05); let best = 0, run = 0; const sq = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = (a[i] + b[i]) / 2, m = Math.max(Math.abs(a[i]), Math.abs(b[i])); if (!Number.isFinite(v)) bad++; if (m > peak) peak = m; q += v * v; sum += v; sq[i] = v * v; if (m > 0.002) { if (first < 0) first = i; last = i; } if ((v >= 0) !== (prev >= 0)) zc++; prev = v; hash = Math.imul(hash ^ Math.round(v * 32767), 16777619) >>> 0;
      run += sq[i]; if (i >= w) run -= sq[i - w]; if (i >= w - 1 && run > best) best = run; }
    return { seconds: n / rate, peak, rms: Math.sqrt(q / n), loud: Math.sqrt(best / w), first: first / rate, last: last / rate, dc: sum / n, bad, crossings: zc / (n / rate), hash }; };
  window.bars = (buf, len, t0 = 0.05) => { const a = buf.getChannelData(0), rate = buf.sampleRate, out = []; for (let s = t0; s + len <= buf.length / rate + 1e-6; s += len) { let q = 0; const i0 = Math.floor(s * rate), i1 = Math.min(buf.length, Math.floor((s + len) * rate)); for (let i = i0; i < i1; i++) q += a[i] * a[i]; out.push(Math.sqrt(q / Math.max(1, i1 - i0))); } return out; }; });

// ---- 1. every effect
const fx = await page.evaluate(async () => { const { play, SOUNDS } = await import('/engine/audio/sfx.js'), { rng } = await import('/engine/audio/synth.js'), out = {};
  const LONG = { toll: 7 }, one = async (name, o) => { const ctx = new OfflineAudioContext(2, 44100 * (LONG[name] || 3), 44100), end = play(ctx, ctx.destination, name, 0.01, { rand: rng(1), ...o }); return { ...window.look(await ctx.startRendering()), end }; };      // (a great bell rings for seconds, on purpose: it is listened to as long as it says it lasts)
  for (const name of SOUNDS) out[name] = await one(name, { strength: 0.7, material: 'wood' });
  for (const m of ['card', 'wood', 'metal', 'rubber', 'plastic', 'stone']) out['knock/' + m] = await one('knock', { strength: 0.7, material: m });
  out['knock/soft'] = await one('knock', { strength: 0.15, material: 'wood' }); out['knock/hard'] = await one('knock', { strength: 1, material: 'wood' }); out['coin/again'] = await one('coin', {}); out['coin/half'] = await one('coin', { gain: 0.5 }); out['coin/high'] = await one('coin', { pitch: 1.5 });
  return out; });
const names = Object.keys(fx), bad = names.filter((n) => fx[n].bad || !(fx[n].peak >= 0.02 && fx[n].peak <= 0.98) || !(fx[n].last - 0.01 >= 0.02 && fx[n].last < (n === 'toll' ? 6.2 : 2.4)) || fx[n].first > 0.06 || Math.abs(fx[n].dc) > 0.01 || fx[n].end < fx[n].last - 0.08);
console.log(names.map((n) => `    ${n.padEnd(13)} peak ${fx[n].peak.toFixed(2)}  loudest ${dB(fx[n].loud).padStart(6)} dB  ${(fx[n].last - 0.01).toFixed(2)} s`).join('\n'));
ok(`all ${names.length} effects sound: none silent, none clipped, each over when it says it is`, bad.length === 0, bad.map((n) => `${n} ${JSON.stringify(fx[n])}`).join(' | ').slice(0, 600));
const SOFT = ['footstep', 'click', 'tick', 'score'], louds = names.filter((n) => !n.includes('/') && !SOFT.includes(n)).map((n) => 20 * Math.log10(fx[n].loud)); ok('they are of a loudness with one another (the loudest twentieth of a second of each within 26 dB; steps, clicks and ticks are soft on purpose, and heard)', Math.max(...louds) - Math.min(...louds) < 26 && Math.max(...louds) < -5 && SOFT.every((n) => fx[n].loud > 0.004 && fx[n].loud < 0.05), `${Math.min(...louds).toFixed(1)} to ${Math.max(...louds).toFixed(1)} dB`);
ok('a harder knock is louder, and each material has its own voice', fx['knock/hard'].loud > fx['knock/soft'].loud * 2.5 && new Set(['card', 'wood', 'metal', 'rubber', 'plastic', 'stone'].map((m) => fx['knock/' + m].hash)).size === 6 && fx['knock/metal'].last > fx['knock/card'].last + 0.1 && fx['knock/rubber'].crossings < fx['knock/metal'].crossings, `soft ${dB(fx['knock/soft'].loud)} dB, hard ${dB(fx['knock/hard'].loud)} dB; metal rings ${fx['knock/metal'].last.toFixed(2)} s, card ${fx['knock/card'].last.toFixed(2)} s`);
ok('gain and pitch do what they say; the same call gives the same sound', Math.abs(fx['coin/half'].peak / fx['coin/again'].peak - 0.5) < 0.03 && fx['coin/high'].crossings > fx['coin/again'].crossings * 1.3 && fx.coin.hash === fx['coin/again'].hash, `half: ${(fx['coin/half'].peak / fx['coin/again'].peak).toFixed(2)}; crossings ${Math.round(fx['coin/again'].crossings)} -> ${Math.round(fx['coin/high'].crossings)} a second`);

// ---- 2. every style of music
const mus = await page.evaluate(async () => { const { renderMusic, MUSIC, barSeconds } = await import('/engine/audio/music.js'), out = {};
  for (const s of MUSIC) { const a = await renderMusic(s, 8, { seed: 1, intensity: 0.8 }), b = await renderMusic(s, 8, { seed: 1, intensity: 0.8 }), c = await renderMusic(s, 8, { seed: 2, intensity: 0.8 }), q = await renderMusic(s, 4, { seed: 1, intensity: 0 }), dry = await renderMusic(s, 4, { seed: 1, intensity: 0.8, reverb: false });
    const apart = (p, q) => { const x = p.getChannelData(0), y = q.getChannelData(0); let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i])); return m; }, dry2 = await renderMusic(s, 4, { seed: 1, intensity: 0.8, reverb: false });
    out[s] = { ...window.look(a), again: window.look(b).hash, other: window.look(c).hash, apart: apart(a, b), apartOther: apart(a, c), apartDry: apart(dry, dry2), bars: window.bars(a, barSeconds(s)), quiet: window.look(q).rms, dry: window.look(dry).rms, barLen: barSeconds(s) }; }
  return out; });
console.log(Object.keys(mus).map((s) => `    ${s.padEnd(8)} peak ${mus[s].peak.toFixed(2)}  rms ${dB(mus[s].rms).padStart(6)} dB  bars ${mus[s].bars.map((v) => dB(v)).join(' ')}  at nothing ${dB(mus[s].quiet)} dB  two renders apart ${mus[s].apart.toExponential(1)} (dry ${mus[s].apartDry.toExponential(1)})`).join('\n'));
const mb = Object.keys(mus).filter((s) => mus[s].bad || mus[s].peak > 1.36 || mus[s].peak < 0.05 || mus[s].bars.some((v) => v < 0.004) || mus[s].apart > 1e-4 || mus[s].apartOther < 0.01 || !(mus[s].quiet > 0.001) || Math.abs(mus[s].dc) > 0.01);
ok(`all ${Object.keys(mus).length} styles play: no bar silent, the same seed the same sound, another seed another`, mb.length === 0, mb.map((s) => `${s} ${JSON.stringify({ peak: mus[s].peak, bars: mus[s].bars.map((v) => +v.toFixed(4)), apart: mus[s].apart, apartDry: mus[s].apartDry, apartOther: mus[s].apartOther })}`).join(' | ').slice(0, 700));
const mr = Object.keys(mus).map((s) => 20 * Math.log10(mus[s].rms)); ok('the styles are of a loudness with one another (within 5 dB, about -20 dB), and none would clip at the music bus', Math.max(...mr) - Math.min(...mr) < 5 && Math.min(...mr) > -24 && Math.max(...mr) < -17 && Object.keys(mus).every((s) => mus[s].peak * 0.55 < 0.75), `${Math.min(...mr).toFixed(1)} to ${Math.max(...mr).toFixed(1)} dB; highest peak ${Math.max(...Object.keys(mus).map((s) => mus[s].peak)).toFixed(2)}`);

// ---- 3. every bed of air
const amb = await page.evaluate(async () => { const { renderAmbience, AMBIENCES } = await import('/engine/audio/ambience.js'), out = {}; for (const a of AMBIENCES) { const b = await renderAmbience(a, 12, { seed: 4 }); out[a] = { ...window.look(b), secs: window.bars(b, 1, 0) }; } return out; });
console.log(Object.keys(amb).map((a) => `    ${a.padEnd(8)} peak ${amb[a].peak.toFixed(2)}  rms ${dB(amb[a].rms).padStart(6)} dB  quietest second ${dB(Math.min(...amb[a].secs))} dB, loudest ${dB(Math.max(...amb[a].secs))} dB`).join('\n'));
const ab = Object.keys(amb).filter((a) => amb[a].bad || amb[a].peak > 0.6 || !(amb[a].rms > 0.003 && amb[a].rms < 0.12) || Math.min(...amb[a].secs.slice(1)) < 0.001);
ok(`all ${Object.keys(amb).length} beds of air are there the whole time and none is loud`, ab.length === 0, ab.map((a) => `${a} ${JSON.stringify({ peak: amb[a].peak, rms: amb[a].rms, min: Math.min(...amb[a].secs) })}`).join(' | '));

// ---- 4. a real context, opened by a real click
const before = await page.evaluate(async () => { const { createAudio } = await import('/engine/audio/audio.js'); const A = window.A = createAudio(); document.getElementById('go').addEventListener('click', () => { window.unlocked = A.unlock(); }); return { supported: A.supported, played: A.play('coin') }; });
await page.click('#go'); await new Promise((r) => setTimeout(r, 400));
const live = await page.evaluate(async () => { const A = window.A, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = { state: A.ctx?.state, ready: A.ready() };
  const loudest = async (ms) => { let m = 0; for (let t = 0; t < ms; t += 40) { m = Math.max(m, A.level()); await wait(40); } return m; };
  out.silence = await loudest(200); out.coin = A.play('coin'); out.twice = A.play('coin'); out.coinLevel = await loudest(350);
  A.listen([0, 0, 0], [1, 0, 0]); out.far = A.play('gem', { pos: [300, 0, 0] }); out.near = A.play('gem', { pos: [3, 0, 0] }); await wait(500);
  out.music = A.playMusic('arcade', { seed: 2 }); out.musicLevel = await loudest(1800); out.bar = A.music.bar; out.notes = A.music.notes; out.style = A.music.style;
  A.mute(true); await wait(350); out.muted = await loudest(200); out.mutedPlay = A.play('coin'); A.mute(false); await wait(250);
  A.stopMusic(0.2); await wait(900); out.afterStop = await loudest(200); out.playing = A.music.playing;
  A.setAmbience('rain', 0.2); await wait(700); out.rain = await loudest(300); out.amb = A.ambience.name; A.setAmbience('none', 0.2); await wait(700); out.dry = await loudest(200);
  A.motor('car', { kind: 'car', speed: 24, throttle: 0.9 }); await wait(500); out.motor = await loudest(300); out.motors = A.stats.motors; A.motorStop('car'); await wait(800); out.motorOff = await loudest(200); out.motorsLeft = A.stats.motors;
  const buf = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = 0.3 * Math.sin(i * 2 * Math.PI * 330 / A.ctx.sampleRate);
  out.track = await A.playTrack(buf, { loop: true }); await wait(900); out.trackLevel = await loudest(300); out.trackInfo = A.track(); A.stopTrack(0.1); await wait(600); out.trackOff = await loudest(200); out.stats = A.stats; A.quiet(0.1); return out; });
ok('before anyone has touched the page nothing plays, and that is not an error', before.supported && before.played === false, JSON.stringify(before));
ok('a click opens the sound', live.state === 'running' && live.ready === true, JSON.stringify([live.state, live.ready]));
ok('an effect is heard; the same one is not started twice at once', live.coin === true && live.twice === false && live.coinLevel > 0.005 && live.silence < 0.0005, `level ${live.coinLevel.toFixed(4)} (silence ${live.silence.toFixed(5)})`);
ok('a sound far away is not played at all, a near one is', live.far === false && live.near === true, JSON.stringify([live.far, live.near]));
ok('music starts, keeps time and can be heard', live.music === true && live.style === 'arcade' && live.bar >= 1 && live.notes > 15 && live.musicLevel > 0.01, `bar ${live.bar}, ${live.notes} notes, level ${live.musicLevel.toFixed(3)}`);
ok('mute silences everything and nothing new starts; stopping the music stops it', live.muted < 0.002 && live.mutedPlay === false && live.afterStop < 0.003 && live.playing === false, `muted ${live.muted.toFixed(4)}, after stop ${live.afterStop.toFixed(4)}`);
ok('the air of a place comes and goes', live.rain > 0.004 && live.amb === 'rain' && live.dry < 0.002, `rain ${live.rain.toFixed(4)}, then ${live.dry.toFixed(4)}`);
ok('a motor runs until it is stopped', live.motor > 0.003 && live.motors === 1 && live.motorOff < 0.002 && live.motorsLeft === 0, `${live.motor.toFixed(4)} then ${live.motorOff.toFixed(4)}`);
ok("the author's own track plays in place of a style, and stops", live.track === true && live.trackLevel > 0.02 && Math.abs(live.trackInfo.seconds - 1) < 0.01 && live.trackOff < 0.003, `level ${live.trackLevel.toFixed(3)}, then ${live.trackOff.toFixed(4)}`);

fs.writeFileSync(path.join(OUT, 'measured.json'), JSON.stringify({ fx, mus, amb, live }, null, 1));
console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? log.join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
