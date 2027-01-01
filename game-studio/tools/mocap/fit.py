"""3. A body fitted to the tracked points.

Unknown: where 21 points of the body are in each frame, in metres, in the camera's own frame; the lengths of the bones (one set for
all the clips of a session: it is one person). Asked of them, by least squares: be seen where the tracker saw them, through this lens; keep the
bones' lengths; leave the floor alone and stand still on it while a foot is down; do not jerk; and, weakly, lie as deep as the
tracker guessed. The lens is short and the camera near, so what comes closer looks larger, and that is what gives the depth away.
    python fit.py <session folder>"""
import sys, json, os, session
import numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
folder = sys.argv[1]; SES = session.load(folder); clips = list(SES['clips']); F = float(SES['lens']); QUIET = 'QUIET' in os.environ; TALL = SES['person'] / 1.75
HAND = {k: {int(t): {n: tuple(v) for n, v in m.items()} for t, m in c.get('hand', {}).items()} for k, c in SES['clips'].items()}; NEAR = {k: [tuple(v) for v in c.get('near', [])] for k, c in SES['clips'].items()}
# the tracker's points that are used, and their names here (L and R are the person's own)
USE = dict(nose=0, earL=7, earR=8, shL=11, shR=12, elL=13, elR=14, wrL=15, wrR=16, piL=17, piR=18, inL=19, inR=20, hiL=23, hiR=24, knL=25, knR=26, anL=27, anR=28, heL=29, heR=30, toL=31, toR=32)
N = list(USE); I = {n: i for i, n in enumerate(N)}; J = len(N); SRC = [USE[n] for n in N]
# lengths kept: (a, b, about how long on a person of 1.75 m, how firmly in metres). Left and right share one.
B = [('shL', 'shR', .355, .006), ('hiL', 'hiR', .205, .004), ('elL', 'wrL', .255, .004), ('shL', 'elL', .285, .006), ('hiL', 'knL', .425, .005), ('knL', 'anL', .415, .004), ('anL', 'heL', .075, .005), ('heL', 'toL', .215, .005), ('anL', 'toL', .175, .005),
     ('wrL', 'inL', .095, .006), ('wrL', 'piL', .085, .006), ('inL', 'piL', .06, .006), ('earL', 'earR', .145, .004), ('nose', 'earL', .125, .005)]
other = lambda n: n[:-1] + 'R' if n.endswith('L') else n
BONES = []
for k, (a, b, l, s) in enumerate(B):
    BONES.append((I[a], I[b], k, s))
    if a not in ('shL', 'hiL', 'earL') or b not in ('shR', 'hiR', 'earR'): BONES.append((I[other(a)], I[other(b)], k, s))
L0 = np.array([b[2] * TALL for b in B]); NL = len(B)
# the trunk bends, so its lengths are only roughly kept
SOFT = [('shL', 'hiL', .50, .03), ('shR', 'hiR', .50, .03), ('shL', 'hiR', .545, .035), ('shR', 'hiL', .545, .035), ('earL', 'shL', .23, .03), ('earR', 'shR', .23, .03), ('earL', 'shR', .30, .035), ('earR', 'shL', .30, .035)]
ACC = {**{n: .016 for n in N}, **{n: .05 for n in ('wrL', 'wrR', 'anL', 'anR')}, **{n: .06 for n in ('piL', 'piR', 'inL', 'inR', 'heL', 'heR', 'toL', 'toR')}, **{n: .035 for n in ('elL', 'elR', 'knL', 'knR')}, 'hiL': .012, 'hiR': .012, 'shL': .018, 'shR': .018}
acc = np.array([ACC[n] for n in N])
D = {k: np.load(session.path(folder, k, 'track')) for k in clips}; CX = {k: float(D[k]['W']) / 2 for k in clips}; CY = {k: float(D[k]['H']) / 2 for k in clips}; DOWN = {k: np.array(SES['clips'][k]['down'], float) for k in clips}; DOWN = {k: v / np.linalg.norm(v) for k, v in DOWN.items()}
for k in DOWN:      # (the room's straight edges say which way is down to a degree or two; tilt leans it by hand)
    TILT = SES['clips'][k].get('tilt', 0); c_, s_ = np.cos(np.radians(TILT)), np.sin(np.radians(TILT)); v = DOWN[k]; DOWN[k] = np.array([v[0], v[1] * c_ - v[2] * s_, v[1] * s_ + v[2] * c_])
