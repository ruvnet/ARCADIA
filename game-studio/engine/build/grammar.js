// A shape grammar: a building put together by rules, as a builder would. Shapes are boxes in space with axes of their own (scopes). A rule
// says what becomes of a scope: it is split along one of its sides, its faces are looked at one by one, something is put on or in it, or
// it is filled with a part (parts.js) and the work there is done. What starts as a lot ends as posts, boards, tiles and pegs.
//
// The idea of a grammar that rewrites shapes is Stiny and Gips's (1972). Scopes, splits with fixed and floating sizes, repeats, faces, and
// asking what a wall looks at follow CGA shape (Mueller, Wonka, Haegler, Ulmer, Van Gool 2006). The form, the names and the code are ours.
//
//   const r = derive(rules, { seed: 3, width: 5.46 }, site);
//     -> { parts: [{ part, m: frame, s: [w, h, d], a: its settings, group, sd }], solids: [...], marks: [...], problems: [...], vars }
//
// Rules are a document ("arcadia.rules/1"): plain data, checked by checkRules, and never code. Where a number is wanted there may be a
// sum in words ("round(w / 0.91)"), read by the small reader below: it knows numbers, the names given here, and a dozen functions.
//   { schema: 'arcadia.rules/1', name, about, group,
//     settings: { width: { t: 'num', d, min, max, step, unit, label }, ... },      what a person can set, in the kit's field language
//     manners: { old: { label, post: 'wood #5b4735', wall: 'plaster #c8b48c', ... }, ... },      finishes by what they are for (stuff.js)
//     vars: { ken: 0.91, n: 'round(width / ken)' }, start: 'Lot', lot: ['w', 'h', 'd'], flip: 'chance(0.5)',
//     rules: { Lot: [step, step, ...], ... } }
// Steps, each with one verb. The first four change the scope for the steps after them; the rest leave it as it is.
//   { move: [x, y, z] }   { size: [w, h, d] } (null keeps)   { inset: n | [left, right, bottom, top, back, front] }   { turn: degrees }
//   { reach: 'ground' }                                              its foot goes down to the ground beneath it
//   { set: { name: sum } }                                           a name for the steps after it and all they call
//   { split: 'x', into: [[size, what], ['~size', what], ['*', [[size, what], ...]]] }      '~': floats with what is left; '*': as often as fits
//   { faces: { front, back, left, right, sides, all, top, bottom } }        each face a scope of its own: x along it, y up, z out of it (sides: left and right; all: the four)
//   { put: what, at: [x, y, z], size: [w, h, d], turn, tip }         something in a scope of its own beside or inside this one
//   { as: what }     { when: sum, do: what, else: what }     { choose: [[weight, what, sum?], ...] }
//   { part: name, ... }    { solid: true | 'round' | 'ramp x' ... }    { mark: 'door', ... }    { group: 'Front wall' }
//   what: the name of a rule, a list of steps, or null for nothing.
// In a sum: w h d (the scope), i n (which of a repeat, and of how many), the vars and settings, what was `set`, and what a wall may ask
// about what it looks at: near (metres to a neighbour in front of it, 99 for none), street (does it look onto the street?), drop (how far
// the ground in front lies below the scope's foot), wet (is there water in front?), ground (how high the ground is under it),
// rise (how much the ground goes up and down beneath it).
import { rng } from '../math.js';
import { mul, point, IDENT } from './solid.js';
import { STUFF, finish } from './stuff.js';

export const SCHEMA = 'arcadia.rules/1';
export const LIMITS = { depth: 28, parts: 5000, steps: 60000, rules: 160, lines: 2400, text: 240, solids: 120, marks: 160 };
const RAD = Math.PI / 180;

