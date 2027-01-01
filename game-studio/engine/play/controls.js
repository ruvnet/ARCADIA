// What the player's hands do in a world, said before the game has begun: for the card a game shows when it is seen by itself.
// Worked out from the world file alone, by the same rules the game uses once it runs (game.js: who the player is, what they are,
// what the two buttons do).
//
//   controls(doc) -> { kind, move, a, b, tap, look }   kind: 'walk' | 'drive' | 'fly' | 'roll' | 'sling' | 'build' | 'watch'
//                                                  move, a, b, tap: a word or two for what each does, or null
//   controlsText(doc, device) -> one line          device: 'keys' | 'touch' | 'pad'
import { physicsOf } from '../physics-choice.js';
import { COMPONENTS } from './components.js';
import { controlsOf, buttonsFor } from '../pads.js';
import { parseKeys, keyName, parseScreen } from './screen.js';

const list = (doc) => (doc.order || Object.keys(doc.entities || {})).map((id) => doc.entities[id]).filter((e) => e && !e.hidden);

export function controls(doc) {
  const k = how(doc), me = k.kind === 'walk' && doc.settings?.ground?.water ? list(doc).find((e) => e.c?.player) : null; if (me?.c.swim && !me.c.wing) { k.a = (k.a ? k.a + '; ' : '') + 'in the water, to dive'; k.b = (k.b ? k.b + '; ' : '') + 'in the water, to rise'; }      // (play/swim.js)
  k.look = k.kind !== 'tap' && !['side', 'iso'].includes(doc.settings?.camera?.mode);      // (a game seen from the side, or from one fixed corner, keeps its view: there is nothing to look round at)
  return k;
}

