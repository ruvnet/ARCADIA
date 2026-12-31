"""How a thinned surface is laid out flat for its pictures: into few patches, for every border between two costs corners in the file and
points in the picture.

    lay(P, T, weight, side, padding) -> uv (a place for each corner of each triangle, 0..1, y down), how many patches, points to a metre

Patches are grown by merging neighbours, the pair that goes together best first (after Garland, Willmott and Heckbert, Hierarchical Face
Clustering on Polygonal Surfaces, 2001). What two make together is judged as a whole: how far it still faces one way (its area as a
vector, against its area), and how round its outline is. So the bumps of a rough stone do not break it into scraps, as they do where
each triangle is judged against the next. Each patch is then
flattened, given the size it has in the world, and packed by xatlas."""
import heapq, numpy as np, xatlas
from scipy.sparse import coo_matrix, diags; from scipy.sparse.linalg import splu; from scipy.sparse.csgraph import connected_components

def sides(T, unit):
    """Who is next to whom, as pairs of sides (side k of triangle f is f + k * n, from its corner k to the next): each goes with the one that runs
    the other way along the same line; where several do (two leaves that touch), with the one that looks most like it."""
    n = len(T); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); way, out = {}, []
    for i, k in enumerate(map(tuple, e.tolist())): way.setdefault(k, []).append(i)
    for (p, q), here in way.items():
        there = way.get((q, p)) if p < q else None
        if not there: continue
        if len(here) == len(there) == 1: out.append((here[0], there[0])); continue
        gone = set()
        for _, i, j in sorted((-float(unit[i % n] @ unit[j % n]), i, j) for i in here for j in there):
            if i not in gone and j not in gone and i % n != j % n: gone |= {i, j}; out.append((i, j))
    return np.array(out, np.int64).reshape(-1, 2)

def smooth(P, T, kind, most):
    """A normal for each corner of each triangle: one for all the triangles round a corner that hang together there without a break of more than
    `most` degrees between them (or of what they are made of)."""
    n = len(T); F = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); F /= np.maximum(1e-14, np.linalg.norm(F, axis=1, keepdims=True)); s = sides(T, F); f, g = s[:, 0] % n, s[:, 1] % n; s = s[((F[f] * F[g]).sum(1) > np.cos(np.radians(most))) & (kind[f] == kind[g])]; f, i, g, j = s[:, 0] % n, s[:, 0] // n, s[:, 1] % n, s[:, 1] // n
    a = np.concatenate([f * 3 + i, f * 3 + (i + 1) % 3]); b = np.concatenate([g * 3 + (j + 1) % 3, g * 3 + j]); group = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(3 * n, 3 * n)), directed=False)[1]
    e = [P[T[:, (k + 1) % 3]] - P[T[:, k]] for k in range(3)]; e = [x / np.maximum(1e-12, np.linalg.norm(x, axis=1, keepdims=True)) for x in e]; wide = np.stack([np.arccos(np.clip(-(e[k] * e[k - 1]).sum(1), -1, 1)) for k in range(3)], 1).ravel(); N = np.zeros((group.max() + 1, 3)); np.add.at(N, group, np.repeat(F, 3, 0) * wide[:, None]); l = np.linalg.norm(N, axis=1); N[l < 1e-6] = (0, 1, 0); N /= np.linalg.norm(N, axis=1, keepdims=True); return N[group].reshape(-1, 3, 3)

