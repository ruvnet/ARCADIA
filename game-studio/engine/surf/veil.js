// What the eye sees when it is in the water itself: under a wave, or in the white of one. One rectangle laid over the picture, inside the scene, so that it is lit and toned like everything else.
//
//   const V = createVeil(E, K)      K: what the sea's shaders are made of (land/water.js)      V.set(under, white, t)  each frame      V.dispose()
//     under: the eye is below the surface (0..1); white: how far white water covers everything (0..1). Nothing is drawn, and nothing is made, until one of them is more than nothing.
//
// Under water it is light above and dark below, in the water's own colour, with bubbles drawn up through it; what is near is still seen. (How far off things are is not asked: the phone has no such picture,
// and nobody stays there longer than a breath.)
import { THREE, TSL } from '../render/lib.js';
const { float, vec2, vec3, vec4, uniform, attribute, varying, texture, mix, smoothstep, max, pow, dot, normalize, pmremTexture } = TSL;

export function createVeil(E, K) {
  const { U, scene, world } = E.three, V = { mesh: null, on: false }, under = uniform(0), white = uniform(0), time = uniform(0), wide = uniform(1);
  function make() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); const m = new THREE.NodeMaterial(), p = attribute('position', 'vec3').xy; m.name = 'veil'; m.vertexNode = vec4(p, 0.5, 1); m.transparent = true; m.depthTest = m.depthWrite = false; m.fog = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation;
    const q = varying(p), at = vec2(q.x.mul(wide), q.y), sky = pmremTexture(K.sky(), vec3(0, 1, 0), float(1)); K.envs.push(sky); const light = sky.mul(K.u.env), F = E.three.surf.froth, soft = Math.log2(F.image.width) - 4, up = q.y.mul(0.5).add(0.5);
    // bubbles rise and are carried round; clouds of foam pass before the eye
    const swirl = texture(F, at.mul(0.21).add(vec2(time.mul(0.05), time.mul(-0.09)))).level(soft).rg.sub(0.5).mul(1.6), rise = texture(F, at.mul(1.15).add(swirl.mul(0.9)).add(vec2(0, time.mul(-0.75)))).b, fine = texture(F, at.mul(3.1).add(swirl.mul(1.4)).add(vec2(0, time.mul(-1.2)))).b, cloud = texture(F, at.mul(0.52).add(swirl.mul(0.5)).add(vec2(time.mul(0.16), time.mul(-0.22)))).level(soft).b.mul(0.6).add(texture(F, at.mul(1.3).add(swirl.mul(0.8)).add(vec2(time.mul(-0.21), time.mul(-0.47)))).level(soft - 1).b.mul(0.4));
    const bubbles = smoothstep(0.62, 0.95, rise.mul(0.55).add(fine.mul(0.5))), water = K.u.glow.mul(light).mul(mix(1.1, 5.2, pow(up, 1.6))).add(K.u.colour.mul(light).mul(0.8)), sun = pow(max(dot(normalize(vec3(q.x, 1.2, 0.4)), U.sunDir), 0), 3).mul(up), body = water.add(U.sunColor.mul(K.u.glow).mul(sun).mul(0.9)), foamLight = light.mul(1.25).add(U.sunColor.mul(0.12)).mul(vec3(0.70, 0.93, 1.0)).mul(cloud.mul(0.8).add(0.5)).mul(fine.mul(0.25).add(0.9));      // (soft: the size of picture in which its lumps have run into one another. White water goes by too fast and too close for its bubbles to be seen)
    const wash = smoothstep(white.oneMinus().mul(1.15).sub(0.15), white.oneMinus().mul(1.15).add(0.2), cloud.mul(0.8).add(fine.mul(0.2))).mul(smoothstep(0, 0.12, white)), wet = under.mul(mix(0.995, 0.965, up))      /* (nearly shut: the sun on the water above is a hundred times as bright as anything down here, and a tenth of it let through showed the wave's own strips as pale bars) */, cover = max(wash, max(wet, bubbles.mul(under).mul(0.6))), col = mix(mix(body, foamLight, bubbles.mul(under).mul(0.55)), foamLight, wash);
    m.fragmentNode = vec4(mix(col, vec3(0.45, 0.445, 0.435), U.clay).mul(cover), cover); V.mesh = new THREE.Mesh(g, m); V.mesh.name = 'veil'; V.mesh.frustumCulled = false; V.mesh.renderOrder = 60; V.mesh.matrixAutoUpdate = false; world.add(V.mesh);
  }
  V.set = (a, b, t) => { V.on = (a > 0.003 || b > 0.003) && !!scene.environment && !E.SOFT; if (V.on && !V.mesh) make(); if (V.mesh) V.mesh.visible = V.on; if (!V.on) return; under.value = a; white.value = b; time.value = t % 600; const c = E.three.camera; wide.value = c.aspect || 1; };
  V.dispose = () => { if (!V.mesh) return; world.remove(V.mesh); V.mesh.geometry.dispose(); V.mesh.material.dispose(); V.mesh = null; }; return V;
}
