// Notices (studio/ui/toasts.js) with a small stand-in for the page and a clock turned by hand: how many stand there, who waits, what is
// counted, how long each stays, how each is read out; where they may stand (toastroom.js); and what a game tells (notices.js), from
// worlds that are really played.      node tests/toasts.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createToasts } from '../studio/ui/toasts.js';
import { firstGap } from '../studio/ui/toastroom.js';
import { momentOf } from '../studio/notices.js';
import { icon } from '../studio/ui/icons.js';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';

// ---- the stand-in: elements that hold what is put in them, and nothing else
class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], up: null, dataset: {}, attrs: {}, on: {}, hidden: false, cls: new Set(), words: '', html: '' }); this.style = { v: {}, setProperty(k, x) { this.v[k] = x; }, removeProperty(k) { delete this.v[k]; } };
    this.classList = { add: (...c) => c.forEach((x) => this.cls.add(x)), remove: (...c) => c.forEach((x) => this.cls.delete(x)), contains: (c) => this.cls.has(c), toggle: (c, f = !this.cls.has(c)) => (f ? this.cls.add(c) : this.cls.delete(c), f) }; }
  get className() { return [...this.cls].join(' '); } set className(v) { this.cls = new Set(v.split(/\s+/).filter(Boolean)); }
  get textContent() { return this.words + this.kids.map((k) => k.textContent).join(''); } set textContent(v) { this.kids = []; this.words = String(v); } set innerHTML(v) { this.html = v; } get innerHTML() { return this.html; }
  append(...k) { for (const n of k) { n.remove(); n.up = this; this.kids.push(n); } } remove() { if (this.up) this.up.kids.splice(this.up.kids.indexOf(this), 1); this.up = null; }
  setAttribute(k, v) { this.attrs[k] = v; } addEventListener(k, f) { (this.on[k] ||= []).push(f); } removeEventListener(k, f) { this.on[k] = (this.on[k] || []).filter((g) => g !== f); } setPointerCapture() {}
  contains(n) { for (let x = n; x; x = x.up) if (x === this) return true; return false; } closest(s) { for (let x = this; x; x = x.up) if (x.tag === s) return x; return null; } get isConnected() { return true; } focus() { doc.activeElement = this; } blur() { doc.activeElement = null; }
  get offsetHeight() { return this.cls.has('toast') ? 40 : 0; } get offsetWidth() { return 200; }
  fire(k, e = {}) { const ev = { target: this, preventDefault() {}, stopPropagation() { this.stopped = true; }, ...e }; for (let x = this; x && !ev.stopped; x = x.up) for (const f of [...(x.on[k] || [])]) f(ev); return ev; }
}
let doc; const heard = {};
function page(spot = {}) {
  doc = { createElement: (t) => new El(t), documentElement: { dataset: { still: '' } }, activeElement: null, hidden: false, addEventListener(k, f) { heard[k] = f; } };
  const root = new El('div'), mirror = new El('div'), clock = { at: 0, list: [], n: 0 }, time = { now: () => clock.at, set: (f, ms) => { clock.list.push({ id: ++clock.n, f, at: clock.at + ms }); return clock.n; }, clear: (id) => { clock.list = clock.list.filter((t) => t.id !== id); } };
  const go = (ms) => { const end = clock.at + ms; for (;;) { const t = clock.list.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!t) break; clock.at = Math.max(clock.at, t.at); time.clear(t.id); t.f(); } clock.at = end; };
  const at = { max: 3, room: 1000, ...spot }, toast = createToasts(root, { place: () => ({ ...at }), mirror, doc, time });
  const there = () => toast.list().filter((t) => t.shown).map((t) => t.text || t.title), els = () => root.kids.filter((k) => k.cls.has('toast')), line = (role) => root.kids.find((k) => k.attrs.role === role).kids.map((p) => p.textContent);
  return { toast, root, mirror, go, at, there, els, line, part: (i, c) => els()[i].kids.find((k) => k.cls.has(c)) };
}
let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]);

