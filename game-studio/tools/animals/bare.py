"""The back under a saddle: an animal made with its saddle on has nothing there, so that it can be shown without one a back is worked out for it.

    python bare.py <recipe.json> <thinned folder> <rigged folder> <out folder>

Round the hole that is left when what is worn is taken away, a finger's breadth more is let go (the blanket's shadow was painted into it).
The rest of the trunk is laid out by angle and length, and the hole filled with the surface that bends least while it carries on the skin
all round it (a thin plate); its colour is the coat's own from the edge inwards, with the fine grain of the rump over it. It is a small
surface with a picture of its own, drawn only when the saddle is off."""
import sys, json, numpy as np, cv2; from scipy.sparse import coo_matrix, diags, identity, kron; from scipy.sparse.linalg import spsolve; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
rec, thin, rig, out = json.load(open(sys.argv[1])), *sys.argv[2:5]; about = json.load(open(rig + '/animal.json')); im = cv2.imread(thin + '/Color.jpg').astype(np.float32); H = im.shape[0]; EDGE = .034; names = [b['name'] for b in about['bones']]; BI = {n: i for i, n in enumerate(names)}
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); load = lambda k: {q: v for q, v in np.load(f'{rig}/{k}.npz').items()}
# ---- in every version: which of the body's triangles go with the saddle (near the edge of the hole, or loose bits of what was worn)
def split(d, L, rim=None):
    P, I, D = d['P'], d['I'], d['D']; n = L['body']; key = np.unique(np.round(P * 1e5).astype(int), axis=0, return_inverse=True)[1].ravel(); B, Wn = key[I[:n]], key[I[n:]]; m = key.max() + 1
    if rim is None: on = np.zeros(m, bool); on[Wn.ravel()] = True; both = np.zeros(m, bool); both[B.ravel()] = True; first = np.zeros(m, int); first[key] = np.arange(len(P)); rim = P[first[np.where(on & both)[0]]]
    e = np.concatenate([B[:, [0, 1]], B[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)), directed=False); big = np.bincount(lab[B[:, 0]]); loose = big[lab[B[:, 0]]] < 0.05 * n
    far, _ = cKDTree(rim).query(P); hair = D[:, 2] > .5; gone = loose | ((far < EDGE) & ~hair)[I[:n]].any(1); return gone, rim
a = load('lod0'); gone0, RIM = split(a, about['lods'][0]); left = []
for L in about['lods']:
    d = load(L['name']); gone, _ = split(d, L, RIM); n = L['body']; o = np.argsort(gone, kind='stable'); d['I'] = np.concatenate([d['I'][:n][o], d['I'][n:]]); L['bare'] = int((~gone).sum()); left.append(d['P'][d['I'][:L['bare']]]); np.savez(f"{rig}/{L['name']}.npz", **d)
# ---- the trunk by angle (from straight up) and length
P, U, W, D, I = a['P'], a['U'], a['W'], a['D'], a['I'][:about['lods'][0]['body']][~gone0]; yc = .465 * rec['height'] / rec['withers']; z0, z1, dz, nt = -.46, .74, .01, 180; nz = int(round((z1 - z0) / dz)); dt = 2 * np.pi / nt; full = np.zeros((len(P), len(names))); np.put_along_axis(full, a['J'].astype(int), W, 1)
def lay(tri, k=7):
    g = [((i + .33) / k, (j + .33) / k) for i in range(k) for j in range(k - i)]; r = []
    for u, v in g: b = np.array([1 - u - v, u, v]); q = np.einsum('i,nij->nj', b, P[tri]); t = np.einsum('i,nij->nj', b, U[tri]); r.append((q, t, np.einsum('i,nij->nj', b, D[tri]), np.einsum('i,nij->nj', b, full[tri])))
    return [np.concatenate(x) for x in zip(*r)]
