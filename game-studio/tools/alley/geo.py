"""Geometry for built sets, as plain arrays (no Blender here: bake.py turns these into meshes, unwraps and bakes them).

Frame: Arcadia's. x to the right, y up, z towards the viewer; metres.
Every piece goes into a Soup under a material name with, per vertex: position, normal, UV0 (in texture repeats, at a texel density
the caller chooses by `tile`, the metres one repeat covers) and four masks in the colour (R dirt, G moss, B a random shade for the
piece, A wetness). Masks other than B are painted at the end, from where each vertex is and which way it faces (masks.py).

Edges are bevelled the cheap way that reads as rounded: a chamfer strip between two faces whose vertices keep the normals of the
faces they belong to, so the strip shades as a curve.
"""
import numpy as np

TAU = 2 * np.pi


def rot_y(a):
    c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_x(a):
    c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_z(a):
    c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def euler(rx=0.0, ry=0.0, rz=0.0):
    """Turn about z, then x, then y (degrees): the house order (yaw last)."""
    d = np.pi / 180; return rot_y(ry * d) @ rot_x(rx * d) @ rot_z(rz * d)


class Soup:
    def __init__(self):
        self.parts = {}

    def add(self, mat, P, N, UV, T, shade=0.5):
        p = self.parts.setdefault(mat, {"P": [], "N": [], "UV": [], "C": [], "T": [], "n": 0})
        P = np.asarray(P, np.float64); n = len(P)
        C = np.zeros((n, 4)); C[:, 2] = shade
        p["P"].append(P); p["N"].append(np.asarray(N, np.float64)); p["UV"].append(np.asarray(UV, np.float64)); p["C"].append(C)
        p["T"].append(np.asarray(T, np.int64) + p["n"]); p["n"] += n

    def arrays(self):
        out = {}
        for mat, p in self.parts.items():
            N = np.concatenate(p["N"]); N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
            out[mat] = {"position": np.concatenate(p["P"]), "normal": N, "uv": np.concatenate(p["UV"]), "color": np.concatenate(p["C"]), "index": np.concatenate(p["T"])}
        return out

    def count(self):
        return sum(sum(len(t) for t in p["T"]) for p in self.parts.values())


def _outward(P, T):
    """Wind every triangle of a convex piece centred on the origin so that it faces outwards."""
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    flip = np.einsum("ij,ij->i", np.cross(b - a, c - a), (a + b + c)) < 0
    T = T.copy(); T[flip] = T[flip][:, ::-1]; return T


_BOX = None


def _box_topology():
    """Index lists of the chamfered box: 24 vertices (4 a face), 6 faces, 12 edge strips, 8 corners."""
    global _BOX
    if _BOX is not None: return _BOX
    idx = lambda a, s, sb, sc: a * 8 + s * 4 + sb * 2 + sc          # axis, side of that axis, sides of the next two axes (cyclic)
    T = []
    for a in range(3):
        for s in range(2):
            q = [idx(a, s, 0, 0), idx(a, s, 1, 0), idx(a, s, 1, 1), idx(a, s, 0, 1)]; T += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    for e in range(3):                                               # the edges that run along axis e
        f, g = (e + 1) % 3, (e + 2) % 3
        for sf in range(2):
            for sg in range(2):
                F = lambda se: idx(f, sf, sg, se)                    # on face f its next two axes are g, e
                G = lambda se: idx(g, sg, se, sf)                    # on face g they are e, f
                T += [[F(0), F(1), G(1)], [F(0), G(1), G(0)]]
    for sx in range(2):
        for sy in range(2):
            for sz in range(2):
                s = (sx, sy, sz); T.append([idx(a, s[a], s[(a + 1) % 3], s[(a + 2) % 3]) for a in range(3)])
    _BOX = np.array(T, np.int64); return _BOX


def cbox(soup, mat, size, at, R=None, chamfer=0.006, grain=1, tile=2.0, rng=None, shade=None, uv_shift=None):
    """A box with chamfered edges. size: full extents along its own x, y, z. grain: the axis (0, 1, 2) the texture's v runs along."""
    h = np.asarray(size, np.float64) / 2; ch = min(chamfer, 0.45 * h.min())
    P = np.zeros((24, 3)); N = np.zeros((24, 3)); UV = np.zeros((24, 2))
    off = uv_shift if uv_shift is not None else (rng.random(2) * 8 if rng is not None else np.zeros(2))
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for s in range(2):
            for sb in range(2):
                for sc in range(2):
                    i = a * 8 + s * 4 + sb * 2 + sc; sg = 2 * s - 1
                    P[i, a] = sg * h[a]; P[i, b] = (2 * sb - 1) * (h[b] - ch); P[i, c] = (2 * sc - 1) * (h[c] - ch); N[i, a] = sg
                    # the two axes in the face: v along the grain if the grain lies in the face, else just the two as they come
                    u_ax, v_ax = (c, b) if b == grain else (b, c)
                    UV[i] = [P[i, u_ax] * (sg if u_ax == b else 1), P[i, v_ax]]
    T = _outward(P, _box_topology())
    UV = UV / tile + off
    R = np.eye(3) if R is None else R
    soup.add(mat, P @ R.T + np.asarray(at, np.float64), N @ R.T, UV, T, shade if shade is not None else (rng.random() if rng is not None else 0.5))


