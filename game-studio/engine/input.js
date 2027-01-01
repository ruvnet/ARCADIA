// What the player is asking for: a left-thumb stick or WASD to move, a drag to turn the view, a pinch or the wheel to zoom,
// a few named buttons, and taps on the world. The scheme is Kawabe's (js/hud.js), without the game around it.
//
//   const I = createInput(canvas, { joy: element });
//   I.move()   -> [x, y] in -1..1 (y is forward)      I.turn()  -> -1, 0, 1 (Q and E)
//   I.look()   -> { dx, dy } pixels dragged since last asked      I.zoom() -> factor since last asked
//   I.held.a   -> true while the main button is down;  I.on('press', (name) => ...);  I.on('tap', (x, y) => ...)
//   I.button(element, 'a')  binds an on-screen button;  I.auto = [x, y] scripts the stick (tests)
//   I.setMode('edit')       no stick: one finger or the left button turns the view, two fingers or the right button slide it (I.pan()),
//                           and I.on('down', (x, y) => true) takes hold of a touch for dragging ('grabmove', 'grabend' follow)
//   I.setMode('roam')       no stick, and nothing to take hold of: one finger or the left button slides the view (a map), the right button turns it
//   I.poll(dt)              reads a gamepad, if there is one, once a frame (never in the editor). What each of its controls does is the
//                           world's to say (I.setPad(settings.controls); pads.js has the usual: the left stick or the d-pad moves, the
//                           right stick turns the view, the triggers are go and stop, A, B and Y are the buttons a, b and c, Start stops).
//                           I.pad.on says one is in use; I.on('pad', (id) => ...) hears the first time it is.
//   I.padMaps               maps for kinds of controller the browser does not know, by pads.js padKey(id), as taught in the designer
//   I.extraPads             controllers heard some other way than the browser's own (WebHID), in the same shape
//   I.wheel = 'pedals' | 'stick' | null   the player drives a car: 'pedals' (on a touch screen) makes the two on-screen buttons gas and brake and leaves the stick to steer by; both down at once is
//                           the hand brake. 'stick': all on the stick, and both to the full at once in its corners. null: somebody on foot, and the usual ways
//   I.setTouch({ hand, size, stick })   the on-screen stick: which thumb it is under, how big, where it rests (as shares of the screen)
//   I.rumble(strength, ms)  a shake, where the controller in use can and the world lets it; with no controller, a short buzz of the phone in the hand, where its browser has one

import { read, act, controlsOf, padKey, BUTTONS, STANDARD, STANDARD_MAP, USUAL } from './pads.js';

const PAD_TURN = 430, PAD_TILT = 300;      // how far a full push of the right stick drags the view in a second, in the pixels a finger would

