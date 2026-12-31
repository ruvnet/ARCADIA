// Shapes as maths: a page of text that says, for any place in space, how far off the nearest surface is (a signed distance field: positive outside, nothing on it, negative within).
// Nothing of it is a list of triangles. From one page come the picture (march.js draws it a ray at a time), the ground one walks on and the stored mesh (mesh.js), and the splats.
//
//   ball 6 stretch 1 0.5 1 rough 0.8 3 as rock          a shape and its numbers, then what is done to it, then what it is made of
//   cut torus 3 0.7 at 0 1 0 blend 0.4                  taken away from all that stands before it in its group; `keep` keeps only what lies in both; `add` need not be written
//   group every 5 0 5 vary 0.3                          what stands between `group` and `end` is moved, turned and repeated as one
//     cylinder 0.4 4 as marble
//   end
//   look moss color #4d6b2f #2c4220 rough 0.95 size 0.4 over rock 0.7      a material: two colours, and where it lies over another by itself (there: on what faces up)
//
//   parseField(text) -> { root, looks: [..], problems: ['line 3: ...'], endless }      writeField(F) -> text      SHAPES, WORDS, LOOKS: what may be written
const RAD = Math.PI / 180;
// every shape: its numbers in order [name, what it is by itself, least, most], and what it is
export const SHAPES = {
  ball: { takes: [['radius', 1, 0.01, 2000]], about: 'a ball' },
  box: { takes: [['wide', 1, 0.01, 4000], ['high', 1, 0.01, 4000], ['deep', 1, 0.01, 4000]], about: 'a box, by its whole width, height and depth' },
  torus: { takes: [['radius', 1, 0.01, 1000], ['thick', 0.25, 0.005, 500]], about: 'a ring lying flat: how far its middle is from the centre, and half its thickness' },
  cylinder: { takes: [['radius', 0.5, 0.005, 1000], ['high', 1, 0.01, 4000]], about: 'a cylinder standing up' },
  capsule: { takes: [['radius', 0.4, 0.005, 1000], ['high', 1.6, 0.01, 4000]], about: 'a cylinder with round ends, by its whole height' },
  cone: { takes: [['radius', 0.6, 0, 1000], ['high', 1.2, 0.01, 4000], ['top', 0, 0, 1000]], about: 'a cone, by the radius of its foot, its height and the radius of its top' },
  egg: { takes: [['wide', 1, 0.02, 2000], ['high', 0.7, 0.02, 2000], ['deep', 1, 0.02, 2000]], about: 'a ball pulled out of round, by its three half widths' },
  prism: { takes: [['sides', 6, 3, 24], ['radius', 0.6, 0.01, 1000], ['high', 1, 0.01, 4000]], about: 'an upright prism with as many sides as are given' },
  octa: { takes: [['radius', 1, 0.01, 1000]], about: 'an eight-sided crystal' },
  link: { takes: [['long', 0.6, 0, 1000], ['radius', 0.4, 0.01, 1000], ['thick', 0.12, 0.005, 500]], about: 'a link of a chain' },
  arch: { takes: [['wide', 3, 0.1, 400], ['high', 3, 0.1, 400], ['deep', 0.6, 0.02, 400], ['thick', 0.4, 0.02, 100]], about: 'an arch: two legs and half a ring over them' },
  ground: { takes: [], about: 'all that lies under a level floor, without end' },
  hills: { takes: [['high', 6, 0, 400], ['size', 40, 1, 2000]], about: 'land without end that rises and falls: how high, and how far from hill to hill' },
};
// what may follow a shape or a group: how many numbers each takes, and what they are where they are left out
export const WORDS = {
  at: { n: 3, d: [0, 0, 0], about: 'at x y z: where it is' }, turn: { n: 3, least: 1, d: [0, 0, 0], about: 'turn x y z, in degrees (one number alone: about the upright)' },
  scale: { n: 1, d: [1], about: 'scale k: larger or smaller, every way alike' }, stretch: { n: 3, d: [1, 1, 1], about: 'stretch x y z: pulled out of proportion (its distances are then less exact, and it is stepped towards with more care)' },
  round: { n: 1, d: [0.05], about: 'round r: its edges rounded' }, shell: { n: 1, d: [0.05], about: 'shell t: hollow, with walls that thick' }, blend: { n: 1, d: [0.3], about: 'blend k: melted into what is there before it, over k metres' },
  rough: { n: 2, least: 1, d: [0.1, 1], about: 'rough a s: its surface pushed in and out by noise, a metres deep, s metres from bump to bump' }, twist: { n: 1, d: [30], about: 'twist t: turned t degrees for every metre upwards' }, taper: { n: 1, d: [0.1], about: 'taper t: narrower by that share for every metre upwards' },
  every: { n: 3, d: [4, 0, 4], about: 'every x y z: repeated without end that far apart (0: not along that way)' }, times: { n: 3, d: [3, 1, 3], about: 'times x y z: that many, and no more' }, vary: { n: 1, d: [0.3], about: 'vary v: every copy a little different in size, turn and place (0 to 1)' },
  ring: { n: 2, least: 1, d: [6, 3], about: 'ring n r: n of them in a circle of that radius' }, mirror: { word: true, about: 'mirror x, xz ...: the same on the other side of the middle of its group' }, as: { word: true, about: 'as grass: what it is made of' },
};
const OPS = ['add', 'cut', 'keep'];
// what things are made of, before a page says otherwise: colours light and dark, rough, metal, glow, how large the pattern in it is, and what kind of pattern
export const LOOKS = {
  rock: { a: '#8b857a', b: '#4e4a45', rough: 0.95, size: 1.4, kind: 'grain' }, grass: { a: '#6f8f3a', b: '#35521f', rough: 1, size: 0.5, kind: 'grain' }, earth: { a: '#7a5a3c', b: '#4a3524', rough: 1, size: 0.7, kind: 'grain' }, sand: { a: '#d9c193', b: '#b99b68', rough: 1, size: 0.6, kind: 'waves' },
  snow: { a: '#f4f7fb', b: '#d3deea', rough: 0.85, size: 1.2, kind: 'grain' }, marble: { a: '#ece8e0', b: '#8d8a88', rough: 0.22, size: 1.6, kind: 'veins' }, wood: { a: '#a8743f', b: '#6b4423', rough: 0.7, size: 0.5, kind: 'rings' }, brick: { a: '#a4553a', b: '#6f3a29', rough: 0.92, size: 0.5, kind: 'bricks' },
  tiles: { a: '#4aa3a0', b: '#27706f', rough: 0.18, size: 0.3, kind: 'tiles' }, concrete: { a: '#a9a8a3', b: '#85847f', rough: 0.9, size: 1.1, kind: 'grain' }, gold: { a: '#f2c14e', b: '#b9812a', rough: 0.25, metal: 1, size: 1, kind: 'plain' }, steel: { a: '#c3c8ce', b: '#8b9198', rough: 0.32, metal: 1, size: 0.6, kind: 'grain' },
  clay: { a: '#c9b8a4', b: '#a8937d', rough: 0.8, size: 1, kind: 'plain' }, lamp: { a: '#ffd58a', b: '#ffb347', rough: 0.4, glow: 3, size: 1, kind: 'plain' }, water: { a: '#2f7f88', b: '#17505c', rough: 0.06, size: 1.4, kind: 'waves' }, leaf: { a: '#5f8a34', b: '#2f4f1c', rough: 0.8, size: 0.35, kind: 'grain' },
};
Object.setPrototypeOf(LOOKS, null);      // (a look called "constructor" is nobody's)
export const PATTERNS = ['plain', 'grain', 'veins', 'rings', 'waves', 'bricks', 'tiles'];
const hex = (s) => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(s || ''); if (!m) return null; let h = m[1]; if (h.length === 3) h = [...h].map((c) => c + c).join(''); return '#' + h.toLowerCase(); };
const MOST = { shapes: 64, depth: 6, looks: 16, chars: 12000 };

