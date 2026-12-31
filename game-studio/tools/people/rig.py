"""A figure that came from a generator (one surface, one picture, no skeleton) given Arcadia's skeleton, so that every clip and every
move the engine has can be played on it.

    python rig.py <recipe.json> <thinned folder> <rig.json from the engine> <out folder>

The recipe says where the figure's joints lie as it was made (arms out, legs a little apart). From that come two things: the
skeleton at rest, with this figure's own lengths, arms hanging and legs straight, which is what clips are turns from; and how each
bone was turned when the surface was made, which is what ties the surface to it. Which bones a point follows is worked out from
where it lies along each limb, with what is stiff (a hat, a roll on the back) left on one bone, and then smoothed over the surface."""
import sys, json, os, glob, numpy as np, cv2
from scipy.sparse import coo_matrix, diags; from scipy.sparse.csgraph import dijkstra; from scipy.spatial import cKDTree; from scipy.spatial.transform import Rotation as Ro
rec, src, rigf, out = json.load(open(sys.argv[1])), sys.argv[2], json.load(open(sys.argv[3])), sys.argv[4]; os.makedirs(out, exist_ok=True)
NAMES = rigf['names']; BI = {n: i for i, n in enumerate(NAMES)}; D = {b['name']: np.array(b['pos'], float) for b in rigf['bones']}; PAR = [b['parent'] for b in rigf['bones']]
J = {k: np.array(v, float) for k, v in rec['joints'].items()}
for k in list(J):      # one side given: the other is its mirror image. (The skeleton's R is the side at +x)
    if k.endswith('R') and k[:-1] + 'L' not in J: J[k[:-1] + 'L'] = J[k] * [-1, 1, 1]
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True)); L = lambda a, b: float(np.linalg.norm(J[a] - J[b]))
# ---- the skeleton at rest: this figure's lengths, the standard's directions
thigh, shin, upper, fore = [(L(a + 'R', b + 'R') + L(a + 'L', b + 'L')) / 2 for a, b in (('upperLeg', 'lowerLeg'), ('lowerLeg', 'foot'), ('upperArm', 'forearm'), ('forearm', 'hand'))]
ankle = (J['footR'][1] + J['footL'][1]) / 2; hip = ankle + shin + thigh; hx = (J['upperLegR'][0] - J['upperLegL'][0]) / 2; sx = (J['upperArmR'][0] - J['upperArmL'][0]) / 2; rise = hip - (J['upperLegR'][1] + J['upperLegL'][1]) / 2      # (standing straight it is a little taller than as it was made)
sh = (J['upperArmR'][1] + J['upperArmL'][1]) / 2 + rise; nk = J['neck'][1] + rise; hd = J['head'][1] + rise; arm = unit(D['handR'] - D['upperArmR'])
R = {'root': [0, 0, 0], 'hips': [0, hip, 0], 'spine': [0, hip, 0], 'chest': [0, hip + (sh - hip) * .5, 0], 'neck': [0, nk, 0], 'head': [0, hd, 0]}
for s, g in (('R', 1), ('L', -1)):
    a = arm * [g, 1, 1]; R['upperArm' + s] = [g * sx, sh, 0]; R['forearm' + s] = R['upperArm' + s] + a * upper; R['hand' + s] = R['forearm' + s] + a * fore; R['upperLeg' + s] = [g * hx, hip, 0]; R['lowerLeg' + s] = [g * hx, hip - thigh, 0]; R['foot' + s] = [g * hx, ankle, 0]