test('a plain call says it, carries it on #toast, and it goes when it has been read; a number is how long', () => {
  const P = page(); P.toast('Saved', 1000); assert.deepEqual(P.there(), ['Saved']); assert.equal(P.mirror.textContent, 'Saved'); assert.ok(P.mirror.classList.contains('on'));
  P.go(990); assert.equal(P.there().length, 1); P.go(20); assert.equal(P.there().length, 0); assert.ok(!P.mirror.classList.contains('on')); assert.equal(P.mirror.textContent, 'Saved', 'the words stay to be read by a test that comes late'); assert.equal(P.els().length, 0);
  P.toast('Short'); P.go(1790); assert.equal(P.there().length, 1); P.go(20); assert.equal(P.there().length, 0); const long = 'It takes longer to read a sentence of some length than it takes to read a word or two of them.'; P.toast(long); P.go(4500); assert.equal(P.there().length, 1, 'a long one stays longer'); P.go(1500); assert.equal(P.there().length, 0);
  assert.equal(P.toast('').open, false); assert.equal(P.toast(undefined).open, false); assert.equal(P.els().length, 0, 'nothing to say is no notice');
});
test('at most three (or as many as there is room for): the others wait their turn, in order', () => {
  const P = page(); for (const w of ['one', 'two', 'three', 'four', 'five']) P.toast(w, 1000); assert.deepEqual(P.there(), ['one', 'two', 'three']); assert.equal(P.mirror.textContent, 'five', '#toast has the newest, though it waits'); assert.equal(P.els().length, 3);
  assert.deepEqual(P.els().map((n) => n.style.v['--y']), ['0px', '48px', '96px'], 'one under another'); P.go(1001); assert.deepEqual(P.there(), ['four', 'five']); P.go(1001); assert.deepEqual(P.there(), []);
  const Q = page({ max: 4 }); for (const w of 'abcdef') Q.toast(w); assert.equal(Q.there().length, 4); const R = page({ room: 90 }); for (const w of 'abc') R.toast(w); assert.equal(R.there().length, 2, 'two of 40 and the gap fit into 90'); const S = page({ room: 10 }); S.toast('a'); S.toast('b'); assert.equal(S.there().length, 1, 'one is always shown');
});
test('where only another place has room for one more, those that are being read stay where they are and it waits', () => {
  const P = page({ top: 100 }); P.toast('one', 5000); P.at.top = 300; P.toast('two', 1000); assert.deepEqual(P.there(), ['one']); P.at.top = 100; P.go(250); assert.deepEqual(P.there(), ['one', 'two']); P.at.top = 300; P.go(5000); P.toast('three'); assert.deepEqual(P.there(), ['three'], 'with nothing there, wherever there is room');
});
test('nothing is shown, and no clock runs, while the page is covered', () => {
  const P = page({ hold: true }); P.toast('early', 1000); assert.equal(P.there().length, 0); P.go(5000); assert.equal(P.there().length, 0); P.at.hold = false; P.go(250); assert.deepEqual(P.there(), ['early']); P.at.hold = true; P.go(5000); assert.deepEqual(P.there(), ['early']); P.at.hold = false; P.go(1500); assert.deepEqual(P.there(), []);
});
test('the same text twice in a row is counted and stays anew; another in between, or one that has gone, is not', () => {
  const P = page(); P.toast('Cone added', 1000); P.go(800); P.toast('Cone added', 1000); P.toast('Cone added', 1000); assert.equal(P.there().length, 1); assert.equal(P.part(0, 'toast-n').textContent, '\u00d73'); P.go(900); assert.equal(P.there().length, 1); P.go(200); assert.equal(P.there().length, 0);
  P.toast('Cone added'); assert.equal(P.toast.list()[0].n, 1); P.toast('Box added'); P.toast('Cone added'); assert.deepEqual(P.there(), ['Cone added', 'Box added', 'Cone added']); P.toast.clear(); P.toast('Locked', { id: 'l', count: false }); P.toast('Locked', { id: 'l', count: false }); assert.deepEqual(P.toast.list().map((t) => [t.text, t.n]), [['Locked', 1]]);
});
test('the same id takes the place of what is there: kind, words, button and clock', () => {
  const P = page(); P.toast('Making it', { kind: 'busy', id: 'x', progress: 0.3 }); P.toast('other'); const el = P.els()[0]; assert.ok(el.cls.has('toast--busy') && el.cls.has('has-bar')); assert.equal(P.part(0, 'toast-bar').style.v['--v'], '0.3'); P.go(60000); assert.deepEqual(P.there(), ['Making it'], 'what is at work stays');
  P.toast('Made', { kind: 'good', id: 'x', ms: 1000 }); assert.equal(P.els()[0], el, 'the very same one'); assert.ok(el.cls.has('toast--good') && !el.cls.has('has-bar')); P.go(1001); assert.deepEqual(P.there(), []);
});
test('a handle: update, done, fail, close; what ends after it was put away is told anew', () => {
  const P = page(), t = P.toast('Reading', { kind: 'busy' }); t.update({ progress: 0.5 }); assert.equal(P.line('status').length, 1, 'how far it is, is not read out'); t.update({ text: 'Writing' }); assert.deepEqual(P.there(), ['Writing']); t.done('Written'); assert.equal(P.toast.list()[0].kind, 'good'); assert.equal(t.open, true); P.go(1900); assert.equal(t.open, false);
  const u = P.toast('Reading', { kind: 'busy' }); u.close(); assert.deepEqual(P.there(), []); u.update({ progress: 0.9 }); assert.deepEqual(P.there(), []); u.fail(new Error('no such file')); assert.deepEqual(P.toast.list().map((x) => [x.kind, x.title, x.text]), [['bad', 'It did not work', 'No such file.']]);
});
test('a fault stays eight seconds and can be closed; one with a button stays seven; a sticky one until it is closed', () => {
  const P = page(); P.toast('It broke', { kind: 'bad', ms: 1000 }); assert.equal(P.part(0, 'toast-x').hidden, false); P.go(7990); assert.equal(P.there().length, 1); P.go(20); assert.equal(P.there().length, 0); P.toast('It broke', { kind: 'bad' }); P.part(0, 'toast-x').fire('click'); assert.equal(P.there().length, 0);
  let did = 0; P.toast('Gone', { ms: 500, action: { label: 'Bring it back', run: () => did++ } }); P.go(6990); assert.equal(P.there().length, 1); P.part(0, 'toast-do').fire('click'); assert.equal(did, 1); assert.equal(P.there().length, 0); P.toast('Stay', { sticky: true }); P.go(1e6); assert.deepEqual(P.there(), ['Stay']); assert.equal(P.part(0, 'toast-x').hidden, false); P.toast('note'); assert.equal(P.part(1, 'toast-x').hidden, true);
});
test('a fault does not wait behind notes: the oldest makes way, and faults go before notes in the row that waits', () => {
  const P = page(); for (const w of ['a', 'b', 'c', 'd']) P.toast(w, 5000); P.toast('fault', { kind: 'bad' }); assert.deepEqual(P.there(), ['b', 'c', 'fault']); const Q = page(); for (const w of ['a', 'b', 'c']) Q.toast(w, { kind: 'busy' }); Q.toast('d'); Q.toast('fault', { kind: 'bad' }); assert.deepEqual(Q.there(), ['a', 'b', 'c'], 'what is at work is not pushed away'); Q.toast.close(''); assert.deepEqual(Q.there(), []);
});
test('an Error says what it says, as a fault, in a sentence, with what came of it as the title', () => {
  const P = page(); P.toast(new Error('a model needs at least one shape'), 3800); assert.deepEqual(P.toast.list().map((x) => [x.kind, x.title, x.text]), [['bad', 'Nothing was changed', 'A model needs at least one shape.']]); assert.equal(P.mirror.textContent, 'Nothing was changed. A model needs at least one shape.'); P.toast(new Error('too dark'), { title: 'No material was made' }); assert.equal(P.toast.list()[1].title, 'No material was made');
});
test('Undo: one at a time, does what the page says it does, and goes when something else is done', () => {
  const P = page(); let undone = 0; P.toast.undo = () => undone++; P.toast('Crate deleted', { undo: true }); P.toast('Cone deleted', { undo: true }); assert.deepEqual(P.toast.list().map((x) => [x.text, x.button, x.id]), [['Cone deleted', 'Undo', 'undo']]); P.part(0, 'toast-do').fire('click'); assert.equal(undone, 1); assert.equal(P.there().length, 0);
  P.toast('World gone', { undo: () => { undone += 10; } }); P.part(0, 'toast-do').fire('click'); assert.equal(undone, 11); P.toast('Crate deleted', { undo: true }); P.toast.close('undo'); assert.equal(P.there().length, 0);
});
test('read out once: notes on the line that waits, faults and warnings on the one that does not', () => {
  const P = page(); assert.deepEqual(P.root.kids.slice(0, 2).map((k) => [k.attrs.role, k.attrs['aria-live']]), [['status', 'polite'], ['alert', 'assertive']]); P.toast('A note'); P.toast('A note'); P.toast('Well done', { kind: 'good', undo: () => {} }); P.toast('Careful', { kind: 'warn' }); assert.deepEqual(P.line('status'), ['A note', 'Well done (Undo: button)']); assert.deepEqual(P.line('alert'), ['Careful']);
  P.toast('Broken', { kind: 'bad', title: 'It failed' }); assert.deepEqual(P.line('alert').at(-1), 'It failed. Broken'); assert.ok(P.els().every((n) => !n.attrs.role && !n.attrs['aria-live']), 'what is seen is not a second line to be read'); P.go(4100); assert.deepEqual([P.line('status'), P.line('alert')], [[], []]);
});
test('a mouse over one, the focus in one or a page out of sight stops the clocks', () => {
  const P = page(); P.toast('Look', 1000); const n = P.els()[0]; P.go(500); n.fire('pointerenter', { pointerType: 'mouse' }); P.go(9000); assert.equal(P.there().length, 1); n.fire('pointerleave'); P.go(1100); assert.equal(P.there().length, 1, 'and it is not snatched away as the mouse leaves'); P.go(200); assert.equal(P.there().length, 0);
  P.toast('Look', { undo: () => {} }); const b = P.part(0, 'toast-do'); b.focus(); b.fire('focusin', { relatedTarget: null }); P.go(60000); assert.equal(P.there().length, 1); b.fire('focusout', { relatedTarget: null }); P.go(7100); assert.equal(P.there().length, 0); P.toast('Look', 1000); doc.hidden = true; heard.visibilitychange(); P.go(60000); assert.equal(P.there().length, 1); doc.hidden = false; heard.visibilitychange(); P.go(1300); assert.equal(P.there().length, 0);
});
test('a flick up or sideways puts one away; a nudge does not; a press on its button is no flick', () => {
  const P = page(), drag = (n, dx, dy, ms = 200, end = 'pointerup') => { n.fire('pointerdown', { button: 0, clientX: 100, clientY: 100, pointerId: 1 }); P.go(ms); n.fire('pointermove', { clientX: 100 + dx, clientY: 100 + dy }); n.fire(end, { type: end }); };
  for (const [dx, dy, gone, ms = 60] of [[0, -40, true], [90, 0, true], [-90, 5, true], [0, 60, false], [12, 0, false], [30, 0, true], [0, -10, false], [0, -40, true, 900], [40, 0, false, 900], [-90, 0, true, 900]]) { P.toast.clear(); P.toast('x', { sticky: true }); drag(P.els()[0], dx, dy, ms); assert.equal(P.there().length, gone ? 0 : 1, `${dx}, ${dy}`); }
  P.toast.clear(); P.toast('x', { sticky: true }); drag(P.els()[0], 90, 0, 60, 'pointercancel'); assert.equal(P.there().length, 1); P.toast.clear(); P.toast('x', { sticky: true }); const x = P.part(0, 'toast-x'); x.fire('pointerdown', { button: 0, clientX: 0, clientY: 0 }); P.els()[0].fire('pointermove', { clientX: 200, clientY: 0 }); assert.deepEqual(P.els()[0].style.v['--dx'], undefined);
});
test('Escape closes the one that has the focus and takes the reader back; Enter there is no blow in the game', () => {
  const P = page(), field = new El('input'); P.toast('Offer', { sticky: true, action: { label: 'Start', run() {} } }); const b = P.part(0, 'toast-do'); b.focus(); b.fire('focusin', { relatedTarget: field }); assert.ok(b.fire('keydown', { key: 'Enter' }).stopped); assert.ok(!b.fire('keydown', { key: 'w' }).stopped); const e = b.fire('keydown', { key: 'Escape' }); assert.ok(e.stopped); assert.equal(P.there().length, 0); assert.equal(doc.activeElement, field);
});
test('a controller presses the newest button there is; clear keeps what it is told to keep', () => {
  const P = page({ key: 'Back', skin: 'visor' }); let did = ''; P.toast('a', { action: { label: 'A', run: () => { did += 'a'; } } }); P.toast('b', { action: { label: 'B', run: () => { did += 'b'; } } }); P.toast('c'); assert.equal(P.part(1, 'toast-do').dataset.key, 'Back'); assert.equal(P.toast.act(), true); assert.equal(did, 'b'); P.toast.act(); assert.equal(did, 'ba'); assert.equal(P.toast.act(), false);
  assert.ok(P.root.cls.has('hud') && P.root.dataset.hud === 'visor' && P.els()[0].cls.has('hud-toast'), 'in play they wear the look of the game'); P.at.skin = ''; P.go(250); assert.ok(!P.root.cls.has('hud') && !P.els()[0].cls.has('hud-toast')); P.toast('w', { kind: 'busy', own: 1 }); P.toast.clear((o) => o.own === 1); assert.deepEqual(P.there(), ['w']);
});

