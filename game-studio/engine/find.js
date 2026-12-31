// Finding a kind of thing by plain words: "a van", "something to sit on". A kind is known by its id, its label, its group and what it is a case of
// (`cls`, for the models that say), and by a few more words where its manifest gives some (`words`). The small words of a sentence say nothing and are
// passed over. What holds more of the words comes first, then what is called so before what it only has to do with. The chat, the MCP server and the
// studio's shelf ask here, so that they find the same.
//
//   seek(cat.kinds, 'a red tractor')      -> [[kind, k, how many of the words it holds], ...], best first; with nothing asked for, every kind as it stands
const SMALL = new Set('a an the some any of to on in at by for from with and or my me i we you it is are that this these something anything thing things one ones which can could be want need please add put place'.split(' '));
const LIKE = { sit: ['seat', 'chair', 'stool', 'bench'], ride: ['cycle', 'drive'], float: ['boat'], shine: ['lamp', 'light'], read: ['book'] };      // (what a word may mean besides itself, for the models that bring no words of their own)
export const wordsOf = (find) => { const all = String(find ?? '').toLowerCase().split(/[\s,.!?"\u201c\u201d]+/).filter(Boolean), said = all.filter((w) => !SMALL.has(w)); return said.length ? said : all; };
const stem = (w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);      // (boats: a boat)
function held(name, text, more, word) {      // 0: not at all. More for what it is called than for what it has to do with
  const w = stem(word); if (name.split(/[^\p{L}\p{N}]+/u).includes(w)) return 4; if (name.includes(w)) return 3; if (more.some((m) => m === w || m === word)) return 2.5; if (text.includes(w)) return 2; if (w.length > 2 && more.some((m) => m.startsWith(w))) return 1.5;
  return (LIKE[w] || []).some((l) => text.includes(l) || name.includes(l)) ? 1 : 0;
}
export function seek(kinds, find) {
  const words = wordsOf(find), all = Object.entries(kinds); if (!words.length) return all.map(([kind, k]) => [kind, k, 0]);
  const rows = []; for (const [kind, k] of all) { const name = `${kind} ${k.label}`.toLowerCase(), text = `${name} ${k.group} ${k.cls || ''}`.toLowerCase(), more = (k.words || '').toLowerCase().split(/\s+/).filter(Boolean); let n = 0, sum = 0; for (const w of words) { const h = held(name, text, more, w); if (h) { n++; sum += h; } } if (n) rows.push([kind, k, n, sum]); }
  return rows.sort((p, q) => q[2] - p[2] || q[3] - p[3]).map((r) => r.slice(0, 3));
}