def lathe(soup, mat, profile, at, R=None, n=16, tile=2.0, rng=None, shade=None, caps=(True, True), squash=(1.0, 1.0)):
    """A surface of revolution about its own y. profile: [(radius, y), ...] from the bottom up. Smooth along and around.
    squash: scale of x and z, for an oval section."""
    prof = np.asarray(profile, np.float64); m = len(prof)
    seg = np.diff(prof, axis=0); L = np.concatenate([[0], np.cumsum(np.hypot(seg[:, 0], seg[:, 1]))])
    # the normal of the profile at each point: the average of the two segments that meet there
    nr = np.zeros(m); ny = np.zeros(m)
    for k in range(m - 1):
        dr, dy = seg[k]; l = np.hypot(dr, dy) or 1
        nr[k] += dy / l; ny[k] += -dr / l; nr[k + 1] += dy / l; ny[k + 1] += -dr / l
    ang = np.arange(n + 1) / n * TAU; ca, sa = np.cos(ang), np.sin(ang)
    P = np.zeros((m, n + 1, 3)); N = np.zeros((m, n + 1, 3)); UV = np.zeros((m, n + 1, 2))
    rmean = max(1e-3, prof[:, 0].mean())
    for k in range(m):
        P[k, :, 0] = prof[k, 0] * ca * squash[0]; P[k, :, 1] = prof[k, 1]; P[k, :, 2] = prof[k, 0] * sa * squash[1]
        N[k, :, 0] = nr[k] * ca / squash[0]; N[k, :, 1] = ny[k]; N[k, :, 2] = nr[k] * sa / squash[1]
        UV[k, :, 0] = ang * rmean / tile; UV[k, :, 1] = L[k] / tile
    T = []
    for k in range(m - 1):
        for i in range(n):
            a, b, c, d = k * (n + 1) + i, k * (n + 1) + i + 1, (k + 1) * (n + 1) + i + 1, (k + 1) * (n + 1) + i
            T += [[a, c, b], [a, d, c]]
    P = P.reshape(-1, 3); N = N.reshape(-1, 3); UV = UV.reshape(-1, 2); T = np.array(T, np.int64)
    off = rng.random(2) * 8 if rng is not None else np.zeros(2)
    for end, on in ((0, caps[0]), (m - 1, caps[1])):                 # flat ends, where the profile does not close on the axis
        if not on or prof[end, 0] < 1e-6: continue
        base = len(P); ring = np.stack([prof[end, 0] * ca[:-1] * squash[0], np.full(n, prof[end, 1]), prof[end, 0] * sa[:-1] * squash[1]], 1)
        P = np.vstack([P, ring, [[0, prof[end, 1], 0]]]); up = -1.0 if end == 0 else 1.0
        N = np.vstack([N, np.tile([0, up, 0], (n + 1, 1))]); UV = np.vstack([UV, ring[:, [0, 2]] / tile, [[0, 0]]])
        fan = [[base + n, base + (i + 1) % n, base + i] if up > 0 else [base + n, base + i, base + (i + 1) % n] for i in range(n)]
        T = np.vstack([T, np.array(fan, np.int64)])
    R = np.eye(3) if R is None else R
    soup.add(mat, P @ R.T + np.asarray(at, np.float64), N @ R.T, UV + off, T, shade if shade is not None else (rng.random() if rng is not None else 0.5))


def cyl(soup, mat, r, h, at, R=None, n=12, r_top=None, **kw):
    """An upright drum standing on `at` (its base centre)."""
    lathe(soup, mat, [(r, 0), (r if r_top is None else r_top, h)], at, R, n=n, **kw)


