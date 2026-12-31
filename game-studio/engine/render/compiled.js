// What has been compiled is kept while a world is taken down and put up again.
//
// three.js forgets a shader the moment nothing is drawn with it any more. Between editing and playing everything is taken down first and then built anew, so every shader was
// written again from its nodes and compiled again by the driver: a second and more of the page's own time, and as much again of a phone's card, with the picture standing still.
// The same shaders serve the new things: here one more user is counted for each of them while that happens.
//
//   const C = createCompiled(renderer);   C.keep(300)     what is compiled now stays for the next 300 pictures, whoever uses it      C.step()   one picture has been drawn
//   C.count() -> { states, pipelines, programs, held }
//
// (It counts in three.js 0.187's own books: renderer._nodes.nodeBuilderCache and renderer._pipelines. Where they are not as expected nothing is kept, and all is as it was.)
export function createCompiled(renderer) {
  const holds = [], books = () => { const N = renderer._nodes?.nodeBuilderCache, P = renderer._pipelines; return N?.forEach && P?.caches?.forEach && P.programs && P._releasePipeline && P._releaseProgram ? { N, P } : null; };
  const free = (h) => { const b = books(); if (!b) return; const { N, P } = b;
    for (const [key, s] of h.states) if (--s.usedTimes === 0 && N.get(key) === s) N.delete(key);
    for (const p of h.pipelines) if (--p.usedTimes === 0) P._releasePipeline(p);      // (first what is made of them, then the programs)
    for (const g of h.programs) if (--g.usedTimes === 0) P._releaseProgram(g); };
  return {
    keep(pictures = 300) {
      const b = books(); if (!b) return; const { N, P } = b, h = { left: pictures, states: [...N], pipelines: [...P.caches.values()], programs: ['vertex', 'fragment', 'compute'].flatMap((k) => [...(P.programs[k]?.values?.() || [])]) };
      for (const [, s] of h.states) s.usedTimes++; for (const p of h.pipelines) p.usedTimes++; for (const g of h.programs) g.usedTimes++;
      holds.push(h); while (holds.length > 2) free(holds.shift());      // (the last two worlds: there and back)
    },
    step() { for (let i = holds.length - 1; i >= 0; i--) if (--holds[i].left <= 0) free(holds.splice(i, 1)[0]); },
    drop() { while (holds.length) free(holds.pop()); },
    count() { const b = books(); return b ? { states: b.N.size, pipelines: b.P.caches.size, programs: ['vertex', 'fragment', 'compute'].reduce((n, k) => n + (b.P.programs[k]?.size || 0), 0), held: holds.length } : null; },
  };
}