# frames in which it can be seen that somebody simply stands: legs straight, trunk over the feet
STAND = {k: range(*c['stand']) for k, c in SES['clips'].items() if c.get('stand')}
P = {}
for k, d in D.items():
    a2, v2, a3, v3 = d['image2'][:, SRC], d['video2'][:, SRC], d['image3'][:, SRC], d['video3'][:, SRC]
    dis = np.linalg.norm(a2[..., :2] - v2[..., :2], axis=-1); uv = 0.5 * (a2[..., :2] + v2[..., :2]); vis = np.minimum(a2[..., 3], v2[..., 3])
    swap = dis > 60; uv[swap] = v2[..., :2][swap]
    sig = np.hypot(6.0, 0.7 * dis) / np.clip(vis, 0.12, 1) ** 1.0; inside = (uv[..., 0] > 4) & (uv[..., 0] < 2 * CX[k] - 4) & (uv[..., 1] > 4) & (uv[..., 1] < 2 * CY[k] - 10); sig[~inside] = 400
    for t_, m_ in HAND.get(k, {}).items():
        for nm, (hx, hy, hs) in m_.items(): uv[t_, I[nm]] = (hx, hy); sig[t_, I[nm]] = hs
        for nm in list(m_):      # (the heel goes with the ankle it hangs from: the tracker's is let go there)
            if nm.startswith('an'): sig[t_, I['he' + nm[-1]]] = 400
    P[k] = dict(uv=uv, sig=sig, mp=0.5 * (a3[..., :3] + v3[..., :3]), T=len(uv), t=d['t'])
def start(k):
    # a first guess: the tracker's own body, set at the distance at which its trunk and limbs look as large as they are
    p = P[k]; X = np.zeros((p['T'], J, 3)); core = [I[n] for n in ('shL', 'shR', 'hiL', 'hiR', 'knL', 'knR', 'earL', 'earR')]
    for t in range(p['T']):
        m = p['mp'][t]; u = p['uv'][t]; w = 1 / p['sig'][t] ** 2; A = []; b = []
        for j in range(J):
            x, y = (u[j] - [CX[k], CY[k]]) / F; s = np.sqrt(w[j]); A += [[s, 0, -x * s], [0, s, -y * s]]; b += [s * (x * m[j, 2] - m[j, 0]), s * (y * m[j, 2] - m[j, 1])]
        X[t] = m + np.linalg.lstsq(np.array(A), np.array(b), rcond=None)[0]
    return X
