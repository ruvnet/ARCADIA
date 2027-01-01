"""The pictures of a carved model (carve.py), taken from its full surface: for each point of the new pictures the place of the full model
that lies along the normal there, with its colour, its roughness and its relief. So a surface of a few thousand triangles is lit as if all
that was thinned away were still there.

    python3 bake.py <models.json> <id> <folder>          (numpy, numba, pillow)          full.* and mesh.npz in; Color.jpg, ORM.jpg, NormalGL.png out

Where a cut laid the inside open ("beyond"), it wears the skin that was outside it, moved inwards. Painted faces have a small square of
the picture to themselves. Two notes on what is measured here:
- The normal picture is worked out for the very frame the renderer builds from the picture's own slope over the surface (Mikkelsen's, as
  three.js has it), so what is seen is the full model's normal, not nearly it. Green points up the picture, as glTF asks.
- A paint that is the word "fire" is not one colour but flames: bright at the foot, breaking into tongues above. (The pane of a stove's door.)
- `even` in models.json (0..1): a generator's colours are lit from the front. How much brighter a side is than its opposite, everywhere on
  the model, is taken out by that share."""
import sys, os, json, numpy as np, numba as nb
from PIL import Image
spec, aid, at = json.load(open(sys.argv[1]))[sys.argv[2]], sys.argv[2], sys.argv[3]; F, M = np.load(at + '/full.npz'), np.load(at + '/mesh.npz'); f4, f8 = np.float32, np.float64; nb.set_num_threads(1)
to = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); back = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
P, T, N, U = F['P'].astype(f8), F['T'].astype(np.int64), F['N'].astype(f8), F['U'].astype(f8); U = np.stack([U[:, :, 0], 1 - U[:, :, 1]], 2)      # (down the picture, as it is stored)
def pic(k): return np.asarray(Image.open(at + '/full.' + k).convert('RGB'))
color = to(np.arange(256) / 255.).astype(f4)[pic('Color.jpg')]; orm = pic('ORM.jpg').astype(f4) / 255; relief = pic('NormalGL.png').astype(f4) / 127.5 - 1

# ---- the full surface as a tree of boxes
@nb.njit(cache=True)
def tree(lo, hi, mid, leaf=4):
    n = len(lo); order = np.arange(n); B = np.empty((2 * n, 6)); K = np.empty((2 * n, 2), np.int64); stack = [(0, 0, n)]; used = 1
    while stack:
        node, a, b = stack.pop(); q = order[a:b]
        for c in range(3): B[node, c] = lo[q, c].min(); B[node, 3 + c] = hi[q, c].max()
        if b - a <= leaf: K[node] = (-a - 1, b); continue
        ax = 0; w = -1.0
        for c in range(3):
            d = mid[q, c].max() - mid[q, c].min()
            if d > w: w = d; ax = c
        order[a:b] = q[np.argsort(mid[q, ax])]; m = (a + b) // 2; K[node] = (used, used + 1); stack.append((used, a, m)); stack.append((used + 1, m, b)); used += 2
    return order, B[:used].copy(), K[:used].copy()
A = P[T]; FN = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); FN /= np.maximum(1e-15, np.linalg.norm(FN, axis=1, keepdims=True)); order, box, kids = tree(A.min(1), A.max(1), A.mean(1)); A = A[order]; FN = FN[order]; T, U = T[order], U[order]

