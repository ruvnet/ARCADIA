# wear.py: what the kit's body wears, made here by rule and cut to the body's own measure: eyeballs, hair, a jacket with a sash, wide trousers.
# Every point of a piece is tied to the body (two of its points, a share between them, a distance off the skin, and a set step besides), so that the game can move the piece
# when a slider reshapes the body (js/kit.js). A piece cut from the skin itself keeps the skin's own place on the paint sheet, so its cloth can be painted with the same map.
import sys, json, gzip, base64, numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, '/home/claude/kit/tools'); from shape import *; from eyes import ball
b = np.load('/home/claude/kit/build/base.npz'); V, pv, puv, I0, N, Wt, G, C = b['V'], b['pv'], b['puv'], b['I0'], b['N'], b['W'], b['G'], b['C']; M = np.load('/home/claude/kit/build/shapes.npz'); EYE, EAR, MOUTH = M['EYE'], M['EAR'], M['MOUTH']
P = V[pv]; Np = N[pv]; Wp = Wt[pv]; Cp = C[pv]; x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x); sm = lambda a, b_, v: np.clip((v - a) / (b_ - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b_ - a), 0, 1)); grp = lambda names: Wp[:, [B[n] for n in names]].sum(1)
ARM = grp([s + n for s in ('Left', 'Right') for n in ('Arm', 'ForeArm', 'Hand', 'Fingers', 'Tips')]); LEG = grp([s + n for s in ('Left', 'Right') for n in ('UpLeg', 'Leg', 'Foot', 'ToeBase')]); HEAD = grp(['Head', 'neck']); HD = grp(['Head'])
pieces = []
def cut(s, tris=I0):                                              # the part of the skin where s > 0, with a clean edge where s = 0: points as (a, b, share), triangles
    idx = {}; pts = []; out = []
    def pt(a, b_=None, t=0.0):
        k = (a, b_, round(t, 4)) if b_ is not None else (a,)
        if k not in idx: idx[k] = len(pts); pts.append((a, a if b_ is None else b_, t))
        return idx[k]
    def mid(a, b_): t = s[a] / (s[a] - s[b_]); return pt(a, b_, t) if a < b_ else pt(b_, a, 1 - t)
    for f in tris:
        f = [int(v) for v in f]; inn = [s[v] > 0 for v in f]; k = sum(inn)
        if k == 0: continue
        if k == 3: out.append([pt(v) for v in f]); continue
        poly = []
        for i in range(3):
            a, b_ = f[i], f[(i + 1) % 3]
            if inn[i]: poly.append(pt(a))
            if inn[i] != inn[(i + 1) % 3]: poly.append(mid(a, b_))
        out += [[poly[0], poly[i], poly[i + 1]] for i in range(1, len(poly) - 1)]
    return np.array(pts), np.array(out)
def tied(pts, off, extra=None):                                   # where a tied point lies, its outward direction, weights, centre of rotation, place on the paint
    a = pts[:, 0].astype(int); b_ = pts[:, 1].astype(int); t = pts[:, 2][:, None]; base = P[a] * (1 - t) + P[b_] * t; n = Np[a] * (1 - t) + Np[b_] * t; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    e = np.zeros_like(base) if extra is None else extra; return base + n * np.asarray(off)[:, None] + e, n, Wp[a] * (1 - t) + Wp[b_] * t, Cp[a] * (1 - t) + Cp[b_] * t, puv[a] * (1 - t) + puv[b_] * t
def add(id_, kind, pts, off, F, uv=None, extra=None, W=None, nrm=None, cover=None, **more):
    pos, n, w, c, u = tied(pts, off, extra); pieces.append(dict(id=id_, kind=kind, pts=pts, off=np.asarray(off, float), extra=np.zeros_like(pos) if extra is None else extra, F=np.asarray(F), pos=pos, n=n if nrm is None else nrm, W=w if W is None else W, C=c, uv=u if uv is None else uv, cover=np.array([], int) if cover is None else cover, own=nrm is not None, **more)); return pieces[-1]
def near(Q):                                                      # free points, each tied to the nearest point of the skin by a set step
    _, i = cKDTree(P).query(Q); pts = np.stack([i, i, np.zeros(len(i))], 1); return pts, Q - P[i]
