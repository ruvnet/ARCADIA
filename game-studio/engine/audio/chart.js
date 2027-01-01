// A part of a score as something to tap along with: its notes, thinned to what two thumbs can keep up with, and sorted into lanes (low and high for two).
// Nothing here plays or judges anything: it is numbers in, numbers out (engine/play/taps.js is the game of it).
//   chartOf(score, { part, lanes, ease, passes, atLeast }) -> { part, name, drums, lanes, perBar, bpm, beats, passes, notes: [{ t, lane, len, key, v }], of, left } | null
//     part     a part's name or its number, or nothing: the part that suits (drums that are neither too few nor too many, else the busiest tune that is not held chords)
//     lanes    2 to 4          ease: 'easy' | 'steady' | 'quick' | 'all': how close together two notes may be, in seconds (the same at any tempo)
//     passes   how many times the score is gone through (left out: as often as makes the whole at least `atLeast` seconds, 50 by itself, and eight times at the most)
//   t and len are in beats from the start of the music; the first bar is left free, to listen. `of`: how many notes the part has in all that; `left`: how many of them were left out
//   pick(score, part) -> the number of the part meant, or -1      EASE: the gaps      laneOf(key, drums, lanes, cut) -> lane
import { Q, beatsInBar } from './midi.js';

export const EASE = { easy: 0.46, steady: 0.24, quick: 0.16, all: 0.09 };      // (seconds between two notes, at the least: a note a beat, eighths, what lies between them, and sixteenths, at a walking tempo)
const LOW = new Set([35, 36, 41, 43, 45, 47, 48, 50]), MID = new Set([37, 38, 39, 40]), TUNES = new Set(['lead', 'flute', 'koto', 'pluck', 'bell', 'bass', 'sawbass']);
const notesOf = (p) => { const out = [], n = p.notes || []; for (let i = 0; i + 3 < n.length; i += 4) out.push({ t: n[i], d: n[i + 1], key: n[i + 2], v: n[i + 3] }); return out; };

export function pick(score, part) {
  const parts = score?.parts || []; if (!parts.length) return -1;
  if (typeof part === 'number' && parts[part]) return part;
  const name = String(part ?? '').trim().toLowerCase(); if (name) { if (/^\d+$/.test(name) && parts[+name - 1]) return +name - 1; const i = parts.findIndex((p) => String(p.name || '').trim().toLowerCase() === name); if (i >= 0) return i; const j = parts.findIndex((p) => String(p.name || '').toLowerCase().includes(name) || String(p.voice || '') === name); if (j >= 0) return j; }
  // (by itself: drums are what a hand wants to play, where there is a pattern to them; else whatever carries the tune)
  const beats = Math.max(1, (score.bars || 1) * beatsInBar(score)), count = (p) => (p.notes?.length || 0) / 4, busy = parts.map((p, i) => ({ i, n: count(p), per: count(p) / beats, p }));
  const drums = busy.filter((b) => b.p.drums && b.per >= 0.4).sort((a, b) => b.n - a.n)[0]; if (drums) return drums.i;
  const tune = busy.filter((b) => TUNES.has(b.p.voice) && b.per >= 0.2).sort((a, b) => b.n - a.n)[0]; if (tune) return tune.i;
  return busy.sort((a, b) => b.n - a.n)[0].i;
}

// which lane a key belongs in. Drums: the deep ones low, the sharp ones high, and with more lanes the metal by itself; a tune: by how high it is, cut[] being the keys where a lane ends
export const laneOf = (key, drums, lanes, cut) => {
  if (drums) { if (lanes === 2) return LOW.has(key) ? 0 : 1; const l = LOW.has(key) ? 0 : MID.has(key) ? 1 : 2; return lanes === 3 ? l : l === 2 && key >= 49 ? 3 : l; }
  let l = 0; while (l < lanes - 1 && key >= cut[l]) l++; return l;
};

export function chartOf(score, o = {}) {
  const i = pick(score, o.part); if (i < 0) return null; const p = score.parts[i], all = notesOf(p); if (!all.length) return null;
  const lanes = Math.max(2, Math.min(4, o.lanes | 0 || 2)), perBar = beatsInBar(score), bpm = score.bpm || 120, loop = Math.max(1, score.bars || 1) * perBar, secs = loop * 60 / bpm;
  const passes = Math.max(1, Math.min(8, o.passes | 0 || Math.ceil((o.atLeast ?? 50) / secs))), gap = (EASE[o.ease] ?? EASE.easy) * bpm / 60;      // (in beats)
  // where a tune's lanes end: so that about as many of its notes lie in each
  const keys = all.map((n) => n.key).sort((a, b) => a - b), cut = []; for (let l = 1; l < lanes; l++) cut.push(keys[Math.min(keys.length - 1, Math.floor(keys.length * l / lanes))] + (l === lanes - 1 && keys[0] === keys[keys.length - 1] ? 1 : 0));
  const one = []; for (const n of all) { const t = n.t / Q; if (t < loop) one.push({ t, len: n.d / Q, key: n.key, v: n.v, lane: laneOf(n.key, !!p.drums, lanes, cut) }); }
  // every pass of the score, the first bar left free; then the thinning: what is on a beat first, then on a half, then the rest, the harder struck before the softer, each kept if nothing kept is closer than the gap
  const every = []; for (let k = 0; k < passes; k++) for (const n of one) { const t = n.t + k * loop; if (t >= perBar - 1e-6) every.push({ ...n, t }); }
  const rank = (n) => { const f = n.t - Math.floor(n.t + 1e-6); return (f < 0.01 ? 0 : Math.abs(f - 0.5) < 0.01 ? 1 : Math.abs(f - 0.25) < 0.01 || Math.abs(f - 0.75) < 0.01 ? 2 : 3); };
  const order = every.map((n, k) => ({ n, k, r: rank(n) })).sort((a, b) => a.r - b.r || b.n.v - a.n.v || a.n.t - b.n.t || a.k - b.k), kept = [];
  const near = (t) => { let lo = 0, hi = kept.length; while (lo < hi) { const m = (lo + hi) >> 1; if (kept[m].t < t) lo = m + 1; else hi = m; } return Math.min(lo < kept.length ? kept[lo].t - t : Infinity, lo > 0 ? t - kept[lo - 1].t : Infinity); };
  for (const { n } of order) { if (near(n.t) < gap - 1e-6) continue; let lo = 0, hi = kept.length; while (lo < hi) { const m = (lo + hi) >> 1; if (kept[m].t < n.t) lo = m + 1; else hi = m; } kept.splice(lo, 0, n); }
  // (a part all of whose kept notes fell into one lane, as a kick and nothing else would: every other one goes to the other hand, so that both have something to do)
  if (kept.length > 3 && kept.every((n) => n.lane === kept[0].lane)) kept.forEach((n, k) => { n.lane = (kept[0].lane + (k % 2)) % lanes; });
  return { part: i, name: p.name || `Part ${i + 1}`, drums: !!p.drums, lanes, perBar, bpm, beats: loop * passes, passes, notes: kept.map((n) => ({ t: Math.round(n.t * 1000) / 1000, lane: n.lane, len: n.len, key: n.key, v: n.v })), of: every.length, left: every.length - kept.length };
}
