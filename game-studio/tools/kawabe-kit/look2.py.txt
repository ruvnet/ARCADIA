# look2.py name pieces..: the body with pieces of wear on, drawn here. colours: flat, for judging shape
import sys, numpy as np, cv2
sys.path.insert(0, '/home/claude/kit/tools'); from raster import *; from shape import *; from eyepaint import eye
b = np.load('/home/claude/kit/build/base.npz'); V, pv, puv, I0, N, Wt, G = b['V'], b['pv'], b['puv'], b['I0'], b['N'], b['W'], b['G']; tex = cv2.imread('/home/claude/kit/build/skin.png').astype(np.float32)[..., ::-1] / 255; PCS = {p['id']: p for p in np.load('/home/claude/kit/build/wear.npy', allow_pickle=True)}
def turn(axis, a):
    x, y, z = axis; c, s = np.cos(a), np.sin(a); C = 1 - c; return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def posed(local):
    Rw = [None] * 26; Q = G.copy()
    for j in range(26):
        p = PARENT[j]; Rp = np.eye(3) if p < 0 else Rw[p]; Rw[j] = Rp @ local.get(BONES[j], np.eye(3))
        if p >= 0: Q[j] = Q[p] + Rp @ (G[j] - G[p])
    return np.array(Rw), Q
def skinned(P, Nn, Wp, Rw, Q): return np.einsum('vb,bvi->vi', Wp, np.einsum('bij,bvj->bvi', Rw, P[None] - G[:, None]) + Q[:, None]), np.einsum('vb,bij,vj->vi', Wp, Rw, Nn)
Z = np.array([0, 0, 1.]); X = np.array([1., 0, 0]); POSES = {'a': {'LeftArm': turn(Z, -1.05), 'RightArm': turn(Z, 1.05)}, 't': {}, 'walk': {'LeftArm': turn(Z, -1.2) @ turn(X, .0), 'RightArm': turn(Z, 1.2), 'LeftUpLeg': turn(X, -.55), 'LeftLeg': turn(X, .5), 'RightUpLeg': turn(X, .4), 'LeftForeArm': turn(np.array([0, 1., 0]), -.6)}}
COL = {'hair': (.10, .08, .07), 'jacket': (.20, .27, .46), 'hakama': (.16, .16, .19), 'eye': None}
def shot(name, wear, pose='a', views=((0, [0, .84, 0], .88, 520, 960),), hide=True):
    Rw, Q = posed(POSES[pose]); P, Np = skinned(V[pv], N[pv], Wt[pv], Rw, Q); parts = []; gone = np.zeros(len(pv), bool)
    for w in wear:
        p = PCS[w]; pp, nn = skinned(p['pos'], p['n'], p['W'], Rw, Q); c = COL['hair' if p['kind'] == 'hair' else 'eye' if p['kind'] == 'eye' else w.split('_')[0]]; t = eye(256) if c is None else np.tile(np.array(c, np.float32), (4, 4, 1)); parts.append((pp, nn, p['F'], p['uv'][p['F']], t)); gone[p['cover']] = True
    F = I0[~gone[I0].all(1)] if hide else I0; ims = [painted(P, Np, F, puv[F], tex, View(yaw, 0, c, h, w_, h_), parts=parts) for yaw, c, h, w_, h_ in views]; cv2.imwrite(name, (np.hstack(ims)[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
if __name__ == '__main__':
    full = lambda yaw: (yaw, [0, .84, 0], .88, 430, 900); headv = lambda yaw: (yaw, [0, 1.56, 0.0], 0.17, 450, 900)
    shot('/home/claude/kit/out/wear-a.jpg', ['eye0', 'eye1', 'short', 'jacket', 'hakama_top', 'hakama_L', 'hakama_R'], 'a', (full(0), full(-np.pi / 2), full(np.pi)))
    shot('/home/claude/kit/out/wear-b.jpg', ['eye0', 'eye1', 'sleek', 'knot', 'jacket', 'hakama_top', 'hakama_L', 'hakama_R'], 'walk', (full(-.5), headv(0), headv(-np.pi / 2)))
    shot('/home/claude/kit/out/wear-c.jpg', ['eye0', 'eye1', 'crop'], 'a', (headv(0), headv(-.8), headv(-np.pi / 2), headv(np.pi)))
