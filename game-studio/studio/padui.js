// The controls of a game, designed: what a controller's buttons do in this world and how it feels, a controller the browser
// does not know taught by pressing what is asked for, and where the stick and buttons sit on a touch screen.
//
//   const pads = createPadDesigner({ E, store, toast });   pads.open();   pads.close();   pads.isOpen
//
// Everything a world decides goes into its settings (settings.controls, through the same commands as any other change, so Undo
// takes it back and a published game carries it). What is taught about a kind of controller belongs to this browser instead:
// it is kept here, under the controller's own name, and serves every world.
//
// USB or Bluetooth: a page cannot tell and does not need to. A controller reaches the browser the same way by either, once the
// system has it. A page cannot pair a Bluetooth controller itself (browsers do not let pages touch that kind of device over
// Bluetooth); the system's own Bluetooth settings do that, and the dialog says so.
import { BUTTONS, ACTIONS, USUAL, STANDARD, STANDARD_MAP, LESSON, padKey, read, controlsOf, createLearner, fromReport } from '../engine/pads.js';
import { controls as controlsIn } from '../engine/play/controls.js';
import { SETTINGS } from '../engine/world.js';

const el = (tag, props = {}, ...kids) => { const n = document.createElementNS(tag === 'svg' || props.svg ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false || k === 'svg') continue; if (k === 'class') n.setAttribute('class', v); else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat().filter((x) => x != null && x !== false)); return n; };
const S = (tag, props = {}, ...kids) => el(tag, { ...props, svg: true }, ...kids);
const KEPT = 'arcadia:pads';      // maps taught in this browser, by kind of controller
const HID_KINDS = [{ usagePage: 1, usage: 5 }, { usagePage: 1, usage: 4 }, { usagePage: 1, usage: 8 }];      // game pads, joysticks, multi-axis controllers

// ---- the drawing: a controller seen from above, each control a shape that lights when it is pressed
function drawing() {
  const part = (c, node, title) => { node.setAttribute('data-c', c); node.classList.add('pad-part'); node.append(S('title', { text: title })); return node; };
  const face = (c, x, y, label) => part(c, S('g', {}, S('circle', { cx: x, cy: y, r: 13 }), S('text', { x, y: y + 4.5, 'text-anchor': 'middle', text: label })), `Button ${label}`);
  const stickAt = (c, x, y, name) => part(c, S('g', {}, S('circle', { cx: x, cy: y, r: 25, class: 'pad-well' }), S('circle', { cx: x, cy: y, r: 13, class: 'pad-knob', 'data-knob': c, 'data-x': x, 'data-y': y })), name);
  const way = (c, d, name) => part(c, S('path', { d }), name);
  return S('svg', { viewBox: '0 0 400 236', class: 'pad-art', role: 'img', 'aria-label': 'A game controller. Each part lights when it is pressed.' },
    // triggers and shoulder buttons, behind the body
    part('LT', S('g', {}, S('rect', { x: 58, y: 4, width: 62, height: 24, rx: 8 }), S('rect', { x: 58, y: 23, width: 62, height: 5, rx: 2.5, class: 'pad-fill', 'data-fill': 'LT' }), S('text', { x: 89, y: 18, 'text-anchor': 'middle', text: 'LT' })), 'Left trigger'),
    part('RT', S('g', {}, S('rect', { x: 280, y: 4, width: 62, height: 24, rx: 8 }), S('rect', { x: 280, y: 23, width: 62, height: 5, rx: 2.5, class: 'pad-fill', 'data-fill': 'RT' }), S('text', { x: 311, y: 18, 'text-anchor': 'middle', text: 'RT' })), 'Right trigger'),
    part('LB', S('g', {}, S('rect', { x: 50, y: 34, width: 84, height: 18, rx: 8 }), S('text', { x: 92, y: 47, 'text-anchor': 'middle', text: 'LB' })), 'Left shoulder button'),
    part('RB', S('g', {}, S('rect', { x: 266, y: 34, width: 84, height: 18, rx: 8 }), S('text', { x: 308, y: 47, 'text-anchor': 'middle', text: 'RB' })), 'Right shoulder button'),
    S('path', { class: 'pad-body', d: 'M92 56 H308 C352 56 372 92 380 150 C388 208 364 232 338 222 C312 212 300 178 268 178 H132 C100 178 88 212 62 222 C36 232 12 208 20 150 C28 92 48 56 92 56 Z' }),
    stickAt('L3', 104, 104, 'Left stick (press it in: L3)'), stickAt('R3', 248, 150, 'Right stick (press it in: R3)'),
    // the d-pad: four ways round a middle
    S('rect', { x: 136, y: 136, width: 28, height: 28, rx: 3, class: 'pad-well' }),
    way('Up', 'M139 136 V118 Q139 112 145 112 H155 Q161 112 161 118 V136 Z', 'D-pad up'), way('Down', 'M139 164 V182 Q139 188 145 188 H155 Q161 188 161 182 V164 Z', 'D-pad down'),
    way('Left', 'M136 139 H118 Q112 139 112 145 V155 Q112 161 118 161 H136 Z', 'D-pad left'), way('Right', 'M164 139 H182 Q188 139 188 145 V155 Q188 161 182 161 H164 Z', 'D-pad right'),
    face('A', 300, 128, 'A'), face('B', 326, 102, 'B'), face('X', 274, 102, 'X'), face('Y', 300, 76, 'Y'),
    part('Back', S('rect', { x: 166, y: 92, width: 22, height: 12, rx: 6 }), 'Back, Select, Share or View'), part('Start', S('rect', { x: 212, y: 92, width: 22, height: 12, rx: 6 }), 'Start, Options or Menu'));
}

