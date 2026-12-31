// Is a game ready to be given to somebody? The Publish sheet asks (studio/publish.js), and an agent (tools/mcp). Three questions, each answered by itself:
//
//   await tryGame(doc, manifest, { bot, pause, onStep, stop })      can it be finished? The test player (tools/bots.mjs) plays it to its end with no screen, in small steps: pause() is awaited
//        between two of them, so that a page stays alive.   -> { won, status, reason, time, step, of, text, deeds, ms: { mid, worst }, hands, stopped }
//   phoneAsk(doc, manifest, pictures) -> { triangles, limit, bytes, moving, people, heavy, text }      what it asks of a phone, against what a phone is given (docs/PICTURE.md, docs/SEEING.md)
//   lacks(doc, manifest, { has }) -> [{ id, what, text, mend, label, go }]      what is wrong with it, or would be missed: each with a word for the button that mends it (mend: the commands) or goes there
import { playHeadless } from './play/headless.js';
import { checkGame } from './play/check.js';
import { deedsOf, lasted } from './play/deeds.js';
import { usesOf } from './ship.js';

const LEASH = { grow: 900, race: 600, quest: 1500 }, STANDS = 260;      // (seconds of play a game of each kind may take before the test player gives up; and how long it may stand at one step)
export async function tryGame(doc, manifest, o = {}) {
  const goal = doc.settings.game?.goal || 'none', copy = structuredClone(doc), out = { won: false, status: '', reason: '', time: 0, step: 0, of: 0, text: '', deeds: [], ms: null, hands: o.bot?.id || 'none', stopped: false };
  if (goal === 'none') { const ends = Object.values(copy.entities).some((e) => ['trigger', 'talk', 'timer', 'counter'].some((k) => ['win', 'wins the game'].includes(e.c?.[k]?.action || e.c?.[k]?.does))); if (!ends) return { ...out, status: 'open', text: 'It has no end: a place to be in, and nothing to win.' }; }
  if (!o.bot || o.bot.id === 'none') return { ...out, status: 'untried', text: 'No test player knows this kind of game. Play it to its end yourself before you give it away.' };
  const pause = o.pause || (() => null), run = await playHeadless(copy, manifest, { seconds: 0, past: true, pause: o.pause }), G = run.G, hand = o.bot.make(), STEP = run.P.STEP, most = Math.round((o.seconds || LEASH[goal] || 420) / STEP), took = []; let n = 0, at = 0, was = -1, why = '';
  const far = () => (G.quest ? G.step : goal === 'race' ? (G.player?.lap || 0) * 100 + (G.player?.gate || 0) : G.town ? G.town.state().people + G.town.state().buildings : G.score * 1000 - G.left);
  try {
    while (n < most && G.status === 'playing') {
      if (o.stop?.()) { out.stopped = true; break; } const t0 = performance.now(), until = t0 + (o.slice || 9); let k = 0;
      do { run.step(hand(G, n * STEP) || {}); n++; k++; } while (n < most && G.status === 'playing' && performance.now() < until); took.push((performance.now() - t0) / k);
      const f = far(); if (f !== was) { was = f; at = n; } else if ((n - at) * STEP > STANDS + (G.quest?.[G.step]?.need === 'wait' ? G.quest[G.step].n || 0 : 0)) { why = 'stuck'; break; } o.onStep?.({ time: n * STEP, step: G.step, of: G.quest?.length || 0, share: G.quest?.length ? G.step / G.quest.length : Math.min(0.95, n / most * 2) }); await pause();
    }
  } catch (err) { why = 'broke'; out.reason = String(err?.message || err); }
  took.sort((a, b) => a - b); Object.assign(out, { status: G.status, reason: out.reason || G.reason || '', time: G.time, step: G.step, of: G.quest?.length || 0, deeds: deedsOf(G), ms: took.length ? { mid: took[took.length >> 1], worst: took[Math.floor(took.length * 0.98)] } : null }); out.won = G.status === 'won'; try { run.free(); } catch { /* it goes with the rest */ }
  const here = G.quest?.[G.step], where = here ? ` It got to step ${G.step + 1} of ${G.quest.length}: \u201c${here.text}\u201d` : '';
  out.text = out.won ? `Yes: the test player won it in ${lasted(G.time)}.` : out.stopped ? 'Stopped before it was known.' : why === 'broke' ? `The game stopped by itself after ${lasted(G.time)}: ${out.reason}.` : G.status === 'lost' ? `The test player lost it after ${lasted(G.time)}${G.reason ? ` (${G.reason.toLowerCase().replace(/\.$/, '')})` : ''}.${where}` : `The test player did not finish it in ${lasted(G.time)}.${where}`; return out;
}

