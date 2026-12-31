# build1.py: a first body in the game's form, with a plain paint: to see that it stands, bends and is lit as the others are
import sys, io, numpy as np
from PIL import Image
sys.path.insert(0, '/home/claude/kit/tools'); from shape import *; from pack import *; from eyes import *
NEUTRAL = np.load('/home/claude/kit/out/neutral.npz')['ident']; k = Kit(2, ident=NEUTRAL); V, G = k.made(); F = k.L.F; ix = k.rig.ix
v0, j0 = k.L.rest(k.ident); _, Q = k.pose(v0, j0); EJ = (Q[[ix['l_eye'], ix['r_eye']]] - [0, k.gy, k.cz]) * k.S; op = openings(V, F, EJ); keep = np.ones(len(F), bool); skip = set()
for mem, rim, c, r in op: keep[mem] = False; skip |= set(F[mem].reshape(-1).tolist())
Fb = F[keep]; UFb = k.L.UF[keep]; pv, puv, I0 = split(Fb, UFb, k.L.UV); N = normals(V, Fb); C = centres(V, Fb, k.W); lists = [I0]
for lod in (3, 4, 6):
    kl = Kit(lod, ident=NEUTRAL); kl.gy, kl.S, kl.cz = k.gy, k.S, k.cz; Vl, _ = kl.made(); lists.append(coarser(V, pv, puv, Vl, kl.L.F, kl.L.UV, kl.L.UF, skip)); print('lod', lod, 'triangles', len(kl.L.F), '->', len(lists[-1]))
rec = record(V[pv], N[pv], puv, k.W[pv], C[pv]); n = 1024; yy, xx = np.mgrid[0:n, 0:n]; im = np.zeros((n, n, 4), np.uint8); im[..., :3] = [198, 150, 122]; g = ((xx // 32 + yy // 32) % 2 == 0); im[g, :3] = [184, 136, 110]; im[..., 3] = 200
f = io.BytesIO(); Image.fromarray(im).save(f, 'WEBP', quality=80)
hold = lambda f0, sd: [round(float(v), 4) for v in (G[f0] + [0, -.030, 0] + np.array([(-1 if sd == 'Left' else 1) * .012, 0, 0]))]
head = {'tall': 1.66, 'joints': [round(float(v), 4) for v in G.reshape(-1)], 'grip': [hold(24, 'Right'), hold(22, 'Left')], 'painted': 4, 'parts': [[0, int(np.asarray(l).size), 0] for l in lists]}
size = write(sys.argv[1], 'kit: a first body (plain paint), from Meta\'s Momentum Human Rig (Apache 2.0), made ready by tools/kit', head, rec, lists, f.getvalue()); print('points', len(rec), 'lists', [len(l) for l in lists], 'raw kB', size // 1000)
np.savez('/home/claude/kit/build/base.npz', V=V, G=G, F=Fb, UF=UFb, pv=pv, puv=puv, I0=I0, N=N, C=C, W=k.W)
