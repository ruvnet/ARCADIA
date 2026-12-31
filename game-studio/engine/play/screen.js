// What a game shows on its screen while it is played, and which keys play it, as its maker laid them out. Kept in the world (settings.screen.*, settings.controls.keys), so that it is undone, copied and published
// with it. Read by whatever draws the game (studio/ui/screen.js), written by the designer (studio/screen.js), by the chat and by hand. Nothing here knows of a page.
//
// settings.screen.layout: one part a line. What is not named stays where the look has it.
//     score at 50 4 size 1.4 called "Gold"        at: across and down, in hundredths of the screen from its top left corner. In the outer thirds it is that edge of the part which stands there, so nothing runs off
//     time tall 50 10                              tall: where it stands on a screen held upright. Whichever of the two is missing, the other serves for both
//     quest hidden                                 not shown
//     health as bar color #ff5a4a                  as: plate (usual), plain (no plate behind it), bar (a line that fills, for what has a most)
//     a at 88 82 size 1.2 called "Fire"            a, b: the two buttons. stick, goal (what is to be done now), say (what is said), waves, combo as well; any other name is a readout, by its label
//     text "Gold {score}" at 50 6                  words of one's own; {score}, {time}, {health}, a label or a thing's name in curly brackets is its number just now
//     picture "heart" at 4 4 size 2                a picture: one of the studio's (studio/ui/pictos.js), or one the maker brought, by its id (doc.pictures)
//     bag "Bag" at 50 96 slots 6 as row            what the player has in the bag (Pickup, Goes in the bag), as slots that are tapped to use a thing: as row, grid or list
//     page "Pause" as card                         a page over the game: card, sheet or full. The game waits behind it, unless it says runs. when start, won or lost: it opens by itself
//     text "Paused" on "Pause" at 50 30            on: stands on that page, and is seen only while it is open
//     button "Bag" icon "bag" key i does opens to "Bag" at 96 20      icon: a picture on a button. key: a key that presses it
//     text "Hurry!" if time < 10 with pulse at 50 20       if: shown only while that is so (a number, or has "Key", or lacks "Key"). with: how it comes: fade, rise, pop, pulse or sway
//     button "Open the gate" does "sets going" to "Gate" at 90 50        a button of one's own: does a, b, c, reset, again, opens or closes a page, uses a thing of the bag, or takes away / brings / sets going the thing of that name (as a Trigger does)
//   parseScreen(text) -> { parts: Map(name -> spec), own: [spec], problems: [text] }      writeScreen({ parts, own }) -> text
//   whereOf(spec, tall) -> { x, y, ax, ay } | null      ax, ay: 0, 0.5, 1: which edge of the part stands there
//   partsOf(doc) -> [{ id, name, what }]      the parts that this game can show, worked out from the world alone
// settings.controls.keys: one action a line, "jump: space, w". What is not named keeps its usual keys.
//   parseKeys(text) -> { map: { key: action }, by: { action: [key] }, problems }      writeKeys(by) -> text      keyName(key) -> 'Space'      keysFor(doc, action) -> ['Space', 'J']
import { controls } from './controls.js';