def grid(rows, n, closed=True):                                   # triangles of a net of rows x n points
    F = []
    for r in range(rows - 1):
        for j in range(n if closed else n - 1): a = r * n + j; b_ = r * n + (j + 1) % n; F += [[a, b_, a + n], [b_, b_ + n, a + n]]
    return np.array(F)
def facing(Q, F):                                                 # outward directions of a free net
    n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); Nn = np.zeros_like(Q)
    for c in range(3): np.add.at(Nn, F[:, c], n)
    Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
    # whichever way round the net's triangles were listed, the directions leave its middle: a piece lit from the inside is bright on its shaded side and dark in the sun
    return Nn if (Nn * (Q - Q.mean(0))).sum() >= 0 else -Nn
# ---------------------------------------------------------------- eyes
r = np.load('/home/claude/kit/out/face-ref.npz'); nV = int(r['nV']); Pe = r['P'][nV:]; half = len(Pe) // 2; eyes = []
for sd in range(2):
    pe = Pe[sd * half:(sd + 1) * half]; cen = pe[0] - [0, 0, np.linalg.norm(pe[0] - pe[1:].mean(0)) * 0]; p0, n0, u0, t0, _ = ball(np.zeros(3), 1.0, sd); rad = float(np.linalg.norm(pe[1] - pe[0]) / np.linalg.norm(p0[1] - p0[0])); centre = pe[0] - [0, 0, rad]
    pts, extra = near(pe); w = np.zeros((len(pe), 26)); w[:, B['Head']] = 1; pc = add(f'eye{sd}', 'eye', pts, np.zeros(len(pe)), t0, uv=u0, extra=extra, W=w, nrm=n0, centre=centre.round(5).tolist(), radius=round(rad, 5)); pc['C'] = pe.copy(); eyes.append(centre)
# the lid's edge round each eye (points of the skin nearest the ball's rim): the game moves and sizes the ball by them
for sd, pc in enumerate(pieces[:2]):
    c = np.array(pc['centre']); d = np.linalg.norm(P - c, axis=1); rim = np.where((d < pc['radius'] + .0022) & (P[:, 2] > c[2] + .004))[0]; pc['rim'] = rim.tolist(); print('eye', sd, 'rim points', len(rim), 'radius mm', round(pc['radius'] * 1000, 2))
# ---------------------------------------------------------------- hair: the scalp, raised
hc = np.array([0, EYE[1] + .028, .018]); th = np.degrees(np.arctan2(ax, z - hc[2])); line = np.interp(th, [0, 40, 58, 70, 79, 88, 104, 120, 150, 180], [.066, .064, .052, .024, -.016, -.006, -.008, -.042, -.074, -.078]) + EYE[1]
above = (HEAD > .5) & (y > EYE[1] + .034) & (y < EYE[1] + .05); wide = np.interp(z, np.linspace(-.09, .09, 10), [ax[above & (np.abs(z - zz) < .012)].max() if (above & (np.abs(z - zz) < .012)).any() else 0 for zz in np.linspace(-.09, .09, 10)]); ear = np.clip((ax - wide - .004) / .003, 0, 1) * (np.abs(y - EAR[1]) < .033) * (z < .05) * (z > -.03); print('skull half width above the ears', wide[HEAD > .5].max().round(4), 'ear points', int((ear > .5).sum())); hairy = (y - line) - ear * .034 - (1 - sm(.3, .7, HEAD)) * .2; crown = np.array([0, P[HEAD > .5][:, 1].max(), -.01]); up = sm(0, .05, y - line); np.save('/home/claude/kit/build/hairy.npy', hairy)
EDGE = .012                                                       # a head of hair runs this far past the hairline; there its paint is cut into strand ends (js/kit.js)
def hair(id_, thick, **more):
    # (its place on the paint: across the sheet, from the front of the head round to the back, both sides alike so that no seam runs down the back; down it, from the strand ends at the edge to the crown)
    pts, F = cut(hairy + EDGE); lab = np.arange(len(pts))
    for it in range(60):
        m = lab[F].min(1); old = lab.copy(); [np.minimum.at(lab, F[:, c], m) for c in range(3)]
        if (old == lab).all(): break
    big = np.bincount(lab).argmax(); F = F[lab[F[:, 0]] == big]; a = pts[:, 0].astype(int); b_ = pts[:, 1].astype(int); t = pts[:, 2]; hr = hairy[a] * (1 - t) + hairy[b_] * t; h = np.maximum(hr, 0); q = P[a] * (1 - t[:, None]) + P[b_] * t[:, None]
    off = thick(h, q); ang = np.arctan2(q[:, 0], q[:, 2] - hc[2]); uv = np.stack([np.abs(ang) / np.pi, np.clip((hr + EDGE) / .11, 0, 1)], 1); return add(id_, 'hair', pts, off, F, uv=uv, cover=np.where(hairy > .012)[0], coarse=1, **more)      # (coarse: under hair, the scalp is left out of the body's coarser lists only; they would show through it, and throw their shadow on it)