test('where: the first gap in the column that is tall enough, else the widest', () => {
  const bar = { left: 0, top: 0, right: 390, bottom: 48 }, chips = { left: 0, top: 58, right: 390, bottom: 90 }, me = { left: 155, top: 338, right: 235, bottom: 540 }, corner = { left: 338, top: 100, right: 382, bottom: 144 }, all = [me, chips, bar, corner], gap = (need, x0 = 75, x1 = 315, list = all) => firstGap(list, need, 8, 836, x0, x1);
  assert.deepEqual(gap(40), [98, 330]); assert.deepEqual(gap(40, 12, 378), [152, 330], 'a wide one keeps clear of what is in the corner'); assert.deepEqual(gap(240), [548, 836], 'too much for the first: under the player\u2019s feet'); assert.deepEqual(gap(400), [548, 836], 'too much for any: the widest'); assert.deepEqual(gap(300, 75, 315, [bar, chips, { left: 0, top: 380, right: 390, bottom: 800 }]), [98, 372], 'the widest may be the first'); assert.deepEqual(gap(40, 75, 315, []), [8, 836]); assert.equal(firstGap([{ left: 0, top: 0, right: 400, bottom: 900 }], 40, 8, 836, 0, 390), null);
  assert.deepEqual(gap(36, 200, 640, [{ left: 0, top: 0, right: 844, bottom: 48 }, { left: 12, top: 58, right: 832, bottom: 90 }, { left: 207, top: 98, right: 637, bottom: 134 }, { left: 382, top: 156, right: 462, bottom: 250 }]), [258, 836], 'a phone on its side, with chips and a task: between the thumbs');
});