@nb.njit(cache=True, fastmath=True)
def along(p, d, a, b, A, FN, box, kids, away):      # the nearest place where the line p + t d meets a face that looks the same way, a <= t <= b
    best = 1e30; tri = -1; bu = bv = 0.0; st = np.empty(64, np.int64); st[0] = 0; n = 1; inv = np.empty(3)
    for c in range(3): inv[c] = 1.0 / d[c] if abs(d[c]) > 1e-12 else 1e12
    while n:
        n -= 1; q = st[n]; lo = max(a, -best); hi = min(b, best)
        for c in range(3):
            x = (box[q, c] - p[c]) * inv[c]; y = (box[q, 3 + c] - p[c]) * inv[c]
            if x > y: x, y = y, x
            lo = max(lo, x); hi = min(hi, y)
        if lo > hi + 1e-9: continue
        k = kids[q, 0]
        if k >= 0: st[n] = k; st[n + 1] = kids[q, 1]; n += 2; continue
        for i in range(-k - 1, kids[q, 1]):
            if FN[i, 0] * d[0] + FN[i, 1] * d[1] + FN[i, 2] * d[2] < away: continue
            e1 = A[i, 1] - A[i, 0]; e2 = A[i, 2] - A[i, 0]; px = d[1] * e2[2] - d[2] * e2[1]; py = d[2] * e2[0] - d[0] * e2[2]; pz = d[0] * e2[1] - d[1] * e2[0]; det = e1[0] * px + e1[1] * py + e1[2] * pz
            if abs(det) < 1e-18: continue
            s0 = p[0] - A[i, 0, 0]; s1 = p[1] - A[i, 0, 1]; s2 = p[2] - A[i, 0, 2]; u = (s0 * px + s1 * py + s2 * pz) / det
            if u < -1e-4 or u > 1.0001: continue
            qx = s1 * e1[2] - s2 * e1[1]; qy = s2 * e1[0] - s0 * e1[2]; qz = s0 * e1[1] - s1 * e1[0]; v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
            if v < -1e-4 or u + v > 1.0001: continue
            t = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det
            if a <= t <= b and abs(t) < best: best = abs(t); tri = i; bu = u; bv = v
    return best, tri, bu, bv

@nb.njit(cache=True, fastmath=True)
def nearest(p, d, far, A, FN, box, kids, away):      # the nearest place on a face that looks about the same way
    best = far * far; tri = -1; bu = bv = 0.0; st = np.empty(64, np.int64); st[0] = 0; n = 1
    while n:
        n -= 1; q = st[n]; g = 0.0
        for c in range(3): x = max(box[q, c] - p[c], 0.0, p[c] - box[q, 3 + c]); g += x * x
        if g >= best: continue
        k = kids[q, 0]
        if k >= 0: st[n] = k; st[n + 1] = kids[q, 1]; n += 2; continue
        for i in range(-k - 1, kids[q, 1]):
            if FN[i, 0] * d[0] + FN[i, 1] * d[1] + FN[i, 2] * d[2] < away: continue
            a = A[i, 0]; ab = A[i, 1] - a; ac = A[i, 2] - a; ap = p - a; d1 = (ab * ap).sum(); d2 = (ac * ap).sum(); d00 = (ab * ab).sum(); d01 = (ab * ac).sum(); d11 = (ac * ac).sum(); den = d00 * d11 - d01 * d01; u = v = 0.0; done = False
            if den > 1e-24:
                u = (d11 * d1 - d01 * d2) / den; v = (d00 * d2 - d01 * d1) / den; done = u >= 0 and v >= 0 and u + v <= 1
            for e in range(1 if done else 3):
                if not done:
                    if e == 0: u = min(1.0, max(0.0, d1 / max(d00, 1e-24))); v = 0.0
                    elif e == 1: v = min(1.0, max(0.0, d2 / max(d11, 1e-24))); u = 0.0
                    else: w = ((d2 - d1) + d00 - d01) / max(d00 + d11 - 2 * d01, 1e-24); v = min(1.0, max(0.0, w)); u = 1 - v
                x = ap - ab * u - ac * v; g = (x * x).sum()
                if g < best: best = g; tri = i; bu = u; bv = v
    return best ** 0.5, tri, bu, bv

@nb.njit(cache=True, fastmath=True)
def frame(e1, e2, a0, a1, b0, b1, n):      # how the renderer sets the picture's two ways against the normal n: e1, e2 two sides of the triangle; (a0, a1), (b0, b1) how far each goes in the picture
    p1 = np.array([e2[1] * n[2] - e2[2] * n[1], e2[2] * n[0] - e2[0] * n[2], e2[0] * n[1] - e2[1] * n[0]]); p0 = np.array([n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]])
    t = p1 * a0 + p0 * b0; b = p1 * a1 + p0 * b1; g = max((t * t).sum(), (b * b).sum()); s = 1 / g ** 0.5 if g > 1e-30 else 0.0; return t * s, b * s

@nb.njit(cache=True, fastmath=True)
def taste(im, u, v):      # between four points of a picture
    h, w = im.shape[:2]; x = u * w - 0.5; y = v * h - 0.5; i = int(np.floor(x)); j = int(np.floor(y)); fx = x - i; fy = y - j; o = np.empty(3)
    for c in range(3): o[c] = (im[j % h, i % w, c] * (1 - fx) + im[j % h, (i + 1) % w, c] * fx) * (1 - fy) + (im[(j + 1) % h, i % w, c] * (1 - fx) + im[(j + 1) % h, (i + 1) % w, c] * fx) * fy
    return o