// ------------------------------------------------------------------------------------------------ sums in words
const FUN = { min: Math.min, max: Math.max, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: (v) => Math.sqrt(Math.max(0, v)), sin: (d) => Math.sin(d * RAD), cos: (d) => Math.cos(d * RAD), tan: (d) => Math.tan(d * RAD), clamp: (v, a, b) => Math.max(a, Math.min(b, v)), even: (v) => (Math.round(v) % 2 === 0 ? 1 : 0) };
const DRAW = { rand: (R, a = 0, b = 1) => a + (b - a) * R(), chance: (R, p = 0.5) => (R() < p ? 1 : 0), int: (R, a, b) => a + Math.floor(R() * (b - a + 1)), pick: (R, ...v) => v[Math.floor(R() * v.length)] };
const TOKEN = /\s*(?:(\d+\.?\d*(?:e-?\d+)?|\.\d+)|([A-Za-z_]\w*)|'([^']*)'|(<=|>=|==|!=|&&|\|\||[-+*/%()?:,<>!]))/y;
const read = new Map();
// a sum as a function of (names, draw); throws a sentence if it cannot be read
export function sum(text) {
  if (typeof text === 'number') return () => text; if (typeof text === 'boolean') return () => (text ? 1 : 0); if (typeof text !== 'string') throw new Error(`"${JSON.stringify(text)}" is not a number or a sum`);
  let f = read.get(text); if (f) return f; if (text.length > LIMITS.text) throw new Error('a sum is too long'); const T = []; TOKEN.lastIndex = 0;
  for (let i = 0; i < text.length;) { if (/^\s*$/.test(text.slice(i))) break; TOKEN.lastIndex = i; const m = TOKEN.exec(text); if (!m) throw new Error(`"${text}" cannot be read at "${text.slice(i, i + 12)}"`); i = TOKEN.lastIndex; T.push(m[1] !== undefined ? { n: +m[1] } : m[2] !== undefined ? { id: m[2] } : m[3] !== undefined ? { s: m[3] } : { op: m[4] }); }
  let p = 0, deep = 0; const op = (s) => T[p] && T[p].op === s && (p++, true), want = (s) => { if (!op(s)) throw new Error(`"${text}": a "${s}" is missing`); };
  const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']], DO = { '||': (a, b) => (a || b ? 1 : 0), '&&': (a, b) => (a && b ? 1 : 0), '==': (a, b) => (a === b ? 1 : 0), '!=': (a, b) => (a !== b ? 1 : 0), '<': (a, b) => (a < b ? 1 : 0), '<=': (a, b) => (a <= b ? 1 : 0), '>': (a, b) => (a > b ? 1 : 0), '>=': (a, b) => (a >= b ? 1 : 0), '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b ? a / b : 0), '%': (a, b) => (b ? ((a % b) + b) % b : 0) };
  const all = () => { if (++deep > 40) throw new Error(`"${text.slice(0, 40)}" goes too deep`); const c = level(0); if (op('?')) { const a = all(); want(':'); const b = all(); deep--; return (e, R) => (c(e, R) ? a(e, R) : b(e, R)); } deep--; return c; };
  const level = (k) => { if (k === LEVELS.length) return one(); let a = level(k + 1); while (T[p] && LEVELS[k].includes(T[p].op)) { const o = T[p++].op, f = DO[o], l = a, r = level(k + 1); a = o === '&&' ? (e, R) => (l(e, R) && r(e, R) ? 1 : 0) : o === '||' ? (e, R) => (l(e, R) || r(e, R) ? 1 : 0) : (e, R) => f(l(e, R), r(e, R)); } return a; };      // (the right side of an "and" is only worked out if the left holds)
  const one = () => {
    if (op('-')) { const a = one(); return (e, R) => -a(e, R); } if (op('!')) { const a = one(); return (e, R) => (a(e, R) ? 0 : 1); } if (op('(')) { const a = all(); want(')'); return a; }
    const t = T[p++]; if (!t) throw new Error(`"${text}" stops short`); if (t.n !== undefined) return () => t.n; if (t.s !== undefined) return () => t.s; if (!t.id) throw new Error(`"${text}": "${t.op}" is out of place`);
    if (op('(')) { const args = []; if (!op(')')) { do args.push(all()); while (op(',')); want(')'); } const f = Object.hasOwn(FUN, t.id) ? FUN[t.id] : null, g = Object.hasOwn(DRAW, t.id) ? DRAW[t.id] : null; if (!f && !g) throw new Error(`"${text}": there is no function called "${t.id}"`); return f ? (e, R) => f(...args.map((a) => a(e, R))) : (e, R) => g(R, ...args.map((a) => a(e, R))); }
    const id = t.id; if (id === 'true') return () => 1; if (id === 'false') return () => 0; return (e) => { const v = e(id); if (v === undefined) throw new Error(`"${text}": nothing is called "${id}"`); return v; };
  };
  f = all(); if (p < T.length) throw new Error(`"${text}": "${T[p].op || T[p].id || T[p].s || T[p].n}" is out of place`); if (read.size > 4000) read.clear(); read.set(text, f); return f;
}

