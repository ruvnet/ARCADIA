// Soft things on Jolt: a sheet of cloth held along an edge, and a ball full of air (soft/sheet.js says what they are made of). Each is a net of
// points with weight, tied by threads that hardly stretch, that the wind pushes and that lies against whatever solid it meets.
//
//   const S = P.soft({ made: sheetOf({...}) | netOf(r), pos, quat, cloth, firm (0..1), mass, friction, bounce, owner })
//   S.points (three numbers a point, in the world), S.before (the same a step ago): brought up to date by every step of the world
//   S.wind(x, y, z)  the air that blows on it from now on, m/s     S.awake()     S.push([x, y, z])  a shove, m/s     S.destroy()
import { CLOTHS } from '../soft/sheet.js';

const AIRLESS = [0, 0, 0], AIR = 1.2;      // a cubic metre of it, in kilograms

export function createSoft(W, P, o) {
  const { J, sys, at } = W, M = o.made, n = M.count, sheet = M.kind === 'sheet', C = CLOTHS[M.cloth] || CLOTHS.cotton, firm = o.firm ?? 0.5, q = o.quat || { x: 0, y: 0, z: 0, w: 1 }, [px, py, pz] = o.pos || [0, 0, 0], BI = sys.GetBodyInterface();
  const mass = o.mass ?? (sheet ? M.size[0] * M.size[1] * C.weight : 0.6), each = mass / n, shared = new J.SoftBodySharedSettings(), v = new J.SoftBodySharedSettingsVertex(), f3 = new J.Float3(0, 0, 0);
  for (let i = 0; i < n; i++) { f3.x = M.rest[i * 3]; f3.y = M.rest[i * 3 + 1]; f3.z = M.rest[i * 3 + 2]; v.mPosition = f3; v.mInvMass = M.held[i] ? 0 : 1 / each; shared.mVertices.push_back(v); } J.destroy(v); J.destroy(f3);
  for (let i = 0; i < M.faces.length; i += 3) { const f = new J.SoftBodySharedSettingsFace(M.faces[i], M.faces[i + 1], M.faces[i + 2], 0); shared.AddFace(f); J.destroy(f); }
  const how = new J.SoftBodySharedSettingsVertexAttributes(); how.mCompliance = sheet ? 2e-6 : 4e-6 + 6e-5 * (1 - firm); how.mShearCompliance = sheet ? 2e-5 : how.mCompliance; how.mBendCompliance = sheet ? C.bend * (1.6 - 1.2 * firm) * 40 : 1e-3; if (sheet && M.held.some(Boolean)) { how.mLRAType = J.SoftBodySharedSettings_ELRAType_EuclideanDistance; how.mLRAMaxDistanceMultiplier = 1.02; }
  shared.CreateConstraints(how, 1, sheet ? J.SoftBodySharedSettings_EBendType_Distance : J.SoftBodySharedSettings_EBendType_None); shared.Optimize(); J.destroy(how);

  const s = new J.SoftBodyCreationSettings(shared, J.wrapPointer(W.R(px, py, pz), J.RVec3), J.wrapPointer(W.Q(q.x, q.y, q.z, q.w), J.Quat), W.layer.SOFT), hangs = M.held.some(Boolean);
  s.mNumIterations = sheet ? 3 : 4; s.mLinearDamping = sheet ? 0.25 : 0.15; s.mFriction = o.friction ?? (sheet ? 0.4 : 0.6); s.mRestitution = o.bounce ?? 0; s.mVertexRadius = sheet ? 0.012 : 0.004; s.mUpdatePosition = !hangs; s.mFacesDoubleSided = sheet; s.mMaxLinearVelocity = 60;
  if (!sheet) { const V = 4.18879 * M.radius ** 3; s.mPressure = V * (mass * 9.81 / (M.radius * M.radius)) * (0.7 + 7 * firm * firm) * 2.2; }      // (softer: it sits down under its own weight as a half-blown ball does; firmer: hardly)
  const body = J.wrapPointer(at(BI.CreateSoftBody(s)), J.Body); J.destroy(s); if (!at(body)) throw new Error('more bodies than this world can hold'); BI.AddBody(body.GetID(), J.EActivation_Activate);
  const ptr = at(body), own = J.castObject(body.GetMotionProperties(), J.SoftBodyMotionProperties), list = own.GetVertices(), first = at(list.at(0)), step = n > 1 ? at(list.at(1)) - first : 0, T = J.SoftBodyVertexTraits.prototype, AT = T.get_mPositionOffset() + first, GO = T.get_mVelocityOffset() + first, stride = step >> 2, F = M.faces, share = 1 / (3 * each);

  const S = { made: M, points: new Float32Array(n * 3), before: new Float32Array(n * 3), owner: o.owner || null, mass, blows: null, moved: true };
  const read = () => { const H = J.HEAPF32, b = ptr >> 2, x = H[b], y = H[b + 1], z = H[b + 2], qx = H[b + 4], qy = H[b + 5], qz = H[b + 6], qw = H[b + 7], Q = S.points, turned = Math.abs(qw) < 0.999999; let p = AT >> 2;
    for (let i = 0; i < n * 3; i += 3, p += stride) { let a = H[p], c = H[p + 1], d = H[p + 2]; if (turned) { const tx = 2 * (qy * d - qz * c), ty = 2 * (qz * a - qx * d), tz = 2 * (qx * c - qy * a), A = a + qw * tx + qy * tz - qz * ty, B = c + qw * ty + qz * tx - qx * tz; d = d + qw * tz + qx * ty - qy * tx; a = A; c = B; } Q[i] = x + a; Q[i + 1] = y + c; Q[i + 2] = z + d; } };
  S.awake = () => body.IsActive();
  S.wake = () => { if (!body.IsActive()) BI.ActivateBody(body.GetID()); };
  S.rest = () => { S.blows = null; if (body.IsActive()) BI.DeactivateBody(body.GetID()); };      // it hangs as it is, and costs nothing, until something touches it or the wind is given back
  S.wind = (x, y, z) => { S.blows = [x, y, z]; };
  S.push = (d) => { const H = J.HEAPF32; let p = GO >> 2; for (let i = 0; i < n; i++, p += stride) if (!M.held[i]) { H[p] += d[0]; H[p + 1] += d[1]; H[p + 2] += d[2]; } S.wake(); };
  S.middle = () => { const Q = S.points; let x = 0, y = 0, z = 0; for (let i = 0; i < n * 3; i += 3) { x += Q[i]; y += Q[i + 1]; z += Q[i + 2]; } return [x / n, y / n, z / n]; };
  // The air pushes a face along its normal, by the square of how fast it goes through it, and drags a little along it. (The points' speeds
  // are written straight into the library's memory: a call for each of a thousand triangles would cost more than the cloth does.)
  let calm = 0, lies = 0;
  const part = {
    before(dt) {
      S.before.set(S.points); if (!sheet) return; const w = S.blows || AIRLESS, blows = w[0] * w[0] + w[1] * w[1] + w[2] * w[2] > 0.01; if (blows) S.wake(); else if (!body.IsActive()) return;      // (still air holds back what swings)
      const H = J.HEAPF32, Q = S.points, k = 0.5 * AIR * C.air * dt * share, g = GO >> 2;
      for (let i = 0; i < F.length; i += 3) {
        const a = F[i] * 3, b = F[i + 1] * 3, c = F[i + 2] * 3, A = g + F[i] * stride, B = g + F[i + 1] * stride, D = g + F[i + 2] * stride;
        const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) continue;
        const rx = w[0] - (H[A] + H[B] + H[D]) / 3, ry = w[1] - (H[A + 1] + H[B + 1] + H[D + 1]) / 3, rz = w[2] - (H[A + 2] + H[B + 2] + H[D + 2]) / 3, through = (rx * nx + ry * ny + rz * nz) / l, area = l / 2, f = Math.max(-0.6, Math.min(0.6, k * area * Math.abs(through) * through)) / l, drag = Math.min(0.2, k * area * 0.10 * Math.sqrt(rx * rx + ry * ry + rz * rz));
        const dx = nx * f + rx * drag, dy = ny * f + ry * drag, dz = nz * f + rz * drag;
        if (!M.held[F[i]]) { H[A] += dx; H[A + 1] += dy; H[A + 2] += dz; } if (!M.held[F[i + 1]]) { H[B] += dx; H[B + 1] += dy; H[B + 2] += dz; } if (!M.held[F[i + 2]]) { H[D] += dx; H[D + 1] += dy; H[D + 2] += dz; }
      }
    },
    after(dt) {
      S.moved = body.IsActive(); if (!S.moved) return; read(); if (sheet) return;
      // A ball that lies on something is held back a little by its own give (0.8 m/s in a second), and let come to rest when it hardly moves: its
      // net of points is never quite even, and would roll it along for ever.
      const Q = S.points, B = S.before; let x = 0, y = 0, z = 0, most = 0; for (let i = 0; i < n * 3; i += 3) { const a = Q[i] - B[i], b = Q[i + 1] - B[i + 1], c = Q[i + 2] - B[i + 2]; x += a; y += b; z += c; most = Math.max(most, a * a + b * b + c * c); }
      const drift = Math.hypot(x, z) / n / dt, lift = Math.abs(y) / n / dt; lies = lift < 0.45 ? lies + dt : 0; if (lies < 0.07) { calm = 0; return; }
      calm = drift < 0.4 && lift < 0.12 ? calm + dt : 0; const H = J.HEAPF32, k = Math.min(calm > 0.25 ? 0.84 : 1, Math.max(0, 1 - 0.8 * dt / Math.max(drift, 0.02))), ky = calm > 0.6 ? 0.94 : 1; let p = GO >> 2; for (let i = 0; i < n; i++, p += stride) { H[p] *= k; H[p + 1] *= ky; H[p + 2] *= k; } if (calm > 0.9 && Math.sqrt(most) / dt < 0.14) BI.DeactivateBody(body.GetID());
    },
    destroy() { if (!W.parts.delete(part)) return; BI.RemoveBody(body.GetID()); BI.DestroyBody(body.GetID()); },
  };
  read(); S.before.set(S.points); W.parts.add(part); S.destroy = part.destroy; return S;
}
