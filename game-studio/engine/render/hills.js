// Shaped ground as something to stand behind. The ground is one surface with nothing under it, so a pillar that ends below the lowest
// ground over it can only be met by somebody's eye after the ground has been: whatever such a pillar hides, the hill hides. Pillars are
// put only where they do some good: along the ridges as the eye sees them, where the land beyond dips out of sight.
//
//   const H = createHills(terrain);      // engine/terrain.js: only its field() is asked for
//   H.ridges(eye, yaw, wide, put)        yaw, wide: the middle and the width of the view, in radians. put(x, y, z, half, tall) for each pillar
const NEAR = 14, STEP = 0.8, RAYS = 56, DROP = 0.006;      // metres before the eye that are left out; how far apart along a ray it looks, in blocks; rays across the view; how much lower, as a slope, the land beyond must lie

export function createHills(T) {
  const { n, heights, size } = T.field(), cell = size / n, w = Math.max(1, Math.round(8 / cell)), N = Math.floor(n / w), side = w * cell, low = new Float32Array(N * N).fill(Infinity), top = new Float32Array(N * N), half = size / 2, far = Math.min(size * 1.2, 700);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { let m = Infinity; for (let a = i * w; a <= (i + 1) * w; a++) for (let b = j * w; b <= (j + 1) * w; b++) m = Math.min(m, heights[b + a * (n + 1)]); low[i * N + j] = m; }
  // (a pillar is two blocks wide and stands at every block, so that neighbours overlap and leave no crack between them)
  const last = N - 1; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = Math.min(last, i + 1), b = Math.min(last, j + 1); top[i * N + j] = Math.min(low[i * N + j], low[a * N + j], low[i * N + b], low[a * N + b]) - 0.08; }
  const mark = new Int32Array(N * N); let turn = 0;
  return { side,
    ridges(eye, yaw, wide, put) {
      turn++; let count = 0; if (N < 3) return 0;
      for (let r = 0; r < RAYS; r++) {
        const a = yaw + ((r + 0.5) / RAYS - 0.5) * wide, dx = Math.sin(a), dz = Math.cos(a); let best = -Infinity, at = -1;
        for (let d = NEAR + side; d < far; d += side * STEP) {
          const i = Math.floor((eye[0] + dx * d + half) / side), j = Math.floor((eye[2] + dz * d + half) / side); if (i < 0 || j < 0 || i >= last || j >= last) { if (at >= 0 && (Math.abs(eye[0] + dx * d) > half + side || Math.abs(eye[2] + dz * d) > half + side)) { best = Infinity; } if (best === Infinity) break; continue; }
          const k = i * N + j, s = (top[k] - eye[1]) / d; if (s >= best) { best = s; at = k; } else if (at >= 0 && s < best - DROP && mark[at] !== turn) { mark[at] = turn; count++; const x = Math.floor(at / N), z = at % N; put(-half + (x + 1) * side, top[at] - 40, -half + (z + 1) * side, side, 40); } }
        // (the last ridge before the edge of the land hides what stands beyond it, if anything does)
        if (at >= 0 && mark[at] !== turn) { mark[at] = turn; count++; const x = Math.floor(at / N), z = at % N; put(-half + (x + 1) * side, top[at] - 40, -half + (z + 1) * side, side, 40); }
      }
      return count;
    } };
}
