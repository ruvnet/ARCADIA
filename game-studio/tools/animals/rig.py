"""An animal on four legs given Arcadia's skeleton for such (engine/animal/skeleton.js), so that the gaits the engine works out move it.

    python rig.py <recipe.json> <thinned folder> <skeleton.json from the engine> <out folder>

The recipe says where the joints lie as the animal was made. From that come the skeleton at rest (left and right alike, the neck straight
ahead) and how each bone was turned when the surface was made. Which bones a point follows is worked out from the piece of the body it is
nearest to, smoothed over the surface; what is worn on the back (saddle, blanket, girth) is one stiff piece, and hooves are stiff.
Every point is also told what it is, for the coat to be dyed: coat, dark legs, or mane and tail; what is worn is none of them."""
import sys, json, os, numpy as np, cv2
from scipy.sparse import coo_matrix, diags; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree; from scipy.spatial.transform import Rotation as Ro
rec, src, sk, out = json.load(open(sys.argv[1])), sys.argv[2], json.load(open(sys.argv[3])), sys.argv[4]; os.makedirs(out, exist_ok=True)
NAMES, PAR = sk['names'], sk['parents']; BI = {n: i for i, n in enumerate(NAMES)}; S = rec['height'] / rec['withers']; SH = np.array(rec.get('shift', [0, 0, 0]), float)
J = {k: (np.array(v, float) + SH) * S for k, v in rec['joints'].items()}; J['root'] = np.zeros(3); unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); M = np.array([-1, 1, 1.])
LEGS = ['LF', 'RF', 'LH', 'RH']; CHILD = {'neck1': 'neck2', 'neck2': 'neck3', 'neck3': 'head', 'head': 'nose', 'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4', 'tail4': 'tip', **{a + l: b + l for l in LEGS for a, b in (('blade', 'upper'), ('upper', 'fore'), ('fore', 'cannon'), ('cannon', 'pastern'), ('pastern', 'hoof')) if a + l in J}}
# ---- the skeleton at rest: both sides alike, and the neck, which was made turned aside, laid straight ahead with its lengths kept
R = {}; mirror = lambda n: n[:-2] + ('R' if n[-2] == 'L' else 'L') + n[-1] if n[-2:] in LEGS else n[:-1] + ('R' if n[-1] == 'L' else 'L')
ALL = NAMES + ['nose', 'tip'] + [a + l for a in ('toe', 'heel') for l in LEGS]
for n in ALL:
    if n[-2:] in LEGS or n in ('stirrupL', 'stirrupR'): R[n] = (J[n] + J[mirror(n)] * M) / 2
    elif n not in ('neck2', 'neck3', 'head', 'nose', 'jaw', 'earL', 'earR'): R[n] = J[n] * [0, 1, 1]
for a, b in (('neck1', 'neck2'), ('neck2', 'neck3'), ('neck3', 'head'), ('head', 'nose')): d = J[b] - J[a]; R[b] = R[a] + [0, d[1], np.hypot(d[0], d[2])]
least = lambda a, b: Ro.align_vectors([unit(b)], [unit(a)])[0]; yaw = lambda a, b: Ro.from_euler('y', np.arctan2((J[b] - J[a])[0], (J[b] - J[a])[2])); turn = {n: Ro.identity() for n in NAMES}
for n in ('neck1', 'neck2', 'neck3', 'head'): turn[n] = yaw(n, CHILD[n])
for n in ('jaw', 'earL', 'earR'): turn[n] = turn['head']; R[n] = R['head'] + turn['head'].inv().apply(J[n] - J['head'])
R['jaw'][0] = 0; e = (R['earL'] + R['earR'] * M) / 2; R['earL'], R['earR'] = e, e * M
for l in LEGS:
    for a in ('upper', 'fore', 'cannon', 'pastern') + (('blade',) if l[1] == 'F' else ()): turn[a + l] = least(R[CHILD[a + l]] - R[a + l], J[CHILD[a + l]] - J[a + l])
