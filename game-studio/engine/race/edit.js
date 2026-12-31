// A circuit's line, moved: the road, its gravel, its barriers and the bed in the land all have the same line, so whoever moves a place of it moves it for all of them.
//   lineOps(doc, id, line, { land: true }) -> [op]      for store.apply. id: the circuit (race:course). land: the bed in the ground too, which makes the land anew: once, when the hand lets go
export function lineOps(doc, id, line, o = {}) {
  const e = doc.entities[id]; if (!e || e.kind !== 'race:course') return []; const was = JSON.stringify(e.p.line), ops = [{ op: 'set', id, path: 'p.line', value: line }];
  for (const k of doc.order) { const q = doc.entities[k]; if (k !== id && /^race:(gravel|rails)$/.test(q?.kind) && (JSON.stringify(q.p.line) === was || o.of === JSON.stringify(q.p.line))) ops.push({ op: 'set', id: k, path: 'p.line', value: line }); }
  if (o.land) { const shape = String(doc.settings.ground.shape || ''), rows = shape.split('\n'), i = rows.findIndex((r) => /^\s*track\b/i.test(r)), bed = `track ${e.p.width} 34 ${e.p.bank ?? 4}${e.p.verge ? ' ' + e.p.verge : ''} : ${line.map((p) => p.map((v) => Math.round(v * 100) / 100).join(' ')).join(', ')}`; if (i >= 0) { rows[i] = bed; ops.push({ op: 'set', id: 'world', path: 'settings.ground.shape', value: rows.join('\n') }); } }
  return ops;
}