@nb.njit(cache=True)
def bake(size, fine, lP, lN, lU, lL, kind, fire, A, FN, T, N, U, box, kids, color, orm, relief, reach):
    sp = 1.0 / (size * fine); out = np.zeros((size, size, 3), np.float32); gro = np.zeros((size, size, 3), np.float32); nor = np.zeros((size, size, 3), np.float32); look = np.zeros((size, size, 3), np.float32); w = np.zeros((size, size), np.float32); miss = 0; seen = 0
    for t in range(len(lL)):
        if kind[t] > 1 and not fire[kind[t]]: continue
        a, b, c = lL[t]; X = lU[lL[t]] * (size * fine); den = (X[1, 0] - X[0, 0]) * (X[2, 1] - X[0, 1]) - (X[1, 1] - X[0, 1]) * (X[2, 0] - X[0, 0])
        if abs(den) < 1e-9: continue
        e1 = lP[b] - lP[a]; e2 = lP[c] - lP[a]; a0, a1 = lU[b] - lU[a]; b0, b1 = lU[c] - lU[a]
        for y in range(max(0, int(np.floor(X[:, 1].min() - 0.5))), min(size * fine, int(np.ceil(X[:, 1].max() + 0.5)))):
            for x in range(max(0, int(np.floor(X[:, 0].min() - 0.5))), min(size * fine, int(np.ceil(X[:, 0].max() + 0.5)))):
                qx = x + 0.5 - X[0, 0]; qy = y + 0.5 - X[0, 1]; v = (qx * (X[2, 1] - X[0, 1]) - qy * (X[2, 0] - X[0, 0])) / den; z = ((X[1, 0] - X[0, 0]) * qy - (X[1, 1] - X[0, 1]) * qx) / den
                if v < -1e-6 or z < -1e-6 or v + z > 1.000001: continue
                p = lP[a] + e1 * v + e2 * z; n = lN[a] * (1 - v - z) + lN[b] * v + lN[c] * z; n = n / max(1e-9, (n * n).sum() ** 0.5); seen += 1
                if kind[t] == 1: g, i, bu, bv = along(p, n, -1e-3, 1e3, A, FN, box, kids, 0.05)
                else:
                    g, i, bu, bv = along(p, n, -reach, reach, A, FN, box, kids, 0.05); h, j, cu, cv = nearest(p, n, reach * 1.5 if i < 0 else min(g, reach * 1.5), A, FN, box, kids, 0.1)
                    if i < 0 or (j >= 0 and g > 2.5 * h + reach * 0.04): i = j; bu = cu; bv = cv
                    if i < 0: miss += 1; g, i, bu, bv = nearest(p, n, 1e3, A, FN, box, kids, -2.0)
                if i < 0: continue
                k = T[i]; m = N[k[0]] * (1 - bu - bv) + N[k[1]] * bu + N[k[2]] * bv; m = m / max(1e-9, (m * m).sum() ** 0.5); uu = U[i, 0] * (1 - bu - bv) + U[i, 1] * bu + U[i, 2] * bv
                r = taste(relief, uu[0], uu[1]); tt, bb = frame(A[i, 1] - A[i, 0], A[i, 2] - A[i, 0], U[i, 1, 0] - U[i, 0, 0], U[i, 1, 1] - U[i, 0, 1], U[i, 2, 0] - U[i, 0, 0], U[i, 2, 1] - U[i, 0, 1], m); s = tt * r[0] - bb * r[1] + m * max(r[2], 0.05); s = s / max(1e-9, (s * s).sum() ** 0.5)
                # ...and that normal, said in the new surface's own frame
                tt, bb = frame(e1, e2, a0, a1, b0, b1, n); D = tt[0] * (bb[1] * n[2] - bb[2] * n[1]) - bb[0] * (tt[1] * n[2] - tt[2] * n[1]) + n[0] * (tt[1] * bb[2] - tt[2] * bb[1])
                if abs(D) > 1e-9:
                    x0 = (s[0] * (bb[1] * n[2] - bb[2] * n[1]) - bb[0] * (s[1] * n[2] - s[2] * n[1]) + n[0] * (s[1] * bb[2] - s[2] * bb[1])) / D; y0 = (tt[0] * (s[1] * n[2] - s[2] * n[1]) - s[0] * (tt[1] * n[2] - tt[2] * n[1]) + n[0] * (tt[1] * s[2] - tt[2] * s[1])) / D; z0 = (tt[0] * (bb[1] * s[2] - bb[2] * s[1]) - bb[0] * (tt[1] * s[2] - tt[2] * s[1]) + s[0] * (tt[1] * bb[2] - tt[2] * bb[1])) / D
                else: x0 = y0 = 0.0; z0 = 1.0
                if z0 < 0.12: q = (x0 * x0 + y0 * y0) ** 0.5; q = 0.99 / max(q, 1e-9); x0 *= q; y0 *= q; z0 = 0.12      # (leaning further than a picture can say: a ray that found a neighbour)
                l = (x0 * x0 + y0 * y0 + z0 * z0) ** 0.5; X_, Y_ = x // fine, y // fine; cc = taste(color, uu[0], uu[1]); oo = taste(orm, uu[0], uu[1]); w[Y_, X_] += 1
                for c_ in range(3): out[Y_, X_, c_] += cc[c_]; gro[Y_, X_, c_] += oo[c_]; look[Y_, X_, c_] += s[c_]
                nor[Y_, X_, 0] += x0 / l; nor[Y_, X_, 1] -= y0 / l; nor[Y_, X_, 2] += z0 / l
    return out, gro, nor, look, w, miss, seen

