# eyes.py: the open body has no eyeballs: its lids are closed by a few long triangles. They are found here and taken out, and a ball is put behind each opening.
import numpy as np
from scipy.optimize import least_squares
def openings(V, F, joints):                                       # for each eye: (the triangles that close it, the points of the lid's edge, the centre and radius of the ball the edge lies on)
    out = []
    for E in joints:
        d = np.linalg.norm(V - E, axis=1); e = np.stack([np.linalg.norm(V[F[:, a]] - V[F[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (2, 0))], 1).max(1); c = V[F].mean(1)
        seed = np.where((d[F].max(1) < .0172) & (e > .0055) & (c[:, 2] > E[2]))[0]; M = np.zeros(len(V), bool); M[F[seed].reshape(-1)] = True; mem = np.where(M[F].all(1))[0]; cnt = {}
        for t in F[mem]:
            for a, b in ((0, 1), (1, 2), (2, 0)): k = (min(int(t[a]), int(t[b])), max(int(t[a]), int(t[b]))); cnt[k] = cnt.get(k, 0) + 1
        rim = sorted({v for k, n in cnt.items() if n == 1 for v in k}); assert len(rim) == sum(1 for n in cnt.values() if n == 1) and len(rim) > 12, 'the eye opening is not one loop'
        r = least_squares(lambda p: np.linalg.norm(V[rim] - p[:3], axis=1) - p[3], [*E, .015]).x; out.append((mem, np.array(rim), r[:3], float(r[3])))
    return out
def ball(centre, radius, side, rings=7, seg=18, wide=1.10, iris=.0056):   # the front of an eyeball: points, normals, uv (the iris in the middle of the square), triangles, and a grey picture's colour for each point
    P = [centre + [0, 0, radius]]; U = [[.5, .5]]; C = [[.06, .06, .06]]; T = []
    for i in range(1, rings + 1):
        th = wide * i / rings
        for j in range(seg):
            ph = 2 * np.pi * j / seg; d = np.array([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)]); P.append(centre + d * radius); U.append([.5 + .5 * th / wide * np.cos(ph), .5 - .5 * th / wide * np.sin(ph)]); r = radius * np.sin(th)
            C.append([.06, .06, .06] if r < iris * .38 else [.36, .34, .32] if r < iris else [.90, .89, .87])
    for j in range(seg): T.append([0, 1 + j, 1 + (j + 1) % seg])
    for i in range(1, rings):
        a = 1 + (i - 1) * seg; b = a + seg
        for j in range(seg): j2 = (j + 1) % seg; T += [[a + j, b + j, b + j2], [a + j, b + j2, a + j2]]
    P = np.array(P); N = (P - centre) / radius; return P, N, np.array(U), np.array(T), np.array(C)
