// The designer's rows for a lifelike body (engine/figure/lifelike.js): the builder of the Kawabe page, laid out as it is there.
// Its tabs are the designer's sections (Body, Face, Hair, Clothes); its sliders and its lists of skins, eyes, hair and dyes are the
// kit's own (engine/character/look.js hands them on). Nothing here draws: every row calls set({ path: value }, label, merge, done),
// and the designer makes one command of it, as for any other field.
//
//   lifeRows({ el, field, look, part, set, name, again })   -> the inspector's rows for one section of a lifelike character (again: draw them anew, after everything was set back)
//   lifeBrief[part](look)                             -> a few words for the list of sections
//   lifeTiles(look, part)                             -> what the shelf offers: [{ key, value, label, ink }]
//   moveAsk(id, t)                                    -> what a body on the bench is asked for t seconds after a movement was chosen (engine/figure/kawabe/puppet.js)
// Two sections are not of the kit but of its page: Armour (the page's own suits, cut to this body) and Moves (its movements, to look at; choosing one changes nothing of the character).
import { FIT, hasFace } from '../engine/figure/mane.js';
import { SLIDERS, LOOK, TONES, EYES, STYLES, TOPS, BOTTOMS, tallOf, ARMOUR, MAKES, LACES, suitOf, armourSays } from '../engine/character/look.js';

export const TAB = { body: 'body', face: 'face', hair: 'hair', outfit: 'clothes', extras: 'armour', moves: 'moves' };      // a section of the designer -> a tab of the kit
export const CSS = `
#insp .f--sw { align-items: start; }
#insp .swatches { display: flex; flex-wrap: wrap; gap: 6px; padding-block: 2px; }
#insp .sw { inline-size: 26px; block-size: 26px; min-block-size: 0; padding: 0; border-radius: 50%; border: 1px solid var(--line-2); cursor: pointer; box-shadow: inset 0 0 0 2px var(--panel, transparent); }
#insp .sw[aria-checked="true"] { outline: 2px solid var(--accent); outline-offset: 2px; }
#insp .sw:focus-visible { outline: 2px solid var(--focus, var(--accent)); outline-offset: 2px; }
@media (pointer: coarse) { #insp .sw { inline-size: 34px; block-size: 34px; } #insp .swatches { gap: 8px; } }
#insp .life-note { margin: 0; }
#insp .life-moves { display: flex; flex-wrap: wrap; gap: 6px; }
#insp .life-moves .tb[aria-pressed="true"] { outline: 2px solid var(--accent); outline-offset: -2px; }
`;
const nameOf = (key, look) => LOOK.find((l) => l[0] === key)?.[3][look[key]] || '';
export const lifeBrief = {
  body: (L) => `lifelike, ${tallOf(L).toFixed(2)} m`, face: (L) => `${nameOf('eye', L).toLowerCase()} eyes`, hair: (L) => `${L.mane ? 'from a model' : (STYLES[L.hair]?.[0] || '').toLowerCase()}, ${nameOf('hairCol', L).toLowerCase()}`,
  outfit: (L) => `${(TOPS[L.top]?.[0] || '').toLowerCase()}, ${(BOTTOMS[L.bottom]?.[0] || '').toLowerCase()}`, extras: (L) => (L.armour ? armourSays(L.armour) : 'none'), moves: () => 'see them move' };