kinds, paints = json.loads(str(M['kinds'])), json.loads(str(M['paints'])); fire = np.array([isinstance(paints.get(k), str) for k in kinds]); size = int(M['side']); lP, lL, kind = M['P'].astype(f8), M['L'].astype(np.int64), M['kind'].astype(np.int64); lU = M['U'].astype(f8); lU[:, 1] = 1 - lU[:, 1]; big = float(np.linalg.norm(lP.max(0) - lP.min(0)))
c, o, n, look, w, miss, seen = bake(size, spec.get('samples', 2), lP, M['N'].astype(f8), lU, lL, kind, fire, A, FN, T, N, U, box, kids, color, orm, relief, spec.get('reach', min(0.05, 0.025 * big)))
got = w > 0; W = np.maximum(w, 1)[:, :, None]; c /= W; o /= W; n[got] /= np.maximum(1e-9, np.linalg.norm(n[got], axis=1, keepdims=True)); n[~got] = (0, 0, 1)
# ---- light from the front that was painted in
if spec.get('even'):
    y = np.log(np.maximum(1e-4, c[got] @ np.array([.2126, .7152, .0722]))); l = look[got] / np.maximum(1e-9, np.linalg.norm(look[got], axis=1, keepdims=True)); X = np.stack([np.ones(len(y)), l[:, 0], l[:, 2]], 1); use = np.abs(l[:, 1]) < 0.6; k = np.linalg.lstsq(X[use], y[use], rcond=None)[0]; k = np.clip(k, -0.7, 0.7); c[got] = np.clip(c[got] * np.exp(-spec['even'] * (l[:, 0] * k[1] + l[:, 2] * k[2]))[:, None], 0, 1); print(f'  brighter by {np.exp(2 * k[2]):.2f} in front than behind, {np.exp(2 * k[1]):.2f} on its left than on its right: {spec["even"]:.0%} of that taken out')