export function createInput(canvas, opts = {}) {
  const JR0 = 54, joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, sx: 0, sy: 0, far: 0, t: 0 }, looks = new Map(), keys = new Set(), handlers = { press: [], tap: [], down: [], grabmove: [], grabend: [], pad: [] };
  const KEY = { ' ': 'a', j: 'a', enter: 'a', k: 'b', shift: 'b', f: 'c', r: 'reset', x: 'xray', t: 'time', escape: 'menu', ...(opts.keys || {}) };
  // (which keys steer and which press: the usual ones, or as the world says, I.setKeys. An action takes the place of whatever its key did before)
  const USUAL_MOVE = { w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', q: 'turnleft', e: 'turnright' }; let MOVE = USUAL_MOVE, own = null;
  const doing = (k) => (own && I.mode === 'play' ? own[k] || (['a', 'b', 'c', 'reset'].includes(KEY[k]) ? undefined : KEY[k]) : KEY[k]), going = (what) => { const M = I.mode === 'play' ? MOVE : USUAL_MOVE; for (const k of keys) if (M[k] === what) return 1; return 0; };
  let lookDX = 0, lookDY = 0, panDX = 0, panDY = 0, zoom = 1, pinchD = 0, pinchC = null, grab = null;
  const joyEl = opts.joy || null, knob = joyEl?.firstElementChild;
  // mode 'play': the left thumb steers. mode 'edit': there is no stick; one finger turns the view, two slide it, and a 'down' handler
  // may take hold of a touch (return true) to drag something, hearing 'grabmove' and 'grabend' until it lifts.
  const I = { held: { a: false, b: false }, wheel: null, pedal: { go: false, stop: false }, touch: matchMedia('(pointer: coarse)').matches, auto: null, active: true, mode: opts.mode || 'play',
    mine: { speed: 1, turned: false, side: 'right', hand: null } };      // (mine: what whoever plays has set for themselves on this device: studio/playset.js)
  const fire = (kind, ...a) => { let took = false; for (const f of handlers[kind]) if (f(...a) === true) took = true; return took; };
  // the stick on the screen: under the left thumb unless the world says the other hand, resting where the world says or in the usual corner
  const lay = { hand: 'right', size: 1, stick: null };
  const restJoy = () => { if (!joyEl) return; const B = lay.box, [x, y] = lay.stick ? (B ? [B[0] + lay.stick[0] * B[2], B[1] + lay.stick[1] * B[3]] : [lay.stick[0] * innerWidth, lay.stick[1] * innerHeight]) : [lay.hand === 'left' ? innerWidth - 92 : 92, innerHeight - 150];
    joyEl.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; joyEl.style.setProperty('--touch-size', lay.size); knob.style.transform = ''; joyEl.classList.toggle('rest', I.touch); joyEl.classList.remove('on'); };
  restJoy(); addEventListener('resize', () => { if (joy.id === null) restJoy(); });
  I.setTouch = (t = {}) => { lay.box = t.box || null; lay.hand = t.hand === 'left' ? 'left' : 'right'; lay.size = Math.max(0.6, Math.min(1.8, +t.size || 1)); lay.stick = Array.isArray(t.stick) && t.stick.every((v) => v >= 0 && v <= 1) ? [t.stick[0], t.stick[1]] : null; if (joy.id === null) restJoy(); };
  I.touchLay = lay;

  addEventListener('keydown', (e) => {
    if (!I.active || e.target.matches?.('textarea, input, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase(), move = (I.mode === 'play' ? MOVE : USUAL_MOVE)[k];
    if (move) { keys.add(k); if (k.startsWith('arrow') || own) e.preventDefault(); return; }
    const act = doing(k); if (!act) return;
    e.preventDefault(); if (act in I.held) I.held[act] = true; if (!e.repeat) fire('press', act);
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(k); const act = doing(k); if (act in I.held) I.held[act] = false; });
  addEventListener('blur', () => { keys.clear(); I.held.a = I.held.b = false; });

  // pointers on the world: the left thumb steers, anything else turns the camera, two fingers zoom
  const pointer = (type, e) => {
    if (type === 'down') {
      const finger = e.pointerType !== 'mouse';
      if (I.mode === 'edit' && looks.size === 0 && grab === null && e.button === 0 && !e.shiftKey && fire('down', e.clientX, e.clientY, e)) { grab = e.pointerId; return; }
      if (I.mode === 'play' && joyEl && finger && joy.id === null && (e.clientX < innerWidth * 0.5) === (lay.hand !== 'left') && e.clientY > innerHeight * 0.28) {
        joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0; joy.sx = e.clientX; joy.sy = e.clientY; joy.far = 0; joy.t = performance.now();
        joyEl.classList.add('on'); joyEl.classList.remove('rest'); joyEl.style.transform = `translate3d(${joy.ox}px,${joy.oy}px,0)`; knob.style.transform = ''; return;
      }
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button, pan: (e.button !== 0 || e.shiftKey) !== (I.mode === 'roam'), moved: 0, finger, t: performance.now() }); pinchD = 0; pinchC = null;
    } else if (type === 'move') {
      if (e.pointerId === grab) { fire('grabmove', e.clientX, e.clientY, e); return; }
      if (e.pointerId === joy.id) {
        let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const d = Math.hypot(dx, dy);
        joy.far = Math.max(joy.far, Math.hypot(e.clientX - joy.sx, e.clientY - joy.sy));
        const JR = JR0 * lay.size;
        if (d > JR) { joy.ox += dx * (1 - JR / d); joy.oy += dy * (1 - JR / d); dx *= JR / d; dy *= JR / d; joyEl.style.transform = `translate3d(${joy.ox}px,${joy.oy}px,0)`; }   // the base follows a thumb that strays
        if (I.wheel === 'pedals') { const u = Math.max(-1, Math.min(1, dx / JR / 0.92)), k = Math.abs(u); joy.x = k < 0.06 ? 0 : Math.sign(u) * Math.pow((k - 0.06) / 0.94, 1.25); joy.y = 0; knob.style.transform = `translate3d(${dx}px,0,0)`; return; }      // (a wheel: fine near the middle)
        const m = Math.min(1, Math.hypot(dx, dy) / JR);
        if (m < 0.16) joy.x = joy.y = 0; else { const k = Math.min(1, (m - 0.16) / 0.6) / (m * JR); joy.x = dx * k; joy.y = -dy * k; }
        knob.style.transform = `translate3d(${dx}px,${dy}px,0)`; return;
      }
      const p = looks.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
      if (looks.size === 1) { if (p.moved > 6) { if (p.pan) { panDX += dx; panDY += dy; } else { lookDX += dx; lookDY += dy; } } }
      else if (looks.size === 2) {
        const [a, b] = [...looks.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        if (pinchD) zoom *= pinchD / Math.max(1, d); pinchD = d;
        if (pinchC) { panDX += cx - pinchC[0]; panDY += cy - pinchC[1]; } pinchC = [cx, cy];          // two fingers moving together slide the view
      }
    } else {
      if (e.pointerId === grab) { grab = null; fire('grabend', e.clientX, e.clientY, type === 'up'); return; }
      if (e.pointerId === joy.id) {
        joy.id = null; joy.x = joy.y = 0; restJoy();
        if (type === 'up' && joy.far < 9 && performance.now() - joy.t < 350) fire('tap', joy.sx, joy.sy);       // the thumb only touched: that was a tap on the world
        return;
      }
      const p = looks.get(e.pointerId); looks.delete(e.pointerId); pinchD = 0; pinchC = null;
      if (p && type === 'up' && p.moved < 8 && performance.now() - p.t < 450) fire('tap', p.sx, p.sy);          // a touch that did not travel is a tap on the world
    }
  };
  canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture?.(e.pointerId); } catch { /* a pointer that is already gone */ } pointer('down', e); });
  canvas.addEventListener('pointermove', (e) => pointer('move', e));
  canvas.addEventListener('pointerup', (e) => pointer('up', e));
  canvas.addEventListener('pointercancel', (e) => pointer('cancel', e));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom *= Math.exp(e.deltaY * 0.0012); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- a gamepad. The browser only shows one after something on it has been pressed, and it has to be asked every frame.
  // What its numbered buttons and axes are is pads.js's business (a map for the kind of controller, the standard one unless one
  // was taught), and so is what each control does (the world's settings.controls). Here the answer is turned into the same
  // things a keyboard or a thumb gives: a stick, a drag of the view, buttons held and pressed.
  const pad = { x: 0, y: 0, down: new Set(), on: false, id: '', device: null, state: null }, NAMED = ['a', 'b', 'c', 'menu', 'reset'];
  let controls = USUAL;
  I.padMaps = {}; I.extraPads = [];
  I.setPad = (c) => { controls = controlsOf(c || {}); return controls; };
  Object.defineProperty(I, 'padControls', { get: () => controls });
  const padsNow = () => { let own = []; try { own = I.gamepads ? I.gamepads() : navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { own = []; } return [...(own || []), ...I.extraPads]; };      // (a frame that may not ask is a page without one)
  I.pads = () => padsNow().filter((p) => p && p.connected !== false && p.buttons && p.axes);
  I.mapOf = (g) => I.padMaps[padKey(g.id)] || STANDARD_MAP;
  const padRest = () => { for (const n of pad.down) for (const b of BUTTONS) if (STANDARD[b] === n) { const name = controls[b]; if (name in I.held) I.held[name] = false; } pad.down.clear(); pad.x = pad.y = pad.go = pad.stop = 0; pad.device = null; pad.state = null; };
  I.pad = pad;
  I.poll = (dt) => {
    const g = I.active && I.mode !== 'edit' ? I.pads()[0] || null : null;
    if (!g) { if (pad.x || pad.y || pad.down.size) padRest(); return; }
    const state = read(g, I.mapOf(g)), a = act(state, controls); pad.device = g; pad.state = state;
    pad.x = a.move[0]; pad.y = a.move[1]; pad.go = a.go; pad.stop = a.stop;      // (go, stop: the triggers by themselves, for a game that gives them something of their own to do)
    lookDX += a.look[0] * PAD_TURN * dt; lookDY += a.look[1] * PAD_TILT * dt;      // right: the view turns right, as a drag to the right does; up: it looks up
    // (pad.down keeps the standard numbers of the buttons that are down and do something: 0 is A)
    const held = { a: false, b: false, c: false };
    for (const b of BUTTONS) { const name = controls[b]; if (!NAMED.includes(name)) continue; const n = STANDARD[b], now = state[b] > 0.5, was = pad.down.has(n); if (now) { if (name in held) held[name] = true; if (!was) { pad.down.add(n); fire('press', name); } } else if (was) pad.down.delete(n); }
    for (const name in held) if (name in I.held) { if (held[name]) I.held[name] = true; else if (pad.was?.[name]) I.held[name] = false; } pad.was = held;
    if (!pad.on && (pad.x || pad.y || a.look[0] || a.look[1] || pad.down.size)) { pad.on = true; pad.id = String(g.id || 'Gamepad').slice(0, 80); fire('pad', pad.id); }
  };
  // a shake of the controller in use, where it can and the world has not turned it off (strength 0..1)
  // (with no controller, a phone in the hand gives one short buzz for what is strong enough, where its browser can: Android's can, an iPhone's cannot)
  const buzz = (strength) => { if (!I.touch || strength < 0.4 || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false; try { return !!navigator.vibrate(Math.round(12 + 50 * Math.min(1, strength))); } catch { return false; } };
  I.rumble = (strength = 0.5, ms = 120) => { const g = pad.device, v = g && (g.vibrationActuator || g.hapticActuators?.[0]); if (!controls.rumble) return false; if (!pad.on) return buzz(strength); if (!v) return false;
    try { if (v.playEffect) v.playEffect('dual-rumble', { duration: ms, startDelay: 0, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7) }); else if (v.pulse) v.pulse(Math.min(1, strength), ms); else return false; return true; } catch { return false; } };

  I.move = () => {
    if (I.auto) return I.auto;
    const x = going('right') - going('left'), y = going('up') - going('down');
    if (x || y) { if (I.wheel) return [x, y]; const l = Math.hypot(x, y); return [x / l, y / l]; }
    if (I.wheel === 'pedals' && !pad.x && !pad.y) return [joy.x, I.pedal.go ? 1 : I.pedal.stop ? -1 : 0];
    const m = joy.x || joy.y ? [joy.x, joy.y] : [pad.x, pad.y]; if (I.wheel && m !== null && (joy.x || joy.y)) { const l = Math.hypot(m[0], m[1]), k = l / Math.max(Math.abs(m[0]), Math.abs(m[1]), 1e-6); m[0] *= k; m[1] *= k; } return m;
  };
  I.turn = () => going('turnleft') - going('turnright');
  // the keys of the world that is played: { key: action } (play/screen.js parseKeys), or null for the usual ones. In the editor they are always the usual ones
  I.setKeys = (map) => { keys.clear(); I.held.a = I.held.b = false; if (!map) { MOVE = USUAL_MOVE; own = null; return; } MOVE = {}; own = {}; for (const [k, a] of Object.entries(map)) (['up', 'down', 'left', 'right', 'turnleft', 'turnright'].includes(a) ? MOVE : own)[k] = a; };
  I.look = () => { const k = I.mode === 'play' ? I.mine.speed : 1, r = { dx: lookDX * k, dy: lookDY * (I.mode === 'play' && I.mine.turned ? -k : k) }; lookDX = lookDY = 0; return r; };
  I.pan = () => { const r = { dx: panDX, dy: panDY }; panDX = panDY = 0; return r; };
  I.zoom = () => { const z = zoom; zoom = 1; return z; };
  I.on = (kind, fn) => { handlers[kind].push(fn); return I; };
  I.press = (name) => fire('press', name);
  // an on-screen button: held while a finger is on it, and a press when it goes down
  I.button = (el, name) => {
    const pedal = () => (I.wheel === 'pedals' ? { a: 'go', b: 'stop' }[name] : null); let foot = null; I.feet ||= {}; I.feet[name] ||= el;
    // (gas and brake: a thumb that rolls from the one to the other changes feet, and one that lies over both pulls the hand brake)
    const press = () => { I.held.a = I.pedal.go && I.pedal.stop; }, over = (e, n) => { const r = I.feet[n]?.getBoundingClientRect(); return !!r && e.clientX > r.left - 6 && e.clientX < r.right + 6 && e.clientY > r.top - 6 && e.clientY < r.bottom + 6; };
    const feel = (e) => { if (!foot) return; const g = over(e, 'a'), s = over(e, 'b'); if (!g && !s) return; if (foot.go !== g) { foot.go = g; I.pedal.go = g; I.feet.a.classList.toggle('down', g); } if (foot.stop !== s) { foot.stop = s; I.pedal.stop = s; I.feet.b.classList.toggle('down', s); } press(); };
    const down = (e) => { const p = pedal(); if (p) { e.preventDefault(); try { el.setPointerCapture?.(e.pointerId); } catch { /* gone already */ } foot = { go: p === 'go', stop: p === 'stop' }; if (foot.go) I.pedal.go = true; else I.pedal.stop = true; el.classList.add('down'); press(); fire('press', p); return; } e.preventDefault(); try { el.setPointerCapture?.(e.pointerId); } catch { /* a pointer that is already gone */ } el.classList.add('down'); if (name in I.held) I.held[name] = true; fire('press', name); };
    const up = () => { if (foot) { if (foot.go) { I.pedal.go = false; I.feet.a?.classList.remove('down'); } if (foot.stop) { I.pedal.stop = false; I.feet.b?.classList.remove('down'); } foot = null; press(); return; } el.classList.remove('down'); if (name in I.held) I.held[name] = false; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', feel); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    return I;
  };
  I.release = () => { I.pedal.go = I.pedal.stop = false; joy.id = null; joy.x = joy.y = 0; pad.x = pad.y = 0; pad.down.clear(); pad.was = null; looks.clear(); keys.clear(); grab = null; I.held.a = I.held.b = false; lookDX = lookDY = panDX = panDY = 0; zoom = 1; restJoy(); };
  I.setMode = (m) => { I.mode = m; I.release(); if (joyEl) joyEl.style.display = m === 'play' ? '' : 'none'; };
  return I;
}
