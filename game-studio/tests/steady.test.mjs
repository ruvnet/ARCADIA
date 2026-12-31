import { chooseDrawing, fallen, isAppleTouch, createWatch } from '../studio/steady.js';
let ok = 0, bad = 0; const is = (n, c) => { if (c) ok++; else { bad++; console.log('FAIL', n); } };
const gpu = { api: 'webgpu', world: 'The alley' }, gl = { api: 'webgl2' };
is('an iPhone is known', isAppleTouch({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)' }));
is('an iPad that calls itself a Mac is known', isAppleTouch({ userAgent: 'Macintosh; Intel', maxTouchPoints: 5 }) && !isAppleTouch({ userAgent: 'Macintosh; Intel', maxTouchPoints: 0 }));
is('a first visit takes WebGPU, an iPhone WebGL 2', !chooseDrawing({}).gl && chooseDrawing({ apple: true, phone: true }).gl);
is('a phone moves after one death, and says so', (() => { const c = chooseDrawing({ fell: fallen(null, gpu, true), run: gpu, phone: true }); return c.gl && c.why === 'fell' && /WebGL 2/.test(c.say); })());
is('a desktop waits for a second', !chooseDrawing({ fell: fallen(null, gpu, false), run: gpu }).gl && chooseDrawing({ fell: fallen({ gpu: 1 }, gpu, false), run: gpu }).gl);
is('a stop that was seen counts at once', chooseDrawing({ fell: fallen(null, { ...gpu, stalled: true }, false), run: gpu }).gl);
is('WebGL 2 dying twice makes the picture light', !chooseDrawing({ fell: fallen(null, gl, true), run: gl, phone: true }).light && chooseDrawing({ fell: fallen({ gl: 1 }, gl, true), run: gl, phone: true }).light);
is('what a person chose is kept to', !chooseDrawing({ kept: 'webgpu', apple: true, fell: { gpu: 5 }, run: gpu }).gl && chooseDrawing({ asked: 'webgl2', kept: 'webgpu' }).gl);
{ let t = 0, n = 0, on = true, line, stalls = 0, backs = 0, hid = false; const w = createWatch({ api: 'webgpu', frames: () => n, playing: () => on, limit: 3, now: () => t, hidden: () => hid, keep: (v) => { line = v; }, onStall: (s, first) => { if (first) stalls++; }, onBack: () => backs++ });
  const go = (k, draw) => { for (let i = 0; i < k; i++) { t += 1000; if (draw) n++; w.look(); } };
  go(10, true); is('a game that draws leaves its line and no alarm', line?.api === 'webgpu' && !line.stalled && !stalls);
  go(5, false); is('a picture that stands still is noticed once', stalls === 1 && line.stalled); w.away(); is('and the line stays if the page is closed then', line?.stalled);
  go(1, true); is('it is taken back when the picture moves', backs === 1 && !line.stalled); w.away(); is('a page put away leaves no line', line === null);
  go(1, true); t += 20000; w.look(); is('a page that was held up is not a dead picture', stalls === 1); on = false; go(1, false); is('a game that is stopped leaves no line', line === null);
  on = true; hid = true; go(9, false); is('nothing is judged while the page is hidden', stalls === 1); }
// nothing that lies over the live picture blurs it (or mixes its colours with it): the browser would read the picture back and work on it again
// for every frame, which on a computer with a strong graphics card took the studio from 60 frames a second to 25 (see --glass-blur in tokens.css).
// boot.css is let off: the loading screen covers the picture, and mixes colours only with its own doors
{ const fs = await import('node:fs'), at = (f) => new URL('../' + f, import.meta.url), ui = fs.readdirSync(at('studio/ui/')).filter((f) => f.endsWith('.css') && f !== 'boot.css').map((f) => 'studio/ui/' + f), found = [];
  for (const f of [...ui, 'index.html', 'studio.html']) for (const m of fs.readFileSync(at(f), 'utf8').matchAll(/(?:backdrop-filter|mix-blend-mode|--glass-blur)\s*:\s*([^;}]+)/g)) if (!/^(none|normal|var\(--glass-blur\))$/.test(m[1].trim())) found.push(f + ': ' + m[0].slice(0, 60));
  if (found.length) console.log('  ' + found.join('\n  ')); is('no panel over the picture makes the browser work on the picture again', ui.length > 10 && found.length === 0); }
console.log(`${ok} passed, ${bad} failed`); if (bad) process.exit(1);
