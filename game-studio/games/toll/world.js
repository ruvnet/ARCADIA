// The toll: the alley again, and this time somebody is there. Three of them, one after another, between the traveller and the gate.
// The place is the alley's baked set and its look; the fights are the Fights behaviour, as in The mat. The lane is two and a half
// metres wide, so everything happens along it: whoever is in front of you is in your way.
import { newWorld, createStore } from '../../engine/world.js';
import { ALLEY_LOOK } from '../alley/world.js';
import { RICE, opponent } from '../mat/world.js';

export function tollWorld(cat) {
  const store = createStore(newWorld('The toll'), cat), ops = [], add = (entity) => ops.push({ op: 'add', entity }), who = cat.kinds['figure:traveller'] ? 'figure:traveller' : 'figure:wayfarer', as = (id) => { const is = 'figure:' + { reed: 'brigand', ash: 'brawler', crane: 'swordsman' }[id]; return cat.kinds[is]?.person ? { kind: is } : who === 'figure:traveller' ? opponent(cat, id) : { kind: who }; };
  const quest = ['clear 1 | Somebody is standing in the lane. She wants a toll', 'clear 2 | Another, by the cart. Bigger', 'clear 3 | The one at the gate has watched all of it', 'reach Waymark | Nobody left. Walk on, up to the waymark'].join('\n');
  for (const [k, v] of Object.entries({ ...ALLEY_LOOK, 'look.exposure': 1.12, 'look.fog': 0.022, 'camera.dist': 3.5, 'game.title': 'The toll', 'game.balance': true, 'game.brief': 'Three of them hold the lane. You have nothing to pay with.', 'game.quest': quest, 'game.lives': 2, 'sound.tune': 3 })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  ops.push({ op: 'set', id: 'world', path: 'models.rice', value: RICE });
  add({ kind: 'set:alley', pos: [0, 0, 0], name: 'The alley', locked: true });
  const foe = (round, z, p, hp, fight, bot, brings) => add({ ...as(p), pos: [0.1, 0.05, z], rot: [0, 0, 0], name: round, hidden: round !== 'Moss', c: { walk: { pace: 3 }, fight, health: { hp, points: 100, counts: true, ...(brings ? { then: 'brings', thing: brings } : {}) }, bot: { mode: 'chase', sight: 16, range: 2, damage: 1, ...bot } } });
  foe('Moss', -11.5, 'reed', 7, { skill: 0.1, power: 0.5, quick: 1 }, { every: 1.6 }, 'Rust');
  foe('Rust', -16.5, 'ash', 12, { skill: 0.3, power: 1, quick: 1 }, { every: 1.2 }, 'The gatekeeper');
  foe('The gatekeeper', -19.2, 'crane', 14, { skill: 0.7, power: 0.75, quick: 1.25 }, { every: 0.9 });
  // a rice cake left on the step after each of the first two
  const cake = (x, z, name) => add({ kind: 'model:rice', pos: [x, 0.5, z], scale: 1.3, body: 'none', hidden: true, name, c: { pickup: { give: 'health', amount: 4, reach: 1 }, spin: { speed: 40, axis: 'y' } } }); cake(0.8, -10.2, 'Rust'); cake(-0.75, -15.4, 'The gatekeeper');
  add({ kind: who, pos: [0, 0, -4.6], rot: [0, 180, 0], name: 'Traveller', c: { player: {}, walk: { pace: 2.6, jump: 0 }, fight: { power: 1, quick: 1.2 }, health: { hp: 10 } } });
  add({ kind: 'hamlet:waymark', pos: [1.05, 1.53, -27.6], rot: [0, 200, 0], name: 'Waymark' });
  store.apply(ops, { label: 'The toll' }); return store.doc;
}
