# mhr.py: reads the converted arrays of Meta's Momentum Human Rig (rig.npz, lod<N>.npz; Apache 2.0) and works out its rest shape for a given identity, with our own numpy.
# Licence of this file: Apache License 2.0 (cast/kit-LICENSE.txt). It re-states, in numpy, arithmetic of MHR's own mhr/_torch_rig.py, Copyright (c) Meta Platforms, Inc. and affiliates; changed: rewritten for numpy, rest pose only.
# The arithmetic follows the rig as its authors publish it (github.com/facebookresearch/MHR, mhr/_torch_rig.py): a joint's state is (translation, quaternion xyzw, scale);
# local = (offset + t, prerotation * euler_xyz(r), 2 ** s); states chain parent * child; a point is skinned by sum of w * (state * inverse_bind)(point).
import numpy as np
D = '/home/claude/dl/mhr/assets/x/'
def qmul(a, b):
    x1, y1, z1, w1 = np.moveaxis(a, -1, 0); x2, y2, z2, w2 = np.moveaxis(b, -1, 0)
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)
def qrot(q, v):
    q = q / np.linalg.norm(q, axis=-1, keepdims=True); a = q[..., :3]; s = q[..., 3:]; c = np.cross(a, v); return v + 2 * (s * c + np.cross(a, c))
def euler(e):
    r, p, y = np.moveaxis(e, -1, 0); cy, sy, cp, sp, cr, sr = np.cos(y / 2), np.sin(y / 2), np.cos(p / 2), np.sin(p / 2), np.cos(r / 2), np.sin(r / 2)
    return np.stack([sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy, cr * cp * cy + sr * sp * sy], -1)
def smul(a, b):
    qa = a[..., 3:7] / np.linalg.norm(a[..., 3:7], axis=-1, keepdims=True); qb = b[..., 3:7] / np.linalg.norm(b[..., 3:7], axis=-1, keepdims=True)
    return np.concatenate([a[..., :3] + a[..., 7:] * qrot(qa, b[..., :3]), qmul(qa, qb), a[..., 7:] * b[..., 7:]], -1)
class Rig:
    def __init__(s):
        r = np.load(D + 'rig.npz', allow_pickle=False); s.names = [str(n) for n in r['joint_names']]; s.parent = r['joint_parents'].astype(int); s.off = r['joint_offsets'].astype(float); s.pre = r['joint_prerotations'].astype(float)
        s.PT = r['parameter_transform'].astype(float); s.pnames = [str(n) for n in r['parameter_names']]; s.scaling = r['scaling_parameters']; s.ibp = r['inverse_bind_pose'].astype(float)
        s.fk = r['fk_indices']; s.fks = [int(x) for x in r['fk_sizes']]; s.J = len(s.names); s.ix = {n: i for i, n in enumerate(s.names)}; s.px = {n: i for i, n in enumerate(s.pnames)}
    def states(s, mp):                                            # the world state of every joint for the model's parameters (321 numbers)
        jp = (s.PT @ mp).reshape(s.J, 7); loc = np.concatenate([jp[:, :3] + s.off, qmul(s.pre, euler(jp[:, 3:6])), np.exp(0.6931471824645996 * jp[:, 6:])], -1); res = loc.copy(); at = 0
        for n in s.fks:
            ch, pa = s.fk[0, at:at + n], s.fk[1, at:at + n]; at += n; res[ch] = smul(res[pa], res[ch])
        return res
    def params(s, **kw):
        mp = np.zeros(len(s.pnames)); 
        for k, v in kw.items(): mp[s.px[k]] = v
        return mp
class Lod:
    def __init__(s, n, rig):
        L = np.load(D + f'lod{n}.npz', allow_pickle=False); s.n = n; s.rig = rig; s.base = L['base_shape'].astype(float); s.SV = L['shape_vectors']; s.F = L['faces'].astype(int); s.UV = L['texcoords'].astype(float); s.UF = L['texcoord_faces'].astype(int)
        s.si = L['skin_indices'].astype(int); s.sw = L['skin_weights'].astype(float)
    def rest(s, ident=None, mp=None, expr=None):                 # (points, joint positions) at rest: identity (45), expression (72), model parameters (scales)
        v = s.base.copy()
        if ident is not None: v = v + np.tensordot(np.asarray(ident, float), s.SV[:len(ident)].astype(float), 1)
        if expr is not None: v = v + np.tensordot(np.asarray(expr, float), s.SV[45:45 + len(expr)].astype(float), 1)
        st = s.rig.states(np.zeros(len(s.rig.pnames)) if mp is None else mp); js = smul(st, s.rig.ibp); out = np.zeros_like(v)
        for c in range(s.si.shape[1]):
            j = s.si[:, c]; w = s.sw[:, c:c + 1]; out += w * (js[j, :3] + qrot(js[j, 3:7], js[j, 7:] * v))
        return out, st[:, :3]
