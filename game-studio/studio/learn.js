// Learning the studio. A welcome for a first visit (what would you like to make?), and lessons that point at the thing to press
// and wait until it has been pressed. A lesson is a list of steps; a step says something, may point at a part of the page, and is
// done when its `until` says so (it is asked a few times a second), or when Next is pressed if it has none. A step may also give
// `when`: asked once as the step is shown, and if it says no the step is one to read, with Next, and its `until` is not waited for.
// Nothing here changes the world except through the same doors a person uses (start from a template, the store's commands).
//   const L = createLearn({ store, scene, templates, startFrom, setPlay, toast, chatOn });   L.welcome();   L.start('first');   L.stop();
import { packs } from '../engine/packs.js';
const KEY = 'arcadia.learn';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'src') packs.show(n, v); else n.setAttribute(k, v); } n.append(...kids.filter((x) => x != null)); return n; };
const narrow = () => { const d = $('dock'); return !!d && getComputedStyle(d).display !== 'none'; };            // a phone: the panels take turns as one sheet
const panelOpen = (id) => !narrow() || $(id).classList.contains('open');
// (a setting of the world may be on a page of the inspector that is not turned to: the row is asked to show itself, studio/worldtabs.js)
const row = (label) => { const r = [...document.querySelectorAll('#insp .f')].find((q) => q.querySelector('label')?.textContent === label) || null; if (r && r.closest('fieldset')?.hidden) r.dispatchEvent(new CustomEvent('reveal', { bubbles: true })); return r; };
const tab = (name) => [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === name) || null;

