# shapes.py: what the builder's sliders move. Two kinds are kept in a file: the open body's own shape components (how real bodies and heads differ: Meta's, Apache 2.0),
# and our own sculpting of one feature at a time (nose, jaw, chin, lips, eyes, brow, ears, cheeks), made here by rule. Lengths and girths of limbs are not kept at all:
# the game works those out from the joints (js/kit.js). Each kept shape: which points move, and by how much, as bytes.
import sys, json, gzip, base64, numpy as np
sys.path.insert(0, '/home/claude/kit/tools'); from shape import *
NEUTRAL = np.load('/home/claude/kit/out/neutral.npz')['ident']; k = Kit(2, ident=NEUTRAL); V, G = k.made(); nV = len(V); out = []
def keep(name, D, J=None):
    n = np.linalg.norm(D, axis=1); ix = np.where(n > 5e-5)[0]; sc = float(np.abs(D).max()) / 127 or 1e-9; q = np.round(D[ix] / sc).astype(np.int8); out.append(dict(id=name, n=int(len(ix)), scale=round(sc, 9), ix=ix.astype('<u2'), d=q)); return len(ix)
# ---- the body's own components: 0-4 the build, 20-31 the head, 40 the hands
for c in list(range(0, 5)) + list(range(20, 32)) + [40]:
    idn = NEUTRAL.copy(); idn[c] += 1; Vc, Gc = k.made(ident=idn); assert np.abs(Gc - G).max() < 1e-9; keep(f'm{c}', Vc - V)
# ---- our own sculpting of the face. Landmarks first.
hd = (k.W[:, B['Head']] + k.W[:, B['neck']]) > .5; H = np.where(hd & (V[:, 2] > G[B['Head'], 2]))[0]; mid = H[np.abs(V[H, 0]) < .004]; tip = mid[np.argmax(V[mid, 2])]; TIP = V[tip].copy(); TIP[0] = 0
ix_ = k.rig.ix; v0, j0 = k.L.rest(k.ident); _, Q = k.pose(v0, j0); EYE = (Q[ix_['l_eye']] - [0, k.gy, k.cz]) * k.S; below = mid[(V[mid, 1] < TIP[1] - .012) & (V[mid, 1] > TIP[1] - .075)]; ys = np.round(V[below, 1] * 2000) / 2000; vals, cnt = np.unique(ys, return_counts=True); MOUTH = np.array([0, vals[np.argmax(cnt)], V[below[np.argmin(np.abs(V[below, 1] - vals[np.argmax(cnt)]))], 2]])
chin_c = mid[(V[mid, 1] < MOUTH[1] - .018)]; CHIN = V[chin_c[np.argmax(V[chin_c, 2])]].copy(); CHIN[0] = 0; MENTON = V[mid[np.argmin(V[mid, 1] + (V[mid, 2] < .07) * 9)]].copy(); earv = np.where(hd & (np.abs(V[:, 0]) > .066) & (V[:, 1] > MOUTH[1]) & (V[:, 1] < EYE[1] + .03) & (V[:, 2] < .045))[0]; EAR = np.array([np.abs(V[earv, 0]).mean(), V[earv, 1].mean(), V[earv, 2].mean()])
print('tip', TIP.round(4), 'eye', EYE.round(4), 'mouth', MOUTH.round(4), 'chin', CHIN.round(4), 'menton', MENTON.round(4), 'ear', EAR.round(4), len(earv))
P = V; ax = np.abs(P[:, 0]); sg = np.sign(P[:, 0]); headw = k.W[:, B['Head']]
def g(c, s, mirror=True):                                           # a soft bump round a place (and its mirror image), only on the head
    c = np.asarray(c, float); s = np.broadcast_to(np.asarray(s, float), (3,)); q = np.stack([ax if mirror else P[:, 0], P[:, 1], P[:, 2]], 1); return np.exp(-(((q - c) / s) ** 2).sum(1)) * headw
