# shape.py: from Meta's open body (tools/mhr.py) to the game's measure: the one T-pose everybody in the game shares (arms level along x, palms down, legs straight down, feet at y = 0),
# the game's 26 joints, and its size. Everything here is plain numpy; nothing of the body's own files is run.
import numpy as np
from mhr import Rig, Lod
BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftFingers', 'LeftTips', 'RightFingers', 'RightTips']
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20, 9, 22, 13, 24]; B = {n: i for i, n in enumerate(BONES)}
def between(a, b):                                                # the shortest turn that takes direction a to direction b
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; V = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + V + V @ V / (1 + c)
def frame(x, up):                                                 # a turn whose first column is x and whose second is as near to up as that allows
    x = x / np.linalg.norm(x); y = up - x * (up @ x); y /= np.linalg.norm(y); return np.stack([x, y, np.cross(x, y)], 1)
def owner(n):                                                     # which of the game's joints one of the body's 127 belongs to
    sd = {'l': 'Left', 'r': 'Right'}.get(n[0]) if n[1] == '_' else None; k = n[2:]
    if sd is None:
        if n in ('body_world', 'root', 'c_spine0'): return 'Hips'
        if n == 'c_spine1': return 'Spine02'
        if n == 'c_spine2': return 'Spine01'
        if n == 'c_spine3': return 'Spine'
        if n.startswith('c_neck'): return 'neck'
        return 'Head'                                              # head, jaw, teeth, tongue
    if 'eye' in k: return 'Head'
    if k == 'clavicle': return sd + 'Shoulder'
    if k.startswith('uparm'): return sd + 'Arm'
    if k.startswith('lowarm') or k == 'wrist_twist': return sd + 'ForeArm'
    if k == 'wrist' or k.startswith('thumb') or k == 'pinky0': return sd + 'Hand'
    for f in ('index', 'middle', 'ring', 'pinky'):
        if k.startswith(f): return sd + ('Fingers' if k[len(f):] == '1' else 'Tips')
    if k.startswith('upleg'): return sd + 'UpLeg'
    if k.startswith('lowleg'): return sd + 'Leg'
    if k == 'ball': return sd + 'ToeBase'
    return sd + 'Foot'                                             # foot and the three joints of the ankle
class Kit:
    def __init__(s, lod=2, tall=1.66, ident=None):
        s.rig = Rig(); s.L = Lod(lod, s.rig); r = s.rig; s.own = np.array([B[owner(n)] for n in r.names]); s.order = []; ch = {}
        for i, p in enumerate(r.parent): ch.setdefault(int(p), []).append(i)
        st = [0]
        while st: i = st.pop(0); s.order.append(i); st += ch.get(i, [])
        s.W8 = np.zeros((len(s.L.base), r.J))
        for c in range(s.L.si.shape[1]): np.add.at(s.W8, (np.arange(len(s.L.base)), s.L.si[:, c]), s.L.sw[:, c])
        s.ident = np.zeros(45) if ident is None else np.asarray(ident, float); s.tall = tall; s.A = None; v, j = s.L.rest(s.ident); s.A = s.turns(j); V, Q = s.pose(v, j)
        foot = s.W8[:, [r.ix[k] for k in ('l_foot', 'r_foot', 'l_ball', 'r_ball', 'l_subtalar', 'r_subtalar', 'l_talocrural', 'r_talocrural', 'l_transversetarsal', 'r_transversetarsal')]].sum(1) > .5
        s.gy = np.quantile(V[foot, 1], .01); s.S = tall / (V[:, 1].max() - s.gy); s.cz = (Q[r.ix['l_upleg'], 2] + Q[r.ix['r_upleg'], 2]) / 2
        W = np.zeros((len(V), 26)); np.add.at(W.T, s.own, s.W8.T); o = np.argsort(-W, 1)
        for c in range(4, 26): W[np.arange(len(W)), o[:, c]] = 0
        W[W < .012] = 0; s.W = W / W.sum(1, keepdims=True)
    def turns(s, J):                                              # the turn every one of the body's joints needs to come into the shared T-pose
        r = s.rig; ix = r.ix; A = [None] * r.J; X = np.array([1., 0, 0]); Y = np.array([0, 1., 0])
        for sd, x in (('l', X), ('r', -X)):
            a, f, w = [J[ix[f'{sd}_{k}']] for k in ('uparm', 'lowarm', 'wrist')]; A[ix[f'{sd}_uparm']] = between(f - a, x); A[ix[f'{sd}_lowarm']] = between(w - f, x)
            m, i1, p1 = [J[ix[f'{sd}_{k}']] for k in ('middle1', 'index1', 'pinky1')]; back = np.cross(i1 - w, p1 - w) * (1 if sd == 'l' else -1); back = back if back[1] > 0 else -back       # the back of the hand
            A[ix[f'{sd}_wrist']] = frame(x, Y) @ frame(m - w, back).T
            u, l, o = [J[ix[f'{sd}_{k}']] for k in ('upleg', 'lowleg', 'foot')]; A[ix[f'{sd}_upleg']] = between(l - u, -Y); A[ix[f'{sd}_lowleg']] = between(o - l, -Y); A[ix[f'{sd}_foot']] = np.eye(3)
        for i in s.order:
            if A[i] is None: A[i] = np.eye(3) if r.parent[i] < 0 or r.names[i] in ('root', 'c_spine0') else A[r.parent[i]]
        return np.array(A)
    def pose(s, v, J):                                            # the body's points and joints, turned into the T-pose with its own weights
        r = s.rig; Q = J.copy()
        for i in s.order:
            p = r.parent[i]
            if p >= 0: Q[i] = Q[p] + s.A[p] @ (J[i] - J[p])
        out = np.zeros_like(v)
        for c in range(s.L.si.shape[1]):
            j = s.L.si[:, c]; out += s.L.sw[:, c:c + 1] * (np.einsum('vij,vj->vi', s.A[j], v - J[j]) + Q[j])
        return out, Q
    def made(s, ident=None, mp=None, expr=None):                  # (points, the game's 26 joints) in metres, for a shape
        v, j = s.L.rest(s.ident if ident is None else ident, mp, expr); V, Q = s.pose(v, j); off = np.array([0, s.gy, s.cz]); V = (V - off) * s.S; Q = (Q - off) * s.S; ix = s.rig.ix; G = np.zeros((26, 3))
        for n, m in (('Hips', 'root'), ('Spine02', 'c_spine1'), ('Spine01', 'c_spine2'), ('Spine', 'c_spine3'), ('neck', 'c_neck'), ('Head', 'c_head')): G[B[n]] = Q[ix[m]]
        for sd, a in (('Left', 'l'), ('Right', 'r')):
            for n, m in (('Shoulder', 'clavicle'), ('Arm', 'uparm'), ('ForeArm', 'lowarm'), ('Hand', 'wrist'), ('UpLeg', 'upleg'), ('Leg', 'lowleg'), ('Foot', 'foot'), ('ToeBase', 'ball')): G[B[sd + n]] = Q[ix[f'{a}_{m}']]
            G[B[sd + 'Fingers']] = np.mean([Q[ix[f'{a}_{f}1']] for f in ('index', 'middle', 'ring', 'pinky')], 0); G[B[sd + 'Tips']] = np.mean([Q[ix[f'{a}_{f}2']] for f in ('index', 'middle', 'ring', 'pinky')], 0)
        return V, G
def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for c in range(3): np.add.at(N, F[:, c], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