export function parseField(text) {
  const problems = [], own = new Map(), root = { kind: 'group', op: 'add', kids: [], m: {} }, stack = [root], used = []; let shapes = 0; const lines = String(text || '').slice(0, MOST.chars).split(/\r?\n/), bad = (n, s) => { if (problems.length < 20) problems.push(`line ${n}: ${s}`); };
  if (String(text || '').length > MOST.chars) problems.push(`only the first ${MOST.chars} characters are read`);
  lines.forEach((raw, i) => {
    const n = i + 1, line = raw.replace(/(^|\s)(\/\/|# ).*$/, '').replace(/^#.*$/, '').trim(); if (!line) return; const w = line.replace(/,/g, ' ').split(/\s+/); let at = 0; const first = w[0].toLowerCase();
    if (first === 'end') { if (stack.length > 1) stack.pop(); else bad(n, '`end` without a `group` before it'); return; }
    if (first === 'look') return look(w.slice(1), n);
    let op = 'add'; if (OPS.includes(first)) { op = first; at = 1; } const name = (w[at] || '').toLowerCase(); if (name !== 'group' && !Object.hasOwn(SHAPES, name)) return bad(n, `there is no shape "${w[at] || ''}": there are ${Object.keys(SHAPES).join(', ')}, and group`); at++;
    const e = { kind: name, op, m: {}, line: n }; if (name === 'group') e.kids = []; else { e.v = SHAPES[name].takes.map(([what, d, lo, hi]) => { const q = Number(w[at]); if (w[at] === undefined || !Number.isFinite(q)) return d; at++; if (q < lo || q > hi) bad(n, `${name}: ${what} goes from ${lo} to ${hi}`); return Math.min(hi, Math.max(lo, q)); }); if (++shapes > MOST.shapes) { if (shapes === MOST.shapes + 1) bad(n, `more than ${MOST.shapes} shapes: the rest are left out`); return; } }
    while (at < w.length) {
      const k = w[at].toLowerCase(), W = Object.hasOwn(WORDS, k) ? WORDS[k] : null; at++; if (!W) { bad(n, `"${w[at - 1]}" is not known after a shape: ${Object.keys(WORDS).join(', ')}`); while (at < w.length && !Object.hasOwn(WORDS, w[at].toLowerCase())) at++; continue; }
      if (W.word) { const v = (w[at] || '').toLowerCase(); at++; if (k === 'as') { if (!v) bad(n, '`as` needs the name of a material'); else e.m.as = v; } else if (/^[xyz]{1,3}$/.test(v)) e.m.mirror = v; else bad(n, '`mirror` needs x, y, z or some of them together'); continue; }
      const v = []; while (v.length < W.n && at < w.length && Number.isFinite(Number(w[at]))) v.push(Number(w[at++])); if (v.length < (W.least ?? W.n)) { bad(n, `${W.about.split(':')[0]}: it needs ${W.n} number${W.n > 1 ? 's' : ''}`); continue; }
      e.m[k] = k === 'turn' && v.length === 1 ? [0, v[0], 0] : [...v, ...W.d.slice(v.length)];
    }
    const m = e.m, lim = (k, lo, hi) => { if (m[k]) m[k] = m[k].map((q) => Math.min(hi, Math.max(lo, q))); }; lim('at', -4000, 4000); lim('scale', 0.01, 100); lim('stretch', 0.05, 20); lim('round', 0, 100); lim('shell', 0.002, 100); lim('blend', 0, 200); lim('vary', 0, 1); lim('every', 0, 4000); lim('twist', -360, 360); lim('taper', -0.4, 0.4); if (m.times) m.times = m.times.map((q) => Math.min(999, Math.max(1, Math.round(q)))); if (m.ring) m.ring = [Math.min(200, Math.max(2, Math.round(m.ring[0]))), Math.max(0.01, m.ring[1])]; if (m.rough) m.rough = [Math.min(200, Math.max(0, m.rough[0])), Math.min(1000, Math.max(0.02, m.rough[1]))]; if (m.times && !m.every) { bad(n, '`times` says how many of an `every`, and there is none'); delete m.times; }
    if (name === 'group' && stack.length > MOST.depth) { bad(n, `groups stand in one another more than ${MOST.depth} deep`); return; } stack.at(-1).kids.push(e); if (name === 'group') stack.push(e);
  });
  function look(w, n) {
    const id = (w[0] || '').toLowerCase(); if (!/^[a-z][a-z0-9_-]{0,23}$/.test(id)) return bad(n, 'a look needs a name, as in: look moss color #4d6b2f #2c4220'); if (own.size >= MOST.looks) return bad(n, `more than ${MOST.looks} looks`); const L = { ...(LOOKS[id] || LOOKS.clay), id, own: true }; let at = 1;
    while (at < w.length) { const k = w[at++].toLowerCase(), num = () => (Number.isFinite(Number(w[at])) && w[at] !== undefined ? Number(w[at++]) : null); if (k === 'color' || k === 'colour') { const a = hex(w[at]); if (!a) { bad(n, `"${w[at] || ''}" is not a colour: it is written #7a5a3c`); at++; continue; } at++; L.a = a; const b = hex(w[at]); if (b) { at++; L.b = b; } else L.b = a; } else if (k === 'rough' || k === 'metal' || k === 'glow' || k === 'size') { const v = num(); if (v === null) bad(n, `${k} needs a number`); else L[k] = Math.min({ rough: 1, metal: 1, glow: 20, size: 100 }[k], Math.max(k === 'size' ? 0.02 : 0, v)); } else if (k === 'over') { const t = (w[at++] || '').toLowerCase(), v = num(); L.over = [t, Math.min(1, Math.max(0, v ?? 0.6))]; } else if (PATTERNS.includes(k)) L.kind = k; else if (k === 'like') { const f = LOOKS[(w[at++] || '').toLowerCase()]; if (f) Object.assign(L, f); else bad(n, `like: there is no "${w[at - 1]}"`); } else bad(n, `"${k}" is not known of a look: color, rough, metal, glow, size, over, like, or a pattern (${PATTERNS.join(', ')})`); } own.set(id, L);
  }
  if (stack.length > 1) problems.push(`${stack.length - 1} group${stack.length > 2 ? 's are' : ' is'} not closed with \`end\``);
  const name = (id) => { let i = used.findIndex((q) => q.id === id); if (i < 0) { const L = own.get(id) || (LOOKS[id] ? { ...LOOKS[id], id } : null); if (!L) { problems.push(`there is no material "${id}": there are ${[...Object.keys(LOOKS), ...own.keys()].join(', ')}`); return name('clay'); } used.push({ metal: 0, glow: 0, ...L }); i = used.length - 1; } return i; };
  let endless = false; (function walk(e, as) { const q = e.m.as || as; if (e.kids) for (const k of e.kids) walk(k, q); else e.look = name(q); if (e.kind === 'ground' || e.kind === 'hills' || (e.m.every && !e.m.times)) endless = true; })(root, 'clay');
  // (what lies over another: it is among the looks too, by its number there)
  for (const [id, L] of own) if (L.over) { const to = used.find((q) => q.id === L.over[0]); if (to) to.top = [name(id), L.over[1]]; else if (!LOOKS[L.over[0]] && !own.has(L.over[0])) problems.push(`look ${id}: over what? There is no "${L.over[0]}"`); }
  // the thinnest there is in it: a mesh of it needs cubes about that small
  let thin = 1e9; (function walk(e, s) { const k = s * (e.m.scale?.[0] ?? 1) * (e.m.stretch ? Math.min(...e.m.stretch) : 1); if (e.m.shell) thin = Math.min(thin, e.m.shell[0] * k); if (e.kids) { for (const q of e.kids) walk(q, k); return; } if (e.op === 'cut' || !e.v?.length) return; const v = e.v, t = { ball: 2 * v[0], box: Math.min(...v), torus: 2 * v[1], cylinder: Math.min(2 * v[0], v[1]), capsule: 2 * v[0], cone: 2 * Math.max(v[0], v[2] || 0), egg: 2 * Math.min(...v), prism: Math.min(2 * v[1], v[2]), octa: v[0], link: 2 * v[2], arch: Math.min(v[2], v[3]), hills: 1e9 }[e.kind]; if (Number.isFinite(t)) thin = Math.min(thin, t * k); })(root, 1);
  // how far apart it is the same again, where it is repeated without end and nothing else in it is without end but a level floor: [x, z], or null. Then one tile of it is enough (draw.js)
  let period = null; if (endless) { let px = 0, pz = 0, ok = true; const gcd = (a, b) => (b < 1e-6 ? a : gcd(b, a % b)), lcm = (a, b) => (!a ? b : a * b / gcd(Math.round(a * 100), Math.round(b * 100)) * 100); (function walk(e, top) { const m = e.m; if (e.kind === 'hills' || (top && m.rough)) ok = false; if (m.every && !m.times) { if (!top || m.turn || m.vary || m.every[1] > 0 || (m.scale && m.scale[0] !== 1) || m.ring || m.mirror) ok = false; if (m.every[0] > 0) px = lcm(px, m.every[0]); if (m.every[2] > 0) pz = lcm(pz, m.every[2]); return; } if (e.kids) for (const k of e.kids) walk(k, top && (e === root || !(m.turn || m.scale || m.twist || m.taper || m.stretch || m.ring || m.mirror || m.times))); })(root, true); if (ok && px > 0 && pz > 0 && px <= 64 && pz <= 64) period = [px, pz]; }
  return { thin, period, root, looks: used, own: [...own.values()], problems: [...new Set(problems)], endless, shapes: Math.min(shapes, MOST.shapes) };
}
const nice = (v) => String(Math.round(v * 1e4) / 1e4);
export function writeField(F) {
  const out = []; for (const L of F.own) out.push(`look ${L.id} color ${L.a} ${L.b} rough ${nice(L.rough)}${L.metal ? ' metal ' + nice(L.metal) : ''}${L.glow ? ' glow ' + nice(L.glow) : ''} size ${nice(L.size)} ${L.kind}${L.over ? ` over ${L.over[0]} ${nice(L.over[1])}` : ''}`);
  (function put(kids, pad) { for (const e of kids) { const m = Object.entries(e.m).map(([k, v]) => `${k} ${Array.isArray(v) ? v.map(nice).join(' ') : v}`).join(' '); out.push(`${pad}${e.op === 'add' ? '' : e.op + ' '}${e.kind}${e.v?.length ? ' ' + e.v.map(nice).join(' ') : ''}${m ? ' ' + m : ''}`); if (e.kids) { put(e.kids, pad + '  '); out.push(pad + 'end'); } } })(F.root.kids, ''); return out.join('\n');
}
export { RAD };