X = {k: start(k) for k in clips}; L = L0.copy(); H = {k: 1.1 for k in clips}
print('distance at the start', {k: round(float(X[k][0, :, 2].mean()), 2) for k in clips})
off = {}; n = 0
for k in clips: off[k] = n; n += P[k]['T'] * J * 3
iL = n; n += NL; iH = {k: n + i for i, k in enumerate(clips)}; n += len(clips)
FEET = [I[x] for x in ('heL', 'heR', 'toL', 'toR')]; SOLE = {I['heL']: .035, I['heR']: .035, I['toL']: .025, I['toR']: .025}
def build(it, iters):
    R, C, V, r = [], [], [], []; m = 0
    def add(cols, vals, res):      # one row a residual: cols (m, c), vals (m, c), res (m)
        nonlocal m
        cols = np.asarray(cols); vals = np.asarray(vals, float); res = np.asarray(res, float); q = len(res)
        R.append(np.repeat(np.arange(m, m + q), cols.shape[1])); C.append(cols.ravel()); V.append(vals.ravel()); r.append(res); m += q
    rob = lambda e, c: 1 / np.sqrt(1 + (e / c) ** 2)
    stats = {}
    for k in clips:
        p, x, o, T = P[k], X[k], off[k], P[k]['T']; idx = lambda t, j, c: o + (t * J + j) * 3 + c
        tt, jj = np.meshgrid(np.arange(T), np.arange(J), indexing='ij'); tt, jj = tt.ravel(), jj.ravel(); q = x[tt, jj]; z = np.maximum(q[:, 2], .3)
        eu, ev = F * q[:, 0] / z + CX[k] - p['uv'][tt, jj, 0], F * q[:, 1] / z + CY[k] - p['uv'][tt, jj, 1]; s = p['sig'][tt, jj]; w = rob(np.hypot(eu, ev) / s, 2.0) / s
        add(np.stack([idx(tt, jj, 0), idx(tt, jj, 2)], 1), np.stack([w * F / z, -w * F * q[:, 0] / z ** 2], 1), w * eu); add(np.stack([idx(tt, jj, 1), idx(tt, jj, 2)], 1), np.stack([w * F / z, -w * F * q[:, 1] / z ** 2], 1), w * ev)
        good = s < 40; stats[k] = np.median(np.hypot(eu, ev)[good])
        ts = np.arange(T)
        for a, b, l, sg in BONES:
            d = x[:, a] - x[:, b]; n_ = np.linalg.norm(d, axis=1); u = d / n_[:, None]; w = np.full(T, 1 / sg)
            add(np.concatenate([np.stack([idx(ts, a, c) for c in range(3)], 1), np.stack([idx(ts, b, c) for c in range(3)], 1), np.full((T, 1), iL + l)], 1), np.concatenate([u * w[:, None], -u * w[:, None], -w[:, None]], 1), (n_ - L[l]) * w)
        for a, b, l, sg in SOFT:
            a, b = I[a], I[b]; d = x[:, a] - x[:, b]; n_ = np.linalg.norm(d, axis=1); u = d / n_[:, None]; w = np.full(T, 1 / sg)
            add(np.concatenate([np.stack([idx(ts, a, c) for c in range(3)], 1), np.stack([idx(ts, b, c) for c in range(3)], 1)], 1), np.concatenate([u * w[:, None], -u * w[:, None]], 1), (n_ - l) * w)
        # as deep as the tracker guessed, limb by limb: weakly, and only in depth
        for a, b, l, sg in BONES:
            m_ = p['mp'][:, a] - p['mp'][:, b]; m_ = m_ / np.maximum(1e-6, np.linalg.norm(m_, axis=1, keepdims=True)) * L[l]; e = (x[:, a, 2] - x[:, b, 2]) - m_[:, 2]; vis = np.clip(20 / np.maximum(p['sig'][:, a], p['sig'][:, b]), .15, 1); vis[[t_ for t_ in HAND.get(k, {}) if any(N[j] in HAND[k][t_] for j in (a, b))]] = .02; w = vis / .10 * rob(e / .10, 1.0)
            add(np.stack([idx(ts, a, 2), idx(ts, b, 2)], 1), np.stack([w, -w], 1), e * w)
        for (a, b) in (('shL', 'shR'), ('hiL', 'hiR')):      # which way the trunk faces: the tracker is good at that
            a, b = I[a], I[b]; m_ = p['mp'][:, a] - p['mp'][:, b]; m_ = m_ / np.linalg.norm(m_, axis=1, keepdims=True) * L[0 if a == I['shL'] else 1]; e = (x[:, a, 2] - x[:, b, 2]) - m_[:, 2]; w = np.full(T, 1 / .05) * rob(e / .05, 1.5); add(np.stack([idx(ts, a, 2), idx(ts, b, 2)], 1), np.stack([w, -w], 1), e * w)
        for t in STAND.get(k, ()):
            for sd in 'LR':
                h_, k_, a_ = I['hi' + sd], I['kn' + sd], I['an' + sd]; q_ = L[4] / (L[4] + L[5])
                for c in range(3): e = x[t, k_, c] - (x[t, h_, c] * (1 - q_) + x[t, a_, c] * q_); add([[idx(t, k_, c), idx(t, h_, c), idx(t, a_, c)]], [[1 / .012, -(1 - q_) / .012, -q_ / .012]], [e / .012])
            hip = [I['hiL'], I['hiR']]; ank = [I['anL'], I['anR']]; sh = [I['shL'], I['shR']]      # hips and shoulders over the ankles, front to back
            zz = np.array([0, 0, 1.0]); zz = zz - DOWN[k] * DOWN[k][2]; zz /= np.linalg.norm(zz)
            for up, off_ in ((hip, .02), (sh, .0)):
                e = (x[t, up].mean(0) - x[t, ank].mean(0)) @ zz + off_; add([[idx(t, j, c) for j in up + ank for c in range(3)]], [[v / .03 for j in up for v in zz / 2] + [-v / .03 for j in ank for v in zz / 2]], [e / .03])
        for t_, a_, b_, by in NEAR.get(k, ()):
            e = x[t_, I[a_], 2] - x[t_, I[b_], 2] + by
            if e > 0: add([[idx(t_, I[a_], 2), idx(t_, I[b_], 2)]], [[1 / .04, -1 / .04]], [e / .04])
        # no jerks
        t1 = np.arange(1, T - 1); dt = np.diff(p['t']); 
        for j in range(J):
            for c in range(3):
                e = x[t1 - 1, j, c] - 2 * x[t1, j, c] + x[t1 + 1, j, c]; w = rob(e / acc[j], 1.5) / acc[j] * (1.0 if c < 2 else 1.6); add(np.stack([idx(t1 - 1, j, c), idx(t1, j, c), idx(t1 + 1, j, c)], 1), np.stack([w, -2 * w, w], 1), e * w)
        # the floor: height above it along the room's own up; soles rest on it, nothing goes through it, and a foot that is down stays
        dn = DOWN[k]
        for j in FEET + [I['anL'], I['anR']]:
            rest = SOLE.get(j, .09); h = H[k] - x[:, j] @ dn - rest; below = h < 0; w = np.where(below, 1 / .008, 0.0)
            if j in SOLE:      # near the floor and hardly moving in the picture: it is down
                duv = np.linalg.norm(np.gradient(p['uv'][:, j], axis=0), axis=1); slow = np.exp(-(duv / 5.0) ** 2) * (np.abs(h) < (.12 if it < iters // 2 else .06)); w = np.maximum(w, slow / .015)
                g = slow[1:] * slow[:-1]; p['down', j] = slow
                for c in range(3): e = x[1:, j, c] - x[:-1, j, c]; add(np.stack([idx(ts[1:], j, c), idx(ts[:-1], j, c)], 1), np.stack([g / .004, -g / .004], 1), e * g / .004)
            add(np.concatenate([np.stack([idx(ts, j, c) for c in range(3)], 1), np.full((T, 1), iH[k])], 1), np.concatenate([-dn * w[:, None], w[:, None]], 1), h * w)
    add(np.arange(iL, iL + NL)[:, None], np.full((NL, 1), 1 / .02), (L - L0) / .02); add(np.arange(iL, iL + NL)[None], (1 / L0 / NL / .003)[None], [((L / L0).mean() - 1) / .003]);      # (how large the whole is cannot be seen by one lens: it is given)
    add(np.array([[iH[k]] for k in clips]), np.full((len(clips), 1), 1 / .5), [(H[k] - 1.1) / .5 for k in clips])
    A = sp.csr_matrix((np.concatenate(V), (np.concatenate(R), np.concatenate(C))), shape=(m, n)); return A, np.concatenate(r), stats
from scipy.linalg import solveh_banded
def solve(G, b):
    # each clip is a band (a frame knows only the two before and after it); the bones' lengths and the camera's height touch every frame: a border round the bands
    BW = 3 * J * 3 - 1; e0 = np.arange(iL, n); K = len(e0); S = G[e0][:, e0].toarray() + np.eye(K) * .1; rb = b[e0].copy(); hold = []
    for k in clips:
        o, m = off[k], P[k]['T'] * J * 3; g = G[o:o + m, o:o + m].tocoo(); low = g.row >= g.col; band = np.zeros((BW + 1, m)); np.add.at(band, (g.row[low] - g.col[low], g.col[low]), g.data[low]); band[0] += .1
        E = G[o:o + m][:, e0].toarray(); Y = solveh_banded(band, np.concatenate([E, b[o:o + m, None]], 1), lower=True, overwrite_ab=True); S -= E.T @ Y[:, :-1]; rb -= E.T @ Y[:, -1]; hold.append((o, m, Y))
    d = np.zeros(n); de = np.linalg.solve(S, rb); d[e0] = de
    for o, m, Y in hold: d[o:o + m] = Y[:, -1] - Y[:, :-1] @ de
    return d
ITERS = int(os.environ.get('ITERS', 60))
for it in range(ITERS):
    A, r, stats = build(it, ITERS); G = (A.T @ A).tocsc(); dx = np.clip(solve(G, -(A.T @ r)), -.15, .15)
    for k in clips: X[k] = X[k] + dx[off[k]:off[k] + P[k]['T'] * J * 3].reshape(-1, J, 3); H[k] += dx[iH[k]]
    L = L + dx[iL:iL + NL]
    if (it % 10 == 0 and not QUIET) or it == ITERS - 1: print(it, 'moved', np.abs(dx).max().round(4), 'cost', (r @ r).round(0), 'seen within (px, median)', {k: round(float(v), 1) for k, v in stats.items()})
print('bones (cm):', {b[0][:-1] + '-' + b[1][:-1]: round(float(l) * 100, 1) for b, l in zip(B, L)}); print('camera above the floor (m)', {k: round(float(H[k]), 2) for k in clips})
for k in clips:
    # into the room: x to the picture's right, y up from the floor, z towards the camera
    dn = DOWN[k]; f = np.array([0, 0, 1.0]); f = f - dn * (f @ dn); f /= np.linalg.norm(f); rt = np.cross(dn, f); M = np.stack([rt, -dn, -f]); W = X[k] @ M.T + np.array([0, H[k], 0])
    np.savez_compressed(session.path(folder, k, 'body'), X=W, cam=X[k], names=N, t=P[k]['t'], down=np.stack([P[k]['down', j] for j in FEET], 1), M=M, H=H[k], uv=P[k]['uv'], sig=P[k]['sig'])
    hip = W[:, [I['hiL'], I['hiR']]].mean(1); print(k, 'hips from', hip[:, 1].min().round(2), 'to', hip[:, 1].max().round(2), 'm; travelled x', np.ptp(hip[:, 0]).round(2), 'z', np.ptp(hip[:, 2]).round(2), '; feet lowest', W[:, FEET, 1].min().round(3))