// ---- what a phone is asked for. The pictures are counted (each at its own size, with its smaller copies); what is drawn at once is reckoned from what stands there, as the parts that draw it
// divide it up on a phone (docs/SEEING.md): somebody close by is 27,000 triangles, somebody far off a thousand; all houses together have 150,000; and a world can name one sum for everything
const PHONE = { triangles: 250e3, much: 400e3, pictures: 260e6, many: 420e6, step: 5, slow: 9 }, REST = 45e3;
const drawn = (list, dear) => list.sort((a, b) => a.far - b.far).reduce((n, x, i) => n + (i < dear[0] ? x.near : i < dear[1] ? x.mid : x.away), 0);
export function phoneAsk(doc, man, o = {}) {
  const all = doc.order.map((id) => doc.entities[id]).filter((e) => !e.hidden), me = all.find((e) => e.c?.player) || all.find((e) => e.kind === 'figure:wayfarer') || { pos: [0, 0, 0] }, far = (e) => Math.hypot(e.pos[0] - me.pos[0], e.pos[2] - me.pos[2]), of = (l, i) => l?.[Math.min(l.length - 1, i)]?.triangles || 0;
  const folk = all.filter((e) => /^(figure|animal|monster):/.test(e.kind)).map((e) => { const d = man.people?.[e.kind.slice(7)] || man.animals?.[e.kind.slice(7)]; return { far: far(e), near: of(d?.lods, 1) || 6000, mid: of(d?.lods, 2) || 3000, away: of(d?.lods, 3) || 1200 }; });
  const models = all.filter((e) => e.kind.startsWith('asset:')).map((e) => { const d = man.assets[e.kind.slice(6)], l = [{ triangles: d.triangles }, ...(d.lod || [])]; return { far: far(e), near: of(l, 0), mid: of(l, 2), away: of(l, 3) }; }), houses = all.filter((e) => /^(house|hamlet|road):/.test(e.kind)).length, small = all.filter((e) => /^(prop|part|item|build|shape|model|vehicle|water|plant):/.test(e.kind)).length, trees = all.filter((e) => /^(tree|nature):/.test(e.kind)).length;
  let triangles = REST + drawn(folk, [2, 8]) + drawn(models, [4, 14]) + Math.min(150e3, houses * 5200) + Math.min(60e3, small * 700) + Math.min(70e3, trees * 6000) + (doc.settings.look?.grass === 'blades' ? 24e3 : 8e3); const named = (doc.settings.look?.phone || 0) * 1000; if (named) triangles = Math.min(triangles, named); if (o.counted) triangles = o.counted;
  const bytes = o.pictures || 0, step = o.step || 0, moving = all.filter((e) => e.body === 'dynamic' && !/^figure:/.test(e.kind)).length, heavy = triangles > PHONE.much || bytes > PHONE.many || step > PHONE.slow ? 2 : triangles > PHONE.triangles * 1.02 || bytes > PHONE.pictures || step > PHONE.step ? 1 : 0;
  const k = (n) => `${Math.round(n / 1000)},000`, says = [`${o.counted ? '' : 'about '}${k(triangles)} triangles at once (${k(PHONE.triangles)} is plenty)`, ...(bytes ? [`${Math.round(bytes / 1048576)} MB of pictures in its memory`] : []), ...(step ? [`${step.toFixed(1)} ms of work for each sixtieth of a second${o.here ? '' : ', as this device does it'}`] : [])];
  return { triangles, limit: PHONE.triangles, named, bytes, step, moving, people: folk.length, heavy, text: `${['Light enough', 'It may be slow on an older one', 'Too much for most of them'][heavy]}: ${says.join('; ')}.` };
}
// how much room the pictures of a list take once they are unpacked, from the heads of the files. blobs: [Blob]
export async function pictureRoom(blobs) {
  let sum = 0; for (const b of blobs) { const v = new Uint8Array(await b.slice(0, 65536).arrayBuffer()); let w = 0, h = 0; if (v[0] === 0xff && v[1] === 0xd8) { for (let i = 2; i + 9 < v.length;) { if (v[i] !== 0xff) { i++; continue; } const m = v[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = (v[i + 5] << 8) | v[i + 6]; w = (v[i + 7] << 8) | v[i + 8]; break; } i += m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0xff ? (m === 0xff ? 1 : 2) : 2 + ((v[i + 2] << 8) | v[i + 3]); } } sum += w * h * 16 / 3; } return sum;
}

// ---- what is wrong, or would be missed. has: { title, line, card, track } what is there already beside the world itself
const COMP = { quest: 'the quest', trigger: 'its Trigger', pickup: 'its Pickup' };
export function lacks(doc, man, o = {}) {
  const g = doc.settings.game || {}, all = doc.order.map((id) => doc.entities[id]), out = [], set = (path, value) => [{ op: 'set', id: 'world', path: 'settings.' + path, value }], put = (what, text, more = {}) => out.push({ id: null, what, text, ...more }), U = usesOf(doc, man);
  if (!all.some((e) => e.c?.player && !e.hidden) && !all.some((e) => e.kind === 'figure:wayfarer' && !e.hidden) && g.goal !== 'grow') put('player', 'Nobody is played in it: whoever opens it can only look around.', { label: 'Add somebody', go: 'player' });
  if ((g.goal || 'none') === 'none') put('goal', 'It has no goal, so it never ends.', { label: 'Set a goal', go: 'game' });
  for (const p of checkGame(doc)) put('wiring', p.text.replace(/^./, (c) => c.toUpperCase()) + '.', { id: p.id, label: p.id ? 'Show me' : 'Go there', go: p.id ? 'thing' : 'game', comp: COMP[p.comp] || p.comp });
  const ask = phoneAsk(doc, man, o); if (ask.heavy && !ask.named) put('phone', 'Nothing says how much of it a phone may draw at once.', { label: 'Set a limit', mend: set('look.phone', 250) });
  if (U.track && o.has && !o.has.track) put('track', `It asks for the track \u201c${U.track}\u201d, which is not on this device. The style of music is played instead.`, { label: 'Leave it out', mend: set('sound.track', '') });
  if (U.lifelike.length) put('lifelike', `${U.lifelike.length === 1 ? (doc.characters[U.lifelike[0]]?.name || 'Somebody') + ' is' : `${U.lifelike.length} people in it are`} lifelike. The kit that shapes them asks one thing: that nobody real is made with it.`, {});
  if (U.brought.length) put('brought', `${U.brought.length === 1 ? 'Somebody' : `${U.brought.length} people`} in it came from a file of yours: be sure it is yours to give away.`, {});
  return out;
}
