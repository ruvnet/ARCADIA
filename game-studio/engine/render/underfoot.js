// The dark under whatever stands on something: a soft patch where a foot, a wheel or the bottom of a crate shuts out the light of the sky. Where the
// picture works out ambient occlusion for itself this is not needed; where that is off (on Low) it is what keeps people and things from seeming to
// hover, above all in the shade, where the sun draws no shadow. Every patch of a world is one flat card, and all of them are drawn in one go.
//   const U = createUnderfoot(E, world);      (world: the group it is drawn in)
//   U.on                        is it to be drawn just now? (nobody need work out who stands where if not)
//   U.still(patches)            what stands where it is, handed over once: [{ x, y, z, hx, hz, c, s, r, soft, dark, sx, sz }]
//   U.moving(patches)           who and what moves, handed over every frame
// A patch is a rectangle (half sides hx, hz, turned so that c and s are the cosine and sine of its yaw) or a round (r), or both: a rectangle with round
// corners. soft: how far beside the thing it still shows; dark: 0..1; sx, sz: how steeply the ground rises along x and z.
import { THREE, TSL } from './lib.js';
const { attribute, vec2, vec3, float, uniform, varying, positionView, cameraPosition, max, min, abs, length, clamp, exp, smoothstep } = TSL;
const N = 12, MOVERS = 96, SEEN = 46;      // numbers a patch; how many that move; metres from the eye at which it has faded away

export function createUnderfoot(E, world) {
  const U = { on: false, count: 0, group: null }; let still = null, moving = null, mat = null; const fog = uniform(0);
  function material() {
    const m = new THREE.MeshBasicNodeMaterial(); m.name = 'underfoot'; m.transparent = true; m.depthWrite = false; m.fog = false; m.toneMapped = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
    const a = attribute('uA', 'vec4'), b = attribute('uB', 'vec4'), c = attribute('uC', 'vec4'), p = attribute('position', 'vec3').xz;      // a: where, how dark   b: half sides, cosine and sine   c: round, soft, and how the ground lies
    const half = b.xy.add(c.x).add(c.y), at = p.mul(half), dx = at.x.mul(b.z).add(at.y.mul(b.w)), dz = at.y.mul(b.z).sub(at.x.mul(b.w)), away = length(vec2(a.x, a.z).sub(cameraPosition.xz));
    m.positionNode = vec3(a.x.add(dx), a.y.add(dx.mul(c.z)).add(dz.mul(c.w)).add(0.012).add(away.mul(0.0011)), a.z.add(dz));
    const q = varying(at, 'vAt'), h = varying(b.xy, 'vHalf'), rs = varying(vec3(c.x, c.y, a.w), 'vRound'), e = abs(q).sub(h), d = length(max(e, 0)).add(min(max(e.x, e.y), 0)).sub(rs.x);      // how far outside the thing this point lies
    const k = clamp(float(1).sub(d.add(rs.y.mul(0.3)).div(rs.y.mul(1.3))), 0, 1), z = positionView.length();
    m.colorNode = vec3(0); m.opacityNode = k.mul(k).mul(rs.z).mul(smoothstep(SEEN, SEEN * 0.6, z)).mul(exp(z.mul(fog).mul(z.mul(fog)).negate())); return m;
  }
  const card = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); return g; };
  function sheet(room, often) {
    const g = new THREE.InstancedBufferGeometry(), k = card(); g.setAttribute('position', k.getAttribute('position')); g.setIndex(k.index); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(room * N), N); if (often) buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('uA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('uB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.setAttribute('uC', new THREE.InterleavedBufferAttribute(buf, 4, 8)); g.instanceCount = 0;
    const m = new THREE.Mesh(g, (mat ||= material())); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = -5; m.matrixAutoUpdate = false; m.visible = false; m.name = 'underfoot'; m.userData.keep = true; if (!U.group) { U.group = new THREE.Group(); U.group.name = 'underfoot'; world.add(U.group); } U.group.add(m); return { m, g, buf, room };
  }
  function lay(S, list) {
    const F = S.buf.array; let n = 0; for (const t of list) { if (n >= S.room) break; const o = n++ * N; F[o] = t.x; F[o + 1] = t.y; F[o + 2] = t.z; F[o + 3] = t.dark ?? 0.6; F[o + 4] = t.hx || 0; F[o + 5] = t.hz || 0; F[o + 6] = t.c ?? 1; F[o + 7] = t.s || 0; F[o + 8] = t.r || 0; F[o + 9] = t.soft ?? 0.25; F[o + 10] = t.sx || 0; F[o + 11] = t.sz || 0; }
    S.buf.needsUpdate = true; S.g.instanceCount = n; S.m.visible = n > 0; return n;
  }
  U.still = (list) => { if (!list?.length) { if (still) { still.g.instanceCount = 0; still.m.visible = false; } return; } if (!still || still.room < list.length) { if (still) { U.group.remove(still.m); still.g.dispose(); } still = sheet(Math.ceil(list.length * 1.25) + 16, false); } lay(still, list); };
  U.moving = (list) => { if (!moving) { if (!list.length) return; moving = sheet(MOVERS, true); } lay(moving, list); };
  // once a frame, before the picture is drawn
  U.step = () => { fog.value = E.tech.on('fog') ? E.look.fog || 0 : 0; if (U.group) U.group.visible = U.on; U.count = U.on ? (still?.g.instanceCount || 0) + (moving?.m.visible ? moving.g.instanceCount : 0) : 0; };
  U.clear = () => { U.still(null); if (moving) { moving.g.instanceCount = 0; moving.m.visible = false; } };
  return U;
}