const same = (a, b) => !!a && String(a).trim().toLowerCase() === String(b || '').trim().toLowerCase();
// Is there anything here that a blow does something to? Somebody or something that can be hurt, or a thing that lies loose. (What is hidden may yet come.) In a world with nothing of the kind a staff is a stick to walk with:
// neither the card nor the button on the screen (game.js) speaks of striking
export const hittable = (doc, me) => (doc.order || Object.keys(doc.entities || {})).some((id) => { const e = doc.entities[id]; return !!e && e !== me && e.id !== me?.id && (e.body === 'dynamic' || !!(e.c && (e.c.health || e.c.bot || e.c.calm || e.c.spar))); });
function how(doc) {
  const es = list(doc), game = doc.settings?.game || {};
  let me = es.find((e) => e.c && e.c.player), implied = false;
  if (!me) { me = es.find((e) => e.kind === 'figure:wayfarer'); implied = !!me; }
  const talks = es.some((e) => e.c && e.c.talk);
  if (game.goal === 'grow') return { kind: 'build', move: null, a: null, b: null, tap: 'build what you have chosen', map: !me };      // (with nobody to play as, the view is a map)
  if (game.goal === 'song') return { kind: 'tap', move: null, a: 'strike the low notes as they reach the ring', b: 'strike the high ones', tap: null };      // (a song to tap along with: the two buttons are the two hands. play/taps.js)
  if (!me) return { kind: 'watch', move: null, a: null, b: null, tap: null };
  const c = me.c || {}, figure = me.kind.startsWith('figure:');
  if (c.wing && figure && (c.walk || implied)) return { kind: 'walk', move: 'walk; in the air, steer, dive and slow down', a: null, b: 'jump; again in the air, to open the wing; once more, to fold it', tap: null };      // (play/air.js)
  if (c.snowboard && figure) return { kind: 'walk', move: 'steer, and back to brake; in the air, to turn over', a: 'crouch, and to jump when let go', b: 'tuck; in the air, to hold the board', tap: null };      // (play/slope.js)
  if (c.surf && c.surf.rides === 'ski' && figure && es.some((e) => e.kind.startsWith('water:break'))) return { kind: 'walk', move: 'steer; forward is faster', a: 'hop, held and let go; in the air, to flip', b: 'turn hard; in the air, to roll', tap: null };      // (surf/jet.js)
  if (c.surf && figure && es.some((e) => e.kind.startsWith('water:break'))) return { kind: 'walk', move: 'go up and down the wave and along it', a: c.surf.tow ? 'take the rope, let go; snap; held, to fly' : 'paddle, stand up and snap; held, to fly', b: 'tuck on a wave, or grab the board in the air', tap: null };      // (play/surf.js)
  if ((c.walk || implied) && figure) {
    const jump = (c.walk?.jump ?? COMPONENTS.walk.params.jump?.d ?? 0) > 0;
    const armed = hittable(doc, me) && !c.shoot && (me.kind === 'figure:wayfarer' ? me.p?.staff !== false : me.p?.staff === true || doc.characters?.[me.kind.slice(7)]?.abilities?.strike === true);
    const a0 = c.shoot ? 'shoot' : c.sling ? 'throw' : armed ? (talks ? 'strike, or talk to someone close by' : 'strike') : talks ? 'talk to someone close by' : null;
    const inTo = es.some((e) => e.c?.enter && (e.c.drive || e.c.sail)), a = inTo ? `${a0 ? a0 + '; ' : ''}beside a vehicle, to get in, and once it stands, out again` : a0;      // (play/enter.js)
    if (c.sling) return { kind: 'sling', move: 'turn and draw the sling', a: 'throw', b: null, tap: null };
    if (game.turns) return { kind: 'walk', move: 'walk', a: talks ? 'talk to someone close by' : null, b: jump ? 'jump' : null, tap: null, turns: true };      // (between fights one only walks and talks: play/turns.js)
    const horses = es.filter((e) => e.c?.ride), up = horses.some((e) => same(e.c.ride.rider, me.name)); if (up) return { kind: 'walk', move: 'ride: a little for a walk, all the way for a canter', a: 'gallop, and to get down when it stands', b: 'jump', tap: null };      // (somebody who begins in the saddle: play/ride.js)
    if (horses.length && !c.fight && !c.build) return { kind: 'walk', move: 'walk, and to ride', a: `mount a horse close by${armed ? ', or strike' : ''}${talks ? ', or talk' : ''}`, b: jump ? 'jump' : `${c.bell ? 'ring a bell, or ' : ''}call a horse; in the saddle, to jump`, tap: null };
    if (c.ragdoll?.dive && !armed && !c.fight && physicsOf(doc) === 'jolt') return { kind: 'walk', move: 'walk', a: 'throw yourself headlong, and slide' + (talks ? '; or talk to someone close by' : ''), b: c.build ? 'raise a wall' : jump ? 'jump' : null, tap: null };      // (play/limp.js)
    if (c.fight) return { kind: 'walk', move: 'walk', a: 'strike, and again in time for the next blow', b: c.build ? 'raise a wall' : 'duck', tap: null };      // (hands and feet: figure/moves.js)
    return { kind: 'walk', move: 'walk', a, b: c.build ? 'raise a wall' : c.bell ? 'ring a bell' : jump ? 'jump' : null, tap: null };
  }
  if (c.drive) return { kind: 'drive', move: 'steer and drive', a: 'brake; in a bend with the throttle down, to slide', b: 'go back on the road', tap: null };
  if (c.sail) return { kind: 'drive', move: c.sail.by && c.sail.by !== 'sail' ? 'steer and go ahead' : 'steer and sail', a: 'go slower', b: 'go back to the last gate', tap: null, boat: true };
  if (c.fly) return { kind: 'fly', move: 'climb, dive and turn', a: 'go faster', b: 'go slower', tap: null };
  if (c.roll) return { kind: 'roll', move: 'roll', a: null, b: (c.roll.jump ?? 0) > 0 ? 'jump' : null, tap: null };
  if (c.sling) return { kind: 'sling', move: 'turn and draw the sling', a: 'throw', b: null, tap: null };
  return { kind: 'watch', move: null, a: null, b: null, tap: null };
}

const NAMES = {
  keys: { move: 'W A S D or the arrow keys', a: 'Space', b: 'Shift', look: 'Drag to look round', tap: 'Click the ground' },
  touch: { move: 'The stick at the bottom left', a: 'The big button', b: 'The small button', look: 'Drag to look round', tap: 'Tap the ground' },
  pad: { move: 'The left stick', a: 'A', b: 'B', look: 'The right stick looks round', tap: 'Click the ground' },
};