export const LOOKS = [['auto', 'Match the game'], ['yard', 'Yard'], ['coinop', 'Coin-op'], ['storybook', 'Storybook'], ['visor', 'Visor'], ['pitlane', 'Pit lane'], ['quiet', 'Quiet'], ['console', 'Console'], ['hairline', 'Hairline']];
export const LOOK_IDS = LOOKS.map(([id]) => id), STYLES = ['plate', 'plain', 'bar', 'ring', 'pips'], BAG_AS = ['row', 'grid', 'list'], PAGE_AS = ['card', 'sheet', 'full'], WHEN = ['start', 'won', 'lost'], WITH = ['fade', 'rise', 'pop', 'pulse', 'sway'], KINDS = ['text', 'button', 'picture', 'bag', 'page'];
// the design of a game's screen, over whichever look it has: each is "as the look" until the maker says otherwise (ui/screen.js draws them)
export const DESIGN = { font: ['as the look', 'sturdy', 'plain', 'typed', 'fast', 'future', 'old', 'round', 'book'], corner: ['as the look', 'sharp', 'soft', 'round', 'pill', 'cut'], edge: ['as the look', 'none', 'thin', 'bold', 'double'], buttons: ['as the look', 'round', 'square', 'pill', 'clear'] };
export const PARTS = { goal: ['What to do now', 'The step of a quest that is to be done.'], say: ['What is said', 'Speech, hints and news.'], stick: ['Stick', 'Shown on a touch screen. It still starts wherever the thumb first touches.'], a: ['Main button', ''], b: ['Second button', ''], waves: ['Coming waves', ''], combo: ['Tricks and points', ''] };
// the parts of the boards that two looks draw for themselves: Console (log, strength, pockets, readouts, clock) and Hairline (strength, way, told, pockets)
export const BOARD = { log: 'What was done', strength: 'Strength', pockets: 'Pockets', readouts: 'Readouts', clock: 'Clock', way: 'The way to go', told: 'What to do' };
export const DOES_HERE = ['a', 'b', 'c', 'reset', 'again', 'opens', 'closes', 'uses', 'takes away', 'brings', 'sets going'], TO = ['takes away', 'brings', 'sets going'], AIMED = [...TO, 'opens', 'uses'], MOST = 60;
const NEEDS = new Set(['at', 'tall', 'size', 'called', 'as', 'color', 'colour', 'hidden', 'does', 'to', 'on', 'icon', 'key', 'slots', 'when', 'runs', 'if', 'with']), low = (s) => String(s ?? '').trim().toLowerCase(), clean = (s, n) => String(s ?? '').replace(/["\u201c\u201d\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n), pct = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
const words = (line) => { const out = []; line.replace(/["\u201c]([^"\u201c\u201d]*)["\u201d]|(\S+)/g, (_, q, w) => { out.push(q != null ? { t: q, q: true } : { t: w }); return ''; }); return out; }, OPS = ['<=', '>=', '<', '>', '=', 'is'];

export function parseScreen(text) {
  const parts = new Map(), own = [], problems = [];
  String(text || '').split('\n').forEach((raw, i) => {
    const line = raw.trim(); if (!line || line.startsWith('#')) return; const W = words(line), bad = (t) => problems.push(`screen line ${i + 1}: ${t}`); if (!W.length) return;
    let n = 0; const spec = {}, first = low(W[0].t); let kind = null;
    if (!W[0].q && KINDS.includes(first) && W[1]?.q) { kind = first; spec.text = clean(W[1].t, kind === 'text' ? 200 : 60); n = 2; } else if (W[0].q) { spec.id = first; n = 1; } else { const name = []; while (n < W.length && !(n && NEEDS.has(low(W[n].t)) && !W[n].q)) name.push(W[n++].t); spec.id = low(name.join(' ')); }
    while (n < W.length) {
      const k = low(W[n++].t), num = () => { const v = parseFloat(W[n]?.t); if (Number.isFinite(v)) { n++; return v; } return null; };
      if (k === 'at' || k === 'tall') { const x = num(), y = num(); if (x == null || y == null) bad(`"${k}" wants two numbers, across and down, each from 0 to 100`); else spec[k] = [pct(x), pct(y)]; }
      else if (k === 'size') { const v = num(); if (v == null) bad('"size" wants a number, 1 for the usual'); else spec.size = Math.round(Math.max(0.5, Math.min(kind === 'picture' ? 12 : 2.5, v)) * 100) / 100; }
      else if (k === 'called') { if (W[n]) spec.called = clean(W[n++].t, 40); } else if (k === 'hidden') spec.hidden = true;
      else if (k === 'as') { const v = low(W[n++]?.t), can = kind === 'bag' ? BAG_AS : kind === 'page' ? PAGE_AS : STYLES; if (can.includes(v)) { if (v !== can[0]) spec.as = v; } else bad(`"as" wants ${can.join(', ')}`); }
      else if (k === 'color' || k === 'colour') { const v = low(W[n++]?.t); if (/^#[0-9a-f]{6}$/.test(v)) spec.color = v; else bad('"color" wants one like #ff5a4a'); }
      else if (k === 'on') { if (W[n]) spec.on = clean(W[n++].t, 60); } else if (k === 'icon') { if (W[n]) spec.icon = clean(W[n++].t, 40); } else if (k === 'runs') spec.runs = true;
      else if (k === 'key') { const v = readKey(W[n++]?.t); if (mayBeKey(v)) spec.key = v; else bad('"key" wants the key that presses it, as in key i'); }
      else if (k === 'slots') { const v = num(); if (v == null) bad('"slots" wants a number'); else spec.slots = Math.round(Math.max(1, Math.min(40, v))); }
      else if (k === 'when') { const v = low(W[n++]?.t); if (WHEN.includes(v)) spec.when = v; else bad(`"when" wants one of ${WHEN.join(', ')}`); }
      else if (k === 'with') { const v = low(W[n++]?.t); if (WITH.includes(v)) spec.with = v; else bad(`"with" wants one of ${WITH.join(', ')}`); }
      else if (k === 'if') {
        const f = low(W[n]?.t); if ((f === 'has' || f === 'lacks') && W[n + 1]) { spec.if = { [f]: clean(W[n + 1].t, 80) }; n += 2; }
        else { const name = []; while (n < W.length && !(OPS.includes(low(W[n].t)) && !W[n].q)) name.push(W[n++].t); let op = low(W[n++]?.t); if (op === 'is') op = '='; const v = num(); if (!name.length || !op || v == null) bad('"if" wants a readout, one of < > <= >= = and a number, or has "a thing"'); else spec.if = { what: low(name.join(' ')), op, n: v }; }
      }
      else if (k === 'does') { let v = low(W[n++]?.t); while (n < W.length && !DOES_HERE.includes(v) && !W[n].q) v = `${v} ${low(W[n++].t)}`; if (DOES_HERE.includes(v)) spec.does = v; else bad(`"does" wants one of ${DOES_HERE.join(', ')}`); }
      else if (k === 'to') { if (W[n]) spec.to = clean(W[n++].t, 80); } else bad(`"${k}" is not known here`);
    }
    if (kind) { if (own.length >= MOST) { bad(`no more than ${MOST} things of one\u2019s own`); return; } spec.kind = kind; if (kind === 'button') { spec.does ||= 'a'; if (AIMED.includes(spec.does) && !spec.to) bad(`the button "${spec.text}" ${spec.does} nothing: say what, as in to "Gate"`); } own.push(spec); } else if (spec.id) parts.set(spec.id, spec);
  });
  const pages = new Set(own.filter((s) => s.kind === 'page').map((s) => low(s.text))); for (const s of own) { if (s.on && !pages.has(low(s.on))) problems.push(`"${s.text}" stands on the page "${s.on}", and there is no such page`); if (s.kind === 'button' && s.does === 'opens' && s.to && !pages.has(low(s.to))) problems.push(`the button "${s.text}" opens "${s.to}", and there is no such page`); }
  return { parts, own, problems };
}
const n1 = (v) => String(+(+v).toFixed(1)), quoted = (v) => (/^[^\s"]+$/.test(v) && !NEEDS.has(low(v)) ? v : `"${v}"`), keyWord = (k) => (k === ' ' ? 'space' : k);
export function writeScreen({ parts = new Map(), own = [] }) {
  const cond = (c) => (!c ? '' : c.has ? ` if has "${clean(c.has, 80)}"` : c.lacks ? ` if lacks "${clean(c.lacks, 80)}"` : ` if ${quoted(c.what)} ${c.op} ${c.n}`);
  const rest = (s) => `${s.on ? ` on "${clean(s.on, 60)}"` : ''}${s.at ? ` at ${n1(s.at[0])} ${n1(s.at[1])}` : ''}${s.tall ? ` tall ${n1(s.tall[0])} ${n1(s.tall[1])}` : ''}${s.size && s.size !== 1 ? ` size ${+s.size.toFixed(2)}` : ''}${s.called ? ` called "${clean(s.called, 40)}"` : ''}${s.as && s.as !== 'plate' ? ` as ${s.as}` : ''}${s.slots ? ` slots ${s.slots}` : ''}${s.color ? ` color ${s.color}` : ''}${s.icon ? ` icon "${clean(s.icon, 40)}"` : ''}${s.key ? ` key ${keyWord(s.key)}` : ''}${s.when ? ` when ${s.when}` : ''}${s.runs ? ' runs' : ''}${cond(s.if)}${s.with ? ` with ${s.with}` : ''}${s.hidden ? ' hidden' : ''}`;
  const out = []; for (const [id, s] of parts) { const r = rest(s); if (r) out.push((/^[a-z]+$/.test(id) && !NEEDS.has(id) && !KINDS.includes(id) ? id : `"${clean(id, 40)}"`) + r); }
  for (const s of own) out.push(`${s.kind} "${clean(s.text, s.kind === 'text' ? 200 : 60)}"${s.kind === 'button' ? ` does ${TO.includes(s.does) ? `"${s.does}"` : s.does}${AIMED.includes(s.does) ? ` to "${clean(s.to, 80)}"` : ''}` : ''}${rest(s)}`); return out.join('\n');
}
export function whereOf(s, tall) { const p = tall ? s?.tall || s?.at : s?.at || s?.tall; if (!p) return null; const side = (v) => (v < 34 ? 0 : v > 66 ? 1 : 0.5); return { x: p[0], y: p[1], ax: side(p[0]), ay: side(p[1]) }; }

// ---- what a readout says just now, by its name: for words with {score} in them, and for what is shown only while something is so.   h: what a game's hud() gives.   -> { n, text } | null
const clockOf = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function valueOf(h, name) {
  if (!h) return null; const k = low(name), v = (n, text = String(Math.round(n))) => (n == null ? null : { n, text }), of = { score: () => v(h.score || 0), target: () => v(h.target || 0), time: () => (h.left != null ? v(h.left, clockOf(h.left)) : v(h.time || 0, clockOf(h.time || 0))), health: () => v(h.hp), 'most health': () => v(h.maxHp), lives: () => v(h.lives), left: () => v(h.remaining), 'km/h': () => v(h.speed), speed: () => v(h.speed), alt: () => v(h.alt), height: () => v(h.alt), throws: () => v(h.throws), walls: () => v(h.walls), way: () => v(h.way, `${Math.round(h.way || 0)} m`),
    lap: () => v(h.lap?.[0]), laps: () => v(h.lap?.[1]), gate: () => v(h.lap?.[2]), gates: () => v(h.lap?.[3]), gear: () => v(h.wheel?.gear, h.wheel?.gear < 0 ? 'R' : String(h.wheel?.gear)), revs: () => v(h.wheel ? h.wheel.revs * 100 : null), 'lap time': () => v(h.laps?.now, (h.laps?.now ?? 0).toFixed(1)), 'best lap': () => v(h.laps?.best, (h.laps?.best ?? 0).toFixed(1)), place: () => v(h.place?.[0]), quest: () => v(h.quest?.n), step: () => (h.quest ? { n: h.quest.n, text: h.quest.text || '' } : null), steps: () => v(h.quest?.of), people: () => v(h.town?.people), homes: () => v(h.town?.homes), food: () => v(h.town?.food), wood: () => v(h.town?.wood), stone: () => v(h.town?.stone), points: () => v(h.surf?.points), bag: () => v((h.bag || []).reduce((n, b) => n + b.n, 0)) };
  if (Object.hasOwn(of, k)) { const own = of[k](); if (own) return own; } const r = (h.rules || []).find((q) => low(q.label) === k); if (r) { const m = /^(\d+):(\d\d)$/.exec(r.text), n = m ? +m[1] * 60 + +m[2] : parseFloat(r.text); return { n: Number.isFinite(n) ? n : 0, text: r.text }; }
  const b = (h.bag || []).find((q) => low(q.name) === k); return b ? { n: b.n, text: String(b.n) } : null;
}
export const VALUES = ['score', 'time', 'health', 'lives', 'left', 'speed', 'height', 'gear', 'lap', 'best lap', 'place', 'quest', 'step', 'points', 'bag'];
export const fillWords = (text, h) => String(text).replace(/\{([^{}]{1,40})\}/g, (all, k) => valueOf(h, k)?.text ?? (h ? '0' : all));
export function holds(c, h) { if (!c) return true; if (c.has || c.lacks) { const n = (h?.bag || []).find((b) => low(b.name) === low(c.has || c.lacks))?.n || 0; return c.has ? n > 0 : n < 1; } const v = valueOf(h, c.what)?.n; if (v == null) return false; return c.op === '<' ? v < c.n : c.op === '>' ? v > c.n : c.op === '<=' ? v <= c.n : c.op === '>=' ? v >= c.n : Math.round(v) === c.n; }

// ---- the parts a game can show
export function partsOf(doc) {
  const out = [], add = (id, name, what = '') => { if (!out.some((p) => p.id === id)) out.push({ id, name: name || id[0].toUpperCase() + id.slice(1), what }); }, g = doc.settings?.game || {}, es = Object.values(doc.entities || {}), has = (k) => es.some((e) => e.c?.[k]), me = es.find((e) => e.c?.player) || es.find((e) => e.kind === 'figure:wayfarer'), c = me?.c || {}, k = controls(doc);
  if (g.goal === 'quest') add('quest', 'Quest step'); if (g.goal === 'quest' || g.goal === 'grow') add('goal', ...PARTS.goal); if (g.goal === 'collect' || es.some((e) => e.c?.pickup?.give === 'score')) add('score'); if (g.goal === 'race') { add('lap'); add('gate'); add('place'); if ((g.target || 0) > 1) add('best lap'); } if (g.goal === 'clear') add('left', 'Left to clear');
  if (c.health) add('health'); if (g.lives > 0) add('lives'); if (c.drive || c.sail || c.fly) add('km/h', 'Speed'); if (c.drive) add('gear'); if (c.fly) add('alt', 'Height'); if (c.sling) add('throws'); if (c.build) add('walls'); if (es.some((e) => e.c?.trigger?.needs || e.c?.pickup?.keep)) add('carrying');
  for (const e of es) for (const q of ['timer', 'counter']) if (e.c?.[q]?.label) add(low(e.c[q].label), e.c[q].label);
  if (c.surf) { add('goals'); add('points'); add('stoke'); add('waves', ...PARTS.waves); add('combo', ...PARTS.combo); } if (g.goal !== 'none' || g.time > 0) add('time'); add('say', ...PARTS.say);
  if (k.move) add('stick', ...PARTS.stick); if (k.a) add('a', PARTS.a[0], k.a); if (k.b) add('b', PARTS.b[0], k.b); return out;
}

// for whoever writes it by hand: the chat, MCP, the docs
export const SCREEN_NOTE = 'What a game shows is text in settings.screen.layout, one part a line. A part is a readout by its label (score, time, quest, lives, health, lap, km/h, or a Timer\u2019s or Counter\u2019s own label), or goal, say, stick, a, b, waves, combo; with the look console also log, strength, pockets, readouts, clock, and with hairline strength, way, told, pockets. After its name come any of: at X Y (hundredths of the screen across and down, on a wide screen), tall X Y (the same on a phone held upright), size 1.4, called "Gold", as plate, plain, bar, ring or pips, color #ff5a4a, if score > 10 or if has "Key" or if lacks "Key" (shown only while that is so), with fade, rise, pop, pulse or sway, hidden. A line can also add things of one\u2019s own. text "Gold {score}" at 50 6: words, with a readout\u2019s number in curly brackets. picture "heart" at 4 4 size 2. button "Open the gate" icon "key" key g does "sets going" to "Gate" at 90 50: it does a, b, c, reset, again (play again), closes, or opens a page, uses a thing of the bag, takes away, brings or sets going the thing of that name. bag "Bag" at 50 96 slots 6 as row: what is in the bag, as row, grid or list; a Pickup with keep on goes in it, and gives what it gives when it is used. page "Pause" as card, sheet or full, with when start, won or lost if it opens by itself, and runs if the game goes on behind it; what stands on it says on "Pause". What is not named stays where the look has it. settings.screen.look, color, ink, plate, warn, font, corner, edge, buttons, text and plates are its design. settings.controls.keys gives keys, one action a line: a: space, m. The actions are up, left, down, right, a, b, c, turnleft, turnright, reset.';

// ---- keys
export const ACTS = [['up', 'Forward'], ['left', 'Left'], ['down', 'Back'], ['right', 'Right'], ['a', 'Main button'], ['b', 'Second button'], ['c', 'Third button'], ['turnleft', 'Turn the view left'], ['turnright', 'Turn the view right'], ['reset', 'Start again']];
export const USUAL_KEYS = { up: ['w', 'arrowup'], left: ['a', 'arrowleft'], down: ['s', 'arrowdown'], right: ['d', 'arrowright'], a: [' ', 'j', 'enter'], b: ['shift', 'k'], c: ['f'], turnleft: ['q'], turnright: ['e'], reset: ['r'] };
const NAME = { ' ': 'Space', arrowup: '\u2191', arrowleft: '\u2190', arrowdown: '\u2193', arrowright: '\u2192', enter: 'Enter', shift: 'Shift', control: 'Ctrl', tab: 'Tab', backspace: 'Backspace' }, READ = { space: ' ', up: 'arrowup', left: 'arrowleft', down: 'arrowdown', right: 'arrowright', return: 'enter', ctrl: 'control' }, NOT = new Set(['escape', 'meta', 'alt', 'tab', 'control', 'f5', 'f11', 'f12']);
export const readKey = (w) => READ[low(w)] || low(w), keyName = (k) => NAME[k] || (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)), mayBeKey = (k) => !!k && !NOT.has(k) && k !== 'dead' && k !== 'unidentified' && k !== 'process';
export function parseKeys(text) {
  const by = Object.fromEntries(Object.entries(USUAL_KEYS).map(([a, l]) => [a, l.slice()])), problems = [], said = {}, ids = ACTS.map(([id]) => id);
  String(text || '').split('\n').forEach((raw, i) => { const line = raw.trim(); if (!line) return; const m = /^([a-z ]+):\s*(.*)$/i.exec(line), a = m && low(m[1]).replace(/\s+/g, ''); if (!m || !ids.includes(a)) { problems.push(`keys line ${i + 1}: begin with one of ${ids.join(', ')} and a colon`); return; }
    const l = []; for (const w of m[2].split(/[\s,]+/).filter(Boolean)) { const k = READ[low(w)] || low(w); if (mayBeKey(k)) l.push(k); else problems.push(`keys line ${i + 1}: "${w}" cannot be used`); } said[a] = [...new Set(l)].slice(0, 4); });
  const taken = new Set(Object.values(said).flat()); for (const a of ids) by[a] = said[a] || by[a].filter((k) => !taken.has(k));      // (a key given to one thing is taken from whatever had it)
  const map = {}; for (const a of ids) for (const k of by[a]) map[k] ??= a; return { map, by, problems };
}
export const writeKeys = (by) => ACTS.map(([a]) => a).filter((a) => by[a] && by[a].join() !== USUAL_KEYS[a].join()).map((a) => `${a}: ${by[a].map((k) => (k === ' ' ? 'space' : k)).join(', ')}`).join('\n');
export const keysFor = (doc, action) => (parseKeys(doc?.settings?.controls?.keys).by[action] || []).map(keyName);
