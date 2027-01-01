// What a game points at: things with a behaviour of their own, and things some behaviour or the game's settings call by name. They are drawn however
// small or far they are (render/see.js), for a player may be looking for one.
//
//   pointedAt(doc) -> Set of ids
export function pointedAt(doc) {
  const out = new Set(), said = new Set(), hear = (v) => { if (typeof v === 'string') { for (const w of v.split(/[,;|\n]/)) { const k = w.trim().toLowerCase(); if (k) said.add(k); } } else if (v && typeof v === 'object') for (const x of Object.values(v)) hear(x); };
  for (const e of Object.values(doc.entities || {})) if (e.c && Object.keys(e.c).length) { out.add(e.id); hear(e.c); } hear(doc.settings?.game);
  for (const e of Object.values(doc.entities || {})) if (e.name && said.has(e.name.trim().toLowerCase())) out.add(e.id); return out;
}