def vec(x=0, y=0, z=0): return np.stack([np.broadcast_to(x, (nV,)), np.broadcast_to(y, (nV,)), np.broadcast_to(z, (nV,))], 1).astype(float)
NB = TIP + [0, .028, -.022]                                         # the bridge, between the eyes
S = {}
S['nose_out'] = vec(z=g(TIP, [.016, .017, .016]) * .007)
S['nose_wide'] = vec(x=sg * g(TIP + [.0, -.006, -.012], [.022, .012, .014]) * np.clip(ax / .014, 0, 1) * .004)
S['nose_bridge'] = vec(z=g((NB + TIP) / 2 + [0, .004, 0], [.009, .022, .014]) * .0045)
S['nose_up'] = vec(y=g(TIP + [0, -.002, 0], [.016, .012, .014]) * .004, z=g(TIP, [.016, .012, .014]) * .001)
S['nose_long'] = vec(y=-g(TIP + [0, -.004, -.004], [.02, .014, .016]) * .0045)
JAW = np.array([.052, MOUTH[1] - .012, .045]); S['jaw_wide'] = vec(x=sg * g(JAW, [.03, .03, .04]) * .007)
S['chin_long'] = vec(y=-g(CHIN + [0, -.01, -.008], [.03, .02, .03]) * .007)
S['chin_out'] = vec(z=g(CHIN + [0, -.004, 0], [.022, .018, .02]) * .006)
S['chin_wide'] = vec(x=sg * g(CHIN + [.018, -.006, -.008], [.018, .016, .02]) * .004)
CHK = np.array([.058, EYE[1] - .028, .068]); S['cheekbone'] = vec(x=sg * g(CHK, [.02, .016, .024]) * .0045, z=g(CHK, [.02, .016, .024]) * .003)
FUL = np.array([.045, MOUTH[1] + .012, .085]); nrm = normals(V, k.L.F); S['cheek_full'] = nrm * (g(FUL, [.026, .026, .03]) * .006)[:, None]
lz = g(MOUTH, [.03, .014, .02], mirror=False); S['lips_full'] = vec(y=np.sign(P[:, 1] - MOUTH[1]) * lz * np.clip(np.abs(P[:, 1] - MOUTH[1]) / .005, 0, 1) * .0022, z=lz * np.clip(np.abs(P[:, 1] - MOUTH[1]) / .004, 0, 1) * .0028)
S['mouth_wide'] = vec(x=P[:, 0] * g(MOUTH + [0, 0, -.004], [.04, .018, .03], mirror=False) * .16)
S['mouth_up'] = vec(y=g(MOUTH + [0, 0, -.004], [.036, .02, .03], mirror=False) * .004)
ez = g(EYE + [0, -.001, .012], [.02, .014, .02]); rel = np.stack([ax - EYE[0], P[:, 1] - EYE[1], P[:, 2] * 0], 1); S['eye_size'] = np.stack([sg * rel[:, 0], rel[:, 1], rel[:, 2]], 1) * (ez * .16)[:, None]
S['eye_apart'] = vec(x=sg * g(EYE + [0, 0, .012], [.024, .02, .024]) * .0035)
S['eye_tilt'] = vec(y=(ax - EYE[0]) * ez * .22)
S['eye_deep'] = vec(z=-g(EYE + [0, 0, .012], [.022, .016, .02]) * .0035)
BR = EYE + [0.004, .022, .022]; S['brow_up'] = vec(y=g(BR, [.03, .012, .02]) * .004); S['brow_out'] = vec(z=g(BR + [0, -.004, 0], [.034, .012, .02]) * .004)
S['forehead'] = vec(z=g([0, EYE[1] + .06, .09], [.07, .03, .04], mirror=False) * .006)
earm = np.clip((ax - .060) / .012, 0, 1) * (np.abs(P[:, 1] - EAR[1]) < .05) * (P[:, 2] < .05) * headw; root = np.array([.066, EAR[1], EAR[2] + .012]); er = np.stack([ax - root[0], P[:, 1] - root[1], P[:, 2] - root[2]], 1)
S['ear_size'] = np.stack([sg * er[:, 0], er[:, 1], er[:, 2]], 1) * (earm * .18)[:, None]; S['ear_out'] = vec(x=sg * earm * np.clip(-er[:, 2] / .02, 0, 1) * .007)
S['head_wide'] = vec(x=P[:, 0] * headw * np.clip((P[:, 1] - (MOUTH[1] - .02)) / .05, 0, 1) * .05)
for name, D in S.items(): n = keep(name, D); print(f'{name}:{n}', end='  ')
print(); blob = b''.join(o['ix'].tobytes() + o['d'].tobytes() for o in out); head = [dict(id=o['id'], n=o['n'], s=o['scale']) for o in out]
meta = dict(v=nV, list=head, marks=dict(tip=TIP.round(4).tolist(), eye=EYE.round(4).tolist(), mouth=MOUTH.round(4).tolist(), chin=CHIN.round(4).tolist()))
z = gzip.compress(blob, 9); open(sys.argv[1], 'w').write("// kitshapes: what the character builder's sliders move (tools/kit/shapes.py). m0-m4, m20-m31, m40: shape components of Meta's Momentum Human Rig (Apache 2.0, see cast/kit-NOTICE.txt);\n// the rest: our own sculpting of single features (MIT). For each: the points it moves (16-bit numbers), then how far (three bytes a point, times s).\nexport const SHAPES = " + json.dumps(meta, separators=(',', ':'))[:-1] + ",data:'" + base64.b64encode(z).decode() + "'};\n")
print('shapes', len(out), 'raw kB', len(blob) // 1000, 'gzip kB', len(z) // 1000); np.savez('/home/claude/kit/build/shapes.npz', **{o['id']: np.zeros(1) for o in out}, TIP=TIP, EYE=EYE, MOUTH=MOUTH, CHIN=CHIN, EAR=EAR)
