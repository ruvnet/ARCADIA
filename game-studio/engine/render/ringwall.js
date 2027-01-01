// The ring that closes on a last-one-standing game (play/game.js: G.ring), as a wall of light that stands on the land: its foot follows the
// ground all the way round, houses and hills stand before and behind it, and it thins out upwards. Whoever walks through it sees it part.
//   const W = createRingWall(E, world);
//   W.show({ x, z, r }, heightAt)      every frame; null puts it away. The land under it is asked for again only when the ring has moved
import { THREE, TSL } from './lib.js';
import { vnoise } from './materials.js';
const { attribute, vec2, vec3, uniform, varying, positionWorld, cameraPosition, length, clamp, exp, smoothstep, sin, mix, fract, abs } = TSL;
const SIDES = 192, TALL = 17, SUNK = 0.5;      // corners round it (two metres apart where it is widest); how high it stands; how deep its foot goes into the ground, for what lies between two corners

export function createRingWall(E, world) {
  const W = { on: false, laid: 0 }; let mesh = null, was = [1e9, 1e9, 1e9], pos = null; const clock = uniform(0);
  function make() {
    const g = new THREE.BufferGeometry(), n = SIDES + 1, up = new Float32Array(n * 3 * 2), ix = []; pos = new Float32Array(n * 3 * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const o = (i * 3 + k) * 2; up[o] = i / SIDES; up[o + 1] = [-SUNK, 1.4, TALL][k]; if (i < SIDES && k < 2) { const a = i * 3 + k, b = a + 3; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
    const p = new THREE.BufferAttribute(pos, 3); p.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', p); g.setAttribute('aRing', new THREE.BufferAttribute(up, 2)); g.setIndex(ix);
    const m = new THREE.MeshBasicNodeMaterial(); m.name = 'ring wall'; m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.fog = false;
    const q = varying(attribute('aRing', 'vec2'), 'vRing'), h = q.y, along = abs(q.x.mul(2).sub(1)).mul(uniform(SIDES)), near = length(positionWorld.sub(cameraPosition));
    // (along: there and back, so that what is drawn on it meets itself where the ring closes)
    // light runs up it in streaks, and a slow swell goes round
    const streak = vnoise(vec2(along.mul(1.7), h.mul(0.32).sub(clock.mul(1.25)))), fine = vnoise(vec2(along.mul(6.1), h.mul(0.5).sub(clock.mul(2.3)))), swell = sin(along.mul(0.22).add(clock.mul(0.7))).mul(0.18).add(0.82);
    const body = exp(h.max(0).mul(-0.17)).mul(smoothstep(TALL * 0.45, TALL, h).oneMinus()), foot = exp(abs(h.sub(0.02)).mul(-4.2)), rise = fract(h.mul(0.11).sub(clock.mul(0.16)).add(vnoise(vec2(along.mul(0.35), 3)).mul(0.6))), band = smoothstep(0.86, 1, rise).mul(body);
    m.opacityNode = clamp(body.mul(streak.mul(0.34).add(fine.mul(0.16)).add(0.10)).mul(swell).add(foot.mul(0.85)).add(band.mul(0.16)), 0, 0.92).mul(smoothstep(0.25, 2.6, near));
    m.colorNode = mix(vec3(0.10, 0.36, 0.95), vec3(0.55, 0.92, 1.25), clamp(foot.add(streak.mul(fine).mul(body)), 0, 1)).mul(foot.mul(1.3).add(1)); 
    mesh = new THREE.Mesh(g, m); mesh.name = 'ring wall'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 6; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.userData.keep = true; world.add(mesh);
  }
  function lay(R, heightAt) {
    was = [R.x, R.z, R.r]; W.laid++; for (let i = 0; i <= SIDES; i++) { const a = (i % SIDES) / SIDES * Math.PI * 2, x = R.x + Math.sin(a) * R.r, z = R.z + Math.cos(a) * R.r, y = heightAt(x, z); for (let k = 0; k < 3; k++) { const o = (i * 3 + k) * 3; pos[o] = x; pos[o + 1] = y + [-SUNK, 1.4, TALL][k]; pos[o + 2] = z; } } mesh.geometry.attributes.position.needsUpdate = true;
  }
  W.show = (R, heightAt = () => 0) => {
    W.on = !!R; if (!R) { if (mesh) mesh.visible = false; return; } if (!mesh) make();
    if (Math.abs(R.x - was[0]) + Math.abs(R.z - was[1]) + Math.abs(R.r - was[2]) > 0.02) lay(R, heightAt); clock.value = E.time % 1000; mesh.visible = true;
  };
  W.dispose = () => { if (!mesh) return; world.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null; was = [1e9, 1e9, 1e9]; };
  return W;
}