def patches(P, T, one_way=0.74, apart=0.25, scrap=0.02):
    n = len(T); A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; F = np.cross(B - A, C - A) / 2; area = np.linalg.norm(F, axis=1) + 1e-12; near = [dict() for _ in range(n)]; long = np.concatenate([np.linalg.norm(B - A, axis=1), np.linalg.norm(C - B, axis=1), np.linalg.norm(A - C, axis=1)]); rim = long[:n] + long[n:2 * n] + long[2 * n:]
    for i, j in sides(T, F / area[:, None]).tolist(): x, y = i % n, j % n; near[x][y] = near[x].get(y, 0) + float(long[i]); near[y][x] = near[x][y]
    V, S, O = F.tolist(), area.tolist(), rim.tolist(); up = list(range(n)); age = [0] * n
    def judge(a, b):
        v = [V[a][i] + V[b][i] for i in range(3)]; s = S[a] + S[b]; way = (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) ** .5 / s; o = O[a] + O[b] - 2 * near[a][b]; return (1 - way) + 0.022 * o * o / (12.57 * s), way if (V[a][0] * V[b][0] + V[a][1] * V[b][1] + V[a][2] * V[b][2]) > apart * (S[a] * S[b]) else -1      # (two that face quite different ways do not go together, however small one is: a leaf's front is not its back)
    heap = [(judge(a, b)[0], a, b, 0, 0) for a in range(n) for b in near[a] if a < b]; heapq.heapify(heap)
    def join(a, b):
        V[a] = [V[a][i] + V[b][i] for i in range(3)]; S[a] += S[b]; O[a] += O[b] - 2 * near[a][b]; up[b] = a; age[a] += 1; age[b] = -1; del near[a][b]
        for c, l in near[b].items():
            if c == a: continue
            near[a][c] = near[a].get(c, 0) + l; near[c][a] = near[a][c]; near[c].pop(b, None)
        near[b] = {}
    def go(limit):
        while heap:
            c, a, b, i, j = heapq.heappop(heap)
            if age[a] != i or age[b] != j or b not in near[a]: continue
            cost, way = judge(a, b)
            if way < limit: continue
            join(a, b)
            for d in near[a]: heapq.heappush(heap, (judge(a, d)[0], *((a, d, age[a], age[d]) if a < d else (d, a, age[d], age[a]))))
    go(one_way)
    # scraps go to whichever neighbour they share most of their outline with
    total = sum(S[i] for i in range(n) if age[i] >= 0)
    for i in sorted((i for i in range(n) if age[i] >= 0), key=lambda i: S[i]):
        if age[i] < 0 or not near[i] or S[i] > total * 0.0009: continue
        for b in sorted(near[i], key=lambda j: -near[i][j]):
            v, w = V[i], V[b]
            if (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) > scrap * S[i] * S[b]: join(b, i); break
    def top(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    return np.unique([top(i) for i in range(n)], return_inverse=True)[1]

def flatten(P, T, chart, times=16):
    """All patches at once, each on corners of its own: seen square on to begin with, then each triangle is turned as it would like to lie and
    the corners put where that suits them all best, again and again (as rigid as possible: Liu, Zhang, Xu, Gotsman, Gortler, A Local/Global
    Approach to Mesh Parameterization, 2008)."""
    own, inv = np.unique(np.repeat(chart, 3) * len(P) + T.ravel(), return_inverse=True); t = inv.reshape(-1, 3); X = P[own % len(P)]; of = own // len(P); n = len(X); m = chart.max() + 1; e1, e2 = X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]; F = np.cross(e1, e2); two = np.maximum(1e-14, np.linalg.norm(F, axis=1)); l = np.maximum(1e-9, np.linalg.norm(e1, axis=1))
    up = np.stack([np.bincount(chart, F[:, i], m) for i in range(3)], 1); up += [1e-13, 2e-13, 3e-13]; up /= np.linalg.norm(up, axis=1, keepdims=True); side = np.cross(np.where(np.abs(up[:, 1:2]) < 0.9, [[0., 1., 0.]], [[1., 0., 0.]]), up); side /= np.linalg.norm(side, axis=1, keepdims=True); ahead = np.cross(up, side); u = np.stack([(X * side[of]).sum(1), (X * ahead[of]).sum(1)], 1)
    q = np.zeros((len(t), 3, 2)); q[:, 1, 0] = l; q[:, 2, 0] = (e1 * e2).sum(1) / l; q[:, 2, 1] = two / l; cot = np.stack([((q[:, (i + 1) % 3] - q[:, i]) * (q[:, (i + 2) % 3] - q[:, i])).sum(1) / two for i in range(3)], 1); cot = np.clip(cot, 0.03, 12)
    first = np.unique(of, return_index=True)[1]; hold = np.zeros(n); hold[first] = 1e-3; I, J = np.concatenate([t[:, 1], t[:, 2], t[:, 0]]), np.concatenate([t[:, 2], t[:, 0], t[:, 1]]); d = np.stack([q[:, 1] - q[:, 2], q[:, 2] - q[:, 0], q[:, 0] - q[:, 1]], 1)      # (d: the side across from each corner)
    for turn in range(4):
        w = coo_matrix((cot.T.ravel(), (I, J)), shape=(n, n)).tocsr(); w = w + w.T; solve = splu((diags(np.asarray(w.sum(1)).ravel() + hold + 1e-9) - w).tocsc()).solve
        for _ in range(times if not turn else 8):
            g = np.stack([u[t[:, 1]] - u[t[:, 2]], u[t[:, 2]] - u[t[:, 0]], u[t[:, 0]] - u[t[:, 1]]], 1); a = (cot[:, :, None] * g * d).sum((1, 2)); b = (cot * (g[:, :, 1] * d[:, :, 0] - g[:, :, 0] * d[:, :, 1])).sum(1); r = np.maximum(1e-14, np.hypot(a, b)); a, b = a / r, b / r
            v = np.stack([a[:, None] * d[:, :, 0] - b[:, None] * d[:, :, 1], b[:, None] * d[:, :, 0] + a[:, None] * d[:, :, 1]], 2) * cot[:, :, None]; rhs = np.zeros((n, 2)); rhs[first] = u[first] * 1e-3
            for i in range(3): np.add.at(rhs, t[:, (i + 1) % 3], v[:, i]); np.add.at(rhs, t[:, (i + 2) % 3], -v[:, i])
            u = solve(rhs)
        small = signed(u[t]) < two * 0.5 * 0.12      # (what lies the wrong way up, or nearly so, has more to say from now on)
        if not small.any(): break
        cot[small] = np.minimum(200, cot[small] * 4 + 0.5)
    return u[t]

def signed(U): a, b = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; return (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / 2
def bits(T, chart):      # each patch in one piece: what hangs together by its sides
    side = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); f = np.tile(np.arange(len(T)), 3); key = np.concatenate([chart[f][:, None], side], 1); o = np.lexsort(key.T[::-1]); key, f = key[o], f[o]; same = np.flatnonzero((key[1:] == key[:-1]).all(1)); return connected_components(coo_matrix((np.ones(len(same)), (f[same], f[same + 1])), shape=(len(T), len(T))), directed=False)[1]
def split(P, T, chart, which):      # a patch that would not lie flat is cut in two across its longest way
    c = P[T].mean(1); top = chart.max() + 1
    for q in which:
        f = np.flatnonzero(chart == q)
        if len(f) < 2: continue
        x = c[f] - c[f].mean(0); d = np.linalg.svd(x, full_matrices=False)[2][0]; s = x @ d; far = s > np.median(s)
        if far.any() and not far.all(): chart[f[far]] = top; top += 1
    return bits(T, chart)

def lay(P, T, weight, side, padding=3, one_way=0.74):
    P = np.asarray(P, np.float64); T = np.asarray(T, np.int64); area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) / 2; chart = bits(T, patches(P, T, one_way))
    for turn in range(3):
        U = flatten(P, T, chart); s = signed(U); n = chart.max() + 1; flat = np.bincount(chart, s, n); real = np.bincount(chart, area, n)
        turned = np.bincount(chart, np.where(np.sign(s) != np.sign(flat)[chart], area, 0), n) / np.maximum(1e-12, real); tight = np.bincount(chart, np.where(np.abs(s) < area * 0.3, area, 0), n) / np.maximum(1e-12, real); bad = np.flatnonzero((turned > 0.01) | (tight > 0.15) | (np.abs(flat) < 1e-10))
        if not len(bad) or turn == 2: break
        chart = split(P, T, chart, bad)
    U *= weight[:, None, None]; s = np.abs(signed(U)).sum()
    # a corner of a patch is one corner, whatever triangles meet there
    flatU = U.reshape(-1, 2); key = np.concatenate([np.repeat(chart, 3)[:, None], T.reshape(-1, 1)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); tpu = side * np.sqrt(0.7 / s); best = None
    for i in range(7):
        a = xatlas.Atlas(); a.add_uv_mesh((flatU[first] * tpu).astype(np.float32), inv.reshape(-1, 3).astype(np.uint32)); c, p = xatlas.ChartOptions(), xatlas.PackOptions(); p.padding = padding; p.bilinear = True; p.rotate_charts = True; p.rotate_charts_to_axis = True; p.texels_per_unit = 1.0; p.resolution = 0; a.generate(c, p); over = max(a.width, a.height) / side
        if over <= 1 and (not best or tpu > best[0]): vm, ix, tx = a.get_mesh(0); best = (tpu, tx[ix] * [a.width / side, a.height / side], ix, a.chart_count)
        if best and 0.985 < over <= 1: break
        tpu = tpu / over * (0.998 if over > 1 else 0.999)
        if best and tpu <= best[0]: tpu = best[0] * 1.012
    return best[1], best[3], best[0], s * best[0] ** 2 / side ** 2, float((np.bincount(chart, np.where(np.abs(signed(U)) < area * weight ** 2 * 0.3, area, 0)).sum()) / area.sum())