// ------------------------------------------------------------------------------------------------ the derivation
const mixed = (a, b) => { let h = (a ^ Math.imul(b + 0x9e37, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
const textSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const AXIS = { x: 0, y: 1, z: 2 };
export const NOWHERE = { heightAt: () => 0, water: null, neighbours: [], street: [0, 1] };

// The frame of each face of a scope w by h by d, seen from outside: x to the right, y up, z out. and its size
const FACE = {
  front: (w, h, d) => [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, d], [w, h, 0]], back: (w, h) => [[-1, 0, 0, 0, 1, 0, 0, 0, -1, w, 0, 0], [w, h, 0]],
  right: (w, h, d) => [[0, 0, -1, 0, 1, 0, 1, 0, 0, w, 0, d], [d, h, 0]], left: (w, h, d) => [[0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 0, 0], [d, h, 0]],
  top: (w, h, d) => [[1, 0, 0, 0, 0, -1, 0, 1, 0, 0, h, d], [w, d, 0]], bottom: (w, h, d) => [[1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0], [w, d, 0]],
};
const SIDES = { sides: ['left', 'right'], all: ['front', 'back', 'left', 'right'] };

export function derive(doc, given = {}, site = NOWHERE, parts = null) {
  site = { ...NOWHERE, ...site }; const out = { parts: [], solids: [], marks: [], problems: [], vars: {}, steps: 0 }, seed = mixed(textSeed(doc.name || ''), (given.seed | 0) >>> 0), manner = doc.manners?.[given.manner] || doc.manners?.[Object.keys(doc.manners || {})[0]] || {};
  const say = (m) => { if (out.problems.length < 12 && !out.problems.includes(m)) out.problems.push(m); }, base = {}, R0 = rng(seed);
  for (const [k, f] of Object.entries(doc.settings || {})) { const v = given[k] === undefined ? f.d : given[k]; base[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v; } for (const k of ['seed', 'wear', 'lit', 'manner']) if (given[k] !== undefined) base[k] = typeof given[k] === 'boolean' ? (given[k] ? 1 : 0) : given[k];
  // what a wall sees: worked out only when it is asked
  const ask = (st, id) => {
    const m = st.m, c = point(m, st.s[0] / 2, 0, st.s[2]), z = [m[6], m[8]]; 
    if (id === 'ground') return Math.min(...[[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([a, b]) => { const p = point(m, st.s[0] * a, 0, st.s[2] * b); return site.heightAt(p[0], p[2]); })) - m[10];
    if (id === 'rise') { let a = 1e9, b = -1e9; for (let i = 0; i <= 4; i++) for (const k of [0, 1]) { const p = point(m, st.s[0] * i / 4, 0, st.s[2] * k), g = site.heightAt(p[0], p[2]); a = Math.min(a, g); b = Math.max(b, g); } return b - a; }
    if (id === 'drop') { const p = [c[0] + z[0], c[2] + z[1]]; return m[10] - site.heightAt(p[0], p[1]); }
    if (id === 'wet') { if (site.water == null) return 0; for (const k of [0.6, 1.2, 2]) if (site.heightAt(c[0] + z[0] * k, c[2] + z[1] * k) < site.water) return 1; return 0; }
    if (id === 'street') return site.street && z[0] * site.street[0] + z[1] * site.street[1] > 0.6 ? 1 : 0;
    if (id === 'near') { let best = 99; for (const b of site.neighbours) { if (b.h != null && b.h < m[10] + st.s[1] * 0.4) continue; for (let a = 0.15; a < 1; a += 0.35) { const p = point(m, st.s[0] * a, 0, st.s[2]); for (let q = 0.05; q < Math.min(best, 12); q += 0.25) { const x = p[0] + z[0] * q, y = p[2] + z[1] * q; if (x > b.x0 && x < b.x1 && y > b.z0 && y < b.z1) { best = q; break; } } } } return best; }
    return undefined;
  };
  const names = (st) => (id) => (id === 'w' ? st.s[0] : id === 'h' ? st.s[1] : id === 'd' ? st.s[2] : Object.hasOwn(st.v, id) ? st.v[id] : Object.hasOwn(base, id) ? base[id] : Object.hasOwn(out.vars, id) ? out.vars[id] : ask(st, id));
  const num = (st, v) => { if (typeof v === 'number') return v; const q = sum(v)(names(st), st.R); if (typeof q === 'number' && !Number.isFinite(q)) throw new Error(`"${v}" does not come to a number`); return q; };
  const top = { m: IDENT, s: [0, 0, 0], v: {}, R: R0, path: seed, depth: 0, group: '', face: null };
  try { for (const [k, v] of Object.entries(doc.vars || {})) out.vars[k] = num(top, v); } catch (e) { say(`vars: ${e.message}`); return out; }
  // one more scope, inside or beside another
  const inner = (st, m, s, k, v) => ({ m: m ? mul(st.m, m) : st.m, s, v: v || st.v, R: rng(mixed(st.path, k + 1)), path: mixed(st.path, k + 1), depth: st.depth + 1, group: st.group, face: st.face });
  function what(st, w, name) {
    if (w == null || w === '') return; if (st.depth > LIMITS.depth) { say(`"${name || w}" goes on for ever: stopped ${LIMITS.depth} deep`); return; }
    const steps = typeof w === 'string' ? (Object.hasOwn(doc.rules, w) ? doc.rules[w] : null) : w; if (!steps) { say(`there is no rule called "${w}"`); return; }
    st = { ...st, v: st.v }; const list = Array.isArray(steps) ? steps : [steps]; for (let k = 0; k < list.length; k++) { if (++out.steps > LIMITS.steps || out.parts.length >= LIMITS.parts) { say('the rules make more than a building may have: stopped'); return; } try { step(st, list[k], k); } catch (e) { say(`${typeof w === 'string' ? w : name || 'a step'}: ${e.message}`); } }
  }
  function step(st, q, k) {
    if (q.part) { terminal(st, q); return; }
    if (q.put !== undefined) { const at = (q.at || [0, 0, 0]).map((v) => (v == null ? 0 : num(st, v))), s = (q.size || [null, null, null]).map((v, i) => (v == null ? st.s[i] : Math.max(0, num(st, v)))); let m = [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at], s2 = s; if (q.turn !== undefined) { const t = about(num(st, q.turn), s); m = mul(m, t[0]); s2 = t[1]; } if (q.tip !== undefined) { const a = num(st, q.tip) * RAD, c = Math.cos(a), n = Math.sin(a); m = mul(m, [1, 0, 0, 0, c, n, 0, -n, c, 0, 0, 0]); } if (q.lean !== undefined) { const a = num(st, q.lean) * RAD, c = Math.cos(a), n = Math.sin(a); m = mul(m, [c, n, 0, -n, c, 0, 0, 0, 1, 0, 0, 0]); } what(inner(st, m, s2, k), q.put, 'put'); return; }
    if (q.move) { const [x, y, z] = q.move.map((v) => (v == null ? 0 : num(st, v))); st.m = mul(st.m, [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z]); return; }
    if (q.size) { st.s = q.size.map((v, i) => (v == null ? st.s[i] : Math.max(0, num(st, v)))); return; }
    if (q.inset !== undefined) { const v = Array.isArray(q.inset) ? q.inset.map((x) => num(st, x)) : Array(6).fill(num(st, q.inset)); st.m = mul(st.m, [1, 0, 0, 0, 1, 0, 0, 0, 1, v[0], v[2], v[4]]); st.s = [Math.max(0, st.s[0] - v[0] - v[1]), Math.max(0, st.s[1] - v[2] - v[3]), Math.max(0, st.s[2] - v[4] - v[5])]; return; }
    if (q.turn !== undefined) { const a = num(st, q.turn), t = about(a, st.s); st.m = mul(st.m, t[0]); st.s = t[1]; return; }
    if (q.reach === 'ground') { const g = Math.min(ask(st, 'ground'), 0) - (q.into === undefined ? 0.06 : num(st, q.into)); st.m = mul(st.m, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, g, 0]); st.s = [st.s[0], st.s[1] - g, st.s[2]]; return; }
    if (q.set) { const v = { ...st.v }; for (const [id, x] of Object.entries(q.set)) { st.v = v; v[id] = num(st, x); } st.v = v; return; }
    if (q.group) { st.group = q.group; return; }
    if (q.when !== undefined) { const yes = num(st, q.when); what(inner(st, null, st.s, k), yes ? q.do : q.else, 'when'); return; }
    if (q.choose) { const can = q.choose.filter((c) => c[2] === undefined || num(st, c[2])), all = can.reduce((a, c) => a + num(st, c[0]), 0); let r = st.R() * all; for (const c of can) { r -= num(st, c[0]); if (r <= 0) { what(inner(st, null, st.s, k), c[1], 'choose'); break; } } return; }
    if (q.as !== undefined) { what(inner(st, null, st.s, k), q.as); return; }
    if (q.split) return split(st, q, k);
    if (q.faces) { const F = { ...q.faces }; for (const [k2, l] of Object.entries(SIDES)) if (F[k2] !== undefined) { for (const f of l) if (F[f] === undefined) F[f] = F[k2]; delete F[k2]; }
      Object.keys(FACE).forEach((f, i) => { if (F[f] == null) return; const [m, s] = FACE[f](...st.s), t = inner(st, m, s, k * 8 + i); t.face = t.m; t.v = { ...st.v, side: f }; what(t, F[f], f); }); return; }
    if (q.solid) { if (out.solids.length >= LIMITS.solids) { say('too many things to bump into'); return; } out.solids.push({ how: q.solid === true ? 'box' : String(q.solid), m: st.m, s: st.s.slice(), group: st.group }); return; }
    if (q.mark) { if (out.marks.length >= LIMITS.marks) return; const a = {}; for (const [id, v] of Object.entries(q)) if (id !== 'mark') a[id] = typeof v === 'string' && !/^[a-z ]+$/i.test(v) ? num(st, v) : v; out.marks.push({ mark: q.mark, m: st.m, s: st.s.slice(), a, ...a.to ? { to: a.to } : {}, group: st.group }); return; }
    say(`a step that says nothing: ${JSON.stringify(q).slice(0, 60)}`);
  }
  // Sizes along one side: fixed ones as they are, floating ones share what is left, a starred group as often as it fits (its floating sizes give way a little)
  function split(st, q, k) {
    const ax = AXIS[q.split], L = st.s[ax], flat = [];
    const sizeOf = (s) => { const f = typeof s === 'string' && s[0] === '~'; return { f, v: Math.max(0, num(st, f ? s.slice(1) : s)) }; }, items = q.into.map((it) => (it[0] === '*' ? { star: it[1].map(([s, w]) => ({ ...sizeOf(s), w })) } : { ...sizeOf(it[0]), w: it[1] }));
    const fixed = items.reduce((a, it) => a + (it.star || it.f ? 0 : it.v), 0), float = items.reduce((a, it) => a + (it.f ? it.v : 0), 0), star = items.find((it) => it.star), left = Math.max(0, L - fixed - (star ? float : 0));
    let times = 0; if (star) { const g = star.star.reduce((a, it) => a + it.v, 0); times = g > 1e-4 ? Math.max(0, star.star.some((it) => it.f) ? Math.round(left / g) : Math.floor(left / g + 1e-6)) : 0; if (left > 1e-3 && !times && star.star.some((it) => it.f)) times = 1; times = Math.min(times, 400); }
    for (const it of items) if (!it.star) flat.push(it); else for (let i = 0; i < times; i++) for (const s of it.star) flat.push({ ...s, i, n: times });
    const fx = flat.reduce((a, it) => a + (it.f ? 0 : it.v), 0), fl = flat.reduce((a, it) => a + (it.f ? it.v : 0), 0), stretch = fl > 0 ? Math.max(0, L - fx) / fl : 0, squeeze = fl === 0 && fx > L ? L / fx : fx > L ? L / fx : 1; let at = 0; const count = flat.length;
    flat.forEach((it, i) => { const len = it.f ? it.v * stretch : it.v * squeeze; if (len > 1e-4 && it.w != null) { const o = [0, 0, 0], s = st.s.slice(); o[ax] = at; s[ax] = len; const v = { ...st.v, i: it.i ?? i, n: it.n ?? count, first: i === 0 ? 1 : 0, last: i === count - 1 ? 1 : 0 }; what(inner(st, [1, 0, 0, 0, 1, 0, 0, 0, 1, ...o], s, k * 64 + i, v), it.w, 'split'); } at += len; });
  }
  function terminal(st, q) {
    const P = parts && parts[q.part]; if (parts && !P) { say(`there is no part called "${q.part}"`); return; } const a = {};
    for (const [id, v] of Object.entries(q)) { if (id === 'part') continue; const f = P?.params?.[id]; if (P && !f) { say(`a ${q.part} has no "${id}"`); continue; } a[id] = !f ? v : f.t === 'num' || f.t === 'int' || f.t === 'bool' ? num(st, v) : f.t === 'finish' ? (() => { const s = typeof v === 'string' && v[0] === '=' ? num(st, v.slice(1)) : v; return finish(manner[s] || s); })() : typeof v === 'string' && v[0] === '=' ? num(st, v.slice(1)) : v; }
    if (P) for (const [id, f] of Object.entries(P.params)) if (a[id] === undefined && f.d !== undefined) a[id] = f.t === 'finish' ? finish(manner[f.d] || f.d) : f.d;
    let o = null; if (st.face) { const F = st.face, dx = st.m[9] - F[9], dy = st.m[10] - F[10], dz = st.m[11] - F[11]; o = [dx * F[0] + dy * F[1] + dz * F[2], dx * F[3] + dy * F[4] + dz * F[5]]; }      // where on its wall it stands: courses of brick go on from one panel to the next
    out.parts.push({ part: q.part, m: st.m, s: st.s.slice(), a, group: st.group, sd: mixed(st.path, out.parts.length), ...(o ? { o } : {}) });
  }
  // a house may stand the other way round: it is worked out as written, on a site seen in the same mirror, and turned over at the end
  let flip = 0; try { flip = doc.flip !== undefined ? num({ ...top, R: rng(mixed(seed, 77)) }, doc.flip) : 0; } catch (e) { say(`flip: ${e.message}`); } if (flip) { const on = site; site = { ...on, heightAt: (x, z) => on.heightAt(-x, z), neighbours: (on.neighbours || []).map((b) => ({ ...b, x0: -b.x1, x1: -b.x0 })), street: on.street ? [-on.street[0], on.street[1]] : on.street }; }
  let lot; try { lot = (doc.lot || [1, 1, 1]).map((v) => num(top, v)); } catch (e) { say(`lot: ${e.message}`); return out; }
  what({ ...top, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, -lot[0] / 2, 0, -lot[2] / 2], s: lot, R: rng(mixed(seed, 1)), path: mixed(seed, 1) }, doc.start || 'Lot'); out.lot = lot;
  if (flip) { for (const l of [out.parts, out.solids, out.marks]) for (const p of l) p.m = mirrored(p.m, p.s[0]); for (const p of out.parts) { if (HANDED.some((k) => p.a[k] !== undefined)) p.a = { ...p.a, ...Object.fromEntries(HANDED.filter((k) => typeof p.a[k] === 'string').map((k) => [k, p.a[k].replace(/left|right/g, (v) => (v === 'left' ? 'right' : 'left'))])) }; if (p.part === 'brace') p.a = { ...p.a, down: p.a.down ? 0 : 1 }; if (p.o) p.o = [-(p.o[0] + p.s[0]), p.o[1]]; } }      // (what has a left and a right is turned over with the house)
  out.flip = !!flip;
  return out;
}
// a scope turned about its own middle; by quarters it still fills the same room
function about(a, s) { const q = Math.round(a / 90), quarter = Math.abs(a - q * 90) < 1e-6, k = ((q % 4) + 4) % 4, s2 = quarter && k % 2 ? [s[2], s[1], s[0]] : s, c = Math.cos(a * RAD), n = Math.sin(a * RAD), x = s2[0] / 2, z = s2[2] / 2; return [[c, 0, -n, 0, 1, 0, n, 0, c, s[0] / 2 - (c * x + n * z), 0, s[2] / 2 - (-n * x + c * z)], s2]; }
const HANDED = ['side', 'sides'];
// A frame seen in a mirror that stands across x: a right-handed frame again, beginning at the other end of its piece
export function mirrored(m, w) { const X = [-m[0], m[1], m[2]], Y = [-m[3], m[4], m[5]], Z = [-m[6], m[7], m[8]]; return [-X[0], -X[1], -X[2], ...Y, ...Z, -m[9] + X[0] * w, m[10] + X[1] * w, m[11] + X[2] * w]; }

// ------------------------------------------------------------------------------------------------ rules as a document
const VERBS = ['move', 'size', 'inset', 'turn', 'reach', 'set', 'group', 'when', 'choose', 'as', 'split', 'faces', 'put', 'part', 'solid', 'mark'];
// Checks a rule set and says what is wrong with it, in sentences. Nothing in it is carried out. -> { ok, problems }
export function checkRules(doc, parts = null) {
  const problems = [], say = (m) => { if (problems.length < 20) problems.push(m); }, tryIt = (v, at) => { if (v == null || typeof v === 'number' || typeof v === 'boolean') return; try { sum(typeof v === 'string' && v[0] === '~' ? v.slice(1) : v); } catch (e) { say(`${at}: ${e.message}`); } };
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, problems: ['a rule set is a document like { "schema": "arcadia.rules/1", "name": "...", "start": "Lot", "rules": { "Lot": [ ... ] } }'] };
  if (doc.schema !== SCHEMA) say(`the schema should be "${SCHEMA}"`); if (typeof doc.name !== 'string' || !doc.name.trim()) say('it needs a name');
  const rules = doc.rules && typeof doc.rules === 'object' && !Array.isArray(doc.rules) ? doc.rules : {}, ids = Object.keys(rules); if (!ids.length) say('it has no rules'); if (ids.length > LIMITS.rules) say(`it has ${ids.length} rules; at most ${LIMITS.rules}`);
  if (!Object.hasOwn(rules, doc.start || 'Lot')) say(`the first rule, "${doc.start || 'Lot'}", is missing`); if (doc.lot !== undefined && (!Array.isArray(doc.lot) || doc.lot.length !== 3)) say('lot is three sums: width, height, depth'); else (doc.lot || []).forEach((v) => tryIt(v, 'lot'));
  for (const [k, f] of Object.entries(doc.settings || {})) if (!f || !['num', 'int', 'pick', 'bool'].includes(f.t) || f.d === undefined || (f.t === 'pick' && !Array.isArray(f.options))) say(`settings.${k}: a setting is { "t": "num" | "int" | "pick" | "bool", "d": its usual value, ... }`);
  for (const [k, v] of Object.entries(doc.vars || {})) tryIt(v, 'vars.' + k); let lines = 0; const looks = Object.values(doc.manners || {}).filter((m) => m && typeof m === 'object'), named = (v) => { v = String(v); if (looks.length ? looks.every((m) => Object.hasOwn(m, v)) : false) return true; const [a, b] = v.trim().split(/\s+/); return Object.hasOwn(STUFF, a) && (b === undefined || /^#[0-9a-f]{6}$/i.test(b)); };
  const what = (w, at, deep) => { if (w == null) return; if (typeof w === 'string') { if (!Object.hasOwn(rules, w)) say(`${at}: there is no rule called "${w.slice(0, 40)}"`); return; } if (deep > 12) { say(`${at}: steps within steps, more than twelve deep`); return; } for (const s of Array.isArray(w) ? w : [w]) step(s, at, deep); };
  const step = (s, at, deep) => {
    if (++lines > LIMITS.lines) return; if (!s || typeof s !== 'object') { say(`${at}: a step is an object with one verb`); return; } const verb = s.part !== undefined ? 'part' : VERBS.find((v) => s[v] !== undefined); if (!verb) { say(`${at}: a step says one of ${VERBS.join(', ')}; this one says ${Object.keys(s).slice(0, 4).join(', ') || 'nothing'}`); return; }
    const three = (l, name, n = 3) => { if (!Array.isArray(l) || l.length !== n) say(`${at}: ${name} is a list of ${n}`); else l.forEach((v) => tryIt(v, at)); };
    if (s.put !== undefined) { if (s.at) three(s.at, 'at'); if (s.size) three(s.size, 'size'); for (const k of ['turn', 'tip', 'lean']) tryIt(s[k], at); what(s.put, at, deep + 1); return; }
    if (verb === 'move') three(s.move, 'move'); else if (verb === 'size') three(s.size, 'size'); else if (verb === 'inset') { if (Array.isArray(s.inset)) three(s.inset, 'inset', 6); else tryIt(s.inset, at); } else if (verb === 'turn') tryIt(s.turn, at); else if (verb === 'set') for (const v of Object.values(s.set)) tryIt(v, at);
    else if (verb === 'when') { tryIt(s.when, at); what(s.do, at, deep + 1); what(s.else, at, deep + 1); } else if (verb === 'as') what(s.as, at, deep + 1);
    else if (verb === 'choose') { if (!Array.isArray(s.choose)) say(`${at}: choose is a list of [weight, what]`); else for (const c of s.choose) { tryIt(c?.[0], at); what(c?.[1], at, deep + 1); if (c?.[2] !== undefined) tryIt(c[2], at); } }
    else if (verb === 'split') { if (!(s.split in AXIS) || !Array.isArray(s.into)) say(`${at}: a split is { "split": "x" | "y" | "z", "into": [[size, what], ...] }`); else for (const it of s.into) if (it?.[0] === '*') { for (const q of it[1] || []) { tryIt(q?.[0], at); what(q?.[1], at, deep + 1); } } else { tryIt(it?.[0], at); what(it?.[1], at, deep + 1); } }
    else if (verb === 'faces') { for (const [f, w] of Object.entries(s.faces)) { if (!FACE[f] && !SIDES[f]) say(`${at}: a scope has no face called "${f}"`); what(w, at, deep + 1); } }
    else if (verb === 'part' && parts) { const P = Object.hasOwn(parts, s.part) ? parts[s.part] : null; if (!P) say(`${at}: there is no part called "${String(s.part).slice(0, 40)}"`); else { for (const [k, f] of Object.entries(P.params)) if (f.t === 'finish' && s[k] === undefined && !named(f.d)) say(`${at}: ${k} of a ${s.part} is not said, and no manner says what "${f.d}" is`); for (const [k, v] of Object.entries(s)) { if (k === 'part') continue; const f = P.params[k]; if (!f) say(`${at}: a ${s.part} has no "${k}"; it has ${Object.keys(P.params).join(', ')}`); else if (f.t === 'num' || f.t === 'int' || f.t === 'bool') tryIt(v, at); else if (f.t === 'finish' && String(v)[0] !== '=' && !named(v)) say(`${at}: ${k} of a ${s.part} is "${String(v).slice(0, 40)}", which is neither a finish of a manner nor a stuff and a colour like "wood #5b4735"`); else if (f.t === 'pick' && String(v)[0] !== '=' && !f.options.includes(v)) say(`${at}: ${k} of a ${s.part} is one of ${f.options.join(', ')}`); } } }
  };
  for (const id of ids) what(rules[id], id, 0); if (lines > LIMITS.lines) say(`it has more than ${LIMITS.lines} steps`);
  return { ok: problems.length === 0, problems };
}