R['trail'] = [0, hd + .1, -.1]; R['trail2'] = [0, hd - .2, -.14]; R['cape1'] = [0, sh + .05, -.13]; R['cape2'] = [0, sh - .16, -.2]; R['cape3'] = [0, sh - .4, -.24]; R['sash'] = [0, hip + .1, -.1]
R = {k: np.array(v, float) for k, v in R.items()}
# ---- how each bone stood as the figure was made
least = lambda a, b: Ro.align_vectors([unit(b)], [unit(a)])[0]; T = {}
turn = {n: Ro.identity() for n in NAMES}; place = {}
base = J['hips'] if 'hips' in J else (J['upperLegR'] + J['upperLegL']) / 2; place['root'] = base * [1, 0, 1]
for n in NAMES[1:]:
    p = NAMES[PAR[BI[n]]]; place[n] = J[n] if n in J else place[p] + turn[p].apply(R[n] - R[p])
    s = n[-1]
    if n[:-1] in ('upperArm', 'forearm'): c = {'upperArm': 'forearm', 'forearm': 'hand'}[n[:-1]] + s; turn[n] = least(R[c] - R[n], J[c] - J[n])
    elif n[:-1] == 'hand': turn[n] = turn['forearm' + s]
    elif n[:-1] in ('upperLeg', 'lowerLeg'): c = {'upperLeg': 'lowerLeg', 'lowerLeg': 'foot'}[n[:-1]] + s; g = 1 if s == 'R' else -1; turn[n] = least(R[c] - R[n], J[c] - J[n]) * Ro.from_euler('y', g * rec.get('splay', {}).get(n[:-1], 0), degrees=True)
    elif n[:-1] == 'foot': turn[n] = Ro.from_euler('y', (1 if s == 'R' else -1) * rec.get('splay', {}).get('foot', 0), degrees=True) * Ro.from_euler('x', rec.get('pitch', {}).get(n, 0), degrees=True)      # (pitch: made on its toes)
# A figure made with its arms out has its palms to the front; an arm that hangs has them to the thigh. So the rest of a forearm and a
# hand is that much turned about its own length (the two differ, and the skin between them shares it out).
for n, ang in rec.get('roll', {}).items():
    for s, g in (('R', 1), ('L', -1)): turn[n + s] = turn[n + s] * Ro.from_rotvec(unit(arm * [g, 1, 1]) * -g * np.radians(ang))
# ---- the surface
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def inside(P, box):      # x, y, z between two values (x: on either side alike; +x: signed)
    m = np.ones(len(P), bool)
    for ax_, (lo, hi) in box.items(): v = {'x': np.abs(P[:, 0]), '+x': P[:, 0], 'y': P[:, 1], 'z': P[:, 2]}[ax_]; m &= (v >= lo) & (v <= hi)
    return m
def surface(k):
    d = np.load(f'{src}/{k}.npz'); return d['P'].astype(float), d['L'].astype(int), d['U'].astype(float), d['N'].astype(float)
def made(P, F, U, N):      # the surface as the recipe wants it: moved; a part that was made bent laid straight; a part used a second time somewhere else (a knob to hide a joint the maker left out)
    P = P + rec.get('shift', [0, 0, 0]); N = N.copy()
    for b in rec.get('straighten', []):      # {box, at, axis, angle, over}: turned about `at` by `angle`, more and more across `over` metres along `along`
        k = inside(P, b['box']); u = unit(np.array(b['along'], float)); t = ss(-b['over'] / 2, b['over'] / 2, (P - b['at']) @ u) * k; Q = Ro.from_rotvec(np.outer(t, unit(np.array(b['axis'], float))) * np.radians(b['angle'])); P = Q.apply(P - b['at']) + b['at']; N = Q[F.ravel()].apply(N)
    for c in rec.get('again', []):      # {box, by, turn, size}: every face that lies wholly in the box, once more
        k = inside(P, c['box']); f = np.where(k[F].all(1))[0]; ids, inv = np.unique(F[f], return_inverse=True); mid = (P[ids].min(0) + P[ids].max(0)) / 2; q = Ro.from_euler('xyz', c.get('turn', [0, 0, 0]), degrees=True); n0 = len(P)
        P = np.vstack([P, q.apply((P[ids] - mid) * c.get('size', 1)) + mid + c['by']]); F = np.vstack([F, inv.reshape(-1, 3) + n0]); l = (f[:, None] * 3 + [0, 1, 2]).ravel(); U = np.vstack([U, U[l]]); N = np.vstack([N, q.apply(N[l])])
    return P, F, U, N
