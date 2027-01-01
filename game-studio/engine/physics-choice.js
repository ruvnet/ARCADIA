// Which physics moves the world that is open, in a page. Rapier is there from the start and stays; Jolt (physics-jolt.js, 3.0 MB) is
// fetched the first time a world asks for it. They change over only when a world is taken down and put up again (scene.js: S.load).
//   C.fetch(name) -> a promise of true, or of false when it could not be had (C.failed says why)      C.here(name)      C.now
//   C.use(name, { gravity }) -> what is in use from now on: the one asked for if it is here, else Rapier. Jolt gives each world a fresh one of its own.
// physicsOf(doc): which one a world is played on. Its own choice (settings.physics.engine), but where somebody can ride it is Rapier: an animal's feet are found by
// asking Rapier itself what lies under them (play/steed.js)
export const physicsOf = (doc) => (doc?.settings?.physics?.engine === 'jolt' && !Object.values(doc.entities || {}).some((e) => e.c?.ride) ? 'jolt' : 'rapier');
export function createChoice(house, put) {
  let lib = null, coming = null, mine = null; const C = { now: 'rapier', failed: '' };
  C.here = (name) => name !== 'jolt' || !!lib;
  C.fetch = (name) => (name !== 'jolt' || lib ? Promise.resolve(true) : (coming ||= import('./physics-jolt.js').then(async (m) => { await m.loadJolt(); lib = m; C.failed = ''; return true; }).catch((err) => { coming = null; C.failed = String(err?.message || err).slice(0, 200) || 'it did not arrive'; return false; })));
  // (the last world is given back before the next is made: with two alive at once the library mislays its own table of types, 3 KB each time)
  C.use = (name, o) => { const old = mine; old?.free(); mine = name === 'jolt' && lib ? lib.joltPhysics(o) : null; C.now = mine ? 'jolt' : 'rapier'; if (mine || old) put(mine || house); return C.now; };
  return C;
}
