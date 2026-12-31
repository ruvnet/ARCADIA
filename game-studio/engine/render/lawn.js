// Grass that goes along. In a country without an end grass can stand only round whoever looks: a lawn of small squares, and as one is left behind it is
// sown again ahead. What stands in a square is worked out from where it is, so whoever comes back finds the same tufts.
//
//   const L = createLawn(E, { heightAt, keep(x, z) -> 0..1, tuft(x, z) -> [r, g, b, height] | null });      L.update(x, z, most ms)      L.dispose()
import { THREE } from './lib.js';
import { buildTuft } from '../mesh.js';
import { toLinear } from './geometry.js';
import { vnoise } from '../math.js';

const CELL = 8, SIZE = { minimal: [0, 0], low: [5, 70], medium: [9, 110], high: [11, 150], ultra: [13, 170] };      // how many squares a side, and tufts in each
export function createLawn(E, o) {
  const [n, per] = SIZE[E.tier] || SIZE.high; if (!n || E.SOFT) return null; const { world, mats } = E.three, count = n * n * per, inst = new Float32Array(count * 9), tuft = buildTuft(), m = tuft.length / 6, pos = new Float32Array(m * 3), tl = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) { pos.set(tuft.subarray(i * 6, i * 6 + 3), i * 3); tl.set(tuft.subarray(i * 6 + 3, i * 6 + 6), i * 3); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tl', new THREE.BufferAttribute(tl, 3)); g.instanceCount = count;
  const mat = mats.grass(inst), buf = mat.inst, mesh = new THREE.Mesh(g, mat), at = new Array(n * n).fill(null), half = (n - 1) / 2, wrap = (v) => ((v % n) + n) % n; mesh.count = count; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'lawn'; mesh.userData.unmirrored = true; world.add(mesh);
  const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  function sow(cx, cz, seat, edge) {
    for (let i = 0; i < per; i++) {
      const k = (seat * per + i) * 9, x = (cx + hash(cx, cz, i * 3 + 1)) * CELL, z = (cz + hash(cx, cz, i * 3 + 2)) * CELL, r = hash(cx, cz, i * 3 + 3), patch = 0.5 + 0.5 * Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.6), own = o.tuft?.(x, z), thick = o.keep(x, z) * (own ? 1 : 0.45 + 0.55 * patch); inst[k + 3] = 0; inst[k] = x; inst[k + 1] = -1000; inst[k + 2] = z; if (r > thick) continue;
      const v = vnoise(x * 0.4, z * 0.4), dry = Math.max(0, Math.sin(x * 0.09 + 4) * Math.sin(z * 0.11 + 2)), j = 0.86 + hash(cx, cz, i + 500) * 0.28, c = own || [0.33 + 0.17 * v + 0.16 * dry, 0.41 + 0.11 * v + 0.05 * dry, 0.18 + 0.07 * v], h = (own ? 0.52 * (own[3] || 1) : (0.20 + 0.30 * r / Math.max(0.05, thick)) * (0.8 + 0.6 * patch) + dry * 0.15) * (edge ? 0.6 : 1);
      inst[k + 1] = o.heightAt(x, z) - 0.03; inst[k + 3] = h; inst[k + 4] = hash(cx, cz, i + 900) * 6.2832; inst[k + 5] = hash(cx, cz, i + 1300) * 6.2832; for (let q = 0; q < 3; q++) inst[k + 6 + q] = toLinear(c[q] * j);
    }
    buf.addUpdateRange(seat * per * 9, per * 9); buf.needsUpdate = true;
  }
  return {
    mesh, reach: half * CELL,
    update(x, z, most = 1) {
      const t0 = performance.now(), ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), want = []; for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) { const cx = ix + i, cz = iz + j, seat = wrap(cz) * n + wrap(cx), edge = Math.max(Math.abs(i), Math.abs(j)) === half, w = at[seat]; if (!w || w[0] !== cx || w[1] !== cz) want.push([Math.hypot(i, j), cx, cz, seat, edge]); else if (w[2] && !edge) want.push([Math.hypot(i, j) + 2, cx, cz, seat, edge]); }
      if (!want.length) return 0; want.sort((a, b) => a[0] - b[0]); if (buf.updateRanges.length > 40) { buf.clearUpdateRanges(); buf.addUpdateRange(0, inst.length); } for (const [, cx, cz, seat, edge] of want) { sow(cx, cz, seat, edge); at[seat] = [cx, cz, edge]; if (performance.now() - t0 > most) break; } return performance.now() - t0;
    },
    dispose() { world.remove(mesh); g.dispose(); mat.dispose(); },
  };
}
