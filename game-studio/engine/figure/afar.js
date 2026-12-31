// People seen from afar: with a simpler surface, and posed less often. A person is the dearest thing in a picture (sixty thousand triangles,
// bound to thirty bones, worked out anew in every pass and for every map of shadows) and most of them stand at the far end of the yard.
//
//   the surface    of what is there the simplest that cannot be told from the finest where they stand (render/lod.js: choose). Those who came
//                  as files have five surfaces (E.people.versions); of everybody else the page makes simpler ones, as it does of things
//   the shadow     is thrown by a simpler surface of its own, which only the maps of shadows see
//   the pose       is worked out 30, 15 and 8 times a second beyond 15, 30 and 60 metres. Where they are and which way they face goes on
//                  moving with every picture, and whoever is played is always posed
//
//   const A = createAfar(E);  A.add(B, meshes, person)  A.drop(B)      B: a body (body.js), which asks A.due(B) before it takes a new pose
//   A.update(view)     once a frame, before the picture: view is { eye, px }, as render/crowd.js has it
// Switch: `lod`, like everything that is simpler from afar.
import { THREE } from '../render/lib.js';
import { MOVING_SHADOW } from '../render/sky.js';
import { choose, PIXELS } from '../render/lod.js';
import { most, TWIN } from '../render/purse.js';

const BEATS = [[60, 1 / 8], [30, 1 / 15], [15, 1 / 30]], GRAIN = 0.026;      // (metres: as in render/lod.js)
export function createAfar(E) {
  const all = new Map(), at = new THREE.Vector3(), worn = new WeakMap(), S = { people: 0, held: 0, saved: 0, tris: 0 }; let on = false;
  // a version as a body can wear it: a geometry of its own (the corners are shared; whole when it is let go of, or three.js would not know
  // which buffers to free: whoever still wears those corners has them sent again)
  const wear = (v, like) => { if (!v.index) return v.geometry; let g = worn.get(v); if (!g) { g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(v.geometry.attributes)) g.setAttribute(k, a); g.setIndex(v.index); g.boundingSphere = like.boundingSphere; g.boundingBox = like.boundingBox; worn.set(v, g); like.addEventListener('dispose', () => { g.dispose(); if (worn.get(v) === g) worn.delete(v); }); } return g; };
  const seen = new WeakMap(), errors = (V) => { let e = seen.get(V); if (!e) seen.set(V, e = V.filter((v) => !v.dark).map((v) => v.error)); return e; };
  function restore(r) { for (const p of r.parts) { if (p.level || p.thin) p.mesh.geometry = p.base; p.level = p.thin = 0; p.mesh.castShadow = p.cast; if (p.twin) p.twin.visible = false; } r.every = 0; }
  const A = {
    stats: S,
    add(B, meshes, person = null) { all.set(B, { B, meshes, person, parts: [], every: 0, last: -9 }); },
    drop(B) { const r = all.get(B); if (!r) return; all.delete(B); for (const p of r.parts) p.twin?.removeFromParent(); },
    due(B) { const r = all.get(B); if (!r || !r.every) return true; const p = B.root.position, h = E.hero; if (h && Math.abs(p.x - h[0]) + Math.abs(p.z - h[2]) < 0.4) return true; if (E.time - r.last < r.every && E.time >= r.last) return false; r.last = E.time; return true; },
    update(view) {
      const now = !!E.lod?.stats.on; if (now !== on) { on = now; if (!on) for (const r of all.values()) restore(r); } S.people = all.size; S.held = S.saved = S.tris = 0; if (!on) return; const limit = Math.min(1.2, PIXELS[E.tier] ?? 1), spare = most(E) > 0, look = E.three.camera.matrixWorld.elements;      // (S.tris: of those before the camera, their shadows too, as they are drawn now)
      // (a face is looked at more closely than a crate: a phone is no less exact about it)
     
      for (const r of all.values()) {
        const { B } = r; if (B.hidden || !B.root.visible && !r.parts.length) continue; if (r.parts.length !== r.meshes.length) r.parts = r.meshes.map((mesh, i) => r.parts[i] || { mesh, base: mesh.geometry, level: 0, cast: mesh.castShadow, twin: null });
        at.setFromMatrixPosition(B.root.matrixWorld); const tall = B.root.scale.x || 1, d = Math.max(0.3, Math.hypot(at.x - view.eye.x, at.y + 0.9 * tall - view.eye.y, at.z - view.eye.z) - 0.7 * tall), px = view.px / d * tall; r.every = 0; for (const [far, beat] of BEATS) if (d > far) { r.every = beat; S.held++; break; } const seen_ = d < 4 || (view.eye.x - at.x) * look[8] + (view.eye.z - at.z) * look[10] > d * 0.35;
        for (const p of r.parts) {
          const m = p.mesh; if (!p.level && m.geometry !== p.base) { p.base = m.geometry; }      // (a finer build has arrived: body.js)
          const V = r.person ? E.people.versions(r.person) : E.lod.wanted(p.base, m.material); if (!V || V.length < 2) continue; let l = choose(errors(V), px, limit, p.level); const v = V[l];
          if (l && r.person && !v.geometry) { v.want(); l = p.level; } if (l !== p.level) { m.geometry = l ? wear(V[l], p.base) : p.base; p.level = l; } S.saved += V[0].tris - V[p.level].tris;
          // (on a phone that has been given one sum for everything, somebody far off is drawn plainer still: made in the page out of the plainest that came with them, as it is done with things)
          const G = spare && r.person && p.level === V.length - 1 ? V[p.level].geometry : null, W = G && E.lod.wanted(G, m.material), was = p.thin || 0, k = W && W.length > 1 ? choose(errors(W), px, limit, was) : 0; if (k !== was || (k && m.geometry !== p.worn)) { p.thin = k; m.geometry = p.worn = k ? wear(W[k], G) : p.level ? wear(V[p.level], p.base) : p.base; } if (seen_) S.tris += (k ? W[k] : V[p.level]).tris;
          // the twin that throws the shadow: the simplest that strays less than a grain of the shadow's own picture, for what is told of a person by a shadow is little
          if (!p.cast) continue; const s = r.person ? (spare ? V.length - 1 : V.findLastIndex((q) => q.error * tall <= GRAIN)) : V.findIndex((q) => q.dark); let dark = s > 0 ? V[s] : V[V.length - 1]; if (r.person && !dark.geometry) { dark.want(); continue; } if (spare && r.person) { const Q = E.lod.wanted(dark.geometry, m.material), q = Q.find((v) => v.dark) || Q[Q.length - 1]; if (Q.length > 1) dark = q; } const g = wear(dark, p.base);
          if (!p.twin) { const t = p.twin = new THREE.SkinnedMesh(g, m.material); t.bind(m.skeleton, m.bindMatrix); t.castShadow = true; t.receiveShadow = false; t.layers.set(MOVING_SHADOW); t.boundingSphere = m.boundingSphere; t.boundingBox = m.boundingBox; t.userData = m.userData; t.name = 'shadow'; m.parent.add(t); }
          if (p.twin.geometry !== g) p.twin.geometry = g; if (p.twin.material !== m.material) p.twin.material = m.material; p.twin.visible = m.visible && !(spare && d > TWIN); m.castShadow = false; if (p.twin.visible && d < TWIN) S.tris += dark.tris || 0;
        }
      }
    },
  };
  return A;
}
