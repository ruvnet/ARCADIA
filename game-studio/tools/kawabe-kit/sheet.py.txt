# sheet.py: the first step. Chooses the neutral shape, opens the eyes, and draws the grey picture of the head, from the front and from the side, that a painter (here an image model) paints over.
# Writes out/neutral.npz, out/face-ref.png (the picture: 2048 x 1152, front on the left, side on the right), out/face-ref-mask.png and out/face-ref.npz (what bake.py needs to carry the paint back).
import sys, numpy as np, cv2
sys.path.insert(0, '/home/claude/kit/tools'); from shape import *; from raster import *; from eyes import *
NEUTRAL = np.zeros(45); NEUTRAL[0] = -1.2; NEUTRAL[25] = -1.0; NEUTRAL[21] = -0.3       # a little leaner than the mean, in body and in face
# sheet.py name m21=-2 m1=1.2 ...: a second sheet, of the same body shaped otherwise (for another face's paint); the body's own neutral shape stays as it is
NAME = sys.argv[1] if len(sys.argv) > 1 else ''; SHAPE = NEUTRAL.copy()
for a in sys.argv[2:]: c, v = a.split('='); SHAPE[int(c[1:])] += float(v)
if not NAME: np.savez('/home/claude/kit/out/neutral.npz', ident=NEUTRAL)
TAG = '-' + NAME if NAME else ''; k = Kit(2, ident=NEUTRAL); V, G = k.made(ident=SHAPE); F = k.L.F; ix = k.rig.ix; v0, j0 = k.L.rest(SHAPE); _, Q = k.pose(v0, j0); EJ = (Q[[ix['l_eye'], ix['r_eye']]] - [0, k.gy, k.cz]) * k.S; op = openings(V, F, EJ)
keep = np.ones(len(F), bool); [keep.__setitem__(m, False) for m, *_ in op]; Fb = F[keep]; Nb = normals(V, Fb); P = [V]; Nn = [Nb]; T = [Fb]; C = [np.tile([.72, .70, .68], (len(V), 1))]; at = len(V)
for sd, (mem, rim, c, r) in enumerate(op):
    p, n, u, t, col = ball(c, r - .0006, sd); P.append(p); Nn.append(n); T.append(t + at); C.append(col); at += len(p)
P = np.vstack(P); Nn = np.vstack(Nn); T = np.vstack(T); C = np.vstack(C)
arm = np.zeros(len(P), bool); arm[:len(V)] = k.W[:, [B[s + n] for s in ('Left', 'Right') for n in ('Arm', 'ForeArm', 'Hand', 'Fingers', 'Tips')]].sum(1) > .35; Tside = T[~arm[T].any(1)]      # (from the side the near arm would hide the neck: it is left out of that view)
W1, H1 = 1024, 1152; VIEWS = [(0, [0, 1.535, 0.03]), (-np.pi / 2, [0, 1.535, 0.035])]; half = 0.158
a = clay(P, Nn, T, View(VIEWS[0][0], 0, VIEWS[0][1], half, W1, H1), tint=C); b = clay(P, Nn, Tside, View(VIEWS[1][0], 0, VIEWS[1][1], half, W1, H1), tint=C)
cv2.imwrite(f'/home/claude/kit/out/face-ref{TAG}.png', (np.hstack([a[0], b[0]])[..., ::-1] * 255).astype(np.uint8)); cv2.imwrite(f'/home/claude/kit/out/face-ref{TAG}-mask.png', (np.hstack([a[1], b[1]]) * 255).astype(np.uint8))
np.savez(f'/home/claude/kit/out/face-ref{TAG}.npz', P=P, N=Nn, T=T, Tside=Tside, C=C, nV=len(V), half=half, W1=W1, H1=H1, c0=VIEWS[0][1], c1=VIEWS[1][1], shape=SHAPE); print('written: face-ref' + TAG)