P, F, U, N = made(*surface('lod0')); nV = len(P)
im = cv2.imread(glob.glob(src + '/Color*.jpg')[0])[:, :, ::-1]; h, w = im.shape[:2]; px = im[np.clip(((1 - U[:, 1]) * h).astype(int), 0, h - 1), np.clip((U[:, 0] * w).astype(int), 0, w - 1)].astype(float) / 255
col = np.zeros((nV, 3)); np.add.at(col, F.ravel(), px); col /= np.maximum(1, np.bincount(F.ravel(), minlength=nV))[:, None]; straw = (col[:, 0] - col[:, 2] > .13) & (col[:, 0] > .3)
x, y, z = P.T; W = np.zeros((nV, len(NAMES)))
def give(n, w): W[:, BI[n]] += w
B = rec['bands']
# the trunk, up the back; the head above the collar
s1 = ss(B['waist'][0], B['waist'][1], y); s2 = ss(B['ribs'][0], B['ribs'][1], y); s3 = ss(B['collar'][0], B['collar'][1], y + rec.get('lean', 0) * z); trunk = {'hips': 1 - s1, 'spine': s1 * (1 - s2), 'chest': s2 * (1 - s3), 'head': s3}
# the legs: each side its own, let go of across the hip; the arms, along them
legs = {}; armw = {}
hinge = rec.get('hinge'); sk = rec.get('skirt'); wide = .012 if not sk else .012 + (sk['mid'] - .012) * ss(sk['hem'] - .02, sk['hem'] + .05, y)      # (a long coat has no gap between the legs: across its middle it is shared out between them)
for s, g in (('R', 1), ('L', -1)):
    side = ss(-1, 1, x * g / wide); top = 1 - ss(B['hip'][0], B['hip'][1], y - .35 * (np.abs(x) - .1)); lw = side * top; kn = .07 if not hinge else hinge
    if hinge:      # thin legs that were made in a stride lie anywhere: each point belongs to the leg it is nearest to, and to the piece of it that it lies along
        far = {q: np.min([np.linalg.norm(P - a - np.clip((P - a) @ unit(b - a), 0, np.linalg.norm(b - a))[:, None] * unit(b - a), axis=1) for a, b in ((J['upperLeg' + q], J['lowerLeg' + q]), (J['lowerLeg' + q], J['foot' + q]), (J['foot' + q], J['foot' + q] + turn['foot' + q].apply([0, -.08, .16])))], 0) for q in 'LR'}
        lw = (far[s] < far['L' if s == 'R' else 'R']) * (1 - ss(B['hip'][0], B['hip'][1], y))
    along = lambda j, a, b: (P - J[j]) @ unit(unit(J[j] - J[a]) + unit(J[b] - J[j]))      # past a joint or before it, measured square to the bend
    if hinge: k = ss(-kn, kn, along('lowerLeg' + s, 'upperLeg' + s, 'foot' + s)); f = ss(-kn, kn, (P - J['foot' + s]) @ -unit(J['lowerLeg' + s] - J['foot' + s]) + .02)
    else: k = 1 - ss(J['lowerLeg' + s][1] - kn, J['lowerLeg' + s][1] + kn, y); f = 1 - ss(J['foot' + s][1] - .015, J['foot' + s][1] + .055, y - .25 * np.clip(-(z - J['foot' + s][2]), 0, .1))
    legs[s] = (lw * (1 - k), lw * k * (1 - f), lw * f)
    a, e, r = J['upperArm' + s], J['forearm' + s], J['hand' + s]; ax = unit(r - a); t = (P - a) @ ax; Lu, Lt = np.linalg.norm(e - a), np.linalg.norm(r - a); rad = np.linalg.norm((P - a) - t[:, None] * ax, axis=1)
    inn = ss(B['armpit'][0], B['armpit'][1], t) * (1 - ss(*rec.get('reach', [.17, .24]), rad)); eb = hinge or .055; el = ss(Lu - eb, Lu + eb, t); wr = ss(Lt - .03, Lt + .025, t) if not hinge else ss(Lt - hinge, Lt + hinge, t); armw[s] = (inn * (1 - el), inn * el * (1 - wr), inn * wr)
legsum = sum(sum(v) for v in legs.values()); armsum = np.clip(sum(sum(v) for v in armw.values()), 0, 1); body = np.clip(1 - legsum - armsum, 0, 1)
for n, v in trunk.items(): give(n, v * body)
for s in 'LR':
    for n, v in zip(('upperLeg', 'lowerLeg', 'foot'), legs[s]): give(n + s, v * (1 - armsum))
    for n, v in zip(('upperArm', 'forearm', 'hand'), armw[s]): give(n + s, v)