export function createPadDesigner({ E, store, toast }) {
  const I = E.input, D = { isOpen: false, tab: 'pad', lesson: null, hid: [] };
  const doc = () => store.doc, C = () => controlsOf(doc().settings.controls || {});
  const set = (key, label) => (value, done = true) => { try { store.apply([{ op: 'set', id: 'world', path: 'settings.controls.' + key, value }], { label, merge: 'pads:' + key }); if (done) store.mark(); } catch (err) { toast(err); } };
  // ---- what this browser has been taught
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEPT) || '{}') || {}; } catch { return {}; } };
  const keep = (maps) => { try { localStorage.setItem(KEPT, JSON.stringify(maps)); } catch { /* nothing is kept; what was taught still holds for this visit */ } };
  Object.assign(I.padMaps, kept());

  // ---- the dialog
  const status = el('p', { class: 'pads-status', id: 'padsStatus', role: 'status' }), art = drawing(), rows = el('div', { class: 'pads-rows', id: 'padsRows' }), feel = el('div', { class: 'pads-feel', id: 'padsFeel' });
  const teachBox = el('div', { class: 'pads-teach', id: 'padsTeach', hidden: true }), tools = el('div', { class: 'cluster', id: 'padsTools' });
  const how = el('details', { class: 'pads-how' }, el('summary', { text: 'USB or Bluetooth?' }),
    el('p', { class: 'hint', text: 'Either. By USB: plug it in, then press any button on it. By Bluetooth: pair it in this device\u2019s own Bluetooth settings first (hold the controller\u2019s pairing button until its light blinks, then choose it there), come back, and press any button. A page cannot pair a controller itself, and cannot tell which way one is connected: once the system has it, it is the same controller.' }),
    el('p', { class: 'hint', text: 'A browser only shows a controller to a page after a button on it has been pressed. If nothing appears: press a button with this window in front; and if this page is inside another page (an artifact, an embed), it may not be allowed to see controllers at all. Open it in a tab of its own.' }));
  const padTab = el('div', { class: 'pads-tab', id: 'padsPad' }, status, el('div', { class: 'pads-stage' }, art, teachBox), tools, how, el('h3', { class: 'cap', text: 'What each button does in this world' }), rows, el('h3', { class: 'cap', text: 'How it feels' }), feel);
  const touchTab = el('div', { class: 'pads-tab', id: 'padsTouch', hidden: true }), keysTab = el('div', { class: 'pads-tab', id: 'padsKeys', hidden: true });
  const tabs = [['pad', 'Controller', padTab], ['touch', 'Touch screen', touchTab], ['keys', 'Keys', keysTab]];
  const tabBar = el('div', { class: 'seg pads-tabs', role: 'tablist' }, ...tabs.map(([id, name]) => el('button', { class: 'seg-btn', type: 'button', role: 'tab', id: 'padsTab-' + id, 'data-tab': id, text: name, onclick: () => show(id) })));
  const scrim = el('div', { class: 'scrim', id: 'pads', hidden: true }, el('article', { class: 'dialog pads-dialog', role: 'dialog', 'aria-labelledby': 'hPads' },
    el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hPads', text: 'Controls' })),
    el('div', { class: 'dialog-body' }, tabBar, ...tabs.map((t) => t[2])),
    el('footer', { class: 'dialog-foot' }, el('button', { class: 'tb btn--quiet', id: 'padsUsual', type: 'button', text: 'Back to the usual', onclick: () => usual() }), el('button', { class: 'tb btn--primary', id: 'padsClose', type: 'button', text: 'Done', onclick: () => D.close() }))));
  document.body.append(scrim);
  const show = (id) => { D.tab = id; for (const [t, , node] of tabs) { node.hidden = t !== id; const b = document.getElementById('padsTab-' + t); b.setAttribute('aria-selected', String(t === id)); b.classList.toggle('on', t === id); } if (id === 'touch') renderTouch(); if (id === 'keys') renderKeys(); };

  // what each action is called in this world: "the main button (strike)"
  const actionName = (a) => { const k = controlsIn(doc()); return ({ none: 'nothing', a: `main button${k.a ? ': ' + k.a : ''}`, b: `second button${k.b ? ': ' + k.b : ''}`, c: 'third button', menu: 'stop the game', reset: 'start again', go: 'go: forward, faster', stop: 'back: brake, slower' })[a]; };
  const NAMES = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'Left shoulder', RB: 'Right shoulder', LT: 'Left trigger', RT: 'Right trigger', Back: 'Back', Start: 'Start', L3: 'Left stick, pressed in', R3: 'Right stick, pressed in' };
  function renderRows() {
    const c = C(); rows.replaceChildren(...BUTTONS.map((b) => { const id = 'padsDo-' + b, sel = el('select', { id, 'aria-label': NAMES[b] + ' does' }, ...ACTIONS.map((a) => el('option', { value: a, text: actionName(a), selected: c[b] === a })));
      sel.addEventListener('change', () => set(b, `Change what ${NAMES[b]} does`)(sel.value));
      return el('div', { class: 'f pads-row', 'data-row': b }, el('label', { for: id }, el('b', { class: 'pads-key', text: b }), el('span', { text: NAMES[b] })), sel); }));
  }
  function renderFeel() {
    const c = C(), row = (key, control) => el('div', { class: 'f' }, el('label', { for: 'padsF-' + key, text: SETTINGS['controls.' + key].label }), control);
    const pick = (key) => { const s = el('select', { id: 'padsF-' + key }, ...SETTINGS['controls.' + key].options.map((o) => el('option', { value: o, text: key === 'sticks' ? (o === 'usual' ? 'left moves, right looks' : 'right moves, left looks') : o, selected: c[key] === o }))); s.addEventListener('change', () => set(key, 'Change ' + SETTINGS['controls.' + key].label.toLowerCase())(s.value)); return s; };
    const bool = (key) => { const b = el('input', { type: 'checkbox', id: 'padsF-' + key, checked: !!c[key] }); b.addEventListener('change', () => set(key, 'Change ' + SETTINGS['controls.' + key].label.toLowerCase())(b.checked)); return b; };
    const range = (key) => { const f = SETTINGS['controls.' + key], r = el('input', { type: 'range', id: 'padsF-' + key, min: f.min, max: f.max, step: f.step, value: c[key] }), out = el('output', { text: (+c[key]).toFixed(2) }); r.addEventListener('input', () => { out.textContent = (+r.value).toFixed(2); set(key, 'Change ' + f.label.toLowerCase())(+r.value, false); }); r.addEventListener('change', () => set(key, 'Change ' + f.label.toLowerCase())(+r.value, true)); return el('div', { class: 'pair' }, r, out); };
    feel.replaceChildren(row('sticks', pick('sticks')), row('dpad', bool('dpad')), row('dead', range('dead')), row('look', range('look')), row('invert', bool('invert')),
      el('div', { class: 'f' }, el('label', { for: 'padsF-rumble', text: 'Rumble' }), el('div', { class: 'pair' }, bool('rumble'), el('button', { class: 'tb btn--quiet', id: 'padsRumble', type: 'button', text: 'Try it', onclick: () => { const g = pad(); const v = g && (g.vibrationActuator || g.hapticActuators?.[0]); if (!v) return toast(g ? 'This controller, in this browser, cannot rumble.' : 'No controller yet: press a button on it.'); try { v.playEffect ? v.playEffect('dual-rumble', { duration: 260, strongMagnitude: 0.8, weakMagnitude: 0.5 }) : v.pulse(0.8, 260); } catch { toast('This controller, in this browser, cannot rumble.'); } } }))));
  }
  const usual = () => { const ops = Object.keys(SETTINGS).filter((k) => k.startsWith('controls.')).filter((k) => JSON.stringify(doc().settings.controls?.[k.slice(9)]) !== JSON.stringify(SETTINGS[k].d)).map((k) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: SETTINGS[k].d }));
    if (!ops.length) return toast('These are the usual controls already.', { icon: 'gamepad' }); try { store.apply(ops, { label: 'Put the controls back to the usual' }); store.mark(); toast('The usual controls are back', { undo: true, icon: 'gamepad' }); } catch (err) { toast(err); } render(); };

  // ---- the controller in hand: the first one that is connected, heard through the browser or through WebHID
  const pad = () => I.pads()[0] || null;
  const allowed = () => { try { if (I.gamepads) return true; if (!navigator.getGamepads) return 'none'; navigator.getGamepads(); return true; } catch { return 'barred'; } };
  let lastId = null, lastKnown = null;
  function renderStatus(g) {
    const ok = allowed(), key = g ? padKey(g.id) : null, taught = !!(key && I.padMaps[key]), known = g ? (g.mapping === 'standard' ? 'known' : taught ? 'taught' : 'unknown') : ok;
    if ((g ? g.id : null) === lastId && known === lastKnown) return; lastId = g ? g.id : null; lastKnown = known;
    status.dataset.state = g ? known : 'none';
    status.textContent = !g ? (ok === 'barred' ? 'This page is not allowed to see controllers here. It is probably inside another page: open it in a tab of its own.' : ok === 'none' ? 'This browser has no way of showing controllers to a page.' : 'No controller yet. Connect one by USB or Bluetooth, then press any button on it.')
      : `${String(g.id).replace(/\s*\((STANDARD GAMEPAD )?Vendor:.*$/i, '').slice(0, 60) || 'A controller'}: ${known === 'known' ? 'the browser knows its layout. Press its buttons and watch them light.' : known === 'taught' ? 'read the way it was taught here.' : 'the browser does not know its layout, so buttons may light in the wrong places. Teach it, below.'}`;
    tools.replaceChildren(...[
      el('button', { class: 'tb', id: 'padsTeachGo', type: 'button', disabled: !g, text: taught ? 'Teach it again' : 'Teach it this controller', title: 'Press each control as it is asked for, so that its buttons are read as what they are', onclick: () => teach() }),
      taught ? el('button', { class: 'tb btn--quiet', id: 'padsForget', type: 'button', text: 'Forget what was taught', onclick: () => { delete I.padMaps[key]; keep(I.padMaps); lastKnown = null; toast('Forgotten. It is read as the browser gives it.', { icon: 'gamepad' }); } }) : null,
      navigator.hid ? el('button', { class: 'tb btn--quiet', id: 'padsHid', type: 'button', text: 'Look for one the browser has not noticed', title: 'Asks the browser to let this page hear a game controller directly', onclick: () => listen() }) : null].filter(Boolean));
  }
  // every frame the dialog is open: what is pressed lights up, in the drawing and in the list
  let raf = 0; const loop = () => { if (!D.isOpen) { raf = 0; return; } tick(); raf = requestAnimationFrame(loop); };
  const parts = new Map([...art.querySelectorAll('[data-c]')].map((n) => [n.getAttribute('data-c'), n])), knobs = [...art.querySelectorAll('[data-knob]')], fills = [...art.querySelectorAll('[data-fill]')];
  function tick() {
    if (!D.isOpen) return;
    const g = pad(); renderStatus(g);
    if (D.lesson) return lessonFrame(g);
    const s = g ? read(g, I.mapOf(g)) : {};
    for (const [c, node] of parts) node.classList.toggle('on', (s[c] || 0) > 0.5);
    for (const k of knobs) { const left = k.dataset.knob === 'L3', x = +(left ? s.lx : s.rx) || 0, y = +(left ? s.ly : s.ry) || 0; k.setAttribute('cx', +k.dataset.x + x * 11); k.setAttribute('cy', +k.dataset.y + y * 11); k.classList.toggle('moved', Math.hypot(x, y) > C().dead); }
    for (const f of fills) { const v = Math.max(0, Math.min(1, +s[f.dataset.fill] || 0)); f.setAttribute('width', 62 * v); }
    for (const r of rows.children) r.classList.toggle('on', (s[r.dataset.row] || 0) > 0.5);
  }

  // ---- teaching a controller: one control asked for at a time
  function teach() {
    const g = pad(); if (!g) return toast('No controller yet: press a button on it.');
    D.lesson = { L: createLearner({ report: !!g.bytes }), id: g.id, last: null }; teachBox.hidden = false; art.classList.add('teaching'); lessonFrame(g);
  }
  const endLesson = (words) => { D.lesson = null; teachBox.hidden = true; teachBox.replaceChildren(); art.classList.remove('teaching'); for (const n of parts.values()) n.classList.remove('ask'); lastKnown = null; renderStatus(pad()); if (words) toast(words, 3200); };
  function lessonFrame(g) {
    const T = D.lesson; if (!g || g.id !== T.id) return endLesson('The controller went away, so the lesson stopped. Nothing was changed.');
    const r = T.L.feed(g);
    if (r.done) { I.padMaps[padKey(g.id)] = r.map; keep(I.padMaps); return endLesson('Taught. This controller is read that way from now on, in every world, in this browser.'); }
    const [control, , words] = r.ask, sig = r.n + '|' + r.phase + '|' + r.heard; if (sig === T.last) return; T.last = sig;
    for (const [c, node] of parts) node.classList.toggle('ask', c === control || (control === 'lx' || control === 'ly' ? c === 'L3' : control === 'rx' || control === 'ry' ? c === 'R3' : false));
    teachBox.replaceChildren(el('p', { class: 'pads-step', text: `${r.n + 1} of ${r.of}` }), el('p', { class: 'pads-ask', id: 'padsAsk', text: words + '.' }),
      el('p', { class: 'hint', id: 'padsHeard', text: r.phase === 'rest' ? 'Hands off for a moment\u2026' : r.heard ? `Heard ${r.heard}. Let go.` : 'Listening.' }),
      el('div', { class: 'cluster' }, el('button', { class: 'tb btn--quiet', id: 'padsSkip', type: 'button', text: 'It has none', onclick: () => { T.L.skip(); T.last = null; if (T.L.done) lessonFrame(g); } }), el('button', { class: 'tb btn--quiet', id: 'padsBack', type: 'button', disabled: r.n === 0, text: 'That was wrong: again', onclick: () => { T.L.back(); T.last = null; } }), el('button', { class: 'tb btn--quiet', id: 'padsStop', type: 'button', text: 'Stop', onclick: () => endLesson('Stopped. Nothing was changed.') })));
  }

  // ---- a controller the browser does not show: asked for by name through WebHID, and heard as raw reports
  async function listen() {
    let devices = [];
    try { devices = await navigator.hid.requestDevice({ filters: HID_KINDS }); } catch (err) { return toast(/polic|permission|allowed|secur/i.test(String(err?.message || err)) ? 'This page is not allowed to ask for devices here. Open it in a tab of its own.' : 'The browser would not let this page ask: ' + (err?.message || err), { kind: 'bad', title: 'No controller was asked for' }); }
    if (!devices.length) return toast('Nothing was chosen.');
    for (const dev of devices) {
      try { if (!dev.opened) await dev.open(); } catch (err) { toast(`${err?.message || err}`, { kind: 'bad', title: `${dev.productName || 'That device'} could not be opened` }); continue; }
      const hex = (n) => n.toString(16).padStart(4, '0'), heard = { id: `${dev.productName || 'Controller'} (HID Vendor: ${hex(dev.vendorId)} Product: ${hex(dev.productId)})`, connected: true, mapping: '', buttons: [], axes: [], bytes: new Uint8Array(0), hid: dev };
      dev.addEventListener('inputreport', (ev) => { Object.assign(heard, fromReport(new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength))); });
      I.extraPads.push(heard); D.hid.push(heard);
      toast(`Listening to ${dev.productName || 'it'}. Press a button on it, then teach it: heard this way, nothing is known about its layout.`, 5200);
    }
  }
  // (in a frame that may not use WebHID, as a page on claude.ai is, even listening for a controller that leaves is written to the console as a violation: there it is not listened for, and nothing can have been connected)
  const hidHere = (() => { try { const p = document.permissionsPolicy || document.featurePolicy; return !!navigator.hid && (!p?.allowsFeature || p.allowsFeature('hid')); } catch { return !!navigator.hid; } })();
  if (hidHere) navigator.hid.addEventListener?.('disconnect', (ev) => { const k = I.extraPads.findIndex((p) => p.hid === ev.device); if (k >= 0) I.extraPads.splice(k, 1); });

  // ---- a touch screen: where the stick rests and where the buttons sit, drawn on a small screen and dragged about
  function renderTouch() {
    const c = doc().settings.controls || {}, wide = innerWidth > innerHeight, W = wide ? 300 : 170, H = Math.round(W * (innerHeight / Math.max(1, innerWidth))), size = c.touchSize ?? 1, left = c.hand === 'left';
    const at = (x, y, ux, uy) => (x >= 0 && y >= 0 ? [x, y] : [ux, uy]);
    const [sx, sy] = at(c.stickX, c.stickY, left ? 1 - 92 / innerWidth : 92 / innerWidth, 1 - 150 / innerHeight), [px, py] = at(c.padX, c.padY, left ? 110 / innerWidth : 1 - 110 / innerWidth, 1 - 74 / innerHeight);
    const k = W / Math.max(1, innerWidth), stick = el('i', { class: 'pads-dot pads-dot--stick', id: 'padsDotStick', title: 'The stick: drag it to where a thumb rests', style: `left:${sx * 100}%;top:${sy * 100}%;width:${108 * size * k}px;height:${108 * size * k}px` });
    const group = el('i', { class: 'pads-dot pads-dot--pad', id: 'padsDotPad', title: 'The buttons: drag them to where the other thumb rests', style: `left:${px * 100}%;top:${py * 100}%;width:${190 * size * k}px;height:${100 * size * k}px` }, el('b'), el('b'));
    const screen = el('div', { class: 'pads-screen', id: 'padsScreen', style: `width:${W}px;height:${H}px` }, stick, group);
    const drag = (node, kx, ky) => { node.addEventListener('pointerdown', (ev) => { ev.preventDefault(); node.setPointerCapture?.(ev.pointerId); const r = screen.getBoundingClientRect();
      const move = (e) => { const x = Math.max(0.04, Math.min(0.96, (e.clientX - r.left) / r.width)), y = Math.max(0.04, Math.min(0.96, (e.clientY - r.top) / r.height)); node.style.left = x * 100 + '%'; node.style.top = y * 100 + '%'; node.dataset.x = x.toFixed(3); node.dataset.y = y.toFixed(3); };
      const up = () => { node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); if (node.dataset.x == null) return; try { store.apply([{ op: 'set', id: 'world', path: 'settings.controls.' + kx, value: +node.dataset.x }, { op: 'set', id: 'world', path: 'settings.controls.' + ky, value: +node.dataset.y }], { label: 'Move the on-screen controls' }); store.mark(); } catch (err) { toast(err); } };
      node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up); }); };
    drag(stick, 'stickX', 'stickY'); drag(group, 'padX', 'padY');
    const hand = el('select', { id: 'padsHand' }, el('option', { value: 'right', text: 'right hand', selected: !left }), el('option', { value: 'left', text: 'left hand', selected: left })); hand.addEventListener('change', () => { set('hand', 'Change which thumb has the buttons')(hand.value); renderTouch(); });
    const f = SETTINGS['controls.touchSize'], sz = el('input', { type: 'range', id: 'padsSize', min: f.min, max: f.max, step: f.step, value: size }), out = el('output', { text: (+size).toFixed(2) }); sz.addEventListener('input', () => { out.textContent = (+sz.value).toFixed(2); set('touchSize', 'Change the size of the on-screen controls')(+sz.value, false); }); sz.addEventListener('change', () => { set('touchSize', 'Change the size of the on-screen controls')(+sz.value, true); renderTouch(); });
    const moved = c.stickX >= 0 || c.padX >= 0;
    touchTab.replaceChildren(el('p', { class: 'hint', text: 'On a touch screen a stick appears under one thumb and the buttons sit under the other. Drag either to where it should rest. The stick still starts wherever that thumb first touches its half of the screen.' }),
      el('div', { class: 'pads-stage' }, screen),
      el('div', { class: 'f' }, el('label', { for: 'padsHand', text: 'Buttons under the thumb of the' }), hand), el('div', { class: 'f' }, el('label', { for: 'padsSize', text: 'Size' }), el('div', { class: 'pair' }, sz, out)),
      moved ? el('div', { class: 'cluster' }, el('button', { class: 'tb btn--quiet', id: 'padsCorners', type: 'button', text: 'Back to the usual corners', onclick: () => { try { store.apply(['stickX', 'stickY', 'padX', 'padY'].map((n) => ({ op: 'set', id: 'world', path: 'settings.controls.' + n, value: -1 })), { label: 'Put the on-screen controls back in their corners' }); store.mark(); toast('Back in the usual corners', { undo: true, icon: 'touch' }); } catch (err) { toast(err); } renderTouch(); } })) : null);
  }
  function renderKeys() {
    const k = controlsIn(doc()), row = (keys, what) => (what ? el('div', { class: 'f pads-row' }, el('label', {}, ...keys.map((x) => el('b', { class: 'pads-key', text: x }))), el('span', { text: what })) : null);
    keysTab.replaceChildren(el('p', { class: 'hint', text: 'The keys are the same in every world, and cannot be changed yet.' }),
      row(['W', 'A', 'S', 'D'], k.move ? k.move : 'move'), row(['\u2191', '\u2190', '\u2193', '\u2192'], 'the same'), row(['Space', 'J', 'Enter'], k.a ? `main button: ${k.a}` : 'main button'), row(['Shift', 'K'], k.b ? `second button: ${k.b}` : 'second button'), row(['F'], 'third button'),
      row(['Q', 'E'], 'turn the view'), row(['Esc'], 'stop the game'), row(['R'], 'start again'), row(['Drag'], k.look ? 'look round' : null), row(['Wheel'], 'come closer, go further'));
  }
  const render = () => { renderRows(); renderFeel(); if (D.tab === 'touch') renderTouch(); if (D.tab === 'keys') renderKeys(); };
  store.on(() => { if (D.isOpen) { renderRows(); renderFeel(); } });

  D.open = (tab = 'pad') => { if (D.isOpen) return; D.isOpen = true; scrim.hidden = false; I.active = false; I.release(); lastId = lastKnown = null; render(); show(tab); document.getElementById('padsClose').focus({ preventScroll: true }); raf = requestAnimationFrame(loop); };
  D.close = () => { if (!D.isOpen) return; if (D.lesson) endLesson(''); D.isOpen = false; scrim.hidden = true; I.active = true; cancelAnimationFrame(raf); raf = 0; };
  scrim.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); D.close(); } });
  D.frame = tick; D.scrim = scrim;      // (a test with the page held still asks for a frame by hand)
  return D;
}

// which numbered button of the standard layout each drawn control is, for a test that wants to press one
export const DRAWN = { ...STANDARD };
export { STANDARD_MAP, USUAL, LESSON };
