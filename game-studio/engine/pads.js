// Game controllers, in three layers, none of which touches the page (so all of it is tested in Node: tests/pads.test.mjs).
//
// 1. The device. A browser hands over a controller as numbered buttons and axes. For one it knows, the numbers follow the
//    "standard" layout and nothing is needed. For one it does not, the numbers are the maker's own: a map says which raw button
//    or axis is which control, and the map is learned by asking for each control in turn and watching what moves (createLearner).
//    A map belongs to a kind of controller on a device, not to a game: it is kept by the page, not in the world file.
//      read(raw, map) -> { A: 0..1, ..., lx, ly, rx, ry }        raw: { buttons: [number | { value, pressed }], axes: [number] }
//
// 2. The game. Which control does what, and how it feels, is part of a world (settings.controls): each button is given an
//    action, the sticks can be swapped for the left-handed, and there is a dead zone, a speed for looking round, and so on.
//      act(state, controls) -> { move: [x, y], look: [x, y], held: { a, b, c }, buttons: Set of actions down, go, stop }
//
// 3. A controller the browser does not show at all can still be heard through WebHID, as raw bytes. fromReport turns a report
//    into the same numbered buttons (one per bit) and axes (one per byte), so that the same learner can be taught it.
//
// USB or Bluetooth makes no difference to any of this: by the time a page sees a controller the system has it, either way.

// the controls of the standard layout, by the names printed on most controllers, and where the standard layout numbers them
export const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3'];
export const STANDARD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15, Home: 16 };
export const AXES = { lx: 0, ly: 1, rx: 2, ry: 3 };
export const CONTROLS = [...Object.keys(STANDARD), ...Object.keys(AXES)];
// what a button can be given to do. a, b, c are the game's three buttons (what each does depends on the game: play/controls.js)
export const ACTIONS = ['none', 'a', 'b', 'c', 'menu', 'reset', 'go', 'stop'];
export const ACTION_NAMES = { none: 'nothing', a: 'the main button', b: 'the second button', c: 'the third button', menu: 'stop the game', reset: 'start again', go: 'go (forward, faster)', stop: 'back (brake, slower)' };
// how a world's controls are set unless it says otherwise (these are also the defaults of settings.controls in world.js)
export const USUAL = { A: 'a', B: 'b', X: 'b', Y: 'c', LB: 'none', RB: 'none', LT: 'stop', RT: 'go', Back: 'reset', Start: 'menu', L3: 'none', R3: 'none',
  sticks: 'usual', dpad: true, dead: 0.18, look: 1, invert: false, rumble: true };