// what a controller's controls are called in this world: its own buttons for each action, and which stick is which
const PRINTED = { LB: 'the left shoulder button', RB: 'the right shoulder button', LT: 'the left trigger', RT: 'the right trigger', L3: 'a click of the left stick', R3: 'a click of the right stick' };
const oneOf = (list) => (list.length ? PRINTED[list[0]] || list[0] : null);      // (the first button that does it: a card has room for one)
export function padNames(doc) {
  const c = controlsOf(doc.settings?.controls), swapped = c.sticks === 'swapped', cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  return { move: swapped ? 'The right stick' : 'The left stick', a: cap(oneOf(buttonsFor(c, 'a'))), b: cap(oneOf(buttonsFor(c, 'b'))), look: `The ${swapped ? 'left' : 'right'} stick looks round`, tap: 'Click the ground',
    go: oneOf(buttonsFor(c, 'go')), stop: oneOf(buttonsFor(c, 'stop')) };
}

// and what the keys are called: the usual ones, or those that the world gives (settings.controls.keys)
export function keyNames(doc) {
  if (!doc.settings?.controls?.keys) return NAMES.keys; const { by } = parseKeys(doc.settings.controls.keys), one = (a) => (by[a][0] ? keyName(by[a][0]) : 'nothing'), steer = ['up', 'left', 'down', 'right'].map((a) => by[a][0]).filter(Boolean).map(keyName).join(' ');
  return { ...NAMES.keys, move: `${steer}${['up', 'left', 'down', 'right'].every((a) => by[a].some((k) => k.startsWith('arrow'))) && !steer.includes('\u2191') ? ' or the arrow keys' : ''}`, a: one('a'), b: one('b') };
}

// the touch controls, where the game's maker has moved or named them
function touchNames(doc) { const text = doc.settings?.screen?.layout; if (!text) return NAMES.touch; const { parts } = parseScreen(text), of = (id) => parts.get(id), named = (id) => (of(id)?.called ? `The \u201c${of(id).called}\u201d button` : NAMES.touch[id]); return { ...NAMES.touch, move: of('stick')?.at || of('stick')?.tall ? 'The stick' : NAMES.touch.move, a: named('a'), b: named('b') }; }
export function controlsText(doc, device = 'keys') {
  const k = controls(doc), n = device === 'pad' ? padNames(doc) : device === 'touch' ? touchNames(doc) : keyNames(doc), out = [];
  if (k.kind === 'watch') return '';
  if (k.kind === 'build') return `Choose a building, then ${n.tap.toLowerCase()} to raise it. ${k.map ? (device === 'pad' ? `${n.move} slides the view` : 'Drag to slide the view') : n.look}.`;
  const go = k.kind === 'drive' && device === 'pad' && !k.boat ? `${n.move} steers${n.go ? `; ${n.go} is the accelerator` : ''}${n.stop ? `${n.go ? ' and' : ';'} ${n.go === 'the right trigger' && n.stop === 'the left trigger' ? 'the left one' : n.stop} ${n.go ? 'the brake' : 'is the brake'}` : ''}` : k.kind === 'drive' && device === 'touch' ? `Push the stick forward to ${k.boat ? 'sail' : 'drive'} and lean it to steer` : `${n.move} to ${k.move}`;
  if (k.kind === 'tap' && device === 'touch') return `The pad on the right to ${k.a}. The pad on the left to ${k.b}.`;      // (a song to tap along with has a wide pad for each thumb, and no stick: studio/ui/tapshud.js)
  if (k.kind === 'drive' && !k.boat && device === 'touch' && doc.settings?.controls?.driving !== 'stick') return `Lean the stick to steer. Gas and Brake are under the other thumb; both at once in a bend is the hand brake. ${k.look ? n.look + '.' : ''}`.trim();
  if (k.kind !== 'tap') out.push(go);
  if (k.a && n.a) out.push(`${n.a} to ${k.a}`);
  if (k.b && n.b) out.push(`${n.b} to ${k.b}`);
  if (k.look) out.push(n.look);
  if (k.turns) out.push(`A fight is played in turns: ${n.tap.toLowerCase()} to walk there, somebody to go for them, twice to do it`);
  return out.join('. ') + '.';
}