c = P[I].mean(1); near = (c[:, 2] > z0 - .05) & (c[:, 2] < z1 + .05) & (c[:, 1] > .80); q, t, dy, fw = lay(I[near]); th = np.arctan2(q[:, 0], q[:, 1] - yc); r = np.hypot(q[:, 0], q[:, 1] - yc); it = np.floor((th + np.pi) / dt).astype(int) % nt; iz = np.floor((q[:, 2] - z0) / dz).astype(int); ok = (iz >= 0) & (iz < nz) & (r < .75)
cell = (iz * nt + it)[ok]; q, t, dy, fw, r = q[ok], t[ok], dy[ok], fw[ok], r[ok]; N = nz * nt; order = np.argsort(r); top = np.full(N, np.nan); top[cell[order]] = r[order]; keep = r > np.nan_to_num(top[cell]) - .02; cell, q, t, dy, fw, r = [x[keep] for x in (cell, q, t, dy, fw, r)]; cnt = np.bincount(cell, minlength=N)
mean = lambda v: np.bincount(cell, weights=v, minlength=N) / np.maximum(1, cnt); R0, hair = mean(r), mean(dy[:, 2]); have = cnt > 0; px = im[np.clip((t[:, 1] * H).astype(int), 0, H - 1), np.clip((t[:, 0] * H).astype(int), 0, H - 1)]; col = np.stack([mean(px[:, k]) for k in range(3)], 1); skin = have & (hair < .3) & (mean(dy[:, 0]) > .6)
# ---- the surface that bends least
Dt = diags([1., -2., 1., 1., 1.], [-1, 0, 1, nt - 1, 1 - nt], shape=(nt, nt)) / (dt * .42) ** 2; Dz = diags([1., -2., 1.], [-1, 0, 1], shape=(nz, nz)).tolil(); Dz[0, :3] = [0, 0, 0]; Dz[-1, -3:] = [0, 0, 0]; Dz = Dz.tocsr() / dz ** 2; Lp = kron(identity(nz), Dt) + kron(Dz, identity(nt)); w = np.where(skin, 1.0, np.where(have, .0015, 0)); goal = np.where(skin, R0, R0 - .02)
fill = lambda A, w, g: spsolve((A + diags(w)).tocsc(), w[:, None] * g if g.ndim > 1 else w * g); G = lambda v: v.reshape(nz, nt); R1 = fill(3e-8 * (Lp.T @ Lp) + 1e-9 * identity(N), w, goal)
# (it lay under the blanket: wherever it would come out higher than that allows, it is held down, and worked out again)
q9, _, _, _ = lay(a['I'][about['lods'][0]['body']:]); r9 = np.hypot(q9[:, 0], q9[:, 1] - yc); c9 = np.floor((q9[:, 2] - z0) / dz).astype(int) * nt + np.floor((np.arctan2(q9[:, 0], q9[:, 1] - yc) + np.pi) / dt).astype(int) % nt; lid = np.full(N, 9.); ok = (c9 >= 0) & (c9 < N) & (r9 > .2); np.maximum.at(lid, c9[ok], -9); lid[lid < 0] = 0; np.maximum.at(lid, c9[ok], r9[ok])
for _ in range(3): bad = ~have & (R1 > lid - .017); w = np.where(bad, .4, w); goal = np.where(bad, lid - .02, goal); R1 = fill(3e-8 * (Lp.T @ Lp) + 1e-9 * identity(N), w, goal)
R1 = G(R1)
hole = ~G(have); hole = cv2.morphologyEx(np.concatenate([hole, hole, hole], 1).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); nc, lab, st, _ = cv2.connectedComponentsWithStats(hole); big = 1 + np.argmax(st[1:, 4]); mid = lab[int((0.15 - z0) / dz), nt + nt // 2]; hole = (lab == (mid or big))[:, nt:2 * nt]
into = cv2.distanceTransform((~np.concatenate([hole, hole, hole], 1)).astype(np.uint8), cv2.DIST_L2, 5)[:, nt:2 * nt]; R1 -= .0045 * ss(.5, 3, into); want = into <= np.where(G(hair) > .3, 11, 4.5)
# (a coarser version leaves a wider hole: whatever any of them leaves open is covered, and a little more)
for t3 in left:
    c = t3.mean(1); t3 = t3[(c[:, 2] > z0 - .1) & (c[:, 2] < z1 + .1) & (c[:, 1] > .80)]; a3 = (np.arctan2(t3[:, :, 0], t3[:, :, 1] - yc) + np.pi) / dt; a3 = a3[:, :1] + (a3 - a3[:, :1] + nt / 2) % nt - nt / 2; b3 = (t3[:, :, 2] - z0) / dz; on = np.zeros((nz, 3 * nt), np.uint8)
    for a_, b_ in zip(a3, b3): cv2.fillConvexPoly(on, np.round(np.stack([a_ + nt, b_], 1) * 16).astype(np.int32), 1, cv2.LINE_8, 4)
    on = on[:, nt:2 * nt] | on[:, :nt] | on[:, 2 * nt:]; gap = ((on == 0) & (into <= 18)).astype(np.uint8); want |= cv2.dilate(np.concatenate([gap, gap, gap], 1), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))[:, nt:2 * nt] > 0