// The movements, under the names they are shown by. The first eight, and how fast each goes, are the Kawabe page's own Moves tab (js/wardrobe.js); the rest are what its puppet can do besides.
// act: what it is asked for; amp: how fast somebody goes on the spot; dur: how long it takes, in seconds, after which they stand a moment and do it again (none: it goes on by itself)
export const MOVES = [
  ['Usual', [['idle', 'Stand', {}], ['walk', 'Walk', { amp: 0.42 }], ['run', 'Run', { amp: 1 }], ['swing1', 'Strike', { act: 'swing1', dur: 0.75 }], ['brace', 'Guard', { act: 'brace' }], ['roll', 'Roll', { act: 'roll', dur: 0.8 }], ['bell', 'Ring', { act: 'bell', dur: 1.6 }], ['receive', 'Receive', { act: 'receive', dur: 1.6 }]]],
  ['With a weapon', [['swing2', 'Second cut', { act: 'swing2', dur: 0.75 }], ['swing3', 'Third cut', { act: 'swing3', dur: 0.95 }], ['rising', 'Rising cut', { act: 'rising', dur: 1.5 }], ['slash', 'Slash', { act: 'slash', dur: 0.9 }], ['thrust', 'Thrust', { act: 'thrust', dur: 0.8 }], ['reap1', 'Reap', { act: 'reap1', dur: 1 }], ['reap2', 'Reap back', { act: 'reap2', dur: 0.9 }], ['reap3', 'Reap low', { act: 'reap3', dur: 1.1 }], ['slam', 'Slam', { act: 'slam', dur: 1.1 }], ['spin', 'Spin', { act: 'spin', dur: 1.5 }], ['draw', 'Draw a bow', { act: 'draw', dur: 2.4 }]]],
  ['Bare hands', [['jab', 'Jab', { act: 'jab', dur: 0.5 }], ['cross', 'Cross', { act: 'cross', dur: 0.55 }], ['upper', 'Uppercut', { act: 'upper', dur: 0.9 }], ['punches', 'Punches', { act: 'punches', dur: 1.9 }], ['elbow', 'Elbow', { act: 'elbow', dur: 1.9 }], ['knee', 'Knee', { act: 'knee', dur: 1.9 }], ['highkick', 'High kick', { act: 'highkick', dur: 2.07 }], ['spinkick', 'Spinning kick', { act: 'spinkick', dur: 1.67 }], ['sweep', 'Sweep', { act: 'sweep', dur: 1.83 }], ['form', 'A form', { act: 'form', dur: 4.37 }]]],
  ['Life', [['leap', 'Leap', { act: 'leap', dur: 0.75 }], ['talk', 'Talk', { act: 'talk' }], ['listen', 'Listen', { act: 'listen' }], ['wave', 'Wave', { act: 'wave' }], ['bow', 'Bow', { act: 'bow', dur: 4.5 }], ['cheer', 'Cheer', { act: 'cheer' }], ['sit', 'Sit', { act: 'sit' }], ['forage', 'Gather', { act: 'forage' }], ['work', 'Work', { act: 'work' }], ['hurt', 'Hurt', { act: 'hurt', dur: 1.24 }], ['down', 'Go down', { act: 'down', dur: 2.42 }]]]];
const MOVE = new Map(MOVES.flatMap(([, l]) => l.map(([id, , m]) => [id, m])));
export function moveAsk(id, t) { const m = MOVE.get(id) || {}, ask = { amp: m.amp || 0, act: m.act || null, u: null, props: 0, fade: 0.16 }; if (m.dur) { const at = t % (m.dur + 0.7); if (at >= m.dur) ask.act = null; else ask.u = at / m.dur; } if (id === 'bell') ask.props = 8; return ask; }      // (8: a bell in the left hand, kawabe/puppet.js BELL)
// which choice a section shows on the shelf (as big tiles): skin, eyes, hair style, the top
const SHELF = { body: 'tone', face: 'eye', hair: 'hair', outfit: 'top' };
export function lifeTiles(look, part) {
  if (part === 'extras') { const A = look.armour, hue = Object.values(A || {})[0]?.hue || 0, one = (n) => (n ? ['head', 'body', 'arms', 'legs'].every((k) => A?.[k]?.set === n) : !A); return { key: 'armour', label: 'Suits', tiles: MAKES.map((label, n) => ({ id: n, value: suitOf(n, hue), label, ink: null, pic: n ? `assets/lifelike/suits/${n}.jpg` : null, on: one(n) })) }; }
  if (part === 'moves') return null; const key = SHELF[part], l = LOOK.find((q) => q[0] === key); return l ? { key, label: l[1], tiles: l[3].map((label, value) => ({ value, label, ink: l[4]?.[value] || null, on: look[key] === value && !(key === 'hair' && look.mane) })) } : null; }

