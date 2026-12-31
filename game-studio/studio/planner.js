// May Claude plan the days of the people who live in a world (engine/play/lives.js)? The game makes their plans by rules, and makes them well. Where Claude can be asked, whoever plays is told
// once, on a card before play begins, what Claude would do and that it uses their own Claude usage. Only a yes is a yes. What they said is kept on this device for this world, and the menu
// brings the card back.
//
//   const planner = createPlanner({ el, store, chat })
//   planner.before(go) -> true when the card is shown first (go() is called once they have chosen); false when there is nothing to ask, and play may begin
//   planner.may()      planner.plan({ messages, signal }) -> the answer as text, or null      planner.show(then)      planner.here()      planner.saying()
// How often it is asked is not decided here: the game asks at most once a day of its own, and never while nobody plays.
const KEY = 'arcadia.plans', REST = 120000, AFTER = { yes: 'Claude plans their days', no: 'The game plans their days' };

export function createPlanner({ el, store, chat }) {
  let said = {}, then = null, last = -1e12; try { said = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { said = {}; }
  const P = { asked: 0 }, who = () => store.list().filter((e) => e.c?.lives && !e.hidden).length, name = () => (store.doc.settings.game?.title || store.doc.meta?.name || 'a world').trim().toLowerCase().slice(0, 60);
  P.here = () => chat.ready === true && who() > 0; P.said = () => said[name()] || null; P.may = () => P.here() && P.said() === 'yes'; P.saying = () => AFTER[P.said()] || AFTER.no;
  P.plan = async (req) => { const now = Date.now(); if (!P.may() || now - last < REST) return null; last = now; P.asked++; return chat.plan(req); };      // (what goes wrong is the rules' to make good: lives.js; and a game that is begun again and again does not ask again and again)
  const keep = (v) => { said[name()] = v; try { localStorage.setItem(KEY, JSON.stringify(said)); } catch { /* it holds for this visit */ } };

  // how long a day of this world is, as far as the document tells: its clock, or the quickest one that something in it sets
  const minutes = () => { let k = store.doc.settings.world?.clock || 0; for (const e of store.list()) { const m = /(?:^|\n)\s*(?:settings\.)?world\.clock[\s=:]+(\d+)/.exec(e.c?.alter?.changes || ''); if (m) k = Math.max(k, +m[1]); } return k > 0 ? Math.round(1440 / k) : 0; };
  const about = el('p', {}), often = el('p', {}), yes = el('button', { class: 'tb', type: 'button', id: 'plansYes', text: 'Let Claude plan', onclick: () => choose('yes') }), no = el('button', { class: 'tb btn--primary', type: 'button', id: 'plansNo', text: 'Let the game do it', onclick: () => choose('no') });
  const scrim = el('div', { class: 'scrim', id: 'plans', hidden: true }, el('article', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hPlans' }, el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hPlans', text: 'Who plans their days?' })),
    el('div', { class: 'dialog-body' }, about, often, el('p', { text: 'It uses your own Claude usage. What is sent is the village as the game knows it: names, trades, places, and what has happened there. Nothing about you.' }), el('p', { class: 'hint', text: 'The menu brings this card back whenever you want to change your mind.' })), el('footer', { class: 'dialog-foot' }, yes, no)));
  const close = () => { scrim.hidden = true; const f = then; then = null; f?.(); }, choose = (v) => { keep(v); close(); };
  scrim.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); close(); } });      // (put away without an answer it is not a yes: the game plans, and asks another time)
  P.show = (go = null) => {
    if (!scrim.isConnected) document.body.append(scrim); then = go; const n = who(), m = minutes(); about.textContent = `${n} ${n === 1 ? 'person lives' : 'people live'} here, and every morning each of them makes a plan: where to go, what for, and whom to meet. The game does that by itself, and that is all you need.`;
    often.textContent = `If you like, Claude can do it instead: one request for all of them, once a day of the game${m ? `, which is about every ${m} minutes of play` : ''}, and none while nobody plays.`; yes.setAttribute('aria-pressed', String(P.said() === 'yes')); no.setAttribute('aria-pressed', String(P.said() === 'no')); scrim.hidden = false; no.focus({ preventScroll: true });
  };
  P.open = () => !scrim.hidden; P.before = (go) => { if (!P.here() || P.said() || P.open()) return P.open(); P.show(go); return true; };
  return P;
}