R1 -= .006 * ss(3, 10, into); print('hole', round(hole.sum() * dz * dt * .42, 2), 'm2; back at', [round(float(yc + R1[int((z - z0) / dz), nt // 2]), 3) for z in (-.3, -.2, -.1, 0, .1, .2, .3, .4, .5, .6)])
# ---- its picture: the coat's own colour from the edge inwards, and the grain of the rump
smooth = lambda v, s: cv2.GaussianBlur(np.concatenate([v, v, v], 1), (0, 0), s)[:, nt:2 * nt]; sk = G(skin & (hair < .1)) & (into > 1); lum = G(col @ [.11, .59, .3]); C = np.stack([G(fill(3e-5 * (Lp.T @ Lp) * 1e-3 + -2e-3 * Lp * 1e-1 + 1e-9 * identity(N), np.where(sk.ravel(), 1.0, 0), col[:, k])) for k in range(3)], 2)
W1 = np.stack([G(fill(-1e-3 * Lp + 1e-9 * identity(N), np.where(skin, 1.0, 0), mean(fw[:, k]))) if fw[:, k].max() > .02 else np.zeros((nz, nt)) for k in range(len(names))], 2)
TW, TH = 768, 512; tz = np.linspace(0, nz - 1, TH); tt = np.linspace(0, nt, TW, endpoint=False); mx, my = np.meshgrid(tt.astype(np.float32) + nt, tz.astype(np.float32)); pic = cv2.remap(np.concatenate([C, C, C], 1).astype(np.float32), mx, my, cv2.INTER_CUBIC)
rump = a['I'][:about['lods'][0]['body']]; c = P[rump].mean(1); rump = rump[(c[:, 2] < -.42) & (c[:, 2] > -.80) & (c[:, 1] > 1.22) & (D[rump][:, :, 0].min(1) > .8)]; q2, t2, _, _ = lay(rump, 26); s2 = np.sign(q2[:, 0]); pick = s2 > 0; q2, t2 = q2[pick], t2[pick]; a2 = np.arctan2(q2[:, 0], q2[:, 1] - yc) * .42; px2 = im[np.clip((t2[:, 1] * H).astype(int), 0, H - 1), np.clip((t2[:, 0] * H).astype(int), 0, H - 1)] @ [.11, .59, .3]
den = 1 / (2 * np.pi * .42 / TW); gx, gy = ((a2 - .12) * den).astype(int), ((q2[:, 2] + .78) * den).astype(int); GW, GH = int(.42 * den), int(.32 * den); ok = (gx >= 0) & (gx < GW) & (gy >= 0) & (gy < GH); gc = np.bincount(gy[ok] * GW + gx[ok], minlength=GW * GH); gr = (np.bincount(gy[ok] * GW + gx[ok], weights=px2[ok], minlength=GW * GH) / np.maximum(1, gc)).reshape(GH, GW).astype(np.float32); hol = (gc.reshape(GH, GW) == 0).astype(np.uint8); gr = cv2.inpaint(np.clip(gr, 0, 255).astype(np.uint8), hol, 3, cv2.INPAINT_TELEA).astype(np.float32); grain = 1 + .45 * (np.clip(gr / np.maximum(8, cv2.GaussianBlur(gr, (0, 0), 7)), .75, 1.3) - 1)      # (softly: it repeats)
tile = np.concatenate([grain, grain[:, ::-1]], 1); tile = np.concatenate([tile, tile[::-1]], 0); big = np.tile(tile, (TH // tile.shape[0] + 1, TW // tile.shape[1] + 1))[:TH, :TW]; pic = np.clip(pic * big[:, :, None], 0, 255).astype(np.uint8); cv2.imwrite(out + '/bare.jpg', pic, [1, 86]); orm = cv2.imread(thin + '/ORM.jpg').astype(np.float32); hh = orm.shape[0]; rough = float(np.median(orm[np.clip((t2[:, 1] * hh).astype(int), 0, hh - 1), np.clip((t2[:, 0] * hh).astype(int), 0, hh - 1), 1])) / 255
# ---- its triangles: every third place of the grid, a little way in under the skin all round
STEP = 3; zi, ti = np.arange(0, nz, STEP), np.arange(0, nt + 1, STEP); V, uvs, ws, idx = [], [], [], {}
def corner(i, j):
    if (i, j) in idx: return idx[i, j]
    z, h = zi[i], ti[j] % nt; an = (h + .5) * dt - np.pi; rr = R1[z, h]; V.append([np.sin(an) * rr, yc + np.cos(an) * rr, z0 + (z + .5) * dz]); uvs.append([(ti[j] + .0) / nt, z / (nz - 1)]); ws.append(W1[z, h]); idx[i, j] = len(V) - 1; return idx[i, j]
F = [];
for i in range(len(zi) - 1):
    for j in range(len(ti) - 1):
        cs = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
        if sum(want[zi[x], ti[y] % nt] for x, y in cs) < 3: continue
        A, B_, C_, E_ = [corner(*x) for x in cs]; F += [[A, B_, C_], [A, C_, E_]]
V, F, uvs, ws = np.array(V), np.array(F), np.array(uvs), np.maximum(0, np.array(ws)); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); out_ = V[F].mean(1) - [0, yc, 0]; out_[:, 2] = 0
if (n * out_).sum() < 0: F = F[:, ::-1]
# normals from the surface itself, so that its edge is shaded as the skin beside it is
gt = np.gradient(np.concatenate([R1, R1, R1], 1), axis=1)[:, nt:2 * nt] / dt; gz = np.gradient(R1, axis=0) / dz; NN = []
for (i, j) in idx: z, h = zi[i], ti[j] % nt; an = (h + .5) * dt - np.pi; rr = R1[z, h]; er, et = np.array([np.sin(an), np.cos(an), 0]), np.array([np.cos(an), -np.sin(an), 0]); v = er - et * gt[z, h] / rr - np.array([0, 0, 1]) * gz[z, h]; NN.append(v / np.linalg.norm(v))
i4 = np.argsort(-ws, 1)[:, :4]; v4 = np.take_along_axis(ws, i4, 1); v4[v4 < .02] = 0; v4 /= np.maximum(1e-9, v4.sum(1, keepdims=True)); np.savez(rig + '/bare.npz', P=V.astype(np.float32), N=np.array(NN, np.float32), U=uvs.astype(np.float32), J=i4.astype(np.uint8), W=v4.astype(np.float32), D=np.tile(np.array([1, 0, 0, 0], np.float32), (len(V), 1)), I=F.astype(np.uint32))
seat = about['marks'].get('seat', [0, 1.6, 0]); about['marks']['bare'] = [0, round(float(yc + R1[int((seat[2] - z0) / dz), nt // 2]) + .035, 4), seat[2]]; about['bare'] = dict(name='bare', triangles=len(F), body=len(F), vertices=len(V), picture='bare.jpg', rough=round(rough, 3)); json.dump(about, open(rig + '/animal.json', 'w')); print('bare', len(F), 'triangles', len(V), 'corners; seat', about['marks']['bare'], 'was', seat, [(L['name'], L['bare'], L['body']) for L in about['lods']])