// ---- what a game tells: worlds really played, their events taken moment by moment as the page takes them
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const told = async (things, settings, seconds = 5, look = '') => { let G = null, mark = null, now = [], t = -1; const out = [], end = () => { const m = now.length && momentOf(now, G, { look, mark }); if (m) { if (m.mark) mark = m.mark; out.push(m); } now = []; };
  await playHeadless(world(things, settings), manifest, { seconds, fx: (name, T, data) => { if (!G) return; if (G.time !== t) { end(); t = G.time; } now.push({ ...data, name, T }); }, input: (g) => { G = g; return { move: [0, 1] }; } }); end(); return out; };
const hero = { kind: 'figure:wayfarer', name: 'Hero', pos: [0, 0, 0] }, plate = (z, trigger, name = 'Plate') => ({ kind: 'shape:cylinder', name, pos: [0, 0, z], body: 'none', p: { radius: 0.5, height: 0.06 }, c: { trigger: { reach: 1, ...trigger } } });
test('a key is told, and a door that wants it; coins and hearts are not', async () => {
  const key = { kind: 'item:star', name: 'Gate key', pos: [0, 0, -3], c: { pickup: { give: 'nothing' }, spin: {} } }, coin = { kind: 'item:coin', pos: [0, 0, -2] }, gate = (o) => ({ kind: 'shape:box', name: 'Gate', pos: [0, 0, -7], body: 'fixed', p: { size: [4, 2.5, 0.2] }, c: { trigger: { reach: 1.5, action: 'takes away', thing: 'Gate', needs: 'Gate key', ...o } } });
  assert.deepEqual(await told([hero, coin, key, gate({})], {}, 3), [{ title: 'Gate key', text: 'Taken', icon: 'key' }]); assert.deepEqual((await told([hero, gate({ locked: 'It wants a key.' })], {}, 2)).map((m) => [m.text, m.icon]), [['It wants a key.', 'lock']]); assert.equal((await told([hero, gate({})], {}, 2))[0].text, 'You need the Gate key.');
});
test('a checkpoint is told once, in its own words or in one; the engine says which of its words are news', async () => {
  const flags = [hero, plate(-3, { action: 'checkpoint', once: false, text: 'The mill' }), plate(-9, { action: 'checkpoint' }, 'Second')]; assert.deepEqual((await told(flags, {}, 3)).map((m) => [m.text, m.icon]), [['The mill', 'flag'], ['Checkpoint', 'flag']]);
  const run = await playHeadless(world(flags), manifest, { seconds: 0.7, input: () => ({ move: [0, 1] }) }); assert.deepEqual([run.hud.say, run.hud.aside], ['The mill', 'checkpoint']); const said = await playHeadless(world([hero, plate(-3, { action: 'say', text: 'Mind the gap' })]), manifest, { seconds: 0.7, input: () => ({ move: [0, 1] }) }); assert.deepEqual([said.hud.say, said.hud.aside], ['Mind the gap', null], 'what is spoken is not a notice');
});
test('the steps of a quest are told by their number, with the thing that did it; not the last, which the end card tells', async () => {
  const bell = { kind: 'item:star', name: 'Bell', pos: [0, 0, -6], c: { pickup: { give: 'nothing' }, spin: {} } }, quest = { 'game.goal': 'quest', 'game.quest': 'reach Plate | Go there\ntake Bell | Take it\nreach End | And on' }, things = [hero, plate(-3, { action: 'say', text: 'x' }), bell, plate(-10, { action: 'say', text: 'y' }, 'End')];
  assert.deepEqual((await told(things, quest)).map((m) => [m.title || '', m.text, m.icon]), [['', '1 of 3 done', 'check'], ['Bell', '2 of 3 done', 'bag']]); assert.deepEqual((await told(things, quest, 5, 'console')).map((m) => m.title || m.text), ['Bell'], 'the console look keeps its own list of what is done');
});
test('a lap is told with its time, the last one by name; a rival\u2019s is not', () => {
  const me = { id: 'e1', gate: 0 }, G = { status: 'playing', player: me, target: 3 }, lap = (n, time, T = me) => momentOf([{ name: 'gate', T }, { name: 'lap', T, lap: n, time }], G, { since: 30 }); assert.deepEqual([lap(1, 64.25).title, lap(1, 64.25).text], ['Lap 2 of 3', '34.3 s']); assert.equal(lap(2, 90).title, 'Last lap'); assert.equal(lap(3, 90), null); assert.equal(lap(1, 60, { id: 'e2' }), null); assert.equal(momentOf([{ name: 'trigger', T: { id: 'g', c: { trigger: {} } }, action: 'checkpoint', by: 'e1' }], G), null, 'the gates of a race are not told');
  const walks = { status: 'playing', player: { id: 'e1' }, target: 0 }, flag = [{ name: 'trigger', T: { id: 'g', c: { trigger: { text: ' ' } } }, action: 'checkpoint', by: 'e1' }]; assert.equal(momentOf(flag, walks).text, 'Checkpoint'); assert.equal(momentOf(flag, walks, { mark: 'g' }), null, 'nor is the checkpoint one is at already'); assert.equal(momentOf([{ ...flag[0], by: 'e9' }], walks), null, 'nor one that a ball has rolled into');
});
test('every icon that is asked for by name is there', () => {
  const want = new Set(); for (const f of fs.readdirSync(new URL('../studio/', import.meta.url)).filter((x) => x.endsWith('.js'))) for (const m of fs.readFileSync(new URL('../studio/' + f, import.meta.url), 'utf8').matchAll(/toast[^\n]*?icon: '([a-z-]+)'/g)) want.add(m[1]); for (const n of ['key', 'bag', 'lock', 'flag', 'check', 'warning', 'error', 'close', 'quality', 'gamepad', ...want]) assert.ok(icon(n).startsWith('<svg'), n); assert.ok(want.size >= 12, [...want].join());
});

for (const [name, f] of tests) { try { await f(); passed++; console.log('  ok  ', name); } catch (e) { console.log('  FAIL', name, '\n', e.message.slice(0, 1200), e.stack.split('\n').find((l) => l.includes('toasts.test'))); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);