# ---- what lies round the patches: their own edges carried on, then ever broader means, so that no border shows from afar and the file stays small
def carried(im, got):
    import cv2
    im = im.astype(f4).copy(); g = got.copy()
    for _ in range(3): k = np.ones((3, 3), f4); s = cv2.filter2D(im * g[:, :, None], -1, k, borderType=cv2.BORDER_CONSTANT); m = cv2.filter2D(g.astype(f4), -1, k, borderType=cv2.BORDER_CONSTANT); new = ~g & (m > 0); im[new] = s[new] / m[new][:, None]; g |= new
    small = [(im * g[:, :, None], g.astype(f4))]
    while min(small[-1][1].shape) > 2: a, b = small[-1]; h = (max(1, b.shape[1] // 2), max(1, b.shape[0] // 2)); small.append((cv2.resize(a, h, interpolation=cv2.INTER_AREA), cv2.resize(b, h, interpolation=cv2.INTER_AREA)))
    fill = small[-1][0] / np.maximum(1e-6, small[-1][1])[:, :, None]
    for a, b in small[-2::-1]: fill = cv2.resize(fill, (b.shape[1], b.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(b, 0, 1)[:, :, None]; fill = a + fill * (1 - k)
    return np.where(g[:, :, None], im, fill)
if fire.any():      # where each point of a pane lies, across and up it; then flames, and the glass in front of them
    import cv2
    t = np.flatnonzero(fire[kind]); q = lP[lL[t]]; x0, y0 = q.reshape(-1, 3).min(0)[:2]; x1, y1 = q.reshape(-1, 3).max(0)[:2]; X, Y = np.meshgrid((np.arange(size) + .5) / size, (np.arange(size) + .5) / size); rng = np.random.default_rng(4); soft = lambda n, r: cv2.resize(rng.random((n, n)).astype(f4), (256, 256), interpolation=cv2.INTER_CUBIC) * r
    wave = soft(5, 1) * .55 + soft(11, 1) * .3 + soft(23, 1) * .15
    for i in t:
        p, u = lP[lL[i]], lU[lL[i]]; e = np.array([u[1] - u[0], u[2] - u[0]]).T
        if abs(np.linalg.det(e)) < 1e-12: continue
        a, b = int(max(0, u[:, 0].min() * size - 1)), int(min(size, u[:, 0].max() * size + 2)); g, h = int(max(0, u[:, 1].min() * size - 1)), int(min(size, u[:, 1].max() * size + 2)); w3 = np.einsum('ij,jkl->ikl', np.linalg.inv(e), np.stack([X[g:h, a:b] - u[0, 0], Y[g:h, a:b] - u[0, 1]])); ok = (w3[0] > -.02) & (w3[1] > -.02) & (w3.sum(0) < 1.02) & got[g:h, a:b]; at_ = p[0] + w3[0][..., None] * (p[1] - p[0]) + w3[1][..., None] * (p[2] - p[0]); s = np.clip((at_[..., 0] - x0) / (x1 - x0), 0, 1); r = np.clip((at_[..., 1] - y0) / (y1 - y0), 0, 1)
        n1 = wave[np.clip((r * 150 + 40).astype(int), 0, 255), np.clip((s * 215 + 20 + 26 * np.sin(r * 7)).astype(int), 0, 255)]; hot = np.clip(1.25 - 1.55 * r ** .8 - 1.1 * (s - .5) ** 2 * (1 + r) + 1.7 * (n1 - .5), 0, 1.15)
        f = np.stack([np.clip(hot * 1.7, 0, 1), np.clip(hot * 1.25 - .12, 0, 1) ** 1.5 * .72, np.clip(hot - .55, 0, 1) ** 2 * .75], 2) + [.030, .011, .006]; glass = c[g:h, a:b] @ np.array([.3, .5, .2]); f = f * np.clip(.75 + 1.6 * (glass - .1), .55, 1.2)[..., None]; c[g:h, a:b] = np.where(ok[..., None], np.clip(f, 0, 1), c[g:h, a:b]); o[g:h, a:b] = np.where(ok[..., None], [1, .25, 0], o[g:h, a:b])
c, o = carried(c, got), carried(o, got); n = carried(n, got); n /= np.maximum(1e-6, np.linalg.norm(n, axis=2, keepdims=True))
for k in range(2, len(kinds)):
    if not (kind == k).any() or fire[k]: continue
    if kinds[k] in paints: r = np.array(paints[kinds[k]], f4)
    else: j = nearest(np.array(json.loads(kinds[k]), f8), np.array([0., 1., 0.]), 1e3, A, FN, box, kids, -2.0); uu = U[j[1], 0] * (1 - j[2] - j[3]) + U[j[1], 1] * j[2] + U[j[1], 2] * j[3]; h = color.shape[0]; x, y = int(uu[0] * h), int(uu[1] * h); r = np.append(np.median(color[max(0, y - 5):y + 6, max(0, x - 5):x + 6].reshape(-1, 3), 0), np.median(orm[max(0, y - 5):y + 6, max(0, x - 5):x + 6, 1]))
    x = size - 8 - 8 * ((k - 2) % (size // 8)); c[-8:, x:x + 8] = r[:3]; o[-8:, x:x + 8] = (1, r[3], 0); n[-8:, x:x + 8] = (0, 0, 1)
b8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); Image.fromarray(b8(back(c))).save(at + '/Color.jpg', quality=100, subsampling=0); Image.fromarray(b8(o)).save(at + '/ORM.jpg', quality=100, subsampling=0); Image.fromarray(np.clip(np.round((n + 1) * 127.5), 0, 255).astype(np.uint8)).save(at + '/NormalGL.png'); print(aid, f'baked {size} x {size}, {100 * got.mean():.0f}% used; {100 * miss / max(1, seen):.2f}% found nothing along their normal nor close by')