# ---- the surface
def load(k): d = np.load(f'{src}/{k}.npz'); return d['P'].astype(float), d['F'].astype(int), d['U'].astype(float)
im = cv2.imread(src + '/Color.jpg')[:, :, ::-1].astype(np.float32) / 255; H_ = im.shape[0]
def colours(P, F, U):      # the mean colour round each corner, from a few places on every triangle
    c = np.zeros((len(P), 3)); w = np.zeros(len(P))
    for b in ((.8, .1, .1), (.1, .8, .1), (.1, .1, .8), (.34, .33, .33)):
        q = np.einsum('i,nij->nj', b, U); px = im[np.clip((q[:, 1] * H_).astype(int), 0, H_ - 1), np.clip((q[:, 0] * H_).astype(int), 0, H_ - 1)]
        for k in range(3): np.add.at(c, F[:, k], px * b[k]); np.add.at(w, F[:, k], b[k])
    return c / np.maximum(1e-9, w)[:, None]
def spread(P, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P), len(P))).tocsr(); A.data[:] = 1; return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
P, F, U = load('lod0'); C = colours(P, F, U); A = spread(P, F); nV = len(P); x, y, z = (P / S - SH).T; r, g, b = C.T; lum = C @ [.3, .59, .11]
# what is worn: between the edges of the blanket, whatever has not the orange of the coat; and the straps on the head and the breast by their leather
box = (z > -.118) & (z < .197) & (y > .305) & ~((z > .165) & (y < .44)); plain = (r > 1.75 * b) & (r > .2); wear = box & (~plain | ((y > .555) & (z < .165)))
k = wear * 1.0
for _ in range(6): k = .3 * k + .7 * (A @ k)
wear = box & (k > .5); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]]); e = e[wear[e[:, 0]] & wear[e[:, 1]]]; nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nV, nV)), directed=False); big = np.argmax(np.bincount(lab[wear])); wear &= lab == big
# (the root of the mane lies among it and is none of it: dark, without colour, in front of the pommel)
mane = ((z > .135) & (y > .55) & (lum < .30) & (r - b < .40 * r) & (r - b > -.02)) * 1.0
for _ in range(4): mane = .4 * mane + .6 * (A @ mane)
mane = mane > .5; wear &= ~mane; print('worn', int(wear.sum()), 'of', nV, 'corners')
# ---- which piece of the body each point is nearest to, the thickness of the piece allowed for
u = rec.get('thick', {}); CAPS = [('hips', 'J', (0, .50, -.31), (0, .50, -.19), .105), ('loin', 'J', (0, .47, -.16), (0, .47, -.115), .11), ('back', 'J', (0, .46, -.08), (0, .46, .12), .12), ('withers', 'J', (0, .52, .165), (0, .46, .235), .09)]
seg = [(n, (np.array(a) + SH) * S, (np.array(c) + SH) * S, t * S) for n, _, a, c, t in CAPS]; THICK = dict(neck1=.078, neck2=.066, neck3=.056, head=.05, tail1=.03, tail2=.045, tail3=.05, tail4=.05, bladeF=.05, upperF=.052, foreF=.032, cannonF=.019, pasternF=.018, hoofF=.026, upperH=.07, foreH=.044, cannonH=.021, pasternH=.019, hoofH=.026); THICK.update(u)
for n, c in CHILD.items(): seg.append((n, J[n], J[c], THICK[n[:-2] + n[-1] if n[-2:] in LEGS else n] * S))
for l in LEGS: seg.append(('hoof' + l, J['hoof' + l], (J['toe' + l] + J['heel' + l]) / 2 + [0, .012 * S, 0], THICK['hoof' + l[1]] * S))
D = np.empty((nV, len(seg)))
for i, (n, a, c, t) in enumerate(seg):
    ax = c - a; h = np.clip((P - a) @ ax / (ax @ ax), 0, 1); d = np.linalg.norm(P - a - h[:, None] * ax, axis=1) / t; s = 1 if n[-2:-1] == 'L' else -1
    if n[-2:] in LEGS: d += 30 * np.maximum(0, -P[:, 0] * s) + 6 * (np.maximum(0, .02 - P[:, 0] * s) * (P[:, 1] < .33 * S))      # (never the other side's leg)
    if n.startswith('tail'): d += 40 * np.maximum(0, z + .352) + (4 * np.maximum(0, np.abs(x) - .062))
    elif n[-1] == 'H' and n[-2:] in LEGS: d += 60 * np.maximum(0, -.372 - z)
    D[:, i] = d
