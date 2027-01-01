// Arcadia's own stand-in for the Kawabe page's js/again.js, which the kit (kit.js, beside this file) asks for its three data files, and the puppet (puppet.js) for its movements.
// On the Kawabe page that file imports them as modules, again and again until they arrive. Here they are plain files of this
// studio and of every game it publishes (assets/lifelike/cast/, the same bytes), so they are fetched the way every other file is
// (engine/net.js: with patience, out of a pack where there are packs) and read as what they are: a few constants, each on one line.
// Nothing in them is run.
//
//   answerWith(async (name) => text)      who fetches 'kit.js', 'kitshapes.js', 'kitwear.js', 'moves.js' (figure/lifelike.js sets it)
//   importAgain('../cast/kit.js')         what the kit calls: -> { BODY, MORE, MASK, SCALP }, as a module would give them
//   read(text)                            the constants of one such file
let ask = null;
export const answerWith = (fn) => { ask = fn; };
const NAMES = { '../cast/kit.js': 'kit.js', '../cast/kitshapes.js': 'kitshapes.js', '../cast/kitwear.js': 'kitwear.js', '../cast/moves.js': 'moves.js', '../cast/kitface2.js': 'kitface2.js' };      // (the last is what puppet.js asks for: the movements)

// A file of the kit: comments, and lines of the form  export const NAME = <a literal>;  (no semicolon inside one). The literals are JavaScript's, not JSON's: some
// names stand without quotes and the long strings (base64, so letters, digits, + / = and nothing else) stand in single quotes.
export function read(text) {
  const out = {}; let found = 0;
  for (const line of String(text).split('\n')) {
    const m = /^export const ([A-Z][A-Z0-9_]*) = ([^;]*);\s*(?:\/\/.*)?$/.exec(line);      // (a note may follow on the same line)
    if (!m) { if (line.trim() && !line.trim().startsWith('//')) throw new Error('a line of the character kit is neither a comment nor a constant'); continue; }
    const json = m[2].replace(/'([A-Za-z0-9+/=]*)'/g, '"$1"').replace(/([{,])\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
    out[m[1]] = JSON.parse(json); found++;
  }
  if (!found) throw new Error('nothing of the character kit is in that file');
  return out;
}
export async function importAgain(href) {
  const name = NAMES[href]; if (!name) throw new Error(`the character kit asked for "${href}", which is not one of its files`);
  if (!ask) throw new Error('nobody was told where the character kit is kept (figure/lifelike.js)');
  return read(await ask(name));
}