stiff = np.zeros(nV, bool); say = {}
for part in rec.get('parts', []):      # what is worn or carried, told apart by where it is and (if asked) by its colour of straw
    m = np.ones(nV, bool)
    m &= inside(P, part.get('box', {}))
    if 'above' in part: q = part['above']; m &= y > q[0] + q[1] * z      # above a sloping line, front to back
    if part.get('straw'): m &= straw
    if part.get('brown'): m &= col[:, 0] > col[:, 2] + .015      # (anything but blue cloth: straw, and the dark cord round it)
    if 'near' in part: q = part['near']; a, b = np.array(q[0]), np.array(q[1]); u = unit(b - a); t = np.clip((P - a) @ u, 0, np.linalg.norm(b - a)); m &= np.linalg.norm(P - a - t[:, None] * u, axis=1) < q[2]
    m &= ~stiff; W[m] = 0
    for n, wt in part['bones'].items(): W[m, BI[n]] = wt if not isinstance(wt, list) else 0
    if 'down' in part:      # hangs: from the first bone to the next as it goes down, and swings the more
        a, b, y0, y1 = part['down']; k = ss(y1, y0, y[m]); W[np.ix_(m, [BI[a]])] += k[:, None] * part.get('share', 1); W[np.ix_(m, [BI[b]])] += (1 - k[:, None]) * part.get('share', 1)
    say[part['name']] = int(m.sum()); stiff |= m if part.get('stiff', True) else False
W /= np.maximum(1e-9, W.sum(1, keepdims=True))
# ---- smoothed over the surface, so that a joint bends in a curve; what is stiff keeps its own
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(nV, nV)).tocsr(); A.data[:] = 1; A = diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
keep = stiff[:, None] * 1.0
for _ in range(rec.get('smooth', 8)): W = W * (.5 + .5 * keep) + (A @ W) * (.5 - .5 * keep)
# ---- hands that close. A generator leaves them open, and a skeleton for games stops at the wrist: three more bones a hand (the
# fingers at the knuckles, their ends at the middle joint, the thumb), each with the axis and the angle that make a fist of it.
curl = []
for s, f in rec.get('fingers', {}).items():
    k, mid, tip, palm, ta, tb, to = (np.array(f[n], float) for n in ('knuckle', 'middle', 'tip', 'palm', 'thumb', 'thumbTip', 'thumbTo')); d = unit(tip - k); H = 'hand' + s; back = turn[H].inv(); g = 1 if s == 'R' else -1
    hand = W[:, BI[H]].copy(); al = (P - k) @ d; over = P @ np.array(f.get('by', [0, 1, 0]), float); line = f['split'][0] + f['split'][1] * (x * g - f['split'][2]); th = ss(-.0025, .0025, over - line) * ss(.0, .012, (P - ta) @ unit(tb - ta)); wf = ss(-.008, .006, al) * (1 - ss(-.0015, .0015, over - line)); wt = ss(-.006, .006, (P - mid) @ d)
    for n, w, at, axis, ang in (('fingers', wf * (1 - wt), k, np.cross(d, palm), f['close'][0]), ('tips', wf * wt, mid, np.cross(d, palm), f['close'][1]), ('thumb', th, ta, np.cross(unit(tb - ta), unit(to)), f['close'][2])):
        par = 'fingers' + s if n == 'tips' else H; NAMES.append(n + s); BI[n + s] = len(NAMES) - 1; PAR.append(BI[par]); turn[n + s] = turn[H]; place[n + s] = at; R[n + s] = R[par] + back.apply(at - place[par])
        W = np.concatenate([W, (hand * w)[:, None]], 1); W[:, BI[H]] -= hand * w; curl.append(dict(bone=BI[n + s], axis=[round(float(v), 4) for v in unit(back.apply(axis))], angle=round(np.radians(ang), 4)))
W = np.maximum(0, W); W /= W.sum(1, keepdims=True)
# ---- where two things only touched as the figure was made (the end of a roll and the sleeve below it), a generator joins them into one
# skin, and the join is drawn out into a flap as soon as the arm comes down. The surface is stood in a few postures; what stretches
# many times over is cut.
def stood(W, P, q):      # the surface with each bone turned by q (a name -> a turn), the rest straight
    A, X = [None] * len(NAMES), np.zeros((len(NAMES), 3)); out_ = np.zeros_like(P)
    for i, n in enumerate(NAMES): p_ = PAR[i]; A[i] = q.get(n, Ro.identity()) if p_ < 0 else A[p_] * q.get(n, Ro.identity()); X[i] = R[n] if p_ < 0 else X[p_] + A[p_].apply(R[n] - R[NAMES[p_]])
    for i, n in enumerate(NAMES):
        k = W[:, i] > 1e-3
        if k.any(): out_[k] += W[k, i:i + 1] * ((A[i] * turn[n].inv()).apply(P[k] - place[n]) + X[i])
    return out_