near = np.argmin(D, 1); W = np.zeros((nV, len(NAMES)))
for i, (n, *_) in enumerate(seg): W[near == i, BI[n]] = 1
stiff = np.zeros(nV, bool)
def fix(m, n): W[m] = 0; W[m, BI[n]] = 1; stiff[m] = True
barrel = (z > -.095) & (z < .15) & (y > .335) & (near < 4); W[barrel] = 0; W[barrel, BI['back']] = 1
fix(wear, 'back')
for l in LEGS: s = 1 if l[0] == 'L' else -1; fix((x * s > 0) & (y < .040) & ((z > 0) == (l[1] == 'F')) & (z > -.36), 'hoof' + l)
# ---- smoothed over the surface: a little everywhere, much on the trunk, where skin and muscle slide over the bones
soft = ss(.24, .36, y) * (1 - ss(-.36, -.38, z)) * (1 - ss(.40, .43, z)) * (1 - stiff); mild = 1.0 - stiff
for i in range(14): W = W * (1 - .5 * mild)[:, None] + (A @ W) * (.5 * mild)[:, None]
for i in range(90): W = W * (1 - .5 * soft)[:, None] + (A @ W) * (.5 * soft)[:, None]
# ears, jaw and stirrups: small things, each let go of over a finger's breadth
hd = turn['head'].inv().apply(P - J['head']) / S; head = W[:, BI['head']]
for n in ('earL', 'earR'):
    q = turn['head'].inv().apply(J[n] - J['head']) / S; d = hd - q; k = ss(-.004, .014, d[:, 1] + .25 * d[:, 2]) * (np.hypot(d[:, 0], d[:, 2]) < .03) * (d[:, 1] > -.01) * (np.sign(d[:, 0] - (0)) * 0 + 1); k *= (d[:, 1] > .008) | (np.hypot(d[:, 0], d[:, 2]) < .016); W[:, BI[n]] = head * k; W[:, BI['head']] = W[:, BI['head']] - head * k
jq = turn['head'].inv().apply(J['jaw'] - J['head']) / S; nq = turn['head'].inv().apply(J['nose'] - J['head']) / S; ln = unit(nq - jq); side = np.array([0, -ln[2], ln[1]]); side = side if side[1] < 0 else -side; al, dn = (hd - jq) @ ln, (hd - jq) @ side; k = ss(.012, .026, dn) * ss(.035, .075, al) * W[:, BI['head']]; W[:, BI['jaw']] = k; W[:, BI['head']] -= k
for n, s in (('stirrupL', 1), ('stirrupR', -1)): k = (x * s > .098) * (z > .098) * (z < .163) * (y < .44) * (1 - ss(.385, .44, y)) * ss(.098, .106, x * s); W[:, BI[n]] = W[:, BI['back']] * k; W[:, BI['back']] *= 1 - k
W = np.maximum(0, W); W /= W.sum(1, keepdims=True)
# ---- what each point is, for the dye: told by colour within its part of the body, and smoothed
grey = 1 - ss(.10, .30, (r - b) / np.maximum(.04, r)); tailw = W[:, [BI['tail2'], BI['tail3'], BI['tail4']]].sum(1) + W[:, BI['tail1']] * grey; neckw = W[:, [BI[n] for n in ('withers', 'neck1', 'neck2', 'neck3')]].sum(1)
hair = np.maximum(ss(.2, .6, tailw), grey * ss(.4, .8, neckw) * (y > .53) + grey * W[:, BI['head']] * ss(.0, .02, hd[:, 1] + .35 * hd[:, 2]) * (hd[:, 2] < .075)); hair = np.maximum(hair, mane); ears = W[:, BI['earL']] + W[:, BI['earR']]; hoofw = W[:, [BI['hoof' + l] for l in LEGS]].sum(1)
low = 1 - ss(.24, .31, y); legs = low * (z > -.375) * (1 - ss(.23, .36, lum)); muzzle = W[:, [BI['head'], BI['jaw']]].sum(1) * ss(.082, .10, hd[:, 2]) * grey; strap = np.clip(1 - hair, 0, 1) * (W[:, BI['head']] > .5) * ss(.45, .7, b / np.maximum(.03, r)) * (1 - ss(.35, .5, lum)) * (1 - ss(.02, .3, ears)); hair *= 1 - ss(.1, .5, ears)
for _ in range(5): hair = .5 * hair + .5 * (A @ hair); legs = .4 * legs + .6 * (A @ legs); muzzle = .5 * muzzle + .5 * (A @ muzzle)
eye = np.zeros(nV); D3 = np.stack([np.clip(1 - np.maximum.reduce([hair * 1.4, legs, muzzle * 1.3, strap, eye, wear * 1.0]), 0, 1) * (1 - ss(.3, .7, hoofw)), legs * (1 - hair) * (1 - ss(.3, .7, hoofw)), np.clip(hair * 1.2, 0, 1) * (1 - wear), wear * 1.0], 1); D3[wear, :3] = 0
# along its edge the blanket's triangles still show a hair's breadth of the coat: that is dyed as the coat is
rim = np.zeros(nV); rim[(A @ (~wear * 1.0) > 0) & wear] = 1
for _ in range(3): rim = np.maximum(rim, (A @ rim > .01) * 1.0)
edge = wear & (rim > 0) & (r > 1.9 * b) & (r > .24) & ~((y > .44) & (z > .02)); D3[edge, 0] = 1
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); own = [[round(float(v), 4) for v in np.average(lin(C), axis=0, weights=np.maximum(0, D3[:, i] - .6))] for i in range(3)]; print('own colours', own)
# ---- the three versions
def four(W): i = np.argsort(-W, 1)[:, :4]; v = np.take_along_axis(W, i, 1); v[v < .02] = 0; return i, v / np.maximum(1e-9, v.sum(1, keepdims=True))
tree = cKDTree(P); mark = lambda n: [round(float(v), 4) for v in R[n]]
info = dict(format='arcadia.animal/1', label=rec.get('label', rec['name']), kind=rec.get('kind', 'horse'), credit=rec.get('credit', ''), height=round(float(rec['height']), 3), size=[round(float(v), 3) for v in P.max(0) - P.min(0)],
    bones=[dict(name=n, parent=PAR[i], pos=mark(n)) for i, n in enumerate(NAMES)], marks={**{n: mark(n) for n in ['nose', 'tip'] + [a + l for a in ('toe', 'heel') for l in LEGS]}, **{k: [round(float(v), 4) for v in (np.array(p, float) + SH) * S] for k, p in rec.get('marks', {}).items()}, **{k: [round(float(v), 4) for v in R['head'] + turn['head'].inv().apply((np.array(p, float) + SH) * S - J['head'])] for k, p in rec.get('on_head', {}).items()}}, bind=dict(pos=[[round(float(v), 4) for v in J[n]] for n in NAMES], turn=[[round(float(v), 5) for v in turn[n].as_quat()] for n in NAMES]), own=own, lods=[])
