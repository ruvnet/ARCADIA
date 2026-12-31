// What a screen shows of a fight played in turns (engine/play/turns.js): who goes when, what is left to spend, what can be done and
// how likely it is, and over each opponent's head the odds of hitting them. It goes with every look a game's display can have.
//
//   const T = createTurnHud(document.getElementById('hud'), { onChoose(kind), onAim(id), touch() });
//   T.update(state | null)        what G.hud().turns says
//   T.place((id) -> [x, y] | null)   every frame: where each opponent's head is on the screen
//   T.float((id) -> [x, y], id, text, kind)   a word that rises from somebody: what a hit took, or that it missed
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const points = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;

export function createTurnHud(host, o = {}) {
  const root = el('div', 'tfight'), order = el('ol', 'tfight-order'), bar = el('div', 'tfight-bar'), said = el('b', 'tfight-who'), purse = el('div', 'tfight-points'), pips = el('span', 'tfight-pips'), left = el('span', 'tfight-left'), acts = el('div', 'tfight-acts'), hint = el('p', 'tfight-hint'), tags = el('div', 'tfight-tags');
  root.hidden = tags.hidden = true; root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'A fight, in turns'); said.setAttribute('aria-live', 'polite'); purse.setAttribute('role', 'img'); purse.append(pips, left); bar.append(said, purse, acts); root.append(order, bar, hint); host.append(tags, root);
  let was = '', wasAct = '', nPips = 0; const tag = new Map();
  acts.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-kind]'); if (b) o.onChoose?.(b.dataset.kind); });
  tags.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-id]'); if (b) o.onAim?.(b.dataset.id); });
  const T = {
    el: root, get on() { return !root.hidden; },
    update(s) {
      root.hidden = tags.hidden = !s; host.classList.toggle('in-turns', !!s); if (!s) { was = wasAct = ''; tag.clear(); tags.replaceChildren(); return; }
      const key = JSON.stringify([s.round, s.who, s.order]);
      if (key !== was) { was = key; order.replaceChildren(...s.order.map((p) => { const li = el('li', `${p.mine ? 'mine' : 'foe'}${p.now ? ' now' : ''}`), i = el('i'), b = el('b'); if (p.max) b.style.width = `${Math.max(0, Math.min(100, p.hp / p.max * 100))}%`; i.append(b); li.append(el('span', '', p.name || 'Somebody'), i); if (p.now) li.setAttribute('aria-current', 'true'); li.setAttribute('aria-label', `${p.name || 'Somebody'}${p.max ? `, ${Math.ceil(Math.max(0, p.hp))} of ${p.max}` : ''}${p.now ? ', whose turn it is' : ''}`); return li; }));
        said.textContent = s.mine ? 'Your turn' : `${s.who.name || 'Somebody'}\u2019s turn`; root.classList.toggle('mine', s.mine); }
      const n = Math.min(30, s.max); if (n !== nPips) { nPips = n; pips.replaceChildren(...Array.from({ length: n }, () => el('i', '', ''))); }
      const have = Math.floor(s.points + 1e-6), cost = s.mine && s.ready ? (s.plan ? s.plan.cost : (s.acts.find((a) => a.on && a.can) || {}).cost || 0) : 0;
      [...pips.children].forEach((p, i) => { p.className = i < have - cost ? 'on' : i < have ? 'spent' : ''; }); left.textContent = s.plan ? `${have} \u2212 ${cost}` : String(have); purse.setAttribute('aria-label', `${points(have)} left${cost ? `, this takes ${cost}` : ''}`);
      const ak = JSON.stringify([s.acts, s.ready, !!s.plan]);
      if (ak !== wasAct) { wasAct = ak; acts.replaceChildren(...s.acts.map((a) => { const b = el('button', `tfight-act${a.on ? ' on' : ''}`); b.type = 'button'; b.dataset.kind = a.kind; b.disabled = !a.can; b.setAttribute('aria-pressed', String(!!a.on)); b.append(el('b', '', a.label), el('span', 'tfight-odds', a.can ? `${a.chance}%` : a.why), el('small', '', a.can ? points(a.cost) : '')); b.title = a.can ? `${a.label}: ${a.chance} in a hundred, takes ${a.damage}, costs ${points(a.cost)}${a.walk > 0 ? ', the walk there with it' : ''}${a.cover > 0.2 ? '. They are behind cover' : ''}` : a.why; return b; }));
        hint.textContent = !s.mine ? '' : s.plan ? (o.touch?.() ? 'Tap again to walk there' : 'Click to walk there') : !s.ready ? '' : s.aim ? `${o.touch?.() ? 'Tap' : 'Click'} the ground to walk, somebody to aim at them` : ''; hint.hidden = !hint.textContent; }
      const seen = new Set(); for (const q of s.odds) { seen.add(q.id); let t = tag.get(q.id); if (!t) { t = el('button', 'tfight-tag'); t.type = 'button'; t.tabIndex = -1; t.dataset.id = q.id; t.append(el('b'), el('small')); tags.append(t); tag.set(q.id, t); } t.classList.toggle('on', q.on); t.classList.toggle('no', !q.chance); t.firstChild.textContent = q.chance ? `${q.chance}%` : '\u2013'; t.lastChild.textContent = q.chance && q.cover > 0.2 ? (q.cover > 0.55 ? 'good cover' : 'some cover') : ''; }
      for (const [id, t] of tag) if (!seen.has(id)) { t.remove(); tag.delete(id); }
    },
    // (kept on the screen, and clear of what stands along its top: somebody just out of view is still pointed at)
    place(at, top = 0) { if (tags.hidden) return; const w = host.clientWidth, h = host.clientHeight; for (const [id, t] of tag) { const p = at(id); t.hidden = !p; if (!p) continue; const x = Math.max(34, Math.min(w - 34, p[0])), y = Math.max(top + 46, Math.min(h - 8, p[1])); t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; } },
    float(at, id, text, kind) { const p = at(id); if (!p) return; const f = el('span', `tfight-float ${kind || ''}`, text); f.style.left = `${p[0].toFixed(1)}px`; f.style.top = `${p[1].toFixed(1)}px`; host.append(f); setTimeout(() => f.remove(), 1400); },
  };
  return T;
}