hair('crop', lambda h, q: .0022 + .0030 * sm(0, .02, h)); hair('short', lambda h, q: .0028 + .012 * sm(0, .05, h) + .008 * sm(.02, .09, h) * sm(.0, .08, q[:, 2] + .02))
sl = hair('sleek', lambda h, q: .0025 + .006 * sm(0, .03, h)); hair('full', lambda h, q: .003 + .013 * sm(0, .05, h))
def blob(c, rr, rows=7, n=12):                                    # a knot of hair
    Q = [];
    for i in range(rows):
        ph = np.pi * (i + .5) / rows
        for j in range(n): a = 2 * np.pi * j / n; Q.append(c + np.array([np.sin(ph) * np.cos(a) * rr[0], np.cos(ph) * rr[1], np.sin(ph) * np.sin(a) * rr[2]]))
    return np.array(Q), grid(rows, n)[:, ::-1], np.stack([np.tile(1 - np.abs(2 * np.arange(n) / n - 1), rows), np.repeat(np.linspace(.2, .8, rows), n)], 1)
def free(id_, kind, Q, F, uv, bone=None, **more):
    pts, extra = near(Q); nn = facing(Q, F); W = None
    if bone is not None: W = np.zeros((len(Q), 26)); W[:, B[bone]] = 1
    return add(id_, kind, pts, np.zeros(len(Q)), F, uv=uv, extra=extra, W=W, nrm=nn, **more)
top = crown + [0, -.004, -.03]; Q, F, uv = blob(top + [0, .018, 0], [.024, .022, .026]); free('knot', 'hair', Q, F, uv, 'Head')
tail = []; n = 8
for i, (yy, zz, rr) in enumerate([(crown[1] - .03, -.105, .020), (crown[1] - .055, -.125, .024), (crown[1] - .10, -.128, .022), (crown[1] - .16, -.118, .019), (crown[1] - .22, -.108, .014), (crown[1] - .27, -.104, .006)]):
    for j in range(n): a = 2 * np.pi * j / n; tail.append([np.cos(a) * rr * 1.25, yy + np.sin(a) * rr * .25, zz + np.sin(a) * rr])
tail = np.array(tail); free('tail', 'hair', tail, grid(6, n)[:, ::-1], np.stack([np.tile(1 - np.abs(2 * np.arange(n) / n - 1), 6), np.repeat(np.linspace(.15, 1, 6), n)], 1), 'Head')
# long hair: a curtain that falls from above the ears to the shoulders, round the back; its top goes with the head, its ends rest by the neck and shoulders
# (its first row is tucked in under the cap of hair, so that the curtain comes out from beneath it and no rim stands off the head)
cols = np.radians(np.linspace(54, 306, 29)); rowsL = [(-.13, .064, .082), (0.0, .088, .112), (.2, .090, .114), (.42, .086, .104), (.62, .083, .096), (.82, .088, .100), (1.0, .096, .108)]; Q = []; uv = []; Wl = np.zeros((len(rowsL) * len(cols), 26)); y_top = EYE[1] + .038
for i, (t_, rx, rz) in enumerate(rowsL):
    for j, a_ in enumerate(cols):
        back = max(0, -np.cos(a_)); y_end = 1.392 - .05 * back; yy = y_top + (y_end - y_top) * t_; Q.append([np.sin(a_) * rx, yy, hc[2] - .012 + np.cos(a_) * rz - .010 * t_ * back]); uv.append([a_ / (2 * np.pi), .5 - .48 * t_]); k_ = i * len(cols) + j; lo = sm(.35, 1.0, t_); Wl[k_, B['Head']] = 1 - lo; Wl[k_, B['neck']] = lo * .5; Wl[k_, B['Spine']] = lo * .5
