// A quiet HUD, for a world that asks for one (settings: game.hud = 'thin'). Hairlines drawn as SVG in the page, over the picture,
// at 70 to 90 per cent: nothing here is drawn by the renderer, so it costs the frame nothing and stays sharp at any resolution.
// The marks are Arcadia's own: a paper lantern for whoever walks, diamonds for what strength they have left, a line for the way
// still to go with the distance beside it, and what they carry.
//
//   const hud = createThinHud(document.getElementById('hud'));
//   hud.update({ hp, maxHp, way (metres to go, or null), told (what the player was last told to do), carry: 'bedroll' });   hud.show(true | false);
const NS = 'http://www.w3.org/2000/svg';
const svg = (w, h, inner, cls = '') => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('width', w); s.setAttribute('height', h); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); s.innerHTML = inner; return s; };

const LANTERN = '<path d="M22 2.5V7"/><path d="M15.5 7.5h13"/><path d="M14.5 9.5C6.5 15 6.5 30 14.5 35.5h15C37.500 30 37.5 15 29.5 9.5z"/><path d="M9.300 16.500h25.400M8.200 22.500h27.600M9.300 28.500h25.400" class="faint"/><path d="M15.500 37.500h13"/><path d="M22 38v4.500M20 42.500h4"/><path d="M22 18.500c3 3.800 2.200 8-0 8s-3-4.200 0-8z" class="flame"/>';
const CARRY = {
  bedroll: '<circle cx="11" cy="14" r="7.5"/><path d="M11 14m-3.600 0a3.600 3.600 0 1 0 7.200 0a2 2 0 1 0-4 0" class="faint"/><path d="M11 6.500h34a7.500 7.500 0 0 1 0 15H11"/><path d="M25 6.500v15M37 6.500v15" class="faint"/>',
  staff: '<path d="M4 24L50 5"/><path d="M44 3.500l7 1-3 6.500" class="faint"/>',
};

export function createThinHud(host) {
  const el = document.createElement('div'); el.className = 'thud'; el.hidden = true;
  const vital = document.createElement('div'); vital.className = 'thud-vital'; vital.append(svg(44, 45, LANTERN, 'thud-mark'));
  const col = document.createElement('div'); col.className = 'thud-col'; const pips = document.createElement('div'); pips.className = 'thud-pips';
  const way = document.createElement('div'); way.className = 'thud-way'; const line = svg(160, 12, '<path d="M1 6h158" class="faint"/><path d="M1 6h0" class="gone"/><path d="M0 0" class="here"/><circle cx="156" cy="6" r="2.600"/>'); const dist = document.createElement('span');
  way.append(line, dist); col.append(pips, way); vital.append(col);
  const carry = document.createElement('div'); carry.className = 'thud-carry';
  const told = document.createElement('p'); told.className = 'thud-told';
  el.append(vital, carry, told); host.append(el);
  let nPips = -1, start = null, carried = null;
  return {
    el, parts: { strength: vital, told, pockets: carry },
    show(on) { el.hidden = !on; if (!on) start = null; },
    update(s = {}) {
      // strength: a diamond for each point, the lost ones left as outlines
      const max = s.maxHp || 0; if (max !== nPips) { nPips = max; pips.replaceChildren(...Array.from({ length: Math.min(max, 12) }, () => svg(11, 11, '<path d="M5.500 1l4.500 4.500-4.500 4.500L1 5.500z"/>'))); }
      [...pips.children].forEach((p, i) => p.classList.toggle('on', i < (s.hp ?? 0))); pips.hidden = !max;
      pips.setAttribute('role', 'img'); pips.setAttribute('aria-label', max ? `Strength ${s.hp} of ${max}` : '');
      // the way: how much of it is behind, from where the walker stood when the step began
      const has = s.way != null && isFinite(s.way); way.hidden = !has;
      if (has) { if (start == null || s.way > start) start = Math.max(s.way, 0.5); const k = Math.max(0, Math.min(1, 1 - s.way / start)), x = 1 + 152 * k; line.querySelector('.gone').setAttribute('d', `M1 6h${(x - 1).toFixed(1)}`); line.querySelector('.here').setAttribute('d', `M${x.toFixed(1)} 2.500l3.500 3.500-3.500 3.500-3.500-3.500z`); dist.textContent = `${Math.max(0, Math.round(s.way))} m`; }
      else start = null;
      if ((s.carry || null) !== carried) { carried = s.carry || null; carry.replaceChildren(); if (carried && CARRY[carried]) carry.append(svg(56, 28, CARRY[carried])); carry.hidden = !carried; }
      told.textContent = s.told || ''; told.hidden = !s.told;
    },
  };
}