export function lifeRows({ el, field, look, part, set, name, again, move, play, mane }) {
  const tab = TAB[part], rows = []; if (!tab) return rows; let n = 0;
  const choose = (key, label, value, said) => set({ ['lifelike.' + key]: value, ...(key === 'hair' && look.mane ? { 'lifelike.mane': null } : {}) }, `${label} of ${name}: ${said}`, null, true);
  const swatches = ([key, label, , names, inks]) => { const box = el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label }); box.append(...names.map((nm, i) => { const b = el('button', { class: 'sw', type: 'button', role: 'radio', title: nm, 'aria-label': nm, 'aria-checked': look[key] === i, onclick: () => { for (const x of box.children) x.setAttribute('aria-checked', String(x === b)); choose(key, label, i, nm.toLowerCase()); } }); b.style.background = `rgb(${inks[i].join(',')})`; return b; })); return el('div', { class: 'f f--sw', data: { look: key } }, el('label', { text: label }), box); };
  const list = ([key, label, , names]) => { const id = 'll' + key + (++n), s = el('select', { id }, ...names.map((nm, i) => el('option', { value: String(i), text: nm, selected: Math.min(look[key], names.length - 1) === i }))); s.addEventListener('change', () => choose(key, label, +s.value, names[+s.value].toLowerCase())); return el('div', { class: 'f', data: { look: key } }, el('label', { for: id, text: label }), s); };
  const pick = (key) => { const l = LOOK.find((q) => q[0] === key); return l[4] ? swatches(l) : list(l); };
  const slide = ([key, label]) => { const row = field(label, { t: 'num', min: -1, max: 1, step: 0.02 }, look.s[key] || 0, (v, done) => set({ ['lifelike.s.' + key]: v }, `${label} of ${name}`, 's.' + key, done)); row.dataset.look = 's.' + key; return row; };
  const group = (legend, ...kids) => el('fieldset', {}, el('legend', { class: 'cap', text: legend }), ...kids), sliders = (from, to) => SLIDERS.filter((q) => q[2] === tab).slice(from, to).map(slide);
  const back = () => el('div', { class: 'cluster' }, el('button', { class: 'tb btn--quiet', type: 'button', text: 'Set these back', title: tab === 'face' ? 'Every slider of the face in the middle again, and the features that have no slider' : 'Every slider of the body in the middle again', data: { reset: tab }, onclick: () => { set({ 'lifelike.s': Object.fromEntries(Object.entries(look.s).filter(([k]) => SLIDERS.find((q) => q[0] === k)?.[2] !== tab)), ...(tab === 'face' ? { 'lifelike.x': {} } : {}) }, `Set the ${tab} of ${name} back`, null, true), again?.(); } }));
  if (tab === 'armour') {
    const A = look.armour || {}, put = (key, v, said) => { const next = { ...A }; if (v) next[key] = v; else delete next[key]; set({ 'lifelike.armour': Object.keys(next).length ? next : null }, `Armour of ${name}: ${said}`, null, true); again?.(); };
    for (const [key, label, most] of ARMOUR) { const id = 'la' + key, on = A[key], names = most > 1 ? MAKES : ['Not worn', 'Worn'], s = el('select', { id }, ...names.map((nm, i) => el('option', { value: String(i), text: nm, selected: (on?.set || 0) === i }))); s.addEventListener('change', () => put(key, +s.value ? { set: +s.value, hue: on?.hue ?? (Object.values(A)[0]?.hue || 0) } : null, `${label.toLowerCase()} ${names[+s.value].toLowerCase()}`));
      const lace = el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': `Lacing: ${label}` }, ...LACES.map(([nm, ink], i) => { const b = el('button', { class: 'sw', type: 'button', role: 'radio', title: nm, 'aria-label': nm, 'aria-checked': on?.hue === i, onclick: () => put(key, { set: on.set, hue: i }, `${label.toLowerCase()} laced ${nm.toLowerCase()}`) }); b.style.background = `rgb(${ink.join(',')})`; return b; }));
      rows.push(group(label, el('div', { class: 'f', data: { armour: key } }, el('label', { for: id, text: most > 1 ? 'Make' : 'At the hip' }), s), on ? el('div', { class: 'f f--sw', data: { lace: key } }, el('label', { text: 'Lacing' }), lace) : null)); }
    rows.unshift(el('p', { class: 'none life-note', text: 'Armour cut to this body, each piece by itself. A helmet hides the hair, and shin guards take the place of the wide trousers.' }));
  } else if (tab === 'moves') {
    rows.push(el('p', { class: 'none life-note', text: 'See them move. This is only to look at: in a game they walk, run, leap and strike this way by themselves.' }));
    for (const [legend, list] of MOVES) rows.push(group(legend, el('div', { class: 'life-moves' }, ...list.map(([id, label]) => el('button', { class: 'tb', type: 'button', text: label, 'aria-pressed': String(move === id), data: { play: id }, onclick: () => play(id) })))));
  } else if (tab === 'body') rows.push(group('Skin', pick('tone')), group('Size', ...sliders(0, 4)), group('Frame', ...sliders(4, 12)), group('Limbs', ...sliders(12, 16)), back());
  else if (tab === 'face') rows.push(group('Eyes and lips', pick('eye'), pick('lip')), group('The whole face', ...sliders(0, 6)), group('Jaw and cheeks', ...sliders(6, 12)), group('Nose', ...sliders(12, 17)), group('Mouth', ...sliders(17, 20)), group('Eyes and brow', ...sliders(20, 27)), group('Ears and width', ...sliders(27, 30)), back());
  else if (tab === 'hair') {
    const M = look.mane, take = (R) => { set({ 'lifelike.mane': R.mane, 'lifelike.hairCol': R.hair }, `Hair of ${name}: ${R.mane.name.toLowerCase()}`, null, true); again?.(); }, ask = (text, quiet) => el('button', { class: 'tb' + (quiet ? ' btn--quiet' : ''), type: 'button', id: 'maneAsk', text, onclick: () => mane?.ask({ name, take }) });
    const own = mane ? group('From a model', M ? el('p', { class: 'none life-note', id: 'maneSays', text: `${M.name}: ${M.n} locks. It is dyed, cut and waved like any other.` }) : el('p', { class: 'none life-note', text: 'A 3D model of a head can lend its hair: strands are grown through it and worn here.' }),
      M && hasFace(M) ? (() => { const id = 'lmf' + (++n), s = el('select', { id }, el('option', { value: '1', text: 'Worn', selected: M.face !== 0 }), el('option', { value: '0', text: 'Left off', selected: M.face === 0 })); s.addEventListener('change', () => set({ 'lifelike.mane': { ...M, face: +s.value } }, `Beard and moustache of ${name}`, null, true)); return el('div', { class: 'f', data: { look: 'mane.face' } }, el('label', { for: id, text: 'Beard and moustache' }), s); })() : null,
      ...(M ? FIT.map(([k, label]) => { const r = field(label, { t: 'num', min: -1, max: 1, step: 0.02 }, M.fit?.[k] || 0, (v, done) => set({ ['lifelike.mane.fit.' + k]: v }, `${label}: hair of ${name}`, 'mane.' + k, done)); r.dataset.look = 'mane.fit.' + k; return r; }) : []),
      el('div', { class: 'cluster' }, ask(M ? 'Another model' : 'Hair from a model', !!M), M ? el('button', { class: 'tb btn--quiet', type: 'button', id: 'maneOff', text: 'Take it off', onclick: () => { set({ 'lifelike.mane': null }, `Hair of ${name}: ${STYLES[look.hair][0].toLowerCase()}`, null, true); again?.(); } }) : null,
        ...(M && mane.has(M) ? [['abc', 'Save strands for Unreal (.abc)'], ['obj', 'Save strands for Blender (.obj)']].map(([as, text]) => el('button', { class: 'tb btn--quiet', type: 'button', data: { strands: as }, text, onclick: () => mane.strands(as, M.name) })) : []))) : null;
    rows.push(group('Hair', pick('hair'), pick('hairCol'), pick('brows')), group('Cut and comb', ...SLIDERS.filter((q) => q[2] === 'hair' && !(M && q[0] === 'hpart')).map(slide)), own); if (M) { const s = rows[0].querySelector('[data-look="hair"] select'); if (s) { s.prepend(el('option', { value: '', text: 'From a model', selected: true })); s.value = ''; } }
  }
  else rows.push(group('Top', pick('top'), pick('topCol'), pick('trim'), pick('sash')), group('Legs', pick('bottom'), pick('botCol'), pick('socks')), group('Underneath', pick('under')));
  return rows;
}
export { TONES, EYES };