def normals(P, F): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, k], n) for k in range(3)]; return unit(N)
for k in ('lod0', 'lod1', 'lod2'):
    p, f, t = (P, F, U) if k == 'lod0' else load(k)
    if k == 'lod0': w_, d_ = W, D3
    else: ds, ix = tree.query(p, k=3); q = 1 / np.maximum(1e-5, ds); q /= q.sum(1, keepdims=True); w_, d_ = (W[ix] * q[..., None]).sum(1), (D3[ix] * q[..., None]).sum(1)
    N = normals(p, f); worn = d_[f][:, :, 3].mean(1) > .5; i4, v4 = four(w_)
    key = np.concatenate([f.reshape(-1, 1), np.round(t.reshape(-1, 2) * 8192).astype(int), np.repeat(worn, 3)[:, None].astype(int)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = f.reshape(-1)[first]; dy = d_[vi].copy(); I = inv.reshape(-1, 3); order = np.argsort(worn, kind='stable')      # (the body's triangles first, then what it wears)
    np.savez(f'{out}/{k}.npz', P=p[vi].astype(np.float32), N=N[vi].astype(np.float32), U=t.reshape(-1, 2)[first].astype(np.float32), J=i4[vi].astype(np.uint8), W=v4[vi].astype(np.float32), D=np.clip(dy, 0, 1).astype(np.float32), I=I[order].astype(np.uint32)); info['lods'].append(dict(name=k, triangles=len(f), body=int((~worn).sum()), vertices=len(vi))); print(k, len(f), 'triangles', len(vi), 'vertices', int(worn.sum()), 'worn')
json.dump(info, open(out + '/animal.json', 'w')); np.savez(out + '/weights.npz', W=W, P=P, col=C, F=F, D=D3)
print('rest: hips', R['hips'].round(3), 'shoulder', R['upperLF'].round(3), 'hip', R['upperLH'].round(3))