Q = np.array(Q); F = grid(len(rowsL), len(cols), closed=False)[:, ::-1]; pts, extra = near(Q); add('fall', 'hair', pts, np.zeros(len(Q)), F, uv=np.array(uv), extra=extra, W=Wl, nrm=facing(Q, F))
# ---------------------------------------------------------------- a straw hat: a broad shallow cone
apex = np.array([0, crown[1] + .042, .004]); Rb = .235; seg = 22; Q = [apex]; uv = [[.5, 0]]
for i in range(1, 6):
    f = i / 5
    for j in range(seg): a_ = 2 * np.pi * j / seg; Q.append([np.sin(a_) * Rb * f, apex[1] - .116 * f ** 1.15, apex[2] + np.cos(a_) * Rb * f]); uv.append([1 - abs(2 * j / seg - 1), f])
Q = np.array(Q); F = [[0, 1 + j, 1 + (j + 1) % seg] for j in range(seg)]
for i in range(4):
    a0 = 1 + i * seg
    for j in range(seg): j2 = (j + 1) % seg; F += [[a0 + j, a0 + seg + j, a0 + seg + j2], [a0 + j, a0 + seg + j2, a0 + j2]]
F = np.array(F); free('kasa', 'hat', Q, F, np.array(uv), 'Head')
# ---------------------------------------------------------------- straw sandals: a sole under each foot (their cords are painted on the foot: tools/kit/build.py)
for sd, name in ((1, 'Left'), (-1, 'Right')):
    foot = (grp([name + 'Foot', name + 'ToeBase']) > .5) & (y < .03); x0, x1, z0, z1 = x[foot].min(), x[foot].max(), z[foot].min(), z[foot].max(); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; sx, sz = (x1 - x0) / 2 + .007, (z1 - z0) / 2 + .008; Q = []; uv = []; seg = 20
    for r_, (inset, yy) in enumerate([(.6, .0065), (1.0, .0065), (1.0, -.0015)]):
        for j in range(seg): a_ = 2 * np.pi * j / seg; c_, s_ = np.cos(a_), np.sin(a_); Q.append([cx + sx * inset * np.sign(c_) * abs(c_) ** .62, yy, cz + sz * inset * np.sign(s_) * abs(s_) ** .8]); uv.append([1 - abs(2 * j / seg - 1), r_ / 2])
    Q = np.array(Q); F = grid(3, seg)[:, ::-1]; pts, extra = near(Q); W_ = np.zeros((len(Q), 26)); toe = sm(G[B[name + 'ToeBase'], 2] - .012, G[B[name + 'ToeBase'], 2] + .012, Q[:, 2]); W_[:, B[name + 'Foot']] = 1 - toe; W_[:, B[name + 'ToeBase']] = toe; add('sole_' + name[0], 'sandal', pts, np.zeros(len(Q)), F, uv=np.array(uv), extra=extra, W=W_, nrm=facing(Q, F))
# ---------------------------------------------------------------- a jacket: crossed at the chest, tied with a sash, sleeves to the forearm
HEM = .80; front = sm(-.02, .03, z); s_t = np.minimum.reduce([y - HEM, (1.418 - y) * .8, ((1.262 + 2.5 * ax) * front + 1.6 * (1 - front) - y) * .42]); s_a = .515 - ax; s = (1 - ARM - LEG) * s_t + ARM * np.minimum(s_a, .06) + LEG * (y - HEM); s = np.where(HD > .4, -1, s)
pts, F = cut(s); a = pts[:, 0].astype(int); t = pts[:, 2]; q = P[a] * (1 - t[:, None]) + P[pts[:, 1].astype(int)] * t[:, None]; arm = ARM[a]; qa = np.abs(q[:, 0])
off = (1 - arm) * (.008 + .007 * sm(1.34, 1.16, q[:, 1]) + .012 * sm(1.02, .82, q[:, 1]) + .004 * sm(.03, 0, np.abs(q[:, 1] - 1.065))) + arm * (.011 + .022 * sm(.20, .50, qa)); low = q[F].mean(1)[:, 1] < .985; F = np.vstack([F[~low], F[low]]); add('jacket', 'cloth', pts, off, F, cover=np.where(s > .028)[0], sheet=0, tuck=int((~low).sum()))      # (the triangles below the waist come last: tucked into trousers, they are not drawn)
# ---------------------------------------------------------------- wide trousers: a band round the waist, a ring round the hips, a wide leg each
def section(y0, sel):
    m = sel & (np.abs(y - y0) < .02); return (x[m].min(), x[m].max(), z[m].min(), z[m].max())