def beam(soup, mat, a, b, w, t, roll=0.0, **kw):
    """A box from point a to point b (its long axis), w wide and t thick. The grain runs along it."""
    a = np.asarray(a, np.float64); b = np.asarray(b, np.float64); d = b - a; L = np.linalg.norm(d); y = d / L
    up = np.array([0, 1, 0]) if abs(y[1]) < 0.95 else np.array([1, 0, 0])
    x = np.cross(up, y); x /= np.linalg.norm(x); z = np.cross(x, y)
    R = np.stack([x, y, z], 1) @ rot_y(roll)
    cbox(soup, mat, (w, L, t), (a + b) / 2, R, grain=1, **kw)


def grid(soup, mat, x0, x1, z0, z1, step, height, tile=2.0, shade=0.5):
    """Ground: a regular grid over [x0, x1] x [z0, z1], y = height(x, z) (arrays in, array out). Normals from the heights."""
    nx = max(1, int(round((x1 - x0) / step))); nz = max(1, int(round((z1 - z0) / step)))
    X, Z = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz + 1), indexing="xy")
    Y = height(X, Z); e = step * 0.5
    dx = (height(X + e, Z) - height(X - e, Z)) / (2 * e); dz = (height(X, Z + e) - height(X, Z - e)) / (2 * e)
    N = np.stack([-dx, np.ones_like(dx), -dz], -1).reshape(-1, 3)
    P = np.stack([X, Y, Z], -1).reshape(-1, 3); UV = np.stack([X, -Z], -1).reshape(-1, 2) / tile
    T = []
    for j in range(nz):
        for i in range(nx):
            a, b, c, d = j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i
            T += [[a, c, b], [a, d, c]]
    soup.add(mat, P, N, UV, np.array(T, np.int64), shade)


def _ico(level=2):
    t = (1 + 5 ** 0.5) / 2
    V = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], np.float64)
    F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
    V /= np.linalg.norm(V, axis=1, keepdims=True); V = list(map(tuple, V))
    for _ in range(level):
        cache = {}; out = []
        def mid(i, j):
            k = (min(i, j), max(i, j))
            if k not in cache:
                m = np.add(V[i], V[j]); m /= np.linalg.norm(m); V.append(tuple(m)); cache[k] = len(V) - 1
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); out += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
        F = out
    return np.array(V), np.array(F, np.int64)


_ICO = {}


def rock(soup, mat, size, at, rng, R=None, level=2, rough=0.22, tile=2.0, flat_base=0.35):
    """A stone: a ball pushed about by a few random waves, squashed to `size`, with a flattish underside."""
    if level not in _ICO: _ICO[level] = _ico(level)
    V, F = _ICO[level]; P = V.copy()
    for _ in range(5):
        d = rng.normal(size=3); d /= np.linalg.norm(d); P *= (1 + rough * 0.5 * np.sin(P @ d * rng.uniform(1.5, 4) + rng.uniform(0, TAU)))[:, None]
    P[:, 1] = np.where(P[:, 1] < -flat_base, -flat_base + (P[:, 1] + flat_base) * 0.25, P[:, 1])
    P = P * (np.asarray(size, np.float64) / 2)
    # smooth normals from the faces
    N = np.zeros_like(P); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], fn)
    R = np.eye(3) if R is None else R
    Pw = P @ R.T; UV = np.stack([Pw[:, 0] + Pw[:, 2] * 0.5, Pw[:, 1] + Pw[:, 2] * 0.5], 1) / tile + rng.random(2) * 8
    soup.add(mat, Pw + np.asarray(at, np.float64), N @ R.T, UV, F, rng.random())


def sheet(soup, mat, origin, u, v, nu, nv, offset=None, tile=2.0, shade=0.5, two_sided=True):
    """A rectangle of cloth or paper spanned by the vectors u and v from origin, cut into nu x nv, pushed along its normal by
    offset(s, t) (arrays 0..1 in, metres out). Drawn from both sides."""
    origin = np.asarray(origin, np.float64); u = np.asarray(u, np.float64); v = np.asarray(v, np.float64)
    S, Tt = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing="xy")
    n = np.cross(u, v); n /= np.linalg.norm(n)
    off = offset(S, Tt) if offset is not None else np.zeros_like(S)
    P = origin + S[..., None] * u + Tt[..., None] * v + off[..., None] * n
    # normals from neighbours
    du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.maximum(1e-12, np.linalg.norm(N, axis=-1, keepdims=True))
    UV = np.stack([S * np.linalg.norm(u), Tt * np.linalg.norm(v)], -1) / tile
    T = []
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i
            T += [[a, b, c], [a, c, d]]
    T = np.array(T, np.int64); P = P.reshape(-1, 3); N = N.reshape(-1, 3); UV = UV.reshape(-1, 2)
    soup.add(mat, P, N, UV, T, shade)
    if two_sided: soup.add(mat, P - N * 0.002, -N, UV, T[:, ::-1], shade)