// (a button's value where it has one, since a trigger part squeezed says how far; pressed only where no value is given)
const num = (q) => (q == null ? 0 : typeof q === 'object' ? (+q.value > 0 ? +q.value : q.pressed ? 1 : 0) : +q || 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- 1. the device

// the standard layout as a map, which is also what an unknown controller is read with until it has been taught
export const STANDARD_MAP = Object.freeze({ standard: true, buttons: Object.fromEntries(Object.entries(STANDARD).map(([k, n]) => [k, { button: n }])), axes: Object.fromEntries(Object.entries(AXES).map(([k, n]) => [k, { axis: n, sign: 1 }])) });

// A name for a kind of controller, to keep its map under: the maker's and the product's numbers where the browser gives them
// ("Vendor: 054c Product: 09cc", or "054c-09cc-..."), else the name it goes by.
export function padKey(id) {
  const s = String(id || ''), a = /vendor:\s*([0-9a-f]{4}).*product:\s*([0-9a-f]{4})/i.exec(s) || /^([0-9a-f]{4})-([0-9a-f]{4})-/i.exec(s);
  return a ? (a[1] + ':' + a[2]).toLowerCase() : s.replace(/\s+/g, ' ').trim().slice(0, 60).toLowerCase() || 'unknown';
}

// One control from a raw reading, by its entry in a map:
//   { button: n }                     a button, as it is ({ button: n, low: true }: one that reads 0 when pressed)
//   { axis: n, sign: 1 | -1 }         a stick's axis; sign -1 turns it round
//   { axis: n, from: r, to: p }       something that reports on an axis but is a button or a trigger: r at rest, p pressed home
//   { axis: n, hat: [v, ...] }        one way of a d-pad that reports as a single "hat" axis: pressed when the axis is near any of v
const one = (raw, m) => {
  if (!m) return 0;
  if (m.button != null) { const v = clamp(num(raw.buttons?.[m.button]), 0, 1); return m.low ? 1 - v : v; }
  const v = +raw.axes?.[m.axis] || 0;
  if (m.hat) return m.hat.some((h) => Math.abs(v - h) < 0.06) ? 1 : 0;      // (a half-byte's values lie 0.133 apart, a hat axis's 0.286: well inside either)
  if (m.from != null) return clamp((v - m.from) / ((m.to - m.from) || 1), 0, 1);
  return clamp(v * (m.sign || 1), -1, 1);
};
export function read(raw, map = STANDARD_MAP) {
  const out = {}; if (!raw) return out;
  for (const k in STANDARD) out[k] = one(raw, map.buttons?.[k]);
  for (const k in AXES) out[k] = one(raw, map.axes?.[k]);
  return out;
}

// ---- 2. the game

// a world's settings.controls, made whole and safe: anything missing or out of range is the usual
export function controlsOf(given = {}) {
  const c = { ...USUAL };
  for (const b of BUTTONS) if (ACTIONS.includes(given[b])) c[b] = given[b];
  if (given.sticks === 'swapped' || given.sticks === 'usual') c.sticks = given.sticks;
  for (const k of ['dpad', 'invert', 'rumble']) if (typeof given[k] === 'boolean') c[k] = given[k];
  if (typeof given.dead === 'number' && Number.isFinite(given.dead)) c.dead = clamp(given.dead, 0, 0.6);
  if (typeof given.look === 'number' && Number.isFinite(given.look)) c.look = clamp(given.look, 0.2, 4);
  return c;
}
// a stick at rest is never quite at rest: inside the dead zone it reads nothing, and from its edge it grows from nothing
export const stick = (x, y, dead) => { const l = Math.hypot(x, y); if (!(l > dead)) return [0, 0]; const k = Math.min(1, (l - dead) / (1 - dead)) / l; return [x * k, y * k]; };

// what a reading asks of the game. move: x to the right, y forward. look: x to the right, y down the screen (as a drag is), each -1..1
// before the speed is applied by whoever turns the view. buttons: the actions that have a button down. go and stop: 0..1.
export function act(state, controls = USUAL) {
  const c = controls, s = state || {}, swap = c.sticks === 'swapped';
  let [mx, my] = stick(+(swap ? s.rx : s.lx) || 0, -(+(swap ? s.ry : s.ly) || 0), c.dead);
  if (c.dpad) { const dx = (s.Right > 0.5 ? 1 : 0) - (s.Left > 0.5 ? 1 : 0), dy = (s.Up > 0.5 ? 1 : 0) - (s.Down > 0.5 ? 1 : 0); if (dx || dy) { const l = Math.hypot(dx, dy); mx = dx / l; my = dy / l; } }
  let [lx, ly] = stick(+(swap ? s.lx : s.rx) || 0, +(swap ? s.ly : s.ry) || 0, c.dead); if (c.invert) ly = -ly;
  const buttons = new Set(); let go = 0, stop = 0;
  for (const b of BUTTONS) { const a = c[b], v = +s[b] || 0; if (!a || a === 'none') continue; if (a === 'go') go = Math.max(go, v); else if (a === 'stop') stop = Math.max(stop, v); else if (v > 0.5) buttons.add(a); }
  if (go > 0.06 || stop > 0.06) my = clamp(my + go - stop, -1, 1);      // go and stop add to the stick: that is what a car and an aeroplane read, and on foot it only walks
  return { move: [mx, my], look: [lx * c.look, ly * c.look], held: { a: buttons.has('a'), b: buttons.has('b'), c: buttons.has('c') }, buttons, go, stop };
}
// which buttons a world gives to an action, as their names ("A", "B or X"), for telling a player what to press
export const buttonsFor = (controls, action) => BUTTONS.filter((b) => (controls[b] ?? USUAL[b]) === action);

// ---- learning a controller that the browser does not know

// the controls asked for, in order, and how each is asked. kind: 'button' (press and let go), 'trigger' (squeeze fully and let
// go: may report as a button or as an axis), 'axis' (push the stick the way named, and let it spring back)
export const LESSON = [
  ['A', 'button', 'Press the bottom one of the four buttons under your right thumb (A, or the cross)'],
  ['B', 'button', 'Press the right one of the four (B, or the circle)'],
  ['X', 'button', 'Press the left one of the four (X, or the square)'],
  ['Y', 'button', 'Press the top one of the four (Y, or the triangle)'],
  ['LB', 'button', 'Press the left shoulder button, the upper one'],
  ['RB', 'button', 'Press the right shoulder button, the upper one'],
  ['LT', 'trigger', 'Squeeze the left trigger all the way, then let go'],
  ['RT', 'trigger', 'Squeeze the right trigger all the way, then let go'],
  ['Back', 'button', 'Press the small button left of the middle (Back, Select, Share or View)'],
  ['Start', 'button', 'Press the small button right of the middle (Start, Options or Menu)'],
  ['Up', 'button', 'Press up on the d-pad'], ['Down', 'button', 'Press down on the d-pad'], ['Left', 'button', 'Press left on the d-pad'], ['Right', 'button', 'Press right on the d-pad'],
  ['lx', 'axis', 'Push the left stick to the right, and let it spring back'], ['ly', 'axis', 'Pull the left stick down, towards you, and let it spring back'],
  ['rx', 'axis', 'Push the right stick to the right, and let it spring back'], ['ry', 'axis', 'Pull the right stick down, towards you, and let it spring back'],
  ['L3', 'button', 'Press the left stick in until it clicks'], ['R3', 'button', 'Press the right stick in until it clicks'],
];

// A learner is fed raw readings, one a frame, and asks for one control at a time.
//   const L = createLearner();  L.feed(raw) -> { ask: [control, kind, words], n, of, heard, phase }  |  { done: true, map }
//   L.skip()    this controller has no such control        L.back()   the last answer was wrong: ask it again
// For each control it first waits for everything to be at rest and notes where rest is; then it waits for one thing to move
// well away from rest, and takes that as the answer once it has come back. What will not keep still while nothing is touched
// (a gyroscope, a counter, the fine half of a sixteen-bit stick) is noticed while waiting and never taken for an answer.
// Something already given to one control is not given to another, except that the four ways of a d-pad may share an axis.
// With { report: true } the readings are fromReport's (a controller heard as raw bytes), and what moved is read as a report is
// built: one bit alone is a button, several bits of one half-byte are a d-pad or a switch, a whole byte moving is a stick.
const DPAD = { Up: 1, Down: 1, Left: 1, Right: 1 };
export function createLearner(o = {}) {
  const lesson = o.lesson || LESSON, quiet = o.quiet ?? 20, patience = o.patience ?? 90, report = !!o.report, map = { buttons: {}, axes: {} };
  const used = new Set(), noisy = new Set(), flickers = new Set(), stats = new Map();
  let i = 0, phase = 'rest', still = 0, rest = null, prev = null, best = null, heard = '';
  const shape = (raw) => ({ b: (raw.buttons || []).map(num), a: (raw.axes || []).map((v) => +v || 0), bytes: raw.bytes || null });
  const begin = () => { phase = 'rest'; still = 0; rest = null; prev = null; best = null; heard = ''; };
  const where = (control) => (control in AXES ? map.axes : map.buttons);
  const put = (control, kind, c) => {
    if (kind === 'axis') where(control)[control] = c.kind === 'a' ? { axis: c.n, sign: c.to > c.from ? 1 : -1 } : { button: c.n };
    else if (c.kind === 'b') where(control)[control] = c.to < c.from ? { button: c.n, low: true } : { button: c.n };
    else if (control in DPAD) where(control)[control] = { axis: c.n, hat: [+c.to.toFixed(4)] };      // one way of a d-pad that reports on an axis: pressed when the axis is at this value
    else where(control)[control] = { axis: c.n, from: +c.from.toFixed(4), to: +c.to.toFixed(4) };
  };
  // Everything that is away from rest just now, as answers that could be given to what is being asked.
  const away = (now) => {
    const out = [], [control, kind] = lesson[i], dpad = control in DPAD, ok = (k) => !noisy.has(k) && (!used.has(k) || (dpad && k[0] === 'a'));
    if (report && now.bytes) {
      // A report is read as it is built. A stick is a whole byte moving, and nothing less is believed when a stick is asked for.
      // A button is one bit. A d-pad is a half-byte that takes a value for each way (and rests at 8 or 15), or four bits of its own.
      // A trigger may be a byte or a bit. A byte that flickers at rest is a stick or a trigger, and its single bits mean nothing.
      const n = now.bytes.length, half = (v, hi) => (hi ? v >> 4 : v & 15) / 7.5 - 1;
      for (let k = 0; k < n; k++) {
        const x = now.bytes[k] ^ rest.bytes[k]; if (!x || noisy.has('y' + k)) continue;
        const bits = x.toString(2).replace(/0/g, '').length, hi = (x >> 4) !== 0, lo = (x & 15) !== 0, f = rest.bytes[k] / 127.5 - 1, t = now.bytes[k] / 127.5 - 1;
        const asByte = () => { const key = 'a' + k, d = Math.abs(t - f); if (d > 0.55 && ok(key)) out.push({ key, kind: 'a', n: k, d, from: f, to: t }); };
        const asHalf = () => { const at = hi ? 2 * n + k : n + k, key = 'a' + at; if (ok(key)) out.push({ key, kind: 'a', n: at, d: 1.1, from: half(rest.bytes[k], hi), to: half(now.bytes[k], hi) }); };
        const asBit = () => { const bit = Math.log2(x), key = 'b' + (k * 8 + bit); if (ok(key)) out.push({ key, kind: 'b', n: k * 8 + bit, d: 1, from: (rest.bytes[k] >> bit) & 1, to: (now.bytes[k] >> bit) & 1 }); };
        if (kind === 'axis') asByte();
        else if (flickers.has('y' + k)) { if (kind === 'trigger') asByte(); }
        else if (dpad) { if (hi && lo) continue; const restHalf = hi ? rest.bytes[k] >> 4 : rest.bytes[k] & 15; if (bits === 1 && restHalf !== 8 && restHalf !== 15) asBit(); else asHalf(); }
        else if (bits === 1) asBit();
        else if (kind === 'trigger') asByte();
      }
      return out;
    }
    if (kind !== 'axis') now.b.forEach((v, n) => { const key = 'b' + n, d = Math.abs(v - rest.b[n]); if (d > 0.6 && ok(key)) out.push({ key, kind: 'b', n, d, from: rest.b[n], to: v }); });
    now.a.forEach((v, n) => { const key = 'a' + n, d = Math.abs(v - rest.a[n]); if (d > 0.55 && ok(key)) out.push({ key, kind: 'a', n, d, from: rest.a[n], to: v }); });
    return out;
  };
  // While waiting: is anything being moved, and is anything moving all the time? The second is told from the first by lasting:
  // what has not kept still for a second and a half, over more than a hair's breadth, is not hands.
  const note = (k, v, pv, eps, span) => {
    let s = stats.get(k); if (!s) stats.set(k, s = { j: 0, lo: v, hi: v });
    if (Math.abs(v - pv) > eps) { s.j++; s.lo = Math.min(s.lo, v, pv); s.hi = Math.max(s.hi, v, pv); } else { s.j = Math.max(0, s.j - 0.25); if (!s.j) s.lo = s.hi = v; }
    if (s.j >= patience && s.hi - s.lo > span) noisy.add(k);
    return s;
  };
  const stirring = (now) => {
    let moved = false;
    if (report && now.bytes && prev.bytes && prev.bytes.length === now.bytes.length) {
      // (any byte that changes is something moving, until it is known for one of two things: a flicker of a count or two, which is a
      // stick or a trigger at rest, or a change that never stops, which is a counter or a gyroscope)
      for (let k = 0; k < now.bytes.length; k++) { const v = now.bytes[k], pv = prev.bytes[k], s = note('y' + k, v, pv, 0, 3); if (s.j >= 6 && s.hi - s.lo <= 3) flickers.add('y' + k);
        if (v !== pv && !noisy.has('y' + k) && !(flickers.has('y' + k) && Math.abs(v - pv) <= 3)) moved = true; }
      return moved;
    }
    now.b.forEach((v, n) => { note('b' + n, v, prev.b[n], 0.02, 0.3); if (Math.abs(v - prev.b[n]) > 0.08 && !noisy.has('b' + n)) moved = true; });
    now.a.forEach((v, n) => { note('a' + n, v, prev.a[n], 0.02, 0.06); if (Math.abs(v - prev.a[n]) > 0.06 && !noisy.has('a' + n)) moved = true; });
    return moved;
  };
  const L = { map, get index() { return i; }, get of() { return lesson.length; }, done: false, noisy };
  const ask = () => ({ ask: lesson[i], n: i, of: lesson.length, heard, phase });
  const next = () => { i++; if (i >= lesson.length) { L.done = true; return { done: true, map: finish() }; } begin(); return ask(); };
  L.skip = () => { if (L.done) return { done: true, map: finish() }; delete where(lesson[i][0])[lesson[i][0]]; return next(); };
  L.back = () => { if (i === 0) return ask(); if (L.done) L.done = false; i--; const c = lesson[i][0], m = where(c)[c]; if (m) { used.delete(m.button != null ? 'b' + m.button : 'a' + m.axis); delete where(c)[c]; } begin(); return ask(); };
  L.feed = (raw) => {
    if (L.done) return { done: true, map: finish() };
    const now = shape(raw);
    if (phase === 'rest') {
      const same = prev && prev.b.length === now.b.length && prev.a.length === now.a.length;
      if (same && !stirring(now)) { if (++still >= quiet) { phase = 'listen'; rest = now; } } else still = 0;
      prev = now; return ask();
    }
    const far = away(now).sort((x, y) => y.d - x.d)[0] || null;
    if (far) {      // the same thing going further is followed to its end; another thing has to be clearly further to take its place
      if (!best || (far.key === best.key ? Math.abs(far.to - far.from) >= Math.abs(best.to - best.from) : far.d > best.d + 0.2)) best = far;
      heard = (best.kind === 'b' ? 'button ' : 'axis ') + best.n; return ask();
    }
    if (!best) return ask();
    const [control, kind] = lesson[i]; put(control, kind, best); used.add(best.key); return next();      // it has come back: that was the answer
  };
  // A d-pad on one axis (a "hat") has a value for each of eight ways. The four that were asked for are evenly spaced; the four
  // between them lie half a step on, and each belongs to both its neighbours.
  const finish = () => {
    const B = { ...map.buttons }, ways = ['Up', 'Right', 'Down', 'Left'], h = ways.map((w) => B[w]);
    if (h.every((m) => m && m.hat && m.axis === h[0].axis)) {
      const v = h.map((m) => m.hat[0]), step = v[1] - v[0];
      if (Math.abs(step) > 0.05 && Math.abs((v[2] - v[1]) - step) < 0.08 && Math.abs((v[3] - v[2]) - step) < 0.08) ways.forEach((w, k) => { const between = +(v[k] + step / 2).toFixed(4), nextWay = ways[(k + 1) % 4]; B[w] = { ...B[w], hat: [...new Set([...B[w].hat, between])] }; B[nextWay] = { ...B[nextWay], hat: [...new Set([...B[nextWay].hat, between])] }; });
    }
    return { buttons: B, axes: { ...map.axes }, learned: true, ...(report ? { report: true } : {}) };
  };
  L.finish = finish;
  return L;
}

// ---- 3. a controller heard as raw bytes (WebHID)

// A report as numbered buttons and axes, so that read() can use a map the learner made from reports. Buttons: one for each
// bit. Axes: one for each byte (-1..1), then one for the low half of each byte, then one for the high half (a d-pad in a report
// is usually such a half-byte: 0 to 7 round the compass, 8 or 15 at rest).
export function fromReport(bytes, o = {}) {
  const n = Math.min(bytes.length, o.max ?? 32), buttons = new Array(n * 8), axes = new Array(n * 3), view = bytes.length > n ? bytes.subarray(0, n) : bytes;
  for (let k = 0; k < n; k++) { const v = bytes[k]; axes[k] = v / 127.5 - 1; axes[n + k] = (v & 15) / 7.5 - 1; axes[2 * n + k] = (v >> 4) / 7.5 - 1; for (let b = 0; b < 8; b++) buttons[k * 8 + b] = (v >> b) & 1; }
  return { buttons, axes, bytes: view };
}