torso = (ARM < .3); n = 28; Q = []; uv = []; rows = [1.062, 1.03, .98, .93, .88, .845]
for i, yy in enumerate(rows):
    x0, x1, z0, z1 = section(yy, torso); m = .030 + .016 * i / (len(rows) - 1); rx = (x1 - x0) / 2 + m; rz = (z1 - z0) / 2 + m; cz = (z0 + z1) / 2
    for j in range(n): a = 2 * np.pi * j / n; pl = 1 + .03 * np.abs(((a * 7 / np.pi) % 2) - 1) * (np.cos(a) > -.2) * (i > 0); Q.append([np.sin(a) * rx * pl, yy, cz + np.cos(a) * rz * pl]); uv.append([1 - abs(2 * j / n - 1), .02 + .16 * i / (len(rows) - 1)])
Q = np.array(Q); F = grid(len(rows), n); pts, extra = near(Q); W = Wp[pts[:, 0].astype(int)].copy(); keepb = [B[k_] for k_ in ('Hips', 'Spine02', 'Spine01', 'LeftUpLeg', 'RightUpLeg')]; W2 = np.zeros_like(W); W2[:, keepb] = W[:, keepb]; W2 /= np.maximum(W2.sum(1, keepdims=True), 1e-9)
add('hakama_top', 'cloth', pts, np.zeros(len(Q)), F, uv=np.array(uv), extra=extra, W=W2, nrm=facing(Q, F), cover=np.where((LEG > .5) & (y > .17) & (y < .86))[0], sheet=1)
for sd, name in ((1, 'Left'), (-1, 'Right')):
    Q = []; uv = []; ys = [.875, .80, .70, .60, .50, .40, .30, .20, .115]; W = np.zeros((len(ys) * n, 26))
    for i, yy in enumerate(ys):
        f = i / (len(ys) - 1); cx = sd * (.088 + .014 * f); cz = .004 - .006 * f; rx = .100 + .034 * f; rz = .118 + .040 * f; kn = sm(G[B['LeftLeg'], 1] + .06, G[B['LeftLeg'], 1] - .06, yy); h = sm(.93, .80, yy)
        for j in range(n): a = 2 * np.pi * j / n; pl = 1 + .035 * np.abs(((a * 6 / np.pi) % 2) - 1) * (np.cos(a) > -.3); Q.append([cx + np.sin(a) * rx * pl, yy, cz + np.cos(a) * rz * pl]); uv.append([1 - abs(2 * j / n - 1), .20 + .78 * f]); k_ = i * n + j; W[k_, B[name + 'Leg']] = kn; W[k_, B[name + 'UpLeg']] = (1 - kn) * h; W[k_, B['Hips']] = (1 - kn) * (1 - h)
    Q = np.array(Q); F = grid(len(ys), n); pts, extra = near(Q); add('hakama_' + name[0], 'cloth', pts, np.zeros(len(Q)), F if sd > 0 else F, uv=np.array(uv), extra=extra, W=W, nrm=facing(Q, F), sheet=1)
BOX = {'eye': [.5, .5, .25, .25], 'hair': [0, .5, .5, .5], 'hat': [.5, .75, .5, .25], 'sandal': [.75, .5, .25, .25]}
for p in pieces: p['box'] = [0, 0, .5, .5] if p['id'] == 'jacket' else [.5, 0, .5, .5] if p['id'].startswith('hakama') else BOX[p['kind']]; print(p['id'], len(p['pos']), len(p['F']), end='  ')
print()
np.save('/home/claude/kit/build/wear.npy', np.array(pieces, dtype=object), allow_pickle=True)
