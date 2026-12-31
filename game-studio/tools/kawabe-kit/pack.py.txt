# pack.py: the body in the game's own form (js/cast.js readBody): 32 bytes a point, then lists of 16-bit corners, the finest first.
import numpy as np, gzip, base64, io, json, ctypes
from scipy.spatial import cKDTree
from shape import *
def split(F, UF, UV):                                             # one point for each pair of (place on the body, place on the paint)
    pairs = np.stack([F.reshape(-1), UF.reshape(-1)], 1); uniq, inv = np.unique(pairs, axis=0, return_inverse=True); return uniq[:, 0], UV[uniq[:, 1]], inv.reshape(-1, 3)
def coarser(V, pv, puv, Vl, Fl, UVl, UFl, skip):                  # a coarser copy of the body, drawn with the fine one's own points: each corner goes to the nearest of them that lies on the same piece of the paint
    tree = cKDTree(V); _, near = tree.query(Vl); by = {}
    for i, v in enumerate(pv): by.setdefault(int(v), []).append(i)
    out = []
    for f, uf in zip(Fl, UFl):
        b = [int(near[v]) for v in f]
        if len(set(b)) < 3 or all(x in skip for x in b) or any(x not in by for x in b): continue
        out.append([min(by[bv], key=lambda p: ((puv[p] - UVl[u]) ** 2).sum()) for bv, u in zip(b, uf)])
    return np.array(out)
def centres(V, F, W):                                             # centres of rotation (tools/skeleton/cor.c)
    ct = V[F].mean(1).astype('f4'); ar = (np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2).astype('f4'); wt = np.ascontiguousarray(W[F].mean(1).astype('f4')); C = np.zeros((len(V), 4), 'f4'); fp = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float)); wv = np.ascontiguousarray(W.astype('f4'))
    ctypes.CDLL('/tmp/cor.so').cor(len(V), len(F), W.shape[1], fp(wv), fp(wt), fp(ct), fp(ar), fp(C)); none = C[:, 3] == 0; return np.where(none[:, None], V, C[:, :3])
def record(P, N, U, W, C, kit=False):                          # kit: marks the points as the kit's own (the game's shader then lets their paint be cut out, and warms their skin)
    o = np.argsort(-W, 1)[:, :4]; q = np.take_along_axis(W, o, 1); q8 = np.round(q / q.sum(1, keepdims=True) * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); R = 2.0
    rec = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4), ('c', '<i2', 4)]); rec['p'][:, :3] = np.clip(np.round(P / R * 32767), -32767, 32767); rec['n'][:, :3] = np.round(N * 127); rec['u'] = np.round(np.clip(U, 0, 1) * 65535); rec['j'] = o; rec['w'] = q8; rec['c'][:, :3] = np.clip(np.round(C / R * 32767), -32767, 32767); rec['p'][:, 3] = -32767 if kit else 0; return rec
B64 = lambda b: base64.b64encode(b).decode()
def write(path, note, head, rec, lists, skin_bytes, extra=''):
    raw = rec.tobytes() + b''.join(np.asarray(i, '<u2').reshape(-1).tobytes() for i in lists); head = dict(head); head.update(v=len(rec), i=[int(np.asarray(i).size) for i in lists], stride=32)
    open(path, 'w').write(f"// {note}\nexport const BODY = " + json.dumps(head, separators=(',', ':'))[:-1] + ",mesh:'" + B64(gzip.compress(raw, 9)) + "',skin:'" + B64(skin_bytes) + "'};\n" + extra)
    return len(raw)