// ---- the lessons. target: a selector, or a function giving the element to point at (or null). where: 'top' keeps the words out of the way of the thing; 'beside' puts them next to the sheet the thing is in.
export function lessons(x) {
  const { store, scene } = x, count = (kind) => store.list().filter((e) => e.kind === kind).length, panel = (id) => () => (narrow() ? document.querySelector(`#dock [data-panel="${id}"]`) : $(id).querySelector('.panel-head'));
  let coins0 = 0, moved0 = null, n0 = 0, h0 = 0, talks0 = 0, told0 = null, made0 = null, laid0 = '';
  const touch = () => matchMedia('(pointer: coarse)').matches, sel = () => (scene.selected && store.get(scene.selected)) || null;
  const hud = () => { try { return scene.game ? scene.game.hud() : null; } catch { return null; } };
  const has = (name) => store.list().some((e) => e.c && e.c[name]), card = (name, nth = 0) => () => document.querySelectorAll(`#insp .comp[data-comp="${name}"] .f`)[nth] || document.querySelector(`#insp .comp[data-comp="${name}"]`);
  const back = () => ($('hudEnd').hidden ? $('bPlay') : $('hudBack')), shut = () => { if (narrow()) document.querySelector('#pInspect [data-close]')?.click(); };
  const said = () => (scene.game ? scene.game.events.filter((e) => e.type === 'talk').length : 0);
  const did = (type) => !!scene.game && scene.game.events.some((e) => e.type === type);      // something of that kind has happened in the game being played
  const built = (kind) => (scene.game && scene.game.town ? scene.game.town.buildings.filter((b) => !kind || b.kind === kind).length : 0);
  const pub = () => { try { return window.__studio?.publisher?.state() || null; } catch { return null; } };      // the Publish sheet, once it has been opened (studio/publish.js)
  return {
    first: { name: 'Your first game', minutes: 2, blurb: 'Put coins in a meadow, say that collecting them wins, and play it.', needs: () => store.list().some((e) => e.kind.startsWith('figure:')) || 'This lesson needs someone to play as. Start from the empty meadow first.', steps: [
      { say: 'This is your world. Drag to look around; pinch, or turn the wheel, to come closer.', title: 'Look around' },
      { say: () => (narrow() ? 'Everything you can put into the world is in Add. Open it.' : 'Everything you can put into the world is in Add, on the left.'), title: 'Open Add', target: panel('pAdd'), until: () => panelOpen('pAdd'), auto: () => !narrow() },
      { say: 'Game pieces are under Game. Choose that tab.', title: 'Find the game pieces', target: () => tab('Game'), until: () => !!document.querySelector('#shelf [data-kind="item:coin"]'), enter: () => { coins0 = count('item:coin'); } },
      { say: 'Tap the coin. It is set down in the middle of the view.', title: 'Add a coin', target: '#shelf [data-kind="item:coin"]', until: () => count('item:coin') > coins0 },
      { say: 'The coin is selected. Drag it along the ground to where you want it. The small round handles turn it, lift it and size it.', title: 'Move it', where: 'top', enter: () => { const e = scene.selected && store.get(scene.selected); moved0 = e ? e.pos.join() : null; if (narrow()) document.querySelector('#pAdd [data-close]')?.click(); }, until: () => { const e = scene.selected && store.get(scene.selected); return !!e && moved0 != null && e.pos.join() !== moved0; } },
      { say: 'Add two more coins the same way, and spread them out.', title: 'Two more', target: () => (panelOpen('pAdd') && document.querySelector('#shelf [data-kind="item:coin"]')) || panel('pAdd')(), until: () => count('item:coin') >= coins0 + 3 },
      { say: () => 'Now say what winning is. Tap an empty patch of ground so that nothing is selected' + (narrow() ? ', then open Inspect.' : ': Inspect, on the right, then shows the world itself.'), title: 'The world itself', target: panel('pInspect'), until: () => !scene.selected && panelOpen('pInspect') && !!row('Goal') },
      { say: 'Under Game, set Goal to "collect".', title: 'Set the goal', target: () => row('Goal'), until: () => store.doc.settings.game.goal === 'collect' },
      { say: 'Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: () => { if (narrow()) document.querySelector('#pInspect [data-close]')?.click(); } },
      { say: () => (matchMedia('(pointer: coarse)').matches ? 'Walk with the stick at the bottom left and pick up every coin.' : 'Walk with W A S D or the arrow keys and pick up every coin.'), title: 'Collect them', where: 'top', until: () => scene.game && scene.game.status === 'won' },
      { say: 'That is a game, and you made it. Stop gives your world back exactly as you left it.', title: 'Back to building', where: 'top', target: () => ($('hudEnd').hidden ? $('bPlay') : $('hudBack')), until: () => scene.mode !== 'play' },
      { say: () => 'From here: tap any thing and give it a behaviour in Inspect; start from a finished game in the World menu; ' + (x.chatOn && x.chatOn() ? 'or ask Claude for a change in Chat, in plain words.' : 'or open this page inside Claude and ask for changes in Chat.'), title: 'What next' }] },
    tour: { name: 'A look round', minutes: 1, blurb: 'Play what is here, then see where everything is.', steps: [
      { say: 'This world is already a game. Press Play to try it.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play' },
      { say: 'The words on screen say what to do. Press Stop when you have had a look: your world comes back as it was.', title: 'Have a go', where: 'top', target: '#bPlay', until: () => scene.mode !== 'play' },
      { say: 'Everything here is a thing you can change. Tap one.', title: 'Pick a thing', where: 'top', until: () => !!scene.selected },
      { say: 'Inspect shows what it is: where it stands, how big it is, and what it does in the game (its behaviours).', title: 'Inspect', target: panel('pInspect'), until: () => panelOpen('pInspect'), auto: () => !narrow() },
      { say: 'Add holds everything you can put in: models with their real sizes and weights, shapes, plants, people, game pieces, and things you model yourself.', title: 'Add', target: panel('pAdd'), until: () => panelOpen('pAdd'), auto: () => !narrow() },
      { say: () => (x.chatOn && x.chatOn() ? 'Chat: ask for a change in plain words, such as "a ring of cones round the tree". Claude makes it with the same commands you use, so Undo takes it back.' : 'Chat is where you ask Claude for changes in plain words. It works when this page is opened inside Claude.'), title: 'Chat', target: panel('pChat') },
      { say: 'World: start again from another game, or copy this one as text to keep it. Lessons are here too.', title: 'World', target: '#bMenu' }] },
    screen: { name: 'Design the screen', minutes: 1, blurb: 'Move the buttons and readouts of your game, and add a button of your own.', steps: [
      { say: 'Screen is where you design what your game shows, its buttons and its keys. Open it.', title: 'Open Screen', target: () => [$('dScreen'), $('bScreen')].find((b) => b && b.offsetWidth), until: () => !!window.__studio?.screen?.isOpen },
      { say: 'This is your game, held still. Drag any part that has a line round it to where you want it.', title: 'Move a part', where: 'top', enter: () => { laid0 = store.doc.settings.screen.layout; }, until: () => store.doc.settings.screen.layout !== laid0 },
      { say: 'Tap a part to name it, size it, colour it or hide it. Style changes the whole design, and Controls sets the keys.', title: 'Change it', where: 'top' },
      { say: 'Try it plays your game with the new screen. Done takes you back.', title: 'Try it', where: 'top', until: () => !window.__studio?.screen?.isOpen },
      { say: 'It is saved with your world, and a published game keeps it.', title: 'That is all', where: 'top' }] },
    // ---- three games, each played and then changed: the point of a template is that it is yours to alter
    ring: { name: 'A fight you can change', minutes: 3, blurb: 'Play the last-one-standing game, then make the fighters tougher and the ring faster.', for: ['arena'],
      needs: () => (has('zone') && store.list().some((e) => e.c && e.c.player && e.c.shoot)) || 'This lesson is about a last-one-standing game. Start from Meadow ring first: it is in the World menu.', steps: [
      { say: 'Seven stand in this meadow and one walks out. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: () => (touch() ? 'Move with the stick. Hold Shoot: you turn to whoever is nearest ahead and keep facing them while you move.' : 'Move with W A S D. Hold Space to shoot: you turn to whoever is nearest ahead and keep facing them while you move.'), title: 'Shoot', where: 'top', target: () => (touch() ? $('bStrike') : null),
        until: () => !!scene.game && scene.game.bolts.some((b) => b.by === scene.game.player) },
      { say: () => (touch() ? 'Wall raises cover a step ahead of you. Bolts stop at the first thing they meet. Try one.' : 'K raises a wall a step ahead of you, as cover. Bolts stop at the first thing they meet. Try one.'), title: 'Take cover', where: 'top', target: () => (touch() ? $('bJump') : null),
        enter: () => { n0 = hud()?.walls ?? 0; }, until: () => { const w = hud()?.walls; return w != null && w < n0; } },
      { say: 'The ring of light closes on the middle and bites whoever is outside it: the chip at the top says when. Play on, or press Stop when you have seen enough.', title: 'The ring', where: 'top', target: back, until: () => scene.mode !== 'play' },
      { say: 'Now make it yours. Tap one of the other fighters.', title: 'Pick a fighter', where: 'top', until: () => { const e = sel(); return !!(e && e.c.bot && e.c.health); } },
      { say: () => (narrow() ? 'Open Inspect. ' : '') + 'Each behaviour is a card. Under Health, raise Hp: this one will take more bolts.', title: 'Make it tougher', target: () => (panelOpen('pInspect') ? card('health')() : panel('pInspect')()),
        enter: () => { n0 = sel()?.c.health?.hp ?? 0; }, until: () => { const e = sel(); return !!(e && e.c.health && e.c.health.hp > n0); } },
      { say: () => 'The ring is a thing too. ' + (narrow() ? 'Open Scene and choose “Ring centre”.' : 'Choose “Ring centre” in Scene, on the left.'), title: 'Find the ring', target: () => (narrow() && !panelOpen('pScene') ? panel('pScene')() : [...document.querySelectorAll('#tree [data-id]')].find((r) => store.get(r.dataset.id)?.c?.zone) || panel('pScene')()),
        until: () => !!sel()?.c.zone },
      { say: () => (narrow() ? 'Open Inspect. ' : '') + 'Under Ring, Over is how many seconds it takes to close. Make it less: a faster, harder game.', title: 'Close it faster', target: () => (panelOpen('pInspect') ? card('zone', 3)() : panel('pInspect')()),
        enter: () => { n0 = sel()?.c.zone?.over ?? 0; }, until: () => { const e = sel(); return !!(e && e.c.zone && e.c.zone.over < n0); } },
      { say: 'That is a different fight, and Undo takes each change back. Every template is made of things and cards like these: play it again and feel what you changed.', title: 'Yours now', target: '#bPlay' }] },
    town: { name: 'Grow a town', minutes: 3, blurb: 'Build houses and fields in Kawabe, then give yourself a richer start.', for: ['settle'],
      needs: () => store.doc.settings.game.goal === 'grow' || 'This lesson is about a building game. Start from Kawabe settlement first: it is in the World menu.', steps: [
      { say: 'Nobody is played here: you look down on a valley and build in it. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: 'Drag to slide the map. The chips at the top count your people, food, wood and stone; the plate under them says what the next stage asks for.', title: 'The valley', target: '#hudGoal' },
      { say: 'Along the bottom are the buildings. A faint one costs more than you have. Choose House.', title: 'Choose a building', where: 'top', target: () => document.querySelector('#hudBuild [data-kind="hamlet:house"]'), enter: () => { h0 = built('hamlet:house'); }, until: () => document.querySelector('#hudBuild [data-kind="hamlet:house"]')?.getAttribute('aria-pressed') === 'true' },
      { say: 'Now tap clear ground near the other houses. It goes up there, and its wood is spent.', title: 'Build it', where: 'top', until: () => built('hamlet:house') > h0 },      // (counted before House was chosen: a quick tap must not slip in between)
      { say: 'People come when there is room for them and food to eat. Choose Field, and tap the ground again: two of them will grow food.', title: 'Feed them', where: 'top', target: () => document.querySelector('#hudBuild [data-kind="hamlet:field"]'), enter: () => { n0 = built('hamlet:field'); }, until: () => built('hamlet:field') > n0 },
      { say: 'Ten people make a village, and a mill and a shrine come later. Build on, or press Stop: the world comes back as it was before you played.', title: 'Carry on, or stop', where: 'top', target: back, until: () => scene.mode !== 'play' },
      { say: () => 'What you start with belongs to the world. Tap an empty patch of ground so that nothing is selected' + (narrow() ? ', then open Inspect.' : ': Inspect then shows the world itself.'), title: 'The world itself', target: panel('pInspect'), until: () => !scene.selected && panelOpen('pInspect') && !!row('Wood at the start'), auto: () => !narrow() },
      { say: 'Under Game, raise “Wood at the start”. You will begin with more to build with.', title: 'A richer start', target: () => row('Wood at the start'), enter: () => { n0 = store.doc.settings.game.wood; }, until: () => store.doc.settings.game.wood > n0 },
      { say: 'The houses that stand at the start are things like any other: move them, add more, or ask for a layout in Chat. Then play it again.', title: 'Yours now', target: '#bPlay' }] },
    mind: { name: 'Teach a car to drive', minutes: 3, blurb: 'Race the circuit and watch the white car learn from how you drive.', for: ['circuit'],
      needs: () => has('mind') || 'This lesson needs a car with a Mind. Start from Quayside circuit first: it is in the World menu.', steps: [
      { say: 'Three cars race you here. One of them, the white one, starts knowing nothing about driving. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: () => (touch() ? 'Hold Gas and lean the stick to steer; Brake is beside it. Go through the gates in order.' : 'Drive with W A S D or the arrow keys, through the gates in order.') + ' While you drive, the white car watches what you do with the wheel.', title: 'Drive', where: 'top', until: () => (hud()?.mind?.lessons || 0) > 400 },
      { say: 'The chip at the top right is the white car. It says how much of its own driving it is trusted with. Keep going until it begins to drive.', title: 'Watch it learn', where: 'top', until: () => (hud()?.mind?.trust || 0) >= 0.25 },
      { say: 'Now it steers with what it took from you, and the game’s own pilot takes the wheel only when it loses its way. Drive well and it will too; steer away from the gates and it earns no trust. Finish the race to keep what it learned, or press Stop to move on.', title: 'It drives like you', where: 'top', target: () => (scene.game && scene.game.status === 'playing' ? $('bPlay') : null), until: () => scene.mode !== 'play' || (!!scene.game && scene.game.status !== 'playing') },
      { say: () => (scene.mode === 'play' ? 'The race is over, and the card offers to keep what the car learned. Kept, it is written into the world, and the car starts the next race knowing that much. Keep it if you like, then go back to building.' : 'Had the race run to its end, its card would have offered to keep what the car learned: kept, it is written into the world, and the car starts the next race knowing that much.'),
        title: 'Keep it', where: 'top', target: () => (scene.mode !== 'play' ? null : !$('hudKeep').hidden ? $('hudKeep') : $('hudBack')), when: () => scene.mode === 'play', until: () => scene.mode !== 'play' },
      { say: 'Tap the white car.', title: 'Its mind', where: 'top', until: () => !!sel()?.c.mind },
      { say: () => 'Mind is a behaviour like any other, with a card of its own in Inspect.' + (narrow() ? ' Open Inspect.' : ''), title: 'Its card', target: () => (panelOpen('pInspect') ? card('mind')() : panel('pInspect')()), until: () => panelOpen('pInspect') && !!card('mind')(), auto: () => !narrow() },
      { say: 'Learns says whose driving it watches: the player, the game’s own pilot, or nothing, in which case it only drives with what it has kept.', title: 'Who it learns from', target: card('mind') },
      { say: 'Any car with Drives and a Bot in race mode can be given a Mind. The network behind it is ruv-FANN’s, trained here in the page as the race goes on.', title: 'Yours now' }] },
    talk: { name: 'Someone to talk to', minutes: 3, blurb: 'Speak with the people of the hamlet, answer one of them, then write who she is.', for: ['hamlet'],
      needs: () => has('talk') || 'This lesson needs someone who talks. Start from Kawabe hamlet first: it is in the World menu.', steps: [
      { say: 'Some of the people here have something to say. Two of them stand in the street just ahead of you. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: () => (touch() ? 'Walk up to someone standing in the street and press the big button.' : 'Walk up to someone standing in the street and press Space.'), title: 'Speak to someone', where: 'top', enter: () => { talks0 = said(); }, until: () => said() > talks0 },
      { say: () => (hud()?.talk ? `That was a line somebody wrote. ${hud().talk.name} also has a persona, and Claude is here, so you can answer: ${touch() ? 'tap the field' : 'press Space again'}, say something, and send it.` : 'That was a line somebody wrote for them. Where Claude can be asked (inside Claude, or on a server of your own) a field appears under the goal, and you can answer and be answered in that person’s own words. On this page they say their line and no more.'),
        title: 'Answer', where: 'top', target: () => (hud()?.talk ? $('hudTalkIn') : null), when: () => !!hud()?.talk, until: () => !!scene.game && scene.game.events.some((e) => e.type === 'answer' && e.text) },
      { say: 'Press Stop to go back to building.', title: 'Back to building', target: '#bPlay', until: () => scene.mode !== 'play' },
      { say: 'Tap one of the people who spoke: the weaver in yellow, or the storekeeper across the street.', title: 'Choose someone', where: 'top', until: () => !!sel()?.c.talk, enter: () => { told0 = null; } },
      { say: () => 'Talks is a behaviour like any other, with a card of its own in Inspect.' + (narrow() ? ' Open Inspect.' : ''), title: 'Their card', target: () => (panelOpen('pInspect') ? card('talk')() : panel('pInspect')()), until: () => panelOpen('pInspect') && !!card('talk')(), auto: () => !narrow() },
      { say: 'Says is the line they always give. Persona is who they are: what they know, how they speak. Change either one. Write about the world, never about how it is made.', title: 'Make them yours', target: card('talk', 2), enter: () => { const e = sel(); told0 = e && e.c.talk ? e.c.talk.says + '\u0000' + (e.c.talk.persona || '') : null; }, until: () => { const e = sel(); return !!e && !!e.c.talk && told0 != null && e.c.talk.says + '\u0000' + (e.c.talk.persona || '') !== told0; } },
      { say: 'Anyone can be given Talks: add a person from Add, then the behaviour from their card. Ask Chat for it too: “a smith who knows where the key is”.', title: 'Yours now' }] },
    lock: { name: 'A key and a door', minutes: 3, blurb: 'Open a door with a plate, win a key from a knot of thorn, unlock a gate. Then see how one thing sets off another.', for: ['lock'],
      needs: () => store.list().some((e) => e.c && e.c.trigger && e.c.trigger.needs) || 'This lesson needs a gate that wants a key. Start from Lock and key first: it is in the World menu.', steps: [
      { say: 'A door with no handle, and a gate with a lock. Something else has to open each of them. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: 'Walk to the round stone plate, on the left by the brazier, and step on it.', title: 'The plate', where: 'top', until: () => did('go') },
      { say: () => `The plate set the door going. Go in and break the knot of thorn: ${touch() ? 'the big button' : 'Space'} swings the staff.`, title: 'The knot', where: 'top', until: () => did('bring') },
      { say: 'Breaking it brought the key it had swallowed. Take the key, and walk up to the gate.', title: 'The key', where: 'top', until: () => did('used') },
      { say: 'The gate took the key, and is gone. Press Stop to see how it is all made.', title: 'Back to building', target: back, until: () => scene.mode !== 'play' },
      { say: 'Tap the stone plate, outside the door.', title: 'Choose the plate', where: 'top', until: () => { const t = sel()?.c.trigger; return !!t && !t.needs && ['takes away', 'brings', 'sets going'].includes(t.action); } },
      { say: () => 'Its Trigger does one thing to whatever is named in Thing: it sets the Door going.' + (narrow() ? ' Open Inspect.' : ''), title: 'Its card', target: () => (panelOpen('pInspect') ? card('trigger', 7)() : panel('pInspect')()), until: () => panelOpen('pInspect') && !!card('trigger')(), auto: () => !narrow() },
      { say: 'Three things can be done to a thing by its name: take it away, bring it, set it going. Change Action to “takes away”, and the plate will make the door vanish instead of slide.', title: 'Change what it does', target: card('trigger', 3), until: () => sel()?.c.trigger?.action === 'takes away' },
      { say: 'The key was hidden, and a hidden thing is in no game until something brings it: here, the knot’s defeat. A Pickup, a defeat and someone who Talks can set things off too. Ask Chat for it too: “a lever that brings a bridge”.', title: 'Yours now' }] },
    waves: { name: 'Waves on a clock', minutes: 3, blurb: 'Hold a shrine court when the bell tolls and the first wave comes. Then change the clock that brings them.', for: ['night'],
      needs: () => store.list().some((e) => e.c && e.c.timer) || 'This lesson needs a timer. Start from The long night first: it is in the World menu.', steps: [
      { say: 'Something is coming for the shrine, and the top of the screen says when. Press Play.', title: 'Play it', target: '#bPlay', until: () => scene.mode === 'play', enter: shut },
      { say: '“Next wave” is counting down. When it runs out the bell tolls, and they come from behind the shrine.', title: 'The bell', where: 'top', until: () => did('timer') },
      { say: () => `Three still ones, coming for you. ${touch() ? 'The big button' : 'Space'} swings the staff: bring one down.`, title: 'The first wave', where: 'top', until: () => did('count') },
      { say: '“Fallen” went up by one: each that falls is counted, and at six the tally brings something. Press Stop to see how it is made.', title: 'Back to building', target: back, until: () => scene.mode !== 'play' },
      { say: 'Tap the bell house, to the left of the shrine.', title: 'Choose the bell', where: 'top', until: () => !!sel()?.c.timer },
      { say: () => 'Its Timer does one thing after a while. This one brings “Wave {n}”: Wave 1 the first time it tolls, Wave 2 the second.' + (narrow() ? ' Open Inspect.' : ''), title: 'Its card', target: () => (panelOpen('pInspect') ? card('timer', 4)() : panel('pInspect')()), until: () => panelOpen('pInspect') && !!card('timer')(), auto: () => !narrow() },
      { say: 'Every is how long between one wave and the next. Make it 12 or less, and they come twice as fast.', title: 'Change the clock', target: card('timer', 1), until: () => { const k = sel()?.c.timer; return !!k && k.every > 0 && k.every <= 12; } },
      { say: 'The waves are there all along, hidden: their eyes are off in the Scene list. The other rule is a Counter: it counts each time something sets it going, like the lantern that counts the fallen. Ask Chat for one too: “when five have fallen, open a gate”.', title: 'Yours now' }] },
    // ---- and out of the studio: what Publish does, gone through once with whatever game is here
    out: { name: 'A game goes out', minutes: 3, blurb: 'Send a finished game out of the studio: tried to its end, counted, and made into something to hand on.',
      needs: () => (store.doc.settings.game.goal && store.doc.settings.game.goal !== 'none') || 'This lesson needs a game that can be won. Start from a finished game in the World menu first, or make one in “Your first game”.', steps: [
      { say: () => (narrow() ? 'A game leaves the studio through Publish. Open Find, at the end of the bottom row, and choose Publish.' : 'A game leaves the studio through Publish, in the bar at the top: the ring is on it. Press it.'), title: 'Publish', target: () => { const t = document.querySelector('#finder:not([hidden]) .find-tile[data-tool="publish"]'); return t || ($('bPublish').offsetWidth ? $('bPublish') : $('dMore')); }, until: () => !!pub()?.on, enter: shut },
      { say: 'This is the card whoever plays will see first: the game’s name, a line about it, who made it, and the view behind it. Change what you like. Then press Next.', title: 'The first card', where: 'beside', target: '#pubNext', until: () => (pub()?.step ?? 0) >= 1 },
      { say: 'Now the test player plays your game to its end, behind this sheet, and every file it needs is counted for a phone and for a computer. It takes about as long as the game does. When it says the game can be finished, press Next.', title: 'Is it ready?', where: 'beside', target: '#pubNext', until: () => (pub()?.step ?? 0) >= 2 },
      { say: 'Three ways out. A folder for any web host, which installs and plays without a network once it has been opened. A page of its own on claude.ai. Or an app project for a phone or a computer. Choose one and press Make.', title: 'Where to?', where: 'beside', target: '#pubMake', enter: () => { made0 = pub()?.made?.took ?? null; }, until: () => { const m = pub()?.made; return !!m && m.took !== made0; } },      // (what was made on an earlier visit to the sheet is still there: only something made now counts)
      { say: 'That is the whole game by itself: a title card, settings and credits of its own, and the player’s place kept on their own device. Nothing of the studio is in it. Publish again whenever the game has changed.', title: 'Out' }] },
  };
}

export function createLearn(x) {
  const L = { open: false, lesson: null, step: 0, all: lessons(x) }; let state = { welcomed: false, done: [] }, ring = null, bubble = null, timer = 0, passed = 0, scrim = null, shown = null;
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* nothing is kept: a first visit every time */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not kept */ } };
  L.state = () => ({ ...state, done: [...state.done] }); L.firstVisit = () => !state.welcomed;

  // ---- the welcome: what would you like to make? Then, if wanted, the lesson that suits the choice
  const lessonFor = (template) => Object.keys(L.all).find((id) => (L.all[id].for || []).includes(template)) || 'tour'; L.lessonFor = lessonFor;
  L.welcome = () => {
    L.stop(); if (scrim) scrim.remove(); let pick = null;
    // (a place with goals, some of them done on this device: a star for each, said in words for whoever cannot see them)
    const starsOf = (t) => { const s = t.goals && x.stars ? x.stars(t) : null; return s && s.done > 0 ? el('i', { class: 'learn-stars', role: 'img', 'aria-label': `${s.done} of ${s.of} goals done`, text: '\u2605'.repeat(s.done) + '\u2606'.repeat(s.of - s.done) }) : null; };
    const isNew = (t) => !!t.since && t.since === x.release, cards = x.templates.map((t) => el('button', { class: 'learn-card', type: 'button', 'data-pick': t.id, 'aria-pressed': 'false', onclick: () => choose(t.id) }, t.thumb ? el('img', { src: t.thumb, alt: '' }) : null, el('b', {}, t.name, isNew(t) ? el('i', { class: 'learn-new', text: 'New' }) : null, starsOf(t)), el('span', { text: t.blurb })));
    // the kinds: all, what is new, and what each is like to play
    const sorts = [['all', 'All', () => true], ...(x.templates.some(isNew) ? [['new', 'New', isNew]] : []), ...(x.sorts || []).map(([id, label, order]) => [id, label, (t) => (t.like || []).includes(id), order])].map(([id, label, has, order]) => ({ id, label, n: x.templates.filter(has).length, has, order: order || null })).filter((q) => q.n > 0);
    const sort = (id) => { const q = sorts.find((v) => v.id === id); x.templates.forEach((t, i) => { cards[i].hidden = !q.has(t); });
      // (a kind with an order of its own: its cards stand in it, on the page and for the keyboard alike; any other puts them back as the list has them)
      { const at = (i) => { const k = q.order ? q.order.indexOf(x.templates[i].id) : -1; return k < 0 ? 1000 + i : k; }, list = cards.map((_, i) => i).sort((a, b) => at(a) - at(b)), box = cards[0]?.parentNode; if (box && list.some((i, k) => box.children[k] !== cards[i])) for (const i of list) box.append(cards[i]); } for (const b of row.children) b.setAttribute('aria-selected', String(b.dataset.sort === id)); if (pick && !q.has(x.templates.find((t) => t.id === pick))) { pick = null; go.disabled = true; for (const c of cards) c.setAttribute('aria-pressed', 'false'); } };
    const row = el('div', { class: 'tabs learn-sorts', role: 'tablist', 'aria-label': 'Kinds of world' }, ...sorts.map((q) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(q.id === 'all'), 'data-sort': q.id, text: `${q.label} ${q.n}`, onclick: () => sort(q.id) })));
    const go = el('button', { class: 'tb btn--primary', id: 'learnGo', type: 'button', disabled: '', text: 'Start with this', onclick: () => finish(true) }), own = el('button', { class: 'tb btn--quiet', id: 'learnSkip', type: 'button', text: 'Keep what is here', onclick: () => finish(false) });
    const choose = (id) => { pick = id; for (const c of cards) c.setAttribute('aria-pressed', String(c.dataset.pick === id)); go.disabled = false; };
    // (the welcome leaves the way it came, ui/motion.css; at once on a page held still, or where less motion is asked for)
    const leave = (node) => { if ('still' in document.documentElement.dataset || matchMedia('(prefers-reduced-motion: reduce)').matches) { node.remove(); return; } node.removeAttribute('id'); node.classList.add('leaving'); node.inert = true; setTimeout(() => node.remove(), 190); };
    const finish = (start) => { state.welcomed = true; keep(); leave(scrim); scrim = null; const chosen = start && pick; if (chosen) x.startFrom(chosen); offer(chosen === 'meadow' || chosen === 'slab' ? 'first' : chosen ? lessonFor(chosen) : null); };
    scrim = el('div', { class: 'scrim learn-scrim', id: 'learnWelcome' }, el('article', { class: 'dialog learn-dialog', role: 'dialog', 'aria-labelledby': 'hLearn' },
      el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hLearn', text: 'What would you like to make?' })),
      el('div', { class: 'dialog-body' }, el('p', { class: 'hint', text: 'Each of these is a world you can change: move things, swap them, set other rules, or ask Claude to. Pick one to start from.' }), ...(sorts.length > 2 ? [row] : []), el('div', { class: 'learn-cards' }, ...cards)),
      el('footer', { class: 'dialog-foot' }, own, go)));
    document.body.append(scrim); scrim.querySelector('.dialog').setAttribute('tabindex', '-1'); scrim.querySelector('.dialog').focus({ preventScroll: true });      // (the dialog itself takes the focus: no card looks chosen before one is)
  };
  // a quiet offer of a lesson: a notice that stays until it is taken or put away
  const offer = (id) => { const les = id && L.all[id]; if (les) x.toast?.(`About ${les.minutes === 1 ? 'a minute' : les.minutes + ' minutes'}. ${les.blurb}`, { id: 'lesson', as: 'learnOffer', title: les.name, icon: 'tutorial', sticky: true, action: { label: 'Start', run: () => L.start(id) } }); };
  L.offer = offer;

  // ---- a lesson in hand: a bubble with the words, and a ring round what they are about
  const targetOf = (st) => { const t = st.target; if (!t) return null; try { const n = typeof t === 'function' ? t() : document.querySelector(t); return n && n.getClientRects().length ? n : null; } catch { return null; } };
  const place = () => {
    if (!L.open) return; const st = L.lesson.steps[L.step], t = targetOf(st), W = innerWidth, H = innerHeight;
    if (t && t !== shown) { shown = t; try { t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* an old browser: it stays where it is */ } }      // what is pointed at is brought into sight once: a tab at the far end of a row, a tile below the fold
    if (t) { const r = t.getBoundingClientRect(), pad = 6; ring.hidden = false; Object.assign(ring.style, { left: Math.max(2, r.left - pad) + 'px', top: Math.max(2, r.top - pad) + 'px', width: Math.min(W - 4, r.width + pad * 2) + 'px', height: Math.min(H - 4, r.height + pad * 2) + 'px' });
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight, below = r.bottom + 12 + bh < H - 8, above = r.top - 12 - bh > 8; let top = st.where === 'top' || st.where === 'beside' ? 64 : below ? r.bottom + 12 : above ? r.top - 12 - bh : Math.max(64, H - bh - 96), left = r.left + r.width / 2 - bw / 2;
      // (beside: what is pointed at is in a sheet that should stay readable. The words go to the side of the sheet where there is room for them, and to the top where there is none, as on a phone)
      if (st.where === 'beside') { const d = t.closest('.dialog')?.getBoundingClientRect(); if (d && d.right + 12 + bw <= W - 8) { left = d.right + 12; top = Math.max(64, d.top); } else if (d && d.left - 12 - bw >= 8) { left = d.left - 12 - bw; top = Math.max(64, d.top); } }
      Object.assign(bubble.style, { left: Math.max(8, Math.min(W - bw - 8, left)) + 'px', top: Math.max(8, Math.min(H - bh - 8, top)) + 'px' }); }
    else { ring.hidden = true; const bw = bubble.offsetWidth, bh = bubble.offsetHeight; Object.assign(bubble.style, { left: Math.max(8, (W - bw) / 2) + 'px', top: (st.where === 'top' || narrow() ? 64 : Math.max(64, H * 0.16)) + 'px' }); }
  };
  const show = () => {
    const les = L.lesson, st = les.steps[L.step], last = L.step === les.steps.length - 1, words = typeof st.say === 'function' ? st.say() : st.say; passed = 0; shown = null;
    let waits = !!st.until; if (waits && st.when) { try { waits = !!st.when(); } catch { waits = false; } } L.waits = waits;
    bubble.replaceChildren(el('p', { class: 'learn-count', text: `${les.name} \u00b7 ${L.step + 1} of ${les.steps.length}` }), el('h3', { text: st.title || '' }), el('p', { class: 'learn-say', text: words }),
      el('div', { class: 'learn-row' }, L.step > 0 ? el('button', { class: 'tb btn--quiet', type: 'button', 'data-learn': 'back', text: 'Back', onclick: () => go(L.step - 1) }) : null, el('button', { class: 'tb btn--quiet', type: 'button', 'data-learn': 'end', text: last ? 'Close' : 'Leave the lesson', onclick: () => L.stop(last) }),
        last ? null : el('button', { class: 'tb' + (waits ? '' : ' btn--primary'), type: 'button', 'data-learn': 'next', text: waits ? 'Skip this step' : 'Next', onclick: () => go(L.step + 1) })));
    bubble.dataset.step = String(L.step); place();
  };
  const go = (i) => { const les = L.lesson; if (i >= les.steps.length) return L.stop(true); L.step = Math.max(0, i); try { les.steps[L.step].enter?.(); } catch { /* a step that cannot prepare still shows */ } show(); };
  const tick = () => { if (!L.open) return; const st = L.lesson.steps[L.step]; place(); if (!st.until || !L.waits) return; let ok = false; try { ok = !!st.until(); } catch { ok = false; }
    if (!ok) { passed = 0; return; } if (st.auto && st.auto() && passed === 0) { passed = 1; return; }          // (a step that is already so on a wide screen is shown for a moment, not skipped unseen)
    if (++passed >= (st.auto && st.auto() ? 9 : 2)) { bubble.classList.add('is-done'); setTimeout(() => { bubble.classList.remove('is-done'); if (L.open && L.lesson.steps[L.step] === st) go(L.step + 1); }, 420); passed = -99; } };
  L.start = (id) => {
    const les = L.all[id]; if (!les) return false; L.stop(); const why = les.needs ? les.needs() : true; if (why !== true) { x.toast?.(why, { icon: 'tutorial', ms: 5000 }); return false; }
    x.toast?.close?.('lesson'); if ($('menu') && !$('menu').hidden) $('mClose')?.click();
    ring = el('div', { class: 'learn-ring', hidden: '' }); bubble = el('aside', { class: 'learn-bubble glass', id: 'learnBubble', role: 'dialog', 'aria-live': 'polite', 'aria-label': les.name }); document.body.append(ring, bubble);
    L.open = true; L.lesson = les; L.id = id; go(0); timer = setInterval(tick, 220); addEventListener('resize', place); return true;
  };
  L.stop = (finished = false) => { if (!L.open) return; clearInterval(timer); removeEventListener('resize', place); ring?.remove(); bubble?.remove(); ring = bubble = null; L.open = false;
    if (finished && !state.done.includes(L.id)) { state.done.push(L.id); keep(); } const was = L.lesson; L.lesson = null; if (finished && was) x.toast?.(`Lesson done: ${was.name}`, { kind: 'good', icon: 'tutorial', ms: 2600 }); };
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && L.open && x.scene.mode !== 'play') L.stop(); });

  // the lessons, as a list for a menu: [{ id, name, minutes, blurb, done }]
  L.list = () => Object.entries(L.all).map(([id, l]) => ({ id, name: l.name, minutes: l.minutes, blurb: l.blurb, done: state.done.includes(id) }));
  L.forget = () => { state = { welcomed: false, done: [] }; keep(); };
  return L;
}