E3 = lambda **k: {n: Ro.from_euler('xyz', v, degrees=True) for n, v in k.items()}; POSES = [{}, E3(upperArmR=[-90, 0, 0], upperArmL=[-90, 0, 0]), E3(upperArmR=[0, 0, 60], upperArmL=[0, 0, -60]), E3(upperArmR=[40, 0, 0], upperArmL=[40, 0, 0], forearmR=[-100, 0, 0], forearmL=[-100, 0, 0]), E3(upperLegR=[-80, 0, 0], upperLegL=[-80, 0, 0], lowerLegR=[80, 0, 0], lowerLegL=[80, 0, 0], spine=[30, 0, 0]), E3(head=[32, 0, 0]), E3(head=[0, 50, 0]), E3(head=[0, -50, 0], chest=[0, 25, 0])]
def torn(W, P, F, most=rec.get('tear', 0)):
    if not most: return np.zeros(len(F), bool)
    edge = lambda V: np.stack([np.linalg.norm(V[F[:, a]] - V[F[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (2, 0))], 1).max(1); e0 = np.maximum(edge(P), .006); worst = np.max([edge(stood(W, P, q)) for q in POSES], 0); return (worst > most * e0) & (worst > .045)
def four(W): i = np.argsort(-W, 1)[:, :4]; v = np.take_along_axis(W, i, 1); v[v < .02] = 0; return i, v / np.maximum(1e-9, v.sum(1, keepdims=True))
tree = cKDTree(P); info = dict(format='arcadia.person/1', name=rec['name'], label=rec.get('label', rec['name']), credit=rec.get('credit', ''), height=round(float(rec['height']), 3),
    bones=[dict(name=n, parent=PAR[i], pos=[round(float(v), 4) for v in R[n]]) for i, n in enumerate(NAMES)], scale=round(float(hip / .78), 4), bind=dict(pos=[[round(float(v), 4) for v in place[n]] for n in NAMES], turn=[[round(float(v), 5) for v in turn[n].as_quat()] for n in NAMES]), material=rec.get('material', {}), cloth=rec.get('cloth'), curl=curl, lods=[])
for k in ('lod0', 'lod1', 'lod2'):
    p, f, uvs, nn = made(*surface(k)); w_ = W if k == 'lod0' else (lambda d_, i_: (W[i_] * (1 / np.maximum(1e-5, d_))[..., None]).sum(1) / (1 / np.maximum(1e-5, d_)).sum(1)[:, None])(*tree.query(p, k=3)); cut = torn(w_, p, f); f = f[~cut]; uvs = uvs.reshape(-1, 3, 2)[~cut].reshape(-1, 2); nn = nn.reshape(-1, 3, 3)[~cut].reshape(-1, 3); print(k, 'cut', int(cut.sum()), 'triangles that joined what only touched'); i4, v4 = four(w_)
    # corners that share a place, a direction and a spot on the picture are one vertex
    key = np.concatenate([f.reshape(-1, 1), np.round(uvs * 8192).astype(int), np.round(nn * 40).astype(int)], 1); u_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); vi = f.reshape(-1)[first]
    np.savez(f'{out}/{k}.npz', P=p[vi].astype(np.float32), N=unit(nn[first]).astype(np.float32), U=np.stack([uvs[first][:, 0], 1 - uvs[first][:, 1]], 1).astype(np.float32), J=i4[vi].astype(np.uint8), W=v4[vi].astype(np.float32), I=inv.reshape(-1, 3).astype(np.uint32)); info['lods'].append(dict(name=k, triangles=len(f), vertices=len(vi))); print(k, len(f), 'triangles', len(vi), 'vertices')
json.dump(info, open(out + '/person.json', 'w')); print('parts', say, '| rest: hips', round(hip, 3), 'shoulders', round(sh, 3), 'thigh', round(thigh, 3), 'shin', round(shin, 3), 'arm', round(upper, 3), round(fore, 3))
np.savez(out + '/weights.npz', W=W, P=P, col=col, F=F)
